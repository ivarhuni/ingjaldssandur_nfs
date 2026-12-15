import test from 'node:test'
import assert from 'node:assert/strict'
import { skyTile } from '../src/sky-clouds'

test('summer cloud relief reuses only the red channel and repeats with the course seed', () => {
  const base = skyTile(624, true), high = skyTile(624, true, true)
  const retry = skyTile(624, true, true), coast = skyTile(1929, true, true)
  const relief = high.image.data
  assert.equal(relief.byteLength, base.image.data.byteLength)
  assert.deepEqual(relief, retry.image.data)
  let changed = 0, distinct = 0
  for (let i = 0; i < relief.length; i += 4) {
    if (base.image.data[i] !== relief[i]) changed++
    if (coast.image.data[i] !== relief[i]) distinct++
    for (let c = 1; c <= 3; c++) assert.equal(base.image.data[i + c], relief[i + c])
  }
  assert.ok(changed > 60000 && distinct > 60000)
  for (const tile of [base, high, retry, coast]) tile.dispose()
})

test('sunlit cloud relief stays smooth across the wrapping texture edges', () => {
  for (const seed of [624, 1929]) {
    const high = skyTile(seed, true, true)
    const at = (x: number, y: number) => high.image.data[(y * 256 + x) * 4]
    // Compare the two wrap edges with all the interior rows and columns.
    // Unfiltered white noise, or an overflow while packing, breaks this.
    let seam = 0, interior = 0, largest = 0
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const next = (x + 1) % 256
        const dx = Math.abs(at(x, y) - at(next, y))
        const dy = Math.abs(at(y, x) - at(y, next))
        largest = Math.max(largest, dx, dy)
        if (x === 255) seam += dx + dy
        else interior += dx + dy
      }
    }
    assert.ok(largest < 64)
    assert.ok(interior > 0 && seam < 1.5 * interior / 255)
    high.dispose()
  }
})
