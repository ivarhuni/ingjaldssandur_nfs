import assert from 'node:assert/strict'
import test from 'node:test'
import { readdirSync } from 'node:fs'
import { matchSong } from '../src/music-catalog'
import { GameMusic } from '../src/game-music'
import type { MusicTrack } from '../src/music-library'
import { readProfile } from '../src/profile'
import { MusicPlayer } from '../src/music-player'
import { soundtrack } from '../src/soundtrack-list'

const flush = () => new Promise<void>(resolve => setImmediate(resolve))
const opener = soundtrack[0]
function fixture(protocol = 'file:') {
  const reads: string[] = []
  const imports: string[] = []
  const tracks: MusicTrack[] = []
  let notify = () => {}
  const library = {
    tracks, ready: Promise.resolve(),
    subscribe(listener: () => void) { notify = listener; return () => {} },
    async getFile(id: string) { imports.push(id); return new Blob([id]) },
  }
  const page = {
    location: {protocol},
    getElementById(id: string) {
      reads.push(id)
      return protocol === 'file:' ? {textContent: btoa(id)} : null
    },
  }
  const values = new Map<string,string>()
  const storage = {
    getItem: (key:string) => values.get(key) ?? null,
    setItem: (key:string, value:string) => { values.set(key,value) },
  }
  const music = new GameMusic(library,page,storage)
  const clips: {blob:Blob, offset:number, closed:boolean, ended:()=>void}[] = []
  const player = new MusicPlayer(music,(blob,offset,ended)=>{
    const clip = {blob,offset,closed:false,ended}
    clips.push(clip)
    return { async play() {}, close() { clip.closed = true; return 8 } }
  },()=>{})
  return {music,player,page,storage,library,reads,imports,tracks,clips,refresh:()=>notify()}
}

test('a bundled song reaches the player with its measured loudness', async()=>{
  const {music} = fixture()
  const opened: (MusicTrack|undefined)[] = []
  const player = new MusicPlayer(music,(_blob,_offset,_ended,_failed,track)=>{
    opened.push(track)
    return { async play() {}, close() { return 0 } }
  },()=>{})
  player.mode('menu')
  for (let i = 0; i < 4 && !opened.length; i++) await flush()
  const song = soundtrack.find(t=>t.id===opened[0]?.id)
  assert.ok(song && Number.isFinite(song.lufs))
  assert.equal(opened[0]?.lufs, song.lufs)
})

test('portable reads only the requested recording, rotates races and resumes the menu opener', async()=>{
  const {music,player,reads,imports,clips,tracks} = fixture()
  assert.equal(music.tracks.filter(t=>t.place==='menu').length,5)
  assert.equal(music.tracks.filter(t=>t.place==='race').length,7)
  assert.equal(new Set(music.tracks.map(t=>t.id)).size,12)
  assert.deepEqual(reads,[])
  player.mode('menu')
  await flush()
  assert.equal(player.nowPlaying?.id,'riders-on-the-storm')
  assert.deepEqual(reads,['song-riders-on-the-storm'])
  assert.equal(await clips[0].blob.text(),reads[0])
  assert.equal(clips[0].blob.type,'audio/mpeg')
  player.mode('race')
  await flush()
  const first = player.nowPlaying
  assert.equal(first?.place,'race')
  clips[1].ended()
  await flush()
  assert.notEqual(player.nowPlaying?.id,first?.id)
  player.mode('menu')
  await flush()
  assert.equal(player.nowPlaying?.id,opener.id)
  assert.equal(clips[3].offset,8)
  player.mode(undefined)
  assert.ok(clips.every(clip=>clip.closed))
  assert.deepEqual(tracks,[])
  assert.deepEqual(imports,[])
})

test('custom channels override independently, Both continues and Off suppresses a matching built-in', async()=>{
  const {player,tracks,refresh,music,imports} = fixture()
  const mine: MusicTrack = {id:'mine',title:'Mine',artist:'',place:'race'}
  tracks.push(mine)
  player.mode('menu')
  await flush()
  assert.equal(player.nowPlaying?.id,opener.id)
  player.mode('race')
  await flush()
  assert.equal(player.nowPlaying?.id,mine.id)
  tracks[0] = {...mine,place:'both'}
  refresh()
  player.mode('menu')
  await flush()
  assert.deepEqual(imports,['mine'])
  assert.equal(player.nowPlaying?.id,mine.id)
  tracks[0] = {...mine,place:'menu'}
  refresh()
  player.mode('race')
  await flush()
  assert.equal(player.nowPlaying?.place,'race')
  assert.notEqual(player.nowPlaying?.id,mine.id)
  tracks[0] = {...opener,id:'copy',place:'off'}
  refresh()
  player.mode('menu')
  await flush()
  assert.ok(!music.tracks.some(track=>track.id===opener.id))
  assert.equal(player.nowPlaying?.place,'menu')
  player.mode(undefined)
})

