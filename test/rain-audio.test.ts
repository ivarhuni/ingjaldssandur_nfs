import test from 'node:test'
import assert from 'node:assert/strict'
import { patter } from '../src/rain-audio'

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
