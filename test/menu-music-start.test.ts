import assert from 'node:assert/strict'
import test from 'node:test'
import { GameMusic } from '../src/game-music'
import { matchSong } from '../src/music-catalog'
import type { MusicTrack } from '../src/music-library'
import { activationEvents, startMenuMusic, startsAtLaunch } from '../src/menu-music-start'
import { Soundtrack } from '../src/audio'
import { MusicPlayer } from '../src/music-player'

const flush = () => new Promise<void>(resolve => setImmediate(resolve))
const launch = {protocol:'sandur:', muted:false, master:.7, music:.4, screen:'home', menuSong:true}

test('the packaged game starts the menu song at launch unless a setting keeps it quiet', () => {
  assert.equal(startsAtLaunch(launch), true)
  for (const quiet of [
    {protocol:'file:'}, {protocol:'https:'}, {protocol:'http:'},
    {muted:true}, {master:0}, {music:0}, {menuSong:false}, {screen:'settings'}, {screen:'race'},
  ]) assert.equal(startsAtLaunch({...launch, ...quiet}), false, JSON.stringify(quiet))
})

// The Soundtrack reads the shipped playlist only on a page.
function packagedSoundtrack() {
  const page = globalThis as {document?: unknown}
  page.document = {location:{protocol:'sandur:'}, getElementById:() => null}
  try { return new Soundtrack() } finally { delete page.document }
}

test('a window hidden before the library is ready still starts the menu song when shown', async t => {
  const audio = packagedSoundtrack()
  await audio.library.ready
  audio.settings(.7,.4,.85)
  const unlock = t.mock.method(audio, 'unlock')
  const mode = t.mock.method(audio, 'mode')
  // The visibilitychange listener silences the scene before the library is ready.
  audio.mode('silent')
  assert.equal(audio.canSkipSong, false)
  assert.equal(audio.hasMenuSong, true)
  const launch = {protocol:'sandur:', muted:false, master:.7, music:.4, screen:'home', hidden:true}
  assert.equal(startMenuMusic(audio, launch), true)
  assert.equal(unlock.mock.callCount(), 1)
  assert.deepEqual(mode.mock.calls.map(call => call.arguments), [['silent'],['silent']])
  // A visible launch unlocks without touching the scene.
  mode.mock.resetCalls()
  assert.equal(startMenuMusic(audio, {...launch, hidden:false}), true)
  assert.equal(mode.mock.callCount(), 0)
  // Settings still keep it quiet.
  assert.equal(startMenuMusic(audio, {...launch, muted:true}), false)
  assert.equal(startMenuMusic(audio, {...launch, protocol:'file:'}), false)
  assert.equal(unlock.mock.callCount(), 2)
})

test('with the built-in songs switched off and no menu import, launch stays quiet', async t => {
  const audio = packagedSoundtrack()
  await audio.library.ready
  if (audio.gamePlaylist) audio.toggleGamePlaylist()
  const unlock = t.mock.method(audio, 'unlock')
  assert.equal(audio.hasMenuSong, false)
  assert.equal(startMenuMusic(audio, {protocol:'sandur:', muted:false, master:.7, music:.4, screen:'home', hidden:false}), false)
  assert.equal(unlock.mock.callCount(), 0)
})

function desktop(tracks: MusicTrack[] = [], playlist = 'on') {
  const values = new Map([['sandur.game-playlist', playlist]])
  const library = {tracks, ready:Promise.resolve(), subscribe:() => () => {}, getFile:async(id:string) => new Blob([id])}
  const music = new GameMusic(library, {location:{protocol:'sandur:'}, getElementById:() => null},
    {getItem:key => values.get(key) ?? null, setItem:(key, value) => { values.set(key, value) }})
  const clips: {id:string, offset:number, closed:boolean}[] = []
  const player = new MusicPlayer(music, (blob, offset) => {
    const clip = {id:'', offset, closed:false}
    void blob.text().then(id => { clip.id = id })
    clips.push(clip)
    return {play:async() => {}, close:() => { clip.closed = true; return 21 }}
  }, () => {})
  return {player, clips}
}

test('launch opens Riders on the Storm once and a later key press does not restart it', async t => {
  const fetches: string[] = []
  t.mock.method(globalThis, 'fetch', async(url:string) => { fetches.push(url); return new Response(url) })
  const {player, clips} = desktop()
  player.mode('menu')
  await flush()
  assert.equal(player.nowPlaying?.id, 'riders-on-the-storm')
  assert.deepEqual(fetches, ['./soundtrack/riders-on-the-storm.mp3'])
  player.unlock()
  player.mode('menu')
  await flush()
  assert.equal(clips.length, 1)
  // A race and a return to the menu continue the song instead of restarting it.
  player.mode('race')
  await flush()
  player.mode('menu')
  await flush()
  assert.equal(player.nowPlaying?.id, 'riders-on-the-storm')
  assert.equal(clips.at(-1)?.offset, 21)
  player.mode(undefined)
})

test('a window that opens hidden stays silent and starts the opener when shown', async t => {
  t.mock.method(globalThis, 'fetch', async(url:string) => new Response(url))
  const {player, clips} = desktop()
  player.mode(undefined)
  await flush()
  assert.equal(clips.length, 0)
  player.mode('menu')
  await flush()
  assert.equal(player.nowPlaying?.id, 'riders-on-the-storm')
  assert.equal(clips[0].offset, 0)
  player.mode(undefined)
})

test('with Riders on the Storm turned off, launch starts the first enabled menu song', async t => {
  t.mock.method(globalThis, 'fetch', async(url:string) => new Response(url))
  const riders = {id:'a'.repeat(64), ...matchSong('Riders On The Storm - Fredwreck Remix - Snoop Dogg, The Doors.mp3')!, place:'off' as const}
  const {player} = desktop([riders])
  player.mode('menu')
  await flush()
  assert.equal(player.nowPlaying?.id, 'i-do')
  player.mode(undefined)
})
