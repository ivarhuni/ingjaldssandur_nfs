import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ghostCeiling, ghostPitch, ghosts, ghostSeconds } from '../src/ghost-voice'
import type { SceneCueName } from '../src/scene-cues'
import { faderLoss, renderScene } from '../src/scene-foley'
import { Filter, midi, momentary, stripRate } from '../src/strip'

const names = Object.keys(ghosts) as (keyof typeof ghosts)[]
const sound = new Map(names.map(name => [name, renderScene(name as SceneCueName)]))
// Hz heard around t: crossings of the tone, with its harmonics filtered away.
function heard(x:Float32Array, t:number, span = .3) {
  const f = new Filter(400, 1.2), from = Math.round((t - span / 2 - .05) * stripRate), to = Math.round((t + span / 2) * stripRate)
  let last = 0, first = -1, end = 0, turns = 0
  for (let i = Math.max(0, from); i < to; i++) {
    const y = f.tick(x[i]).band
    if (i > from + .05 * stripRate && last < 0 && y >= 0) { const at = i - y / (y - last); if (first < 0) first = at; else { turns++; end = at } }
    last = y
  }
  return turns * stripRate / (end - first)
}
const cents = (a:number, b:number) => 1200 * Math.log2(a / b)

test('the ghost sings D, A and a slow slide that ends a hair wrong', () => {
  const {left} = sound.get('ghost')!
  assert.ok(Math.abs(cents(heard(left, .45), midi(62))) < 25, 'D: ' + heard(left, .45))
  assert.ok(Math.abs(cents(heard(left, 1.3), midi(69))) < 25, 'A: ' + heard(left, 1.3))
  assert.ok(Math.abs(cents(heard(left, 3.2), midi(68))) < 25, 'A flat: ' + heard(left, 3.2))
  assert.equal(ghostPitch(ghostSeconds), midi(68))
  // Down and never up until it is found out.
  let last = Infinity
  for (let t = 1.8; t < ghostSeconds; t += .05) { assert.ok(ghostPitch(t) <= last); last = ghostPitch(t) }
})
test('at the finish line the same three notes come home to A', () => {
  const {left} = sound.get('ghost-home')!
  for (let t = 0; t < 1.8; t += .1) assert.equal(ghostPitch(t, true), ghostPitch(t))
  assert.equal(Math.round(ghostPitch(ghostSeconds, true)), 440)
  assert.ok(Math.abs(cents(heard(left, 3.3), midi(69))) < 25, 'A: ' + heard(left, 3.3))
})
test('no ghost sound frightens: never above -20 LUFS, never sudden, nothing low, never nearer than the valley', () => {
  for (const [name, {left, right}] of sound) {
    const loudest = momentary([left, right]) - faderLoss
    assert.ok(loudest <= ghostCeiling, name + ' reaches ' + loudest)
    // Seconds from a tenth of its loudest to nine tenths.
    const step = stripRate / 100, rise:number[] = []
    for (let i = 0; i + step < left.length; i += step) rise.push(Math.max(...left.subarray(i, i + step).map(Math.abs)))
    const top = Math.max(...rise), from = rise.findIndex(v => v > .1 * top), to = rise.findIndex(v => v > .9 * top)
    assert.ok((to - from) / 100 >= .18, name + ' comes in ' + (to - from) / 100 + ' s')
    // Four filters in a row: steep enough to leave the D above it out.
    const low = [1, 2, 3, 4].map(() => new Filter(150, .7))
    let under = 0, all = 0
    for (const v of left) { const y = low.reduce((x, f) => f.tick(x).low, v); under += y * y; all += v * v }
    assert.ok(10 * Math.log10(under / all) < -30, name + ' rumbles at ' + 10 * Math.log10(under / all) + ' dB')
    assert.equal(ghosts[name].room, 'valley')
  }
})
