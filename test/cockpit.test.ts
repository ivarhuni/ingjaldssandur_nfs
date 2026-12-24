import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { Cockpit, roomOf, type CockpitFrame } from '../src/cockpit'
import { wiperPeriod } from '../src/cockpit/glass'
import { lapShare } from '../src/cockpit/instruments'
import { quietReading } from '../src/cockpit/signals'
import { restingLoad } from '../src/sprung-body'
import { Trim, soft } from '../src/cockpit/trim'
import { activateGraphics } from '../src/graphics'
import { wiperSeconds } from '../src/rain-audio'
import { racingTracks } from '../src/tracks'
import type { Racer } from '../src/types'
import { makeVehicle } from '../src/vehicle'

activateGraphics({ quality: 'high' })
test.after(() => activateGraphics({ quality: 'low' }))

const tractor = (id: string) => id.startsWith('massey'), kinds = ['cx30', 'massey', 'motorbike']
const built = cars.map(car => {
  const vehicle = makeVehicle(car, makeTune(car))
  vehicle.root.updateMatrixWorld(true)
  return { car, vehicle, cockpit: Cockpit.for(car, vehicle) }
})
const seated = built.flatMap(b => b.cockpit ? [{ ...b, cockpit: b.cockpit }] : [])

const frame = (over: Partial<Racer> = {}): CockpitFrame => ({
  player: { steer: 0, speed: 30, yaw: 0, ...over } as Racer, track: racingTracks[0],
  reading: { ...quietReading(), speed: 30, gear: 3, rpm: 4000, field: 6 },
  dots: [], bend: 0, slide: 0, slip: 0, motion: true, wet: 0, time: 0,
})
function lens(cockpit: Cockpit, motion = false) {
  const camera = new T.PerspectiveCamera(60, 16 / 9, .1, 6000)
  cockpit.place(camera, motion)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld(true)
  return camera
}
const meshes = (root: T.Object3D) => {
  const out: T.Mesh[] = []
  root.traverseVisible(o => { if (o instanceof T.Mesh && !(o instanceof T.InstancedMesh)) out.push(o) })
  return out
}

test('every machine in the garage has a driver\'s seat', () => {
  assert.ok(built.length >= 16)
  for (const { car, cockpit } of built) assert.ok(cockpit, car.id)
})

test('wherever the driver looks, everything shows its finished side', () => {
  for (const { car, vehicle, cockpit } of seated) {
    cockpit.show(true)
    cockpit.update(0, frame())
    vehicle.root.updateMatrixWorld(true)
    const camera = lens(cockpit), parts = meshes(cockpit.root).filter(m => !(m.material as T.Material).transparent)
    const lined = (m: T.Mesh) => 'trim' in m.geometry.attributes
    assert.ok(parts.filter(lined).length > 5, car.id + ' has ' + parts.filter(lined).length + ' parts')
    const material = parts.find(lined)!.material as T.Material, side = material.side
    material.side = T.DoubleSide
    const ray = new T.Raycaster(), at = new T.Vector2(), backs: string[] = []
    let hits = 0
    for (let y = -.97; y < 1; y += .115) for (let x = -.97; x < 1; x += .082) {
      ray.setFromCamera(at.set(x, y), camera)
      const [hit] = ray.intersectObjects(parts, false)
      if (!hit || !lined(hit.object as T.Mesh)) continue
      hits++
      const out = hit.face!.normal.clone().transformDirection(hit.object.matrixWorld)
      if (out.dot(ray.ray.direction) > .02) backs.push(hit.object.name + ' at ' + x.toFixed(2) + ',' + y.toFixed(2))
    }
    material.side = side
    cockpit.show(false)
    assert.ok(hits > (car.id === 'motorbike' ? 30 : tractor(car.id) ? 40 : 120), car.id + ' has a place around its driver: ' + hits)
    // Two sheets that meet at a slant may let a single ray slip past the seam.
    assert.ok(backs.length <= hits * .002 + 1, car.id + ': ' + backs.join('; '))
  }
})

