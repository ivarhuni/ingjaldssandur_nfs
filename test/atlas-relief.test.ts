import assert from 'node:assert/strict'
import test from 'node:test'
import { atlasRelief } from '../src/atlas'

test('relief preparation can be stopped or finished early without losing pixels or cached work', t => {
  let elapsed = 0
  t.mock.method(performance, 'now', () => elapsed++)
  let allocations = 0
  const written: Uint8ClampedArray[] = []
  const context = {
    createImageData(w: number, h: number) {
      allocations++
      return { data: new Uint8ClampedArray(w * h * 4) }
    },
    putImageData(image: ImageData) { written.push(image.data) },
  }
  Object.assign(globalThis, { document: { createElement: () => ({ getContext: () => context }) } })
  t.after(() => { Reflect.deleteProperty(globalThis, 'document') })

  // Include land, water and an incomplete final batch of rows.
  const crop = () => atlasRelief(-23.69, 66.066, 83, 79, 50)
  const sliced = crop()
  assert.equal(sliced.prepare(0), false)
  assert.equal(allocations, 0)
  assert.equal(sliced.prepare(1), false)
  sliced.cancel()
  assert.equal(written.length, 0)
  let calls = 0
  while (!sliced.prepare(1)) assert.ok(++calls < 100)
  assert.ok(calls > 10)
  const ready = sliced.read()
  sliced.cancel()
  assert.equal(sliced.prepare(0), true)
  assert.equal(sliced.read(), ready)
  assert.equal(allocations, 2)

  const early = crop()
  assert.equal(early.prepare(1), false)
  early.read()
  assert.equal(allocations, 3)
  crop().read()
  assert.equal(written.length, 3)
  assert.deepEqual(written[0], written[1])
  assert.deepEqual(written[0], written[2])
})
