import assert from 'node:assert/strict'
import test from 'node:test'
import { brown, flatHalf, neckFrom, patterns, round, total, yokeFrom, yokeRows, type Yoke } from '../src/wool-knit'

test('each yoke is a whole pattern in two colours that closes round the sweater', () => {
  assert.equal(round % 12, 0)
  for (const p of patterns) { assert.equal(p.length, yokeRows); for (const row of p) assert.match(row, /^[.#]{12}$/) }
  assert.equal(new Set(patterns.map(p => p.join())).size, 3)
  for (const y of [0, 1, 2] as Yoke[]) {
    for (let r = 0; r < yokeFrom; r++) for (let c = 0; c < round; c++) assert.equal(brown(y, r, c), false, 'the brown comes in at the yoke')
    let n = 0
    for (let r = yokeFrom; r < neckFrom; r++) for (let c = 0; c < round; c++) { if (brown(y, r, c)) n++; assert.equal(brown(y, r, c), brown(y, r, c + round)) }
    const share = n / round / yokeRows
    assert.ok(share > .2 && share < .7, 'share ' + share)
  }
})
test('the sweater narrows to a neck and never widens again', () => {
  for (let r = yokeFrom; r < total; r++) assert.ok(flatHalf(r + 1) <= flatHalf(r) + 1e-9)
  assert.ok(flatHalf(total) > .06)
})
