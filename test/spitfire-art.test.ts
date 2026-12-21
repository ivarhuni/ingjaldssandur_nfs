import test from 'node:test'
import assert from 'node:assert/strict'
import { atlasPicture } from '../src/story-atlas'
import { cupPostcard } from '../src/cup-postcards'
import { racingTracks } from '../src/tracks'
import { spitfireSpec as S } from '../src/spitfire-spec'

// The plane's pictures follow the aeroplane: camouflage, D-Day stripes and
// roundels, not the yellow Lóa.
const P = S.palette
const spitfire = (svg: string, what: string) => {
  for (const colour of [P.roundel_blue, P.roundel_red, P.id_yellow, P.stripe_black]) assert.ok(svg.includes(colour), what + ' lacks ' + colour)
  assert.ok(/#4a6040|#44553a/.test(svg), what + ' lacks the camouflage green')
  assert.doesNotMatch(svg, /#ffc41a|#ffdc4e|#ffce27|#ffd736/, what + ' still shows the yellow Lóa')
  assert.doesNotMatch(svg, /undefined|NaN/)
}

test('the map pin and flight badge show the Spitfire', () => {
  spitfire(atlasPicture('plane'), 'map pin')
})

test('the airport postcard shows the Spitfire on climb-out', () => {
  const airport = racingTracks.find(t => t.id === 'airport')!
  spitfire(cupPostcard(airport), 'postcard')
})