test('family switch persists, closes the song for the score and leaves custom playback available', async()=>{
  const {music,player,clips,storage,library,page,tracks,refresh} = fixture()
  player.mode('menu')
  await flush()
  music.enabled = false
  player.refresh()
  assert.ok(clips[0].closed)
  assert.equal(player.nowPlaying?.id,undefined)
  assert.equal(player.loading,false)
  assert.equal(new GameMusic(library,page,storage).enabled,false)
  tracks.push({id:'mine',title:'Mine',artist:'',place:'both'})
  refresh()
  await flush()
  assert.equal(player.nowPlaying?.id,'mine')
  music.enabled = true
  player.refresh()
  assert.equal(new GameMusic(library,page,storage).enabled,true)
  assert.equal(clips.length,2)
  player.mode(undefined)
  const unavailable = new GameMusic(library,page,{
    getItem(){throw Error('blocked')}, setItem(){throw Error('blocked')},
  })
  unavailable.enabled = false
  assert.equal(unavailable.saved,false)
  assert.deepEqual(unavailable.tracks,tracks)
})

test('desktop requests only local assets, skips a missing opener and aborts a pending skip', async t=>{
  const {player,clips} = fixture('sandur:')
  const calls: string[] = []
  let pending: AbortSignal | undefined
  t.mock.method(globalThis,'fetch',async (url:string,init:RequestInit)=>{
    calls.push(url)
    if (calls.length===1) return new Response(null,{status:404})
    if (calls.length===3) {
      pending = init.signal!
      return new Promise<Response>((_,reject)=>pending!.addEventListener('abort',()=>reject(Error('closed'))))
    }
    return new Response('local')
  })
  player.mode('menu')
  await flush()
  assert.deepEqual(calls,['./soundtrack/'+opener.file,'./soundtrack/'+soundtrack[1].file])
  assert.equal(await clips[0].blob.text(),'local')
  player.next()
  player.mode(undefined)
  assert.equal(pending?.aborted,true)
  await flush()
  assert.equal(clips.length,1)
})

test('missing portable songs fall back to score without fetching sibling files', async t=>{
  const {player,page,clips} = fixture()
  t.mock.method(page,'getElementById',()=>null)
  const network = t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected fetch')})
  player.mode('menu')
  await flush()
  assert.equal(network.mock.callCount(),0)
  assert.equal(clips.length,0)
  assert.equal(player.loading,false)
  assert.equal(player.nowPlaying?.id,undefined)
})

test('the shipped and embedded files map one to one to playlist IDs', () => {
  const files = readdirSync('public/soundtrack').filter(file => file.endsWith('.mp3')).sort()
  assert.deepEqual(files, soundtrack.map(t => t.file).sort())
  for (const track of soundtrack) assert.equal(track.id + '.mp3', track.file)
})

test('disabled copies suppress the same song even with different edit names', () => {
  const {music,tracks} = fixture()
  for (const [filename,key] of [
    ['Xzibit - LAX.mp3','lax'],
    ['Snoop Dogg ft The Doors - Riders on the Storm.mp3','riders-on-the-storm'],
    ['Spiderbait - Black Betty.mp3','black-betty'],
    ['Freeland - Mind Killer.mp3','mind-killer'],
  ]) {
    const song = matchSong(filename)
    assert.ok(song)
    assert.ok(music.tracks.some(t => t.id === key))
    tracks.push({...song,id:filename,place:'off'})
    assert.ok(!music.tracks.some(t => t.id === key))
  }
})

