import { strict as assert } from 'node:assert'
import test from 'node:test'
import * as T from 'three'
import { cars, isTractor } from '../src/cars'
import { ArenaDriver } from '../src/arena-sim'
import {
  clearTapeYellow, makeSoapbox, seatedDrivers, soapboxBody, soapboxThemes, tapeClearance, tapeDistance, tapeYellow,
} from '../src/soapbox'

const reach = (root: T.Object3D, name: string) => {
  const found = root.getObjectByName(name)
  assert.ok(found, `${name} is missing`)
  return found
}
function materials(root: T.Object3D) {
  const list: T.Material[] = []
  root.traverse(o => {
    const m = (o as T.Mesh).material
    if (m) list.push(...(Array.isArray(m) ? m : [m]))
  })
  return list
}
function shape(root: T.Object3D) {
  const rows: string[] = []
  root.traverse(o => {
    const mesh = o as T.Mesh
    const geometry = mesh.geometry ? `${mesh.geometry.uuid}@${(mesh.geometry.attributes.position as T.BufferAttribute).version}` : '-'
    const material = mesh.material ? (mesh.material as T.Material).uuid : '-'
    rows.push([o.type, o.name, o.parent?.uuid ?? 'top', o.children.length, geometry, material, o.scale.toArray().join()].join('|'))
  })
  return rows
}
const meshCount = (root: T.Object3D) => { let n = 0; root.traverse(o => { if ((o as T.Mesh).isMesh) n++ }); return n }
const tilt = (sway: T.Object3D) => Math.abs(sway.rotation.x) + Math.abs(sway.rotation.z) + Math.abs(sway.position.y)

test('the theme map covers every garage vehicle and nothing else', () => {
  assert.deepEqual(Object.keys(soapboxThemes).sort(), cars.map(car => car.id).sort())
})

test('no theme colour and no built soapbox material comes within the tape clearance', () => {
  assert.equal(tapeClearance, 20)
  assert.equal(tapeYellow, '#FFC61A')
  for (const [id, theme] of Object.entries(soapboxThemes)) {
    for (const colour of [theme.paint, theme.trim])
      assert.ok(tapeDistance(colour) >= tapeClearance, `${id} ${colour} is ΔE ${tapeDistance(colour).toFixed(1)} from the tape`)
  }
  const tape = new T.Color(tapeYellow)
  for (const car of cars) for (const seated of [false, true]) {
    const kit = makeSoapbox(car, { seated })
    for (const material of materials(kit.root)) {
      const colour = (material as T.MeshStandardMaterial).color
      if (!colour) continue
      const hex = '#' + colour.getHexString()
      assert.ok(tapeDistance(hex) >= tapeClearance, `${car.id} ${material.name} ${hex}`)
      assert.notEqual(colour.getHex(), tape.getHex())
    }
    kit.dispose()
  }
})

test('the CIE76 distance matches the values the design records', () => {
  assert.equal(tapeDistance(tapeYellow), 0)
  assert.equal(tapeDistance('#ffc035').toFixed(1), '8.9')
  assert.equal(tapeDistance('#ffb228').toFixed(1), '13.6')
})

test('printed art near the tape is repainted before it reaches a flag or a plate', () => {
  const pixels = new Uint8ClampedArray([
    0xff, 0xc6, 0x1a, 255, // the tape itself
    0xff, 0xda, 0x46, 255, // a portrait highlight, ΔE 12.9
    0xff, 0xb1, 0x3e, 255, // a portrait shadow, ΔE 19.3
    0xac, 0x09, 0x22, 255, // CX-30 red stays
    0x07, 0x1d, 0x38, 255, // classic plate ink stays
  ])
  const changed = clearTapeYellow(pixels)
  assert.equal(changed, 3)
  for (let i = 0; i < pixels.length; i += 4) {
    const hex = '#' + [pixels[i], pixels[i+1], pixels[i+2]].map(v => v.toString(16).padStart(2, '0')).join('')
    assert.ok(tapeDistance(hex) >= tapeClearance, hex)
    assert.equal(pixels[i+3], 255)
  }
  assert.deepEqual([...pixels.slice(12, 20)], [0xac, 0x09, 0x22, 255, 0x07, 0x1d, 0x38, 255])
})