test('the road ahead is clear: no painted panel, pane or pillar stands before the driver\'s eyes', () => {
  for (const { car, vehicle, cockpit } of seated) {
    cockpit.show(true)
    vehicle.root.updateMatrixWorld(true)
    const camera = lens(cockpit), eye = camera.position, parts = meshes(vehicle.root).filter(m => m.name !== 'Windscreen' && !(m.material as T.Material).transparent)
    const ray = new T.Raycaster(eye, new T.Vector3(), 0, 1.6), aim = new T.Vector3()
    vehicle.lamps.frame.updateMatrixWorld(true)
    const side = tractor(car.id) ? 10.5 : 12
    for (let up = -4; up <= 4; up += 1) for (let across = -side; across <= side; across += 1.5) {
      aim.setFromSphericalCoords(1, Math.PI / 2 - up * Math.PI / 180, Math.PI - across * Math.PI / 180).transformDirection(vehicle.lamps.frame.matrixWorld)
      ray.set(eye, aim)
      const [hit] = ray.intersectObjects(parts, false)
      assert.ok(!hit, car.id + ': ' + (hit?.object.name || ((hit?.object as T.Mesh)?.material as T.Material)?.name) + ' in the way at ' + across + '°, ' + up + '°')
    }
    cockpit.show(false)
  }
})

test('the light follows the shape: every triangle and its normals agree', () => {
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3(), flat = new T.Vector3()
  for (const { car, cockpit } of seated) cockpit.root.traverse(o => {
    if (!(o instanceof T.Mesh) || !('trim' in o.geometry.attributes)) return
    const { position, normal } = o.geometry.attributes, index = o.geometry.index!
    let wrong = 0
    for (let i = 0; i < index.count; i += 3) {
      const ids = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
      a.fromBufferAttribute(position, ids[0]); b.fromBufferAttribute(position, ids[1]); c.fromBufferAttribute(position, ids[2])
      flat.subVectors(b, a).cross(c.sub(a))
      if (flat.length() < 1e-9) continue
      n.set(0, 0, 0)
      for (const id of ids) n.add(a.fromBufferAttribute(normal, id))
      assert.ok(Number.isFinite(n.lengthSq()), car.id + ' ' + o.name)
      if (n.dot(flat) < 0) wrong++
    }
    // The poles of the toy sheep's curls pinch to a point.
    assert.ok(wrong * 3 <= index.count * .005, car.id + ' ' + o.name + ': ' + wrong + ' of ' + index.count / 3 + ' triangles face away from their light')
  })
})

test('the painted car is whole again when the driver leaves the seat', () => {
  for (const { car, vehicle, cockpit } of seated) {
    const before = new Map<T.Object3D, [boolean, T.BufferGeometry | undefined]>()
    vehicle.root.traverse(o => before.set(o, [o.visible, o instanceof T.Mesh ? o.geometry : undefined]))
    const whole = meshes(vehicle.root).length
    cockpit.show(true)
    assert.ok(cockpit.visible && cockpit.root.visible)
    let swapped = 0
    for (const [o, [visible]] of before) if (visible && !o.visible) swapped++
    for (const [o, [, geometry]] of before) if (o instanceof T.Mesh && o.geometry !== geometry) {
      swapped++
      const now = o.geometry.attributes.position, was = geometry!.attributes.position
      // Only the list of triangles is new: the points stay in the memory they already fill.
      if (now === was) { assert.ok(o.geometry.index!.count < (geometry!.index?.count ?? was.count), car.id); continue }
      // A blower that blocks the road sinks into the bonnet. Nothing else moves, and nothing sideways.
      assert.ok(tractor(car.id), car.id + ' moves ' + o.name)
      let sunk = 0
      for (let i = 0; i < was.count; i++) {
        assert.ok(now.getX(i) === was.getX(i) && now.getZ(i) === was.getZ(i) && now.getY(i) <= was.getY(i), car.id)
        if (now.getY(i) < was.getY(i)) sunk++
      }
      assert.ok(sunk > 0 && sunk < was.count * .5, car.id + ' sinks ' + sunk + ' of ' + was.count)
    }
    assert.ok(swapped, car.id + ' opens its painted cabin')
    cockpit.show(true)
    cockpit.show(false)
    for (const [o, [visible, geometry]] of before) {
      assert.equal(o.visible, visible, car.id + ' ' + o.name)
      if (o instanceof T.Mesh) assert.equal(o.geometry, geometry, car.id + ' ' + o.name)
    }
    assert.equal(meshes(vehicle.root).length, whole, car.id)
  }
})