// Taken out of the game on 24 December 2026. The name matcher still knows them.
const gone = [
  ['crashing-foreign-cars','Helmet - Crashing Foreign Cars'], ['the-death-resurrection-show','Killing Joke - The Death & Resurrection Show'],
  ['scavenger','Killradio - Scavenger'], ['no-w','Ministry - No W'], ['determined','Mudvayne - Determined'],
  ['in-my-head','Queens of the Stone Age - In My Head'], ['give-it-all','Rise Against - Give It All'],
  ['i-am-weightless','Septembre - I Am Weightless'], ['nobody','Skindred - Nobody'], ['skeptic','Snapcase - Skeptic'],
  ['notice-of-eviction','The Bronx - Notice of Eviction'], ['celebration-song','Unwritten Law - Celebration Song'],
] as const
const stays = ['back-on-a-mission','black-betty','hard-ebm','mind-killer','nothing-but-you','rush-hour','switch-twitch']

test('seven race songs come round in a new order every launch, never the same one twice in a row', async()=>{
  const openers = new Set<string>()
  for (let launch = 0; launch < 60; launch++) {
    const {player,clips} = fixture()
    const heard: string[] = []
    player.mode('menu')
    await flush()
    assert.equal(player.nowPlaying?.id,opener.id)
    // Half of the songs run out, half are cut short by a trip to the menu.
    for (let i = 0; i < 15; i++) {
      if (i % 2) { player.mode('menu'); await flush() }
      else if (i) clips.at(-1)!.ended()
      player.mode('race')
      await flush()
      heard.push(player.nowPlaying!.id)
    }
    player.mode(undefined)
    openers.add(heard[0])
    assert.deepEqual(heard.slice(0,7).sort(),stays)
    for (let i = 1; i < heard.length; i++) assert.notEqual(heard[i],heard[i-1])
  }
  assert.ok(openers.size > 1,'the first race always opened with '+[...openers])
})

test('a saved game that remembers songs that are gone goes on with the ones that stay', async()=>{
  // A profile keeps no song of its own; one that names some still opens whole.
  const saved = readProfile(JSON.stringify({car:'cx30',music:.3,song:'determined',songAt:93.5,
    songsOff:gone.map(([id])=>id),favourites:['give-it-all','nobody']}))
  assert.equal(saved.car,'cx30')
  assert.equal(saved.music,.3)
  // The player's own copies of them, switched off, keep their names and hide nothing that ships.
  const {music,player,tracks,clips,refresh} = fixture()
  for (const [id,name] of gone) {
    const song = matchSong(name+'.mp3')
    assert.equal(song?.place,'race',name)
    tracks.push({...song!,id:'copy-'+id,place:'off'})
    assert.ok(!music.tracks.some(track=>track.id===id),id)
    assert.equal(await (await music.getFile('copy-'+id,new AbortController().signal))?.text(),'copy-'+id)
  }
  assert.deepEqual(music.tracks.filter(t=>t.place==='race').map(t=>t.id).sort(),stays)
  // A favourite copy that is playing and disappears: the race goes on with a shipped song.
  tracks[0] = {...tracks[0],place:'race'}
  refresh()
  player.mode('race')
  await flush()
  assert.equal(player.nowPlaying?.title,'Crashing Foreign Cars')
  tracks.shift()
  refresh()
  await flush()
  assert.ok(clips[0].closed)
  assert.ok(stays.includes(player.nowPlaying!.id))
  assert.equal(clips[1].offset,0)
  player.mode(undefined)
})

test('a page from before the change skips every song the server no longer has', async t=>{
  // An open page may still ask for the old files: a missing one is passed over without silence.
  const old: MusicTrack[] = [...gone.map(([id])=>({id,title:id,artist:'',place:'race' as const})),
    ...soundtrack.filter(s=>s.id==='black-betty')]
  const asked: string[] = []
  const errors = t.mock.method(console,'error',()=>{})
  const player = new MusicPlayer({tracks:old,ready:Promise.resolve(),subscribe:()=>()=>{},
    async getFile(id) { asked.push(id); return soundtrack.some(s=>s.id===id) ? new Blob([id]) : undefined },
  },()=>({async play() {},close:()=>0}),()=>{})
  await flush()
  player.mode('race')
  for (let i = 0; i < 4 && !player.nowPlaying; i++) await flush()
  assert.deepEqual(asked,[...gone.map(([id])=>id),'black-betty'])
  assert.equal(player.nowPlaying?.id,'black-betty')
  assert.equal(errors.mock.callCount(),0)
  player.mode(undefined)
})
