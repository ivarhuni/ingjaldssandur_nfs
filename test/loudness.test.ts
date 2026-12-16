import assert from 'node:assert/strict'
import test from 'node:test'
import { integratedLoudness } from '../src/loudness'

const sine = (rate:number, seconds:number, amplitude:number, hz = 1000) =>
  Float32Array.from({length:Math.round(rate * seconds)}, (_, i) => amplitude * Math.sin(2 * Math.PI * hz * i / rate))

test('a full-scale-referenced 1 kHz tone reads its BS.1770 loudness at any sample rate', () => {
  // BS.1770's calibration: a 1 kHz sine of peak 1 in both channels reads 0 LUFS, so peak 0.1 reads -20.
  for (const rate of [48000, 44100, 32000]) {
    const tone = sine(rate, 5, .1)
    const lufs = integratedLoudness([tone, tone], rate)
    assert.ok(Math.abs(lufs - -20) < .1, rate + ': ' + lufs)
  }
})

test('silence is gated out and a silent file has no loudness', () => {
  const rate = 32000
  const tone = sine(rate, 4, .1)
  const padded = new Float32Array(rate * 10)
  padded.set(tone, rate * 3)
  const a = integratedLoudness([tone, tone], rate), b = integratedLoudness([padded, padded], rate)
  // Only the blocks straddling the tone's edges add anything.
  assert.ok(Math.abs(a - b) < .5, a + ' vs ' + b)
  assert.equal(integratedLoudness([new Float32Array(rate * 3)], rate), -Infinity)
  assert.equal(integratedLoudness([new Float32Array(100)], rate), -Infinity)
})

test('a quieter copy reads exactly that much quieter', () => {
  const rate = 48000
  const loud = sine(rate, 3, .5, 440), quiet = sine(rate, 3, .05, 440)
  const delta = integratedLoudness([loud, loud], rate) - integratedLoudness([quiet, quiet], rate)
  assert.ok(Math.abs(delta - 20) < .05, String(delta))
})
