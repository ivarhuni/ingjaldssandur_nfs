import test from 'node:test'
import assert from 'node:assert/strict'
import { hood, patter, puddles, RainSound, rainBuffers, tinRoof, wipers, wiperSeconds } from '../src/rain-audio'
import { racingTracks } from '../src/tracks'
import type { Race } from '../src/race'
import { asNode, fakeAudio } from './fake-audio'

const hz = 24000

function texture(glass: boolean) {
  const left = new Float32Array(hz * (glass ? 3.67 : 4.91))
  const right = new Float32Array(left.length)
  patter(left, right, hz, glass)
  return [left, right]
}

test('both rain loops are deterministic and stereo with energy in every 100 ms window', () => {
  for (const glass of [true, false]) {
    const pair = texture(glass)
    assert.deepEqual(pair, texture(glass))
    const [left, right] = pair
    let mid = 0, side = 0
    for (let i = 0; i < left.length; ++i) {
      mid += (left[i] + right[i]) ** 2
      side += (left[i] - right[i]) ** 2
    }
    // Wide enough for headphones, but a mono fold-down must retain the drops.
    assert.ok(side / mid > .05 && side / mid < .3)
    for (const channel of pair) {
      const window = hz / 10
      for (let start = 0; start < channel.length; start += window) {
        let energy = 0
        for (let i = start; i < start + window; ++i) {
          const value = channel[i % channel.length]
          assert.ok(Math.abs(value) < 1)
          energy += value * value
        }
        assert.ok(energy / window > .0002)
      }
    }
  }
})

test('roof impacts are rounder than the windscreen ticks, including across the loop seam', () => {
  function brightness(samples: Float32Array) {
    let energy = 0, high = 0, largest = 0
    for (let i = 0; i < samples.length; i++) {
      const change = samples[i] - samples[(i + 1) % samples.length]
      high += change * change
      energy += samples[i] * samples[i]
      largest = Math.max(largest, Math.abs(change))
    }
    assert.ok(Math.abs(samples[0] - samples[samples.length - 1]) < largest)
    return high / energy
  }
  const roof = texture(false), screen = texture(true)
  for (let i = 0; i < 2; i++) assert.ok(brightness(screen[i]) > 1.5 * brightness(roof[i]))
})

const pair = (seconds: number, fill: (left: Float32Array, right: Float32Array, rate: number) => void) => {
  const left = new Float32Array(Math.round(hz * seconds)), right = new Float32Array(left.length)
  fill(left, right, hz)
  return [left, right] as const
}
const energy = (x: Float32Array) => x.reduce((a, b) => a + b * b, 0)

test('tin, a hood, puddles and wipers are the same on every start, and come round without a click', () => {
  for (const [name, seconds, fill] of [['tin', 5.57, tinRoof], ['hood', 5.23, hood], ['puddles', 6.11, puddles], ['wipers', wiperSeconds, wipers]] as const) {
    const [left, right] = pair(seconds, fill)
    assert.deepEqual([left, right], [...pair(seconds, fill)])
    for (const x of [left, right]) {
      let steepest = 0, peak = 0
      for (let i = 1; i < x.length; i++) { steepest = Math.max(steepest, Math.abs(x[i] - x[i - 1])); peak = Math.max(peak, Math.abs(x[i])) }
      assert.ok(peak > .05 && peak < 1, name + ' peaks at ' + peak)
      assert.ok(Math.abs(x[0] - x[x.length - 1]) <= steepest, name)
    }
    assert.ok(Math.abs(10 * Math.log10(energy(left) / energy(right))) < 1.5, name + ' leans to one side')
  }
})

test('tin rings where a car roof only thuds, and cloth is the dullest', () => {
  // How much of a drop is left 12 ms after it has landed.
  const ring = (x: Float32Array) => {
    let late = 0, early = 0
    for (let i = 1; i < x.length - 600; i++) {
      if (Math.abs(x[i]) < .25) continue
      for (let k = 0; k < 120; k++) early += x[i + k] ** 2
      for (let k = 288; k < 408; k++) late += x[i + k] ** 2
      i += 600
    }
    return late / early
  }
  const roof = texture(false)[0], tin = pair(5.57, tinRoof)[0]
  assert.ok(ring(tin) > 1.3 * ring(roof), ring(tin) + ' against ' + ring(roof))
  const brightness = (x: Float32Array) => { let high = 0; for (let i = 1; i < x.length; i++) high += (x[i] - x[i - 1]) ** 2; return high / energy(x) }
  assert.ok(brightness(pair(5.23, hood)[0]) < brightness(tin))
})

test('when the shower has gone over, the roof is quiet and the wipers rest, in the race and on the results', t => {
  const {ctx, audio, node} = fakeAudio(t), out = node(), before = ctx.nodes.length
  const rain = new RainSound(audio as unknown as AudioContext, asNode(out) as GainNode, rainBuffers(audio).roof, rainBuffers(audio)), layers = ctx.nodes.slice(before)
  const race = {player:{distance:100, speed:40, car:{id:'cx30'}}, track:racingTracks[0]} as unknown as Race
  const loud = () => layers.slice(1).reduce((sum, n) => sum + (n.buffer ? 0 : n.gain.value === 1 ? 0 : n.gain.value), 0)
  rain.mode('race')
  rain.update(race)
  const pouring = loud()
  assert.ok(pouring > .5)
  rain.pour = .4
  ctx.currentTime = 1; rain.update(race)
  assert.ok(loud() < pouring * .55)
  rain.pour = 0
  ctx.currentTime = 2; rain.update(race)
  assert.ok(loud() < 1e-6, 'still ' + loud())
  rain.pour = 1
  ctx.currentTime = 3; rain.update(race)
  assert.ok(Math.abs(loud() - pouring) < .4 * pouring, 'and it comes back')
  rain.mode('finish')
  assert.ok(loud() > .1)
  rain.pour = 0
  assert.ok(loud() < 1e-6, 'nobody drives on the results, and it still stops')
})
