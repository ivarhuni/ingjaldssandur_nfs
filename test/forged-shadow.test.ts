import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Mesh } from 'three'
import { cars, makeTune } from '../src/cars'
import { deliver, plainCopies } from '../src/coachwork'
import { activateGraphics } from '../src/graphics'
import { Shadows } from '../src/shadows'
import { makeVehicle } from '../src/vehicle'

test('the four tyre outlines cast for the entire forged wheel after race lighting is fitted', t => {
  const file = readFileSync(new URL('../public/cars/wheels.car', import.meta.url))
  deliver('wheels', new Uint8Array(file).buffer)
  activateGraphics({ quality: 'high' })
  t.after(() => { deliver('wheels'); activateGraphics({ quality: 'low' }) })
  const car = cars.find(c => c.id === 'cx30')!
  const { root } = makeVehicle(car, makeTune(car))
  Shadows.prepare(root)
  const forged: Mesh[] = []
  root.traverse(node => {
    if (node instanceof Mesh && node.userData.forged) forged.push(node)
  })
  const casters = forged.filter(node => node.castShadow)
  assert.equal(forged.filter(node => node.name === 'Wheel and hub').length, 4)
  assert.equal(casters.length, 4)
  assert.ok(casters.every(node => node.name === 'Tire' && plainCopies.has(node.geometry)))
  assert.ok(forged.every(node => node.receiveShadow))
})
