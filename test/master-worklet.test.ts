import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PeakLimiter } from '../src/master-worklet.js'
import { truePeak } from '../scripts/sound-lab/metrics'

for (const rate of [44100, 48000, 96000]) {
  test('the limiter delays both sides equally and leaves quiet sound alone at ' + rate, () => {
    const limiter = new PeakLimiter(rate), n = 1024, a = new Float32Array(n), b = new Float32Array(n)
    const l = new Float32Array(n), r = new Float32Array(n)
    a[78] = .188
    b[81] = -.241
    limiter.process(a, b, l, r)
    assert.equal(limiter.delay, Math.round(.0015 * rate))
    assert.deepEqual(l.subarray(limiter.delay), a.subarray(0, -limiter.delay))
    assert.deepEqual(r.subarray(limiter.delay), b.subarray(0, -limiter.delay))
    assert.equal(limiter.reduced, 0)
  })

  test('the limiter catches intersample peaks across blocks and recovers at ' + rate, () => {
    const limiter = new PeakLimiter(rate), n = 128 * Math.ceil(rate * 2 / 128)
    const a = new Float32Array(n), b = new Float32Array(n), l = new Float32Array(n), r = new Float32Array(n)
    for (let i = 127; i < rate / 10; i++) {
      a[i] = Math.sign(Math.sin(Math.PI * (i + .5) / 2)) * .84
      b[i] = a[i] * .25
    }
    a[1024] = 5
    b[1024] = 1.25
    for (let i = 0; i < n; i += 128)
      limiter.process(a.subarray(i,i+128), b.subarray(i,i+128), l.subarray(i,i+128), r.subarray(i,i+128))
    assert.ok(truePeak([l,r]) <= -1)
    assert.ok(truePeak([l,r]) > -1.7)
    assert.ok(limiter.reduced > 0)
    assert.ok(limiter.gain > .99)
    for (let i = 0; i < n; ++i) assert.equal(l[i] * .25, r[i])
  })
}

test('a fractional peak straddling the block boundary survives a long quiet passage', () => {
  const a = new Float32Array(128 * 16), b = new Float32Array(a.length)
  const l = new Float32Array(a.length), r = new Float32Array(a.length)
  const offset = 128 * 10
  // Two adjacent sub-ceiling samples with a higher reconstructed midpoint.
  b[offset - 1] = b[offset] = .81
  assert.ok(truePeak([a,b]) > -1)
  const limiter = new PeakLimiter(48000)
  for (let i=0; i<a.length; i+=128)
    limiter.process(a.subarray(i,i+128), b.subarray(i,i+128), l.subarray(i,i+128), r.subarray(i,i+128))
  assert.ok(truePeak([l,r]) <= -1)
  assert.ok(r[offset + limiter.delay] > .62)
  assert.ok(l.every(sample => sample === 0))
})