test('the seat keeps its measure: eyes under the roof, over the dash, left of the middle in a car', () => {
  for (const { car, vehicle, cockpit } of seated) {
    const room = roomOf(vehicle), camera = lens(cockpit), eye = vehicle.lamps.frame.worldToLocal(camera.position.clone())
    if (!room) {
      // A tractor and a motorcycle are driven from the middle.
      const wheel = cockpit.seat.wheel
      assert.ok(tractor(car.id) || car.id === 'motorbike', car.id)
      assert.ok(Math.abs(eye.x) < 1e-6 && eye.y - wheel.y > .3 && eye.y - wheel.y < .5 && eye.z - wheel.z > .4 && eye.z - wheel.z < .6, car.id + ' sits at ' + eye.toArray())
      continue
    }
    assert.ok(eye.x < -.2 && eye.x > -room.wide + .22, car.id + ' sits at ' + eye.x)
    assert.ok(eye.y > room.belt + .16 && eye.y < room.roof - .05, car.id + ' eyes at ' + eye.y)
    assert.ok(eye.z > room.header - .05 && eye.z < room.post + .25, car.id + ' reaches the wheel at ' + eye.z)
  }
})

for (const id of kinds) test('the wheel follows the steering, the head follows the car, and a restart settles both: ' + id, () => {
  const { cockpit } = seated.find(b => b.car.id === id)!, bars = id === 'motorbike'
  const wheel = cockpit.root.getObjectByName(bars ? 'Handlebars' : 'Steering wheel')!.parent!
  cockpit.reset()
  const still = lens(cockpit, true).position.clone()
  for (let i = 0; i < 90; i++) cockpit.update(1 / 60, { ...frame({ steer: 1, speed: 20 }), bend: .3, load: { ...restingLoad(), across: 9 } })
  // The camera looks along -z: turning right is a clockwise wheel, a negative angle.
  const turned = -wheel.rotation.z
  assert.ok(bars ? turned > .15 && turned < .35 : turned > .7 && turned < 1.8, 'wheel at ' + turned)
  const moved = lens(cockpit, true).position.distanceTo(still)
  assert.ok(moved > .004 && moved < .09, 'the head moved ' + moved)
  // Without motion the lens is as steady as the seat.
  cockpit.update(1 / 60, { ...frame({ steer: 1, speed: 20 }), bend: .3, load: { ...restingLoad(), across: 9 }, motion: false })
  assert.ok(lens(cockpit, false).position.distanceTo(still) < 1e-6)
  cockpit.reset()
  assert.ok(Math.abs(wheel.rotation.z) < 1e-9)
  assert.ok(lens(cockpit, true).position.distanceTo(still) < 1e-6)
})

test('an open panel has to say which side it shows', () => {
  const flat = (u: number, v: number) => [u, 0, v] as const
  assert.throws(() => new Trim().sheet(soft(0x222222), 2, 2, flat), /which side/)
  for (const to of [[0, 1, 0], [0, -1, 0]] as const) {
    const t = new Trim()
    t.sheet(soft(0x222222), 2, 2, flat, { to })
    const g = t.geometry(), at = g.attributes.position, [a, b, c] = [0, 1, 2].map(i => new T.Vector3().fromBufferAttribute(at, g.index!.getX(i)))
    assert.ok(b.sub(a).cross(c.sub(a)).y * to[1] > 0)
    assert.equal(g.attributes.normal.getY(0), to[1])
  }
})

test('the wipers sweep as often as they sound', () => assert.equal(wiperPeriod, wiperSeconds))

