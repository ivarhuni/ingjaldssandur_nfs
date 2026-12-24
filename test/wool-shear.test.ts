import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Pack } from '../src/creatures/pack'
import { bodyOf, Clip, cols, flankSeconds, nodes, readWool, rows, sheetAt, sheetFrame, skinOf, wholeShares } from '../src/wool-shear'

const file = readFileSync(new URL('../public/animals/sheep.beast', import.meta.url))
const pack = new Pack('sheep', file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer)
const keep = new Set(['head', 'jaw', 'earL', 'earR', 'tail', 'tail1', 'tail2'].map(n => pack.bone(n)).filter(i => i >= 0))

const names = pack.bones.map(b => b.name), skin = readWool(bodyOf(pack, 1), keep, names).grid()
const spine = [pack.bone('neck'), pack.bone('nape'), pack.bone('head')] as const
test('every lock of the fleece finds its place on the sheet, and lies there as it lay on the sheep', () => {
  for (const level of [0, 1]) {
    const body = bodyOf(pack, level), t0 = performance.now(), { locks, seat, below } = readWool(body, keep, names), grid = skin, { cell, off } = seat(grid)
    if (process.env.WOOL_SHOW) console.log('ms', performance.now() - t0)
    assert.ok(locks > 60, 'locks ' + locks)
    let worst = 0, on = 0, wool = 0
    for (let i = 0; i < cell.length / 3; i++) {
      if (body.joint[4 * i + 3] !== 1) { assert.equal(cell[3 * i + 2], -1); continue }
      // The shell round the whole body below the locks stays, and is not drawn.
      if (below(i)) { assert.equal(cell[3 * i + 2], -1); continue }
      wool++
      if (cell[3 * i + 2] < 0) continue
      on++
      const from = cell[3 * i + 2] * 3 * nodes, p = sheetAt(grid.at, from, cell[3 * i], cell[3 * i + 1], [0, 0, 0]), f = sheetFrame(grid.at, from, cell[3 * i], cell[3 * i + 1])
      for (let k = 0; k < 3; k++) worst = Math.max(worst, Math.abs(p[k] + f[0][k] * off[3 * i] + f[1][k] * off[3 * i + 1] + f[2][k] * off[3 * i + 2] - body.position[3 * i + k]))
    }
    assert.ok(worst < .002, 'a lock moves ' + worst)
    assert.ok(on / wool > .88, 'only ' + on / wool + ' of the wool comes off')
    if (process.env.WOOL_SHOW) {
      console.log('level', level, 'locks', locks, 'wool', wool, 'on', on)
      for (let r = 0; r < rows; r += 3) console.log(r, Array.from({ length: 9 }, (_, k) => { const o = 3 * (r * cols + 3 * k); return [0, 1, 2].map(j => grid.at[o + j].toFixed(2)).join(',') }).join('  '), Array.from(grid.joint.slice(3 * (r * cols + 12), 3 * (r * cols + 12) + 3)).map(j => pack.bones[j].name).join('/'))
      let deep = 0, m = 0
      for (let i = 0; i < off.length / 3; i++) if (cell[3 * i + 2] >= 0) { deep += Math.abs(off[3 * i + 2]); m++ }
      console.log('mean height over the skin', deep / m)
    }
  }
})

test('the skin below is one closed body that faces outwards, and no leg carries the other side', () => {
  const { position, index, joint } = skinOf(skin, spine), edges = new Map<string, number>()
  let volume = 0
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = index.slice(t, t + 3), p = (i: number) => [position[3 * i], position[3 * i + 1], position[3 * i + 2]], [A, B, C] = [p(a), p(b), p(c)]
    volume += (A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6
    for (const [i, j] of [[a, b], [b, c], [c, a]]) edges.set(Math.min(i, j) + ':' + Math.max(i, j), (edges.get(Math.min(i, j) + ':' + Math.max(i, j)) ?? 0) + 1)
  }
  assert.ok(volume > .03 && volume < .2, 'volume ' + volume)
  assert.equal([...edges.values()].filter(n => n !== 2).length, 0, 'an open edge')
  for (let i = 0; i < joint.length / 3; i++) if (Math.abs(position[3 * i]) > .02) for (let k = 0; k < 3; k++) assert.ok(!names[joint[3 * i + k]].endsWith(position[3 * i] > 0 ? 'R' : 'L'))
})

test('every point of the skin hangs wholly on its bones, however far into the valley she stands', () => {
  const { weight, joint } = skinOf(skin, spine), shares = wholeShares(weight)
  for (let i = 0; i < shares.length; i += 3) {
    assert.equal(shares[i] + shares[i + 1] + shares[i + 2], 255)
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(shares[i + k] / 255 - weight[i + k]) < .009 && joint[i + k] < names.length)
  }
})

test('the clipper takes a flank in its time, stripe after stripe, and never leaves the wool', () => {
  for (const way of [1, -1] as const) for (const steer of [0, 1, -1]) {
    const c = new Clip(way), before = new Float32Array(cols)
    let t = 0
    while (!c.done && t < 60) {
      c.move(1 / 60, steer * Math.sin(t)); t += 1 / 60
      assert.ok(c.row >= .5 && c.row <= rows - 1 && c.col >= 0 && c.col <= cols - 1)
      for (let k = 0; k < cols; k++) { assert.ok(c.front[k] >= before[k] - 1e-4, 'wool grows back'); before[k] = c.front[k] }
    }
    assert.ok(Math.abs(t - flankSeconds) < .1, 'took ' + t)
    assert.ok(c.front.every(f => f >= rows - .01))
  }
})
