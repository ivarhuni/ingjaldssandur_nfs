import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Vector3, type BufferGeometry, type Object3D } from 'three'
import { cars, isTractor } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import { rivalSteps } from '../src/grid-detail'
import { drain } from '../src/steps'

test.afterEach(() => activateGraphics({ quality: 'low' }))

const corners = (shape: BufferGeometry) => {
  const seen = new Set<number>(shape.index!.array), { position } = shape.attributes
  return [...seen].map(i => new Vector3().fromBufferAttribute(position, i))
}
/** How far the worst corner of the rims has been pulled out of its place, as a share of the wheel's radius. */
function pulled(shape: BufferGeometry, rims: readonly Mesh[], radius: number) {
  const all = corners(shape), p = new Vector3()
  let worst = 0
  for (const rim of rims) for (let i = 0; i < rim.geometry.attributes.position.count; i += 3) {
    p.fromBufferAttribute(rim.geometry.attributes.position as never, i).applyMatrix4(rim.matrixWorld)
    let nearest = Infinity
    for (const q of all) nearest = Math.min(nearest, p.distanceToSquared(q))
    worst = Math.max(worst, Math.sqrt(nearest) / radius)
  }
  return worst
}

test('beside the lens a rival on Medium and Low has whole rims, and far away he costs what he did', () => {
  for (const quality of ['medium', 'low'] as const) for (const car of cars) {
    // His two wheels are whole as they are.
    if (car.id === 'motorbike') continue
    activateGraphics({ quality })
    const { car: model, shape, distant } = drain(rivalSteps(car, 'Ásta', 'classic')), { near } = shape, name = car.id + ' on ' + quality
    assert.ok(distant instanceof Mesh && distant.geometry === shape.distant && near && distant.userData.beside === near, name)
    for (const key of ['position', 'color', 'uv', 'lamp', 'normal']) assert.equal(near.attributes[key], shape.distant.attributes[key], 'its corners are on the card twice')
    model.root.updateMatrixWorld(true)
    const rims = model.root.getObjectsByProperty('name', 'Wheel and hub') as Mesh[], size = (o: Object3D) => o.getWorldScale(new Vector3()).y
    assert.ok(rims.length >= 2, name)
    const was = pulled(shape.distant, rims, size(rims[0])), now = pulled(near, rims, size(rims[0]))
    assert.ok(now < was && now < (isTractor(car) ? .2 : .11), name + ': a corner of the rim stands ' + now.toFixed(3) + ' of the radius away, ' + was.toFixed(3) + ' on the far shape')
    const more = (near.index!.count - shape.distant.index!.count) / 3
    assert.ok(more > 0 && more < 5000, name + ': ' + more + ' triangles more')
    assert.ok(shape.distant.index!.count / 3 < 15300, name)
    let gone = false
    near.addEventListener('dispose', () => { gone = true })
    shape.distant.dispose()
    assert.ok(gone, 'the second list of faces stays on the card')
  }
  activateGraphics({ quality: 'high' })
  assert.equal(drain(rivalSteps(cars[0], 'Ásta', 'classic')).shape.near, undefined, 'High has had whole rims all along')
})
