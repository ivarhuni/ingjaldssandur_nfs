import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { BodyMesh } from '../src/body-mesh'
import { cars, makeTune } from '../src/cars'
import { roadExhaust } from '../src/road-exhaust'
import { makeVehicle } from '../src/vehicle'

test('road exhaust keeps its original outlets, clearance and shared opaque batches', () => {
  for (const id of ['cx30', 'volvo', 'legacy03'] as const) for (const twin of [false, true]) {
    const g = new BodyMesh(), frame = new Group()
    const finish = {
      chrome: new MeshBasicMaterial(), carbon: new MeshBasicMaterial(), black: new MeshBasicMaterial(),
      rubber: new MeshBasicMaterial(), accent: new MeshBasicMaterial(), glass: new MeshBasicMaterial(),
    }
    const floor = .143, tail = 2.2
    const { outlets, radius } = roadExhaust(g, id, floor, tail, twin, finish)
    assert.deepEqual(outlets, twin ? [-.508, -.654, .508, .654] : [-.598, .598])
    assert.equal(radius, twin ? .059 : .067)
    g.finish(frame)
    let triangles = 0
    const batches = new Set(Object.values(finish))
    for (const mesh of frame.children) {
      assert.ok(mesh instanceof Mesh && batches.delete(mesh.material), 'unexpected extra finish')
      mesh.geometry.computeBoundingBox()
      const bounds = mesh.geometry.boundingBox!
      assert.ok(bounds.min.y >= floor - .05 && bounds.max.z <= tail + .09)
      triangles += mesh.geometry.index!.count / 3
    }
    assert.ok(triangles <= (twin ? 1500 : 900))
  }
})

test('the rear valance leaves the stop lamp and rolled tips open on the assembled car', () => {
  // Include the Volvo quad kit. Its inner tip has the shallowest clearance
  // over the projecting apron, particularly in the lower inboard quadrant.
  for (const [id, kit] of [['cx30', 'street'], ['volvo', 'turbo'], ['lancer', 'rally']] as const) {
    const car = cars.find(c => c.id === id)!
    const { lamps } = makeVehicle(car, { ...makeTune(car), kit })
    const [, y, glowZ] = lamps.exhaust
    const tail = glowZ - .31, radius = id === 'cx30' ? .067 : .059
    const body = lamps.frame.children.filter(o => o instanceof Mesh && !o.material.transparent)
    const ray = new Raycaster(new Vector3(), new Vector3(0, 0, -1), 0, .4)
    function sample(x: number, dy: number) {
      ray.ray.origin.set(x, y + dy, tail + .2)
      const hit = ray.intersectObjects(body, false)[0]
      assert.ok(hit, id)
      return hit
    }
    assert.equal(sample(0, 0).object.name, 'Stop lamps', id)
    for (const x of id === 'cx30' ? [.598] : [.508, .654]) {
      const rim = sample(x + .915 * radius, .11 * radius)
      assert.equal(rim.object.name, 'Polished alloy', id)
      assert.ok(Math.abs(rim.point.z - tail - .034) < .002, id)
      for (const [dx, dy] of [[0, 0], [-.5, -.5], [.5, .5]]) {
        const bore = sample(x + dx * radius, dy * radius)
        assert.equal(bore.object.name, 'Recesses', id)
        assert.ok(rim.point.z - bore.point.z > .015, id)
      }
    }
  }
})