test('every Massey theme is red with steel uprights, cross rails and a roof', () => {
  const masseys = cars.filter(isTractor)
  assert.equal(masseys.length, 5)
  for (const car of masseys) {
    const theme = soapboxThemes[car.id]
    const red = new T.Color(theme.paint).getHSL({ h: 0, s: 0, l: 0 })
    assert.ok((red.h < 0.03 || red.h > 0.95) && red.s > 0.6, `${car.id} paint ${theme.paint} is not red`)
    assert.equal(theme.cab, true)
    const kit = makeSoapbox(car)
    const uprights = reach(kit.root, 'Cab uprights') as T.InstancedMesh
    const rails = reach(kit.root, 'Cab cross rails') as T.InstancedMesh
    const roof = reach(kit.root, 'Cab roof') as T.Mesh
    assert.ok(uprights.isInstancedMesh && uprights.count >= 4)
    assert.ok(rails.isInstancedMesh && rails.count >= 2)
    for (const steel of [uprights, rails]) {
      const m = steel.material as T.MeshStandardMaterial
      assert.equal(m.name, 'Soapbox steel')
      assert.ok(m.metalness >= .6)
    }
    assert.equal('#' + (roof.material as T.MeshStandardMaterial).color.getHexString(), theme.paint)
    const top = new T.Box3().setFromObject(roof).min.y
    const body = new T.Box3().setFromObject(reach(kit.root, 'Body')).max.y
    assert.ok(top > body + .5, 'the roof stands above the tub on its uprights')
    kit.dispose()
  }
  for (const car of cars.filter(car => !isTractor(car))) {
    assert.equal(soapboxThemes[car.id].cab, false)
    const kit = makeSoapbox(car)
    assert.equal(kit.root.getObjectByName('Cab roof'), undefined)
    kit.dispose()
  }
})

test('the CX-30 theme is dark metallic Soul Red Crystal', () => {
  assert.equal(soapboxThemes.cx30.paint, '#ac0922')
  const kit = makeSoapbox(cars.find(car => car.id === 'cx30')!)
  const body = reach(kit.root, 'Body') as T.Mesh
  assert.equal((body.material as T.MeshStandardMaterial).color.getHexString(), 'ac0922')
  kit.dispose()
})

test('radius and mass equal the arena classes for every vehicle', () => {
  for (const car of cars) {
    const driver = new ArenaDriver(car, 0)
    const body = soapboxBody(car)
    assert.equal(body.radius, driver.radius, car.id)
    assert.equal(body.mass, driver.mass, car.id)
    const kit = makeSoapbox(car)
    assert.equal(kit.radius, driver.radius)
    assert.equal(kit.mass, driver.mass)
    // The toy stays inside its collision circle, give or take its rubber ring.
    const box = new T.Box3().setFromObject(reach(kit.root, 'Bumper ring'))
    const half = Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z)
    assert.ok(half <= driver.radius * 1.3 && half >= driver.radius * .9, `${car.id} ring ${half.toFixed(2)}`)
    kit.dispose()
  }
})

test('the plate faces the chase camera on the back of the tub', () => {
  for (const car of cars) {
    const kit = makeSoapbox(car)
    const plate = reach(kit.root, 'Plate') as T.Mesh
    kit.root.updateMatrixWorld(true)
    const normal = new T.Vector3(0, 0, 1).transformDirection(plate.matrixWorld)
    assert.ok(normal.z > .95, 'local -Z is forward, so the plate looks along +Z')
    const at = new T.Vector3().setFromMatrixPosition(plate.matrixWorld)
    const tub = new T.Box3().setFromObject(reach(kit.root, 'Body'))
    assert.ok(at.z >= tub.max.z, 'the plate sits on the rear face')
    assert.ok(at.y > .15 && plate.visible)
    kit.dispose()
  }
})

