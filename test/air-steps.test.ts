import assert from 'node:assert/strict'
import test from 'node:test'

test('the air walk visits the same depths and mip levels for every Bayer phase', () => {
  for (const steps of [18, 30]) for (const first of [1.3, 10, 20]) for (const ratio of [1.000001, 1.04, 2, 7, 64]) {
    const jump = Math.log2(ratio) / steps, stride = 2 ** jump
    for (const flat of [.00001, .5, 1, 1.7]) {
      const footprint = first * (stride - 1) * flat
      let before = first
      for (let i = 0; i < steps; i++) {
        for (let slot = 0; slot < 16; slot++) {
          const jitter = (slot + .5) / 16
          const old = first * ratio ** ((i + jitter) / steps)
          const sample = before * 2 ** (jump * jitter)
          assert.ok(Math.abs(sample - old) < 1e-9)
        }
        const width = first * (ratio ** ((i + 1) / steps) - ratio ** (i / steps)) * flat
        for (const [floor, scale, shift] of [[.35, 2.9, -.6], [.35, 2.9, -1.6], [.05, 8, -1.2], [.05, 8, .4]]) {
          const old = Math.max(0, Math.log2(Math.max(floor, width) * scale) + shift)
          const level = Math.max(0, Math.log2(Math.max(1e-8, footprint) * scale) + shift + i * jump)
          assert.ok(Math.abs(level - old) < 1e-9)
        }
        before *= stride
      }
    }
  }
})
