import assert from 'node:assert/strict'
import test from 'node:test'
import { MusicPlayer } from '../src/music-player'
import type { MusicTrack } from '../src/music-library'
import { songReferenceLufs, songTrimDb, unmeasuredLufs } from '../src/music-loudness'
import { soundtrack } from '../src/soundtrack-list'

test('every shipped song carries its measured loudness and plays at the reference', () => {
  assert.equal(soundtrack.length, 24)
  const levels = soundtrack.map(song => {
    assert.ok(Number.isFinite(song.lufs) && song.lufs < -3 && song.lufs > -24, song.id)
    return song.lufs + songTrimDb(song)
  })
  for (const level of levels) assert.ok(Math.abs(level - songReferenceLufs) < 1e-9)
})

test('an unmeasured or damaged value falls back to a loud master and trims stay bounded', () => {
  const fallback = songReferenceLufs - unmeasuredLufs
  assert.equal(songTrimDb(), fallback)
  assert.equal(songTrimDb({}), fallback)
  assert.equal(songTrimDb({lufs:NaN}), fallback)
  assert.ok(fallback <= 0, 'an unknown song is never boosted')
  assert.equal(songTrimDb({lufs:-60}), 6)
  assert.equal(songTrimDb({lufs:2}), -12)
})

test('the player opens each stream with the track it belongs to', async () => {
  const opened:(MusicTrack|undefined)[] = []
  const tracks:MusicTrack[] = [{id:'a', title:'A', artist:'', place:'race', lufs:-7}]
  const player = new MusicPlayer({
    ready:Promise.resolve(), tracks, subscribe:() => () => {},
    getFile:async () => new Blob(['x']),
  }, (_file,_offset,_ended,_failed,track) => {
    opened.push(track)
    return {play:() => Promise.resolve(), close:() => 0}
  }, () => {})
  await new Promise(done => setImmediate(done))
  player.mode('race')
  for (let i = 0; i < 3; i++) await new Promise(done => setImmediate(done))
  assert.deepEqual(opened, [tracks[0]])
  assert.equal(player.nowPlaying, tracks[0])
})