test('D1: empty toys carry a wind-up key and a portrait flag until the flag seats a helmeted driver', () => {
  assert.equal(seatedDrivers, false)
  const car = cars[0]
  const empty = makeSoapbox(car)
  assert.equal(empty.seated, false)
  reach(empty.root, 'Wind-up key')
  reach(empty.root, 'Portrait flag')
  assert.equal(empty.root.getObjectByName('Driver'), undefined)
  const seated = makeSoapbox(car, { seated: true })
  assert.equal(seated.seated, true)
  assert.equal(seated.root.getObjectByName('Wind-up key'), undefined)
  reach(seated.root, 'Portrait flag')
  reach(reach(seated.root, 'Driver'), 'Helmet')
  for (const kit of [empty, seated]) kit.dispose()
})

test('the wind-up key turns with speed and stands still when parked', () => {
  const kit = makeSoapbox(cars[0])
  const key = reach(kit.root, 'Wind-up key')
  kit.update(.5, 0)
  const parked = key.rotation.z
  assert.equal(parked, 0)
  kit.update(.5, 12)
  assert.notEqual(key.rotation.z, parked)
  kit.dispose()
})

test('A8: mesh count and hierarchy are identical after 100 hits, with no deformation', () => {
  for (const car of cars) for (const seated of [false, true]) {
    const kit = makeSoapbox(car, { seated })
    const before = shape(kit.root)
    const count = meshCount(kit.root)
    for (let i = 0; i < 100; i++) {
      kit.hit(.2 + (i % 7) / 6, i % 2 ? 1 : -1)
      kit.update(1 / 30, 14 - i % 5)
    }
    assert.equal(meshCount(kit.root), count)
    assert.deepEqual(shape(kit.root), before)
    kit.dispose()
  }
})

test('A8: a hit is upright again within 1.5 s and the dizzy overlay ends within 3 s', () => {
  const kit = makeSoapbox(cars[0])
  const sway = reach(kit.root, 'Sway')
  const stars = reach(kit.root, 'Dizzy stars')
  assert.equal(stars.visible, false)
  kit.hit(1, 1)
  let moved = 0
  for (let t = 0; t < 1.5; t += 1 / 60) {
    kit.update(1 / 60, 0)
    moved = Math.max(moved, tilt(sway))
    if (t < .5) assert.equal(stars.visible, true)
  }
  assert.ok(moved > .05, 'a hit visibly hops and tips the toy')
  kit.update(1 / 60, 0)
  assert.ok(tilt(sway) < 1e-9, 'upright by 1.5 s')
  for (let t = 0; t < 1.5; t += 1 / 60) kit.update(1 / 60, 0)
  assert.equal(stars.visible, false)
  kit.dispose()
})

test('A8: a pile-up of hits never shows the overlay for more than 3 s in a row', () => {
  const kit = makeSoapbox(cars[0])
  const stars = reach(kit.root, 'Dizzy stars')
  let run = 0, longest = 0
  for (let step = 0; step < 8 * 60; step++) {
    if (step % 30 === 0 && step < 6 * 60) kit.hit(.8, 1)
    kit.update(1 / 60, 0)
    run = stars.visible ? run + 1 / 60 : 0
    longest = Math.max(longest, run)
  }
  assert.ok(longest <= 3 + 1e-6 && longest > 2.5, `overlay ran ${longest.toFixed(2)} s`)
  assert.equal(stars.visible, false)
  kit.dispose()
})

test('reduced motion keeps the toy still through a hit', () => {
  const kit = makeSoapbox(cars[0])
  const sway = reach(kit.root, 'Sway')
  kit.hit(1, -1)
  let moved = 0
  for (let t = 0; t < 1; t += 1 / 60) {
    kit.update(1 / 60, 0, false)
    moved = Math.max(moved, tilt(sway))
  }
  assert.equal(moved, 0)
  kit.dispose()
})

test('the toy declares itself a car to the prop lint', () => {
  const kit = makeSoapbox(cars[0])
  assert.equal(kit.root.userData.propClass, 'car')
  kit.dispose()
})
