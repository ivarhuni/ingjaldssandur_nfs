import assert from 'node:assert/strict'
import { test } from 'node:test'

// Only the long courses have a roof over the road, so race those here.
process.env.SANDUR_COURSES = '5'
const {desk, near, race, run} = await import('./music-desk')
const {coursePieces} = await import('../src/set-piece-director')
const {racingTracks} = await import('../src/tracks')

test('a tunnel takes 3 dB and rings, and the road outside does not', () => {
  const track = racingTracks.find(t => t.id === 'hraun')!, tunnel = coursePieces(track).find(p => p.costume === 'troll-tunnel')!
  const d = desk(), r = race('hraun', {track})
  r.player.distance = tunnel.start + 40
  r.player.speed = 10
  d.director.mode('race')
  run(d, r, .4)
  near(d.read().level, -3, .01, 'level'); near(d.read().ring, .14, .001, 'ring')
  r.player.distance = tunnel.start + tunnel.span + 40
  run(d, r, .4)
  assert.equal(d.read().ring, 0)
  near(d.read().level, 0, 1e-6, 'level')
})
