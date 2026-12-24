import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Pack } from '../src/creatures/pack'
import { Rig, sheepWay } from '../src/creatures/rig'
import { lays } from '../src/missions/lopapeysan/barn'
import { Sheet, type Post } from '../src/wool-fleece'
import { bodyOf, Clip, cols, nodes, readWool, rows } from '../src/wool-shear'
import { carry, sitting } from '../src/wool-seat'

const file = readFileSync(new URL('../public/animals/sheep.beast', import.meta.url))
const pack = new Pack('sheep', file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer)
const keep = new Set(['head', 'jaw', 'earL', 'earR', 'tail', 'tail1', 'tail2'].map(n => pack.bone(n)).filter(i => i >= 0))
const grid = readWool(bodyOf(pack, 1), keep, pack.bones.map(b => b.name)).grid()

function shear(side: 0 | 1, a: number, under?: Sheet) {
  const rig = new Rig(pack, sheepWay), table = new Float32Array(rig.count * 12), e = sitting(0, 0, side), posts: Post[] = [{ x: .64, z: .34, r: .15, high: .42 }]
  const sheet = new Sheet(grid.at, side * 3 * nodes, { x: Math.sin(a), z: Math.cos(a), beside: side ? 1 : -1 }, posts), clip = new Clip(side ? 1 : -1)
  if (under) sheet.over(0, 0, under)
  for (let i = 0; i < 90; i++) rig.write(e, 1 / 30, () => 0, table, 0)
  let spent = 0, t = 0, low = 9, fast = 0, inBody = 0
  const old = new Float32Array(3 * nodes), shots: string[] = []
  while (t < 26) {
    t += 1 / 60
    rig.write(e, 1 / 60, () => 0, table, 0)
    carry(grid, side, table, 0, sheet.body)
    old.set(sheet.p)
    clip.move(1 / 60, 0)
    const t0 = performance.now(); sheet.update(1 / 60, clip.front, 0, 0); spent += performance.now() - t0
    for (let i = 0; i < nodes; i++) if (sheet.loose[i] > .5) {
      low = Math.min(low, sheet.p[3 * i + 1])
      fast = Math.max(fast, Math.hypot(sheet.p[3 * i] - old[3 * i], sheet.p[3 * i + 1] - old[3 * i + 1], sheet.p[3 * i + 2] - old[3 * i + 2]) * 60)
      const p = posts[0]; assert.ok(Math.hypot(sheet.p[3 * i] - p.x, sheet.p[3 * i + 2] - p.z) > .12, 'through a leg')
      if (Math.hypot(sheet.p[3 * i], sheet.p[3 * i + 2]) < .10 && sheet.p[3 * i + 1] > .3 && sheet.p[3 * i + 1] < .7) inBody++
    }
    if (Math.round(t * 60) % 180 === 0) { const q = (r: number, c: number) => [0, 1, 2].map(k => sheet.p[3 * (r * cols + c) + k].toFixed(2)).join(','); shots.push(t.toFixed(0) + 's  front ' + clip.front[12].toFixed(1) + '  top ' + q(0, 12) + '  5 ' + q(5, 12) + '  12 ' + q(12, 12) + '  20 ' + q(20, 12) + '  edges ' + q(3, 1) + ' ' + q(3, 23)) }
  }
  if (process.env.WOOL_SHOW) console.log('ms a frame', spent / (t * 60))
  return { sheet, low, fast, inBody, shots, table, e }
}
test('a flank comes off in one sheet: never below the floor, never through a leg or the sheep, never in a hurry, and it lies with its inside up', () => {
  for (const a of lays) { const one = shear(0, a), two = shear(1, a, one.sheet)
    // Both flanks lie as one fleece: no floor is seen between them.
    for (let r = 1; r < rows - 1; r++) {
      const across = (s: Sheet) => Array.from({ length: cols }, (_, c) => s.p[3 * (r * cols + c)] * Math.cos(a) - s.p[3 * (r * cols + c) + 2] * Math.sin(a)), gap = Math.min(...across(two.sheet)) - Math.max(...across(one.sheet))
      if (process.env.WOOL_SHOW) console.log('seam', a, r, gap.toFixed(3))
      assert.ok(gap < 0, 'a slit of ' + gap + ' in row ' + r)
    }
    for (const s of [one, two]) {
    if (process.env.WOOL_SHOW) console.log(s.shots.join('\n'), s.low, s.fast, s.inBody)
    assert.ok(s.low > .02, 'low ' + s.low)
    assert.ok(s.fast < 2.6, 'fast ' + s.fast)
    assert.equal(s.inBody, 0)
    assert.ok(s.sheet.lies)
    // Flat and whole: no part of it is stretched or stands up.
    let high = 0, up = 0
    for (let i = 0; i < nodes; i++) high = Math.max(high, s.sheet.p[3 * i + 1])
    assert.ok(high < .22, 'high ' + high)
    const p = s.sheet.p, q = (r: number, c: number) => 3 * (r * cols + c)
    for (let r = 1; r < rows - 1; r++) for (let c = 1; c < cols - 1; c++) {
      const a = q(r - 1, c), b = q(r + 1, c), l = q(r, c - 1), m = q(r, c + 1), n = (p[b + 2] - p[a + 2]) * (p[m] - p[l]) - (p[b] - p[a]) * (p[m + 2] - p[l + 2])
      up += Math.sign(n)
    }
    assert.ok(Math.abs(up) > .85 * (rows - 2) * (cols - 2), 'folded over ' + up)
  } }
})
