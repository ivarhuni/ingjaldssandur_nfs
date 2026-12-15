import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Mesh, Vector3 } from 'three'
import { cars, isTractor, makeTune } from '../src/cars'
import { makeVehicle } from '../src/vehicle'
import type { VehicleModel } from '../src/types'

// The rear stripe is part of the existing accent draw. Isolate its vertices
// against a clean tail so unrelated bodywork never defines the wing envelope.
function stripe(vehicle: VehicleModel, finish: string, clean?: Float32Array) {
  const part = vehicle.lamps.frame.children.find(node => node.name === finish)
  assert.ok(part instanceof Mesh)
  const vertices = part.geometry.attributes.position.array as Float32Array
  if (!clean) return vertices
  let first = 0
  while (first < clean.length && clean[first] === vertices[first]) first++
  first -= first % 3
  return vertices.subarray(first, first + vertices.length - clean.length)
}

test('the three rear profiles fit every car and share the existing material passes', () => {
  // Motorcycles carry front winglets, checked in motorbike.test.ts.
  for (const car of cars.filter(c=>c.id!=='motorbike')) {
    const tune = makeTune(car)
    const finish = isTractor(car) ? 'Pinstripes' : 'Accent'
    const clean = stripe(makeVehicle(car,{...tune,wing:false,spoiler:'gt'}),finish)
    const blade = makeVehicle(car,tune)
    const signature = stripe(blade,finish,clean)
    const standard = new Box3().setFromArray(signature)
    for (const spoiler of ['lip','gt'] as const) {
      const model = makeVehicle(car,{...tune,spoiler})
      const bound = new Box3().setFromArray(stripe(model,finish,clean))
      const label = car.id + ' ' + spoiler
      assert.ok(bound.min.z > 1 && bound.max.z < 2.6, label)
      assert.ok(Math.abs(bound.max.x + bound.min.x) < .001, label)
      assert.ok(model.lamps.frame.children.length <= blade.lamps.frame.children.length, label)
      assert.deepEqual(model.axles,blade.axles)
      if (spoiler === 'lip') {
        assert.ok(bound.max.y < standard.max.y && bound.max.x < standard.max.x, label)
      } else {
        assert.ok(bound.max.y > standard.max.y && bound.max.x > standard.max.x, label)
      }
      if (model.makeGhost) {
        const copy = model.makeGhost()
        const paint = (root: typeof copy.root) => (root.getObjectByName(finish) as Mesh).geometry
        assert.equal(paint(copy.root),paint(model.root))
      }
    }
  }
})

test('the GT Redline air brake pivots inside its endplates and the low lip stays fixed', () => {
  const car = cars.find(c => c.id === 'massey-max')!
  const tune = makeTune(car)
  const name = 'Redline air brake'
  const gt = makeVehicle(car,{...tune,spoiler:'gt'})
  assert.equal(makeVehicle(car,{...tune,spoiler:'lip'}).root.getObjectByName(name),undefined)
  const flap = gt.root.getObjectByName(name)!
  const rest = flap.rotation.x
  gt.update(.5,40,0,true,false)
  assert.ok(flap.rotation.x < -1)
  const bounds = new Box3().setFromObject(flap)
  assert.ok(bounds.getSize(new Vector3()).x < 2.52)
  gt.update(.5,40,0,false,true)
  assert.ok(flap.rotation.x > rest)
  gt.update(1/60,40,0,true,false,false)
  assert.equal(flap.rotation.x,rest)
})
