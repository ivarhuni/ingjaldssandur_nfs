import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, type BufferGeometry } from 'three'
import { makeWheel } from '../src/wheel'

function rubber(side: -1|1): BufferGeometry {
  const wheel = makeWheel(.86, .69, '#ff331e', side, true)
  const tyre = wheel.getObjectByName('Tire')
  assert.ok(tyre instanceof Mesh)
  return tyre.geometry
}

test('each Massey tyre meets the ground at a lug and matches the 16 staggered pairs in the wake', () => {
  for (const side of [-1, 1] as const) {
    const g = rubber(side)
    const position = g.getAttribute('position'), uv = g.getAttribute('uv')
    const tips = new Set<number>()
    let bottom = 0
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
      const r = Math.hypot(y,z)
      bottom = Math.min(bottom, y)
      assert.ok(Math.abs(x) <= 1 && r <= 1.000001)
      if (r < .99999 || uv.getX(i) !== -1) continue
      // One leading edge per lug. Mirrored halves are half a pitch apart.
      const phase = Math.atan2(z, y) * 16 / Math.PI
      const tick = Math.round(phase)
      assert.ok(Math.abs(tick - phase) < .00001)
      assert.equal((tick + 32) % 2, Number(x > 0))
      tips.add((tick + 32) % 32)
    }
    assert.equal(tips.size, 32)
    assert.equal(bottom, -1)
  }
})

test('opposing sidewall stamps wind in opposite directions with a full wrap and continuous seam', () => {
  for (const side of [-1, 1] as const) {
    const g = rubber(side)
    const p = g.getAttribute('position'), uv = g.getAttribute('uv')
    let seamStart = false, seamEnd = false
    for (let i = 0; i < p.count; i++) {
      const r = Math.hypot(p.getY(i),p.getZ(i))
      if (p.getX(i) < .96 || r < .55 || r > .73) continue
      const phase = (.25 - uv.getY(i)) * side
      assert.ok(phase >= 0 && phase <= 1)
      assert.ok(Math.abs(Math.sin(phase*2*Math.PI) - p.getZ(i)/r) < .00001)
      assert.ok(Math.abs(Math.cos(phase*2*Math.PI) - p.getY(i)/r) < .00001)
      if (phase === 0) seamStart = true
      if (phase === 1) seamEnd = true
    }
    assert.ok(seamStart && seamEnd)
  }
})

test('tyre, lip, vent and stud detail stays in three opaque draws per tractor wheel', () => {
  const wheel = makeWheel(.92, .55, '#d72027', -1, true)
  let triangles = 0
  assert.equal(wheel.children.length, 3)
  for (const child of wheel.children) {
    assert.ok(child instanceof Mesh)
    assert.equal(child.material.transparent, false)
    assert.equal(child.geometry.groups.length, 0)
    triangles += child.geometry.index.count / 3
  }
  assert.ok(triangles <= 2400)
})