test('whoever drives reaches the wheel in their own sleeves, and a child has shorter arms', () => {
  for (const id of ['massey', 'motorbike']) {
    const { car, vehicle } = seated.find(b => b.car.id === id)!
    const arms = (person?: 'aron' | 'joi') => {
      const cockpit = Cockpit.for(car, vehicle, true, person)!, own = cockpit.root.getObjectByName('Driver arms')!.children as T.Mesh[]
      const look = { size: own[0].scale.x, ink: Array.from(own[1].geometry.attributes.color.array).join() }
      cockpit.dispose()
      return look
    }
    const child = arms('aron'), grown = arms('joi')
    assert.ok(child.size < .9 && grown.size === 1, id)
    // On the motorcycle everybody wears the same leathers.
    assert.equal(child.ink !== grown.ink, id === 'massey', id)
  }
})

for (const quality of ['low', 'medium', 'high'] as const) test('on ' + quality + ' every machine has its seat, and gives all of it back when the race is over', t => {
  t.after(() => activateGraphics({ quality: 'high' }))
  activateGraphics({ quality })
  for (const [i, car] of cars.entries()) {
    const vehicle = makeVehicle(car, makeTune(car)), painted = new Map<T.Mesh, T.BufferGeometry>()
    vehicle.root.updateMatrixWorld(true)
    vehicle.root.traverse(o => { if (o instanceof T.Mesh) painted.set(o, o.geometry) })
    const cockpit = Cockpit.for(car, vehicle), linking = i % 2 ? new Set<T.Material>() : undefined
    assert.ok(cockpit, car.id)
    cockpit.show(true)
    cockpit.update(1 / 60, frame())
    // All that a cabin hangs in the car, and the panels it has cut open for the view.
    const own = new Set<T.BufferGeometry | T.Material>(), gone = new Set<unknown>()
    cockpit.root.traverse(o => { if (o instanceof T.Mesh) for (const one of [o.geometry, ...[o.material].flat()]) own.add(one) })
    for (const [mesh, geometry] of painted) if (mesh.geometry !== geometry) own.add(mesh.geometry)
    assert.ok(own.size > 8, car.id)
    for (const one of own) (one as T.EventDispatcher<{ dispose: object }>).addEventListener('dispose', () => gone.add(one))
    // The race may end while somebody sits there, or looks from elsewhere.
    if (i % 3) cockpit.show(false)
    cockpit.dispose(linking)
    for (const one of own) {
      const waits = !!linking && one instanceof T.Material
      assert.deepEqual([gone.has(one), !!linking?.has(one as T.Material)], [!waits, waits], car.id + ' ' + (one.name || one.type))
    }
    assert.equal(cockpit.root.parent, null, car.id)
    for (const [mesh, geometry] of painted) assert.equal(mesh.geometry, geometry, car.id + ' ' + mesh.name)
  }
})

test('the head does not feel what the car did while the lens was elsewhere', () => {
  const { cockpit } = seated.find(b => b.car.id === 'cx30')!
  cockpit.reset()
  cockpit.show(true)
  for (let i = 0; i < 60; i++) cockpit.update(1 / 60, frame({ speed: 5 }))
  const before = lens(cockpit, true).position.clone()
  cockpit.show(false)
  cockpit.show(true)
  for (let i = 0; i < 6; i++) cockpit.update(1 / 60, frame({ speed: 52 }))
  const moved = lens(cockpit, true).position.distanceTo(before)
  assert.ok(moved < .001, 'moved ' + moved)
  // Pulling away in the seat is felt.
  for (let i = 0; i < 3; i++) cockpit.update(1 / 60, { ...frame({ speed: 54 + i }), load: { ...restingLoad(), along: 20 } })
  assert.ok(lens(cockpit, true).position.distanceTo(before) > 2 * moved)
  cockpit.show(false)
  cockpit.reset()
})

test('the screen counts the lap from the line', () => {
  assert.deepEqual([-14, 0, 24, 600, 1200, 2390, 2400, 3000, 4799].map(d => lapShare(d, 2400)), [0, 0, 1, 25, 50, 99, 0, 25, 99])
})