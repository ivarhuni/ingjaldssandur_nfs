import assert from 'node:assert/strict'
import test from 'node:test'
import { groupBlades } from '../src/grass-traffic'

test('nearby blades share a run without replacing any blade at each eighth of the patch', () => {
  for (const cells of [25, 42]) {
    const initial = Array.from({ length: cells * cells }, (_, i) => cells * cells - 1 - i)
    const order = initial.slice()
    groupBlades(order)
    for (let part = 0; part < 8; part++) {
      const a = Math.round(part * order.length / 8), b = Math.round((part + 1) * order.length / 8)
      assert.deepEqual(order.slice(a, b), initial.slice(a, b).reverse())
    }
  }
})
