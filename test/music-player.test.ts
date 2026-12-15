import test from 'node:test'
import assert from 'node:assert/strict'
import { Soundtrack } from '../src/audio'
import { matchSong } from '../src/music-catalog'
import { MusicPlayer } from '../src/music-player'
import type { MusicPlace, MusicTrack } from '../src/music-library'

const flush = () => new Promise<void>(done => setImmediate(done))
const song = (id:string, place:MusicPlace='both'):MusicTrack => ({id, title:id, artist:'', place})
const riders = {id:'remix', ...matchSong('Riders On The Storm - Fredwreck Remix - Snoop Dogg, The Doors.mp3')!}
const file = (id:string) => new Blob(['local'], {type:'audio/'+id})
function pending<T>() {
  let resolve!: (value:T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return {promise,resolve}
}

function fixture(tracks:MusicTrack[], settings:{
  ready?: Promise<void>
  read?: (id:string) => Promise<Blob|undefined>
  play?: (id:string) => Promise<void>
}={}) {
  const clips: { id:string, offset:number, closed:boolean, ended:()=>void, error:()=>void }[] = []
  const reads:string[] = []
  let refresh!: () => void
  const library = {
    ready:settings.ready ?? Promise.resolve(),
    tracks,
    subscribe(listener:()=>void) { refresh = listener; return () => {} },
    async getFile(id:string) {
      reads.push(id)
      return settings.read ? settings.read(id) : file(id)
    }
  }
  const player = new MusicPlayer(library,(blob,offset,ended,error) => {
    const id=blob.type.split('/')[1]
    const clip={id,offset,closed:false,ended,error}
    clips.push(clip)
    return {
      play:()=>settings.play?.(id) ?? Promise.resolve(),
      close:()=>{ clip.closed=true; return 37.5 }
    }
  },()=>{})
  return {player,library,clips,reads,refresh, title:()=>player.nowPlaying?.title}
}

test('a headless soundtrack needs neither media playback nor storage to change modes', async()=>{
  const audio = new Soundtrack()
  await audio.library.ready
  audio.settings(.8,.6,.4)
  audio.unlock()
  let seen = 0
  const unsubscribe = audio.onSongChange(()=>seen++)
  for (const scene of ['menu','race','pause','photo','silent','finish','tour'] as const) {
    audio.mode(scene)
    audio.refreshMusic()
    audio.nextSong()
    assert.equal(audio.nowPlaying,undefined)
  }
  unsubscribe()
  assert.equal(seen,0)
})

test('local music waits for metadata, filters scenes and keeps a shared song through transitions',async()=>{
  const ready = pending<void>()
  const {player,clips,reads,title}=fixture([song('off','off'),song('a','menu'),song('b','race'),song('c')],{ready:ready.promise})
  player.mode('menu')
  assert.deepEqual(reads,[])
  ready.resolve()
  await flush()
  assert.equal(title(),'a')
  player.mode('race')
  assert.ok(clips[0].closed)
  await flush()
  assert.equal(title(),'b')
  clips[1].ended()
  await flush()
  assert.equal(title(),'c')
  player.mode('menu')
  player.refresh()
  assert.equal(title(),'c')
  assert.equal(clips.length,3)
  player.next()
  await flush()
  assert.deepEqual(reads,['a','b','c','a'])
  assert.equal(clips.filter(c=>!c.closed).length,1)
  player.mode(undefined)
  assert.ok(clips.every(c=>c.closed))
})

test('races advance independently while the garage resumes its last song, including skips', async()=>{
  const {player,clips}=fixture([song('a','menu'),song('b','menu'),song('c','race'),song('d','race')])
  for (const mode of ['menu','race','menu','next','race','menu','next','race'] as const) {
    if (mode==='next') player.next()
    else player.mode(mode)
    await flush()
  }
  assert.deepEqual(clips.map(c=>[c.id,c.offset]),[
    ['a',0],['c',0],['a',37.5],['b',0],['d',0],['b',37.5],['a',0],['c',0],
  ])
  player.mode(undefined)
})

test('the imported Fredwreck remix opens once, then resumes past its intro after each race', async()=>{
  const {player,clips}=fixture([song('a','menu'),song('b','race'),riders])
  player.mode('menu')
  await flush()
  player.mode('race')
  await flush()
  player.mode(undefined)
  player.mode('menu')
  await flush()
  player.mode(undefined)
  player.mode('race')
  await flush()
  player.mode('menu')
  // A quick retry interrupts the file lookup before the stream opens.
  player.mode('race')
  await flush()
  player.mode('menu')
  await flush()
  assert.deepEqual(clips.map(c=>[c.id,c.offset]),[
    ['remix',0],['b',0],['remix',37.5],['b',0],['b',0],['remix',37.5],
  ])
  player.mode(undefined)
})

test('skipping the opener to a shared song keeps it playing through driving and menu transitions', async()=>{
  const tracks = [song('a','menu'), song('b','race'), riders, song('shared')]
  const {player,clips,reads,refresh,title} = fixture(tracks)
  player.mode('menu')
  await flush()
  assert.equal(title(),'Riders on the Storm (Fredwreck Remix)')
  player.next()
  await flush()
  refresh()
  player.mode('menu')
  assert.equal(title(),'shared')
  player.mode(undefined)
  player.mode('menu')
  await flush()
  assert.equal(title(),'shared')
  assert.equal(clips.at(-1)?.offset,37.5)
  player.mode('race')
  player.mode('menu')
  await flush()
  assert.equal(title(),'shared')
  assert.equal(clips.length,3)
  clips.at(-1)!.ended()
  await flush()
  assert.deepEqual(reads,['remix','shared','shared','a'])
  player.mode(undefined)
})

test('a new local library prefers the remix over a short title and falls back if decoding fails', async()=>{
  const short = {id:'short', ...matchSong('Snoop Dogg - Riders on the Storm.mp3')!}
  const {player,library,clips,reads,refresh,title} = fixture([])
  player.mode('menu')
  await flush()
  library.tracks=[song('a','menu'),short,riders]
  refresh()
  await flush()
  assert.equal(title(),riders.title)
  clips[0].error()
  await flush()
  assert.equal(title(),'a')
  assert.deepEqual(reads,['remix','a'])
  library.tracks.pop()
  refresh()
  player.mode('race')
  player.mode('menu')
  await flush()
  assert.equal(title(),'a')
  library.tracks=[]
  refresh()
  library.tracks=[song('a','menu'),short]
  refresh()
  await flush()
  assert.equal(title(),short.title)
  player.mode(undefined)
})

test('the menu opener respects Off, Race and Both assignments and never changes the library order', async()=>{
  for (const place of ['off','race','both'] as const) {
    const tracks = [song('a','menu'),{...riders,place}]
    const {player,reads,title} = fixture(tracks)
    player.mode('menu')
    await flush()
    assert.equal(title(),place==='both'?riders.title:'a')
    player.mode('race')
    await flush()
    assert.equal(title(),place==='off'?undefined:riders.title)
    player.mode('menu')
    await flush()
    assert.equal(title(),place==='both'?riders.title:'a')
    if (place==='both') assert.deepEqual(reads,['remix'])
    assert.deepEqual(tracks,[song('a','menu'),{...riders,place}])
    player.mode(undefined)
  }
})

test('silencing closes the file and preserves the playhead, while reassigning or deleting replaces it',async()=>{
  const {player,library,clips,refresh,title}=fixture([song('a'),song('b','menu')])
  player.mode('menu')
  await flush()
  player.mode(undefined)
  assert.equal(title(),undefined)
  assert.ok(clips[0].closed)
  player.mode('menu')
  await flush()
  assert.equal(clips[1].offset,37.5)
  library.tracks[0]=song('a','race')
  refresh()
  await flush()
  assert.equal(title(),'b')
  assert.equal(clips[2].offset,0)
  library.tracks=[]
  refresh()
  assert.equal(title(),undefined)
  assert.equal(player.loading,false)
  assert.ok(clips.every(c=>c.closed))
})

test('skipping stale reads and pending play promises cannot restart the previous song',async()=>{
  const first=pending<Blob>()
  const second=pending<void>()
  const {player,clips,title}=fixture([song('a'),song('b'),song('c')],{
    read:async id=>id==='a'?first.promise:file(id),
    play:async id=>id==='b'?second.promise:undefined
  })
  player.mode('menu')
  await flush()
  assert.ok(player.loading)
  player.next()
  await flush()
  assert.equal(clips[0].id,'b')
  player.next()
  await flush()
  assert.equal(title(),'c')
  first.resolve(file('a'))
  second.resolve()
  clips[0].error()
  clips[0].ended()
  await flush()
  assert.equal(title(),'c')
  assert.deepEqual(clips.map(c=>[c.id,c.closed]),[['b',true],['c',false]])
  player.mode(undefined)
})

test('a rejected storage read, missing file, empty file, bad codec and late error exhaust the list once',async()=>{
  const {player,clips,reads,title}=fixture(['read','missing','empty','bad','late'].map(id=>song(id)),{
    read:async id=>{
      if(id==='read') throw Error('offline')
      if(id==='missing') return
      return id==='empty'?new Blob():file(id)
    },
    play:async id=>{ if(id==='bad') throw Error('unsupported') }
  })
  player.mode('race')
  await flush()
  assert.equal(title(),'late')
  clips[1].error()
  await flush()
  assert.deepEqual(reads,['read','missing','empty','bad','late'])
  assert.equal(title(),undefined)
  assert.equal(player.loading,false)
  assert.ok(clips.every(c=>c.closed))
})

test('browser autoplay denial leaves the score available until another user gesture',async()=>{
  let attempts=0
  const {player,title,clips}=fixture([song('a')],{
    play:async()=>{ if(!attempts++) throw new DOMException('gesture required','NotAllowedError') }
  })
  player.mode('menu')
  await flush()
  assert.equal(player.loading,false)
  assert.equal(title(),undefined)
  player.unlock()
  await flush()
  assert.equal(title(),'a')
  assert.equal(clips.length,1)
  player.mode(undefined)
})
