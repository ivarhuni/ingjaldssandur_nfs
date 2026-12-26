import assert from 'node:assert/strict'
import test from 'node:test'
import { type BufferAttribute, Group, Mesh } from 'three'
import { tractorDriver } from '../src/tractor-driver'

const corners = (body: Group) => (body.getObjectByName('Driver and steering wheel') as Mesh).geometry.attributes.position as BufferAttribute

test('a driver on a tractor nobody sees is not moved, and sits right when it is seen again', () => {
  const near = new Group(), far = new Group(), hidden = new Group()
  hidden.add(far)
  const drive = [near, far].map(body => tractorDriver(body, 1.9, 0xac0922)), before = corners(far).version
  hidden.visible = false
  for (let k = 0; k < 30; k++) for (const [i, body] of [near, hidden].entries()) {
    drive[i](1 / 60, .5 * Math.sin(k * .2), 24, k % 9 === 0, k > 20)
    body.updateMatrixWorld(true)
  }
  assert.equal(corners(far).version, before)
  assert.ok(corners(near).version >= 30)
  hidden.visible = true
  hidden.updateMatrixWorld()
  assert.deepEqual(corners(far).array, corners(near).array)
})
