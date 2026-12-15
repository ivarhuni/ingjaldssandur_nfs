import assert from 'node:assert/strict'
import test from 'node:test'
import { Soundtrack } from '../src/audio'

// Header fixtures exercise real library routing without starting Web Audio.
const songs = ['a','b'].map(id=>new File(['ID3-test-song-'+id],id+'.mp3'))

test('Next song follows the race playlist through pause and returns to the menu playlist on exit', async()=>{
  const audio = new Soundtrack()
  assert.equal(await audio.library.add(songs,'race'),2)
  audio.mode('race')
  audio.mode('pause')
  assert.equal(audio.canSkipSong,true)
  audio.mode('menu')
  assert.equal(audio.canSkipSong,false)
  for (const track of audio.library.tracks) await audio.library.assign(track.id,'menu')
  assert.equal(audio.canSkipSong,true)
  audio.mode('pause')
  assert.equal(audio.canSkipSong,false)
})

test('shared songs can be skipped in either playlist only when music is enabled', async()=>{
  const audio = new Soundtrack()
  assert.equal(await audio.library.add(songs,'both'),2)
  for (const scene of ['menu','pause'] as const) {
    audio.mode(scene)
    audio.settings(1,1,0)
    assert.equal(audio.canSkipSong,true)
    audio.settings(0,1,1)
    assert.equal(audio.canSkipSong,false)
    audio.settings(1,0,1)
    assert.equal(audio.canSkipSong,false)
  }
  audio.settings(1,1,1)
  audio.mode('silent')
  assert.equal(audio.canSkipSong,false)
  audio.mode('pause')
  for (const track of audio.library.tracks) await audio.library.assign(track.id,'off')
  assert.equal(audio.canSkipSong,false)
})
