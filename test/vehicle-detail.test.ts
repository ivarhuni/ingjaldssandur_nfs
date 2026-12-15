import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { Mesh, SpriteMaterial } from 'three'
import { cars, makeTune } from '../src/cars'
import { activateGraphics, tiers } from '../src/graphics'
import { roadLamps } from '../src/road-lamps'
import { makeVehicle } from '../src/vehicle'
import { makeWheel } from '../src/wheel'

afterEach(() => activateGraphics({ quality: 'low' }))

test('model detail refines every stock body and wheel in place without adding batches or moving contacts', () => {
  for (const car of cars) {
    const results = tiers.map(model => {
      activateGraphics({quality: 'low', graphics: {model}})
      const {root, axles, lamps} = makeVehicle(car, makeTune(car))
      const batches: string[] = []
      let triangles = 0, rubber = 0
      root.traverse(o => {
        if (!(o instanceof Mesh)) return
        const {index, attributes, groups} = o.geometry
        const count = (index?.count ?? attributes.position.count) / 3
        triangles += count
        if (o.name === 'Tire') rubber += count
        batches.push(o.name, String(groups.length))
        if (attributes.color) assert.equal(attributes.color.count, attributes.position.count)
      })
      return {triangles, rubber, rig: {batches, axles, paint: lamps.paint.getHex(), rear: lamps.rear, front: lamps.front}}
    })
    for (let i = 1; i < results.length; i++) {
      assert.deepEqual(results[i].rig, results[0].rig, car.id)
      assert.ok(results[i].rubber > results[i-1].rubber, car.id)
      assert.ok(results[i].triangles > results[i-1].triangles, car.id)
      assert.ok(results[i].triangles < 2 * results[0].triangles, car.id)
    }
  }
})

test('denser road tyres retain forty tread pitches, rolling radius and the same four channel positions', () => {
  for (const [i, model] of tiers.entries()) {
    activateGraphics({quality: 'low', graphics: {model}})
    const tyre = makeWheel(.35,.25,'#fff',1).getObjectByName('Tire')
    assert.ok(tyre instanceof Mesh)
    const {position, uv} = tyre.geometry.attributes
    assert.equal(tyre.material.map.image.width, 64*(i+1))
    let pitches = 0, radius = 0
    const channels = new Set<number>()
    for (let j = 0; j < position.count; j++) {
      const r = Math.hypot(position.getY(j),position.getZ(j))
      radius = Math.max(radius, r)
      if (!uv.getX(j)) continue
      pitches = Math.max(pitches, uv.getY(j))
      if (r < .999) channels.add(uv.getX(j)*64-32)
    }
    assert.ok(Math.abs(radius-1)<1e-6)
    assert.equal(pitches, 40)
    assert.deepEqual([...channels], i ? [-21,-10,10,21] : [])
  }
})

test('lens cache follows model overrides and leaves the previously built vehicles intact', () => {
  const maps = [...tiers, 'low' as const].map(model => {
    activateGraphics({quality: 'high', graphics: {model}})
    const map = roadLamps(false, new SpriteMaterial()).tail.map!
    const classic = roadLamps(true, new SpriteMaterial()).tail.map!
    assert.equal(classic.image.data, map.image.data)
    return map
  })
  assert.deepEqual(maps.map(map => map.image.width), [384,512,640,384])
  assert.deepEqual(maps[0].image.data, maps[3].image.data)
})
