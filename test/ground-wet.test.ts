import assert from 'node:assert/strict'
import test from 'node:test'
import { roadLook } from '../src/ground/road-glsl'

test('the sky in a pool is paid for by the ground beneath it and is never a lamp of its own', () => {
  assert.doesNotMatch(roadLook.mirror, /totalEmissiveRadiance/)
  for (const part of ['directDiffuse', 'indirectDiffuse']) assert.match(roadLook.light, new RegExp('reflectedLight\\.' + part + ' \\*= 1\\. - skyShare;'))
  assert.match(roadLook.light, /indirectSpecular \* \(1\. - mirrored\) \+ skyReturn/)
})

test('ice in the wheel tracks gives a quarter of the lamps less back, bare gravel all of it', () => {
  assert.match(roadLook.light, /lampDiffuse \* capped \* \(1\. - \.24 \* ice \* snowCover\)/)
  assert.match(roadLook.surface, /ice = 0\.;/)
})

test('a stone in the lamps has a lit side and a dark one, and no lamp turns its shade into a glow', () => {
  assert.match(roadLook.light, /dot\(bentUp\.xz, from\)/)
  const lit = roadLook.light.match(/float lit = ([\d.]+) \* clamp\(([\d.]+) \+ ([\d.]+) \* dot\(bentUp\.xz, from\), ([\d.]+), ([\d.]+)\)/)!.slice(1).map(Number)
  assert.ok(lit[0] * lit[4] <= 1.25, 'the bright side is no brighter than the caps were')
  assert.ok(lit[0] * lit[1] < .9, 'and flat stone a third darker')
})
