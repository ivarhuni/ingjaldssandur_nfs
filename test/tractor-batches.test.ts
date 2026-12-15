import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh } from 'three'
import { cars, isTractor, makeTune } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import { indexedCoachwork, makeTractor } from '../src/tractor'

test('High Masseys share the steel rings and folded guards without adding material groups', t => {
  activateGraphics({quality:'high'})
  t.after(() => activateGraphics({quality:'low'}))
  for (const car of cars.filter(isTractor)) {
    const {frame} = makeTractor(car,makeTune(car)).lamps
    for (const finish of ['Polished steel','Rolled guards']) {
      const part = frame.getObjectByName(finish)
      assert.ok(part instanceof Mesh, car.id)
      const {geometry} = part
      assert.ok(indexedCoachwork.has(geometry))
      const {index,attributes} = geometry
      const vertices = attributes.position.count
      assert.ok(index && index.count > vertices * 1.5, car.id + ' ' + finish)
      assert.equal(index.count % 3, 0)
      assert.equal(geometry.groups.length, 0)
      for (const corner of index.array) assert.ok(corner < vertices)
      for (const name of ['normal','uv','color']) assert.equal(attributes[name].count,vertices)
    }
  }
})
