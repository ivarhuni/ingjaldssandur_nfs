import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { keepPack } from '../src/creatures/pack'
import { standIns } from '../src/creatures/standin'

const old = (n: number) => new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), n)
const hill = (x: number, z: number) => .1 * x + .05 * z

test('without its models a mission keeps the sheep it had', () => {
  const mesh = old(2)
  assert.equal(standIns(mesh, hill, { coats: ['white', 'black'] }), undefined)
  assert.equal(mesh.material.visible, true)
})

test('the modelled sheep stand, go and leap where the mission puts its own', () => {
  const b = readFileSync(new URL('../public/animals/sheep.beast', import.meta.url))
  keepPack('sheep', b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)
  const mesh = old(3), cast = standIns(mesh, hill, { coats: ['black', 'white', 'clean'], collars: [0xff0000, undefined, 0x0000ff], bell: 0 })!, m = new T.Matrix4(), dt = 1 / 60
  assert.ok(cast)
  for (let t = 0; t < 2; t += dt) {
    for (let i = 0; i < 3; i++) {
      const x = 4 * i, z = 3 * t, lift = i === 1 && t > 1 ? .6 : 0
      mesh.setMatrixAt(i, m.makeRotationY(i === 2 ? Math.PI : 0).setPosition(x, hill(x, z) + lift, z))
    }
    cast.follow(dt, 0, 0)
  }
  const [a, up, back] = cast.herd.beasts
  assert.ok(Math.abs(a.vz - 3) < .2 && Math.abs(a.vx) < .01, 'it goes as fast as it is moved')
  assert.ok(Math.abs(up.air - .6) < .01 && !a.air)
  assert.ok(Math.abs(Math.abs(back.yaw) - Math.PI) < 1e-6)
  // A collar sits on the neck of its sheep.
  cast.herd.bone(0, cast.herd.pack.bone('nape'), m)
  const neck = new T.Vector3(0, .752, .418).applyMatrix4(m)
  assert.ok(Math.hypot(neck.x - a.x, neck.z - a.z) < .9 && neck.y > hill(a.x, a.z) + .5 && neck.y < hill(a.x, a.z) + 1.6)
  // Put somewhere else, it has not run there.
  mesh.setMatrixAt(0, m.makeTranslation(200, hill(200, 0), 0))
  cast.follow(dt, 0, 0)
  assert.equal(a.vx, 0)
  cast.dispose()
})
