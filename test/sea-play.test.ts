import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { road624 } from '../src/road-624'
import { SeaCraft } from '../src/sea-craft'
import { SeaDrive } from '../src/sea-drive'
import { Floater } from '../src/sea-float'
import { SeaIsle } from '../src/sea-isle'
import { homeward, lead } from '../src/sea-lead'
import { openStrand, strand } from '../src/sea-play'
import { SeaWaves, seaPoint, seaWeather } from '../src/sea-waves'
import { terrainFor } from '../src/terrain-height'
import { makeTrailVehicle } from '../src/trail-vehicles'
import type { Drive } from '../src/types'
import { makeVehicle } from '../src/vehicle'

const land = terrainFor(road624)
function bay(light: 'day' | 'rain' = 'day') {
  const waves = new SeaWaves(land.shoreline, seaWeather[light])
  const sea = { now: 40, read: (x: number, z: number, t: number, o = seaPoint()) => waves.read(x, z, t, o), depth: () => 8, offshore: (x: number, z: number) => waves.offshore(x, z) }
  waves.at(sea.now)
  return { waves, sea }
}
const hands = (o: Partial<Drive> = {}): Drive => ({ steer: 0, throttle: 1, brake: 0, clutch: 0, boost: false, handbrake: false, shiftUp: false, shiftDown: false, reset: false, ...o })

function sail(light: 'day' | 'rain', seconds: number, input: Partial<Drive>, start: { off: number, yaw: number, speed: number }, frame = 1 / 60) {
  const { waves, sea } = bay(light), boat = new SeaDrive(sea), x = -600, z = land.shoreline(x) - start.off
  boat.launch(x, waves.height(x, z, sea.now), z, start.yaw, start.speed, 0)
  let highest = 0, longest = 0, lowest = Infinity
  for (let i = 0; i < seconds / frame; i++) {
    waves.at(sea.now)
    boat.update(frame, hands(input))
    sea.now += frame
    highest = Math.max(highest, boat.y - boat.level); longest = Math.max(longest, boat.air); lowest = Math.min(lowest, boat.y - boat.level)
    assert.ok(Number.isFinite(boat.x + boat.y + boat.z + boat.pitch + boat.roll))
  }
  return { boat, highest, longest, lowest }
}

test('a child who holds only W flies over the waves and never goes under', () => {
  for (const light of ['day', 'rain'] as const) {
    const { boat, highest, longest, lowest } = sail(light, 16, {}, { off: 60, yaw: 0, speed: 12 })
    assert.ok(boat.speed > 24, light + ' ' + boat.speed)
    assert.ok(highest > .5 && highest < 7, light + ' top ' + highest)
    assert.ok(longest > .4 && longest < 2.2, light + ' air ' + longest)
    assert.ok(lowest > -1.3, light + ' low ' + lowest)
    assert.ok(Math.abs(boat.pitch) < .7 && Math.abs(boat.roll) < .7)
  }
})
test('a turn keeps its speed and boost is faster than the engine', () => {
  const turned = sail('day', 6, { steer: 1 }, { off: 320, yaw: 0, speed: 25 }).boat
  assert.ok(Math.hypot(turned.vx, turned.vz) > 18)
  assert.ok(Math.abs(turned.yaw) > 4)
  const plain = sail('day', 4, {}, { off: 260, yaw: 0, speed: 25 }).boat, boosted = sail('day', 4, { boost: true }, { off: 260, yaw: 0, speed: 25 }).boat
  assert.ok(boosted.speed > plain.speed + 6)
  assert.ok(boosted.nitro < plain.nitro)
})
test('it dives, flies out again further on and lands the right way up', () => {
  const { waves, sea } = bay(), boat = new SeaDrive(sea), x = -600, z = land.shoreline(x) - 260
  boat.launch(x, waves.height(x, z, sea.now), z, 0, 24, 0)
  let deepest = 0, highest = 0, plunged = 0, breached = 0, stunts = 0, turned = 0
  for (let i = 0; i < 60 * 9; i++) {
    waves.at(sea.now)
    boat.update(1 / 60, hands({ item: i > 60 && i < 70, steer: i > 60 && i < 260 ? .6 : 0 }))
    sea.now += 1 / 60
    deepest = Math.max(deepest, boat.below); highest = Math.max(highest, boat.y - boat.level); turned = Math.max(turned, Math.abs(boat.tumble))
    plunged += Number(boat.plunged > 0); breached += Number(boat.breached > 0); stunts += boat.stunts
  }
  assert.ok(deepest > 1.5 && deepest < 4, 'deep ' + deepest)
  assert.ok(highest > 3 && highest < 9, 'high ' + highest)
  assert.deepEqual([plunged, breached, stunts], [1, 1, 1])
  assert.ok(turned > 5)
  assert.deepEqual([boat.tumble, boat.flip, boat.submerged], [0, 0, false])
  assert.ok(boat.speed > 18)
})
test('whoever comes roughly the right way is led through the tunnel, and nobody through the rock', () => {
  const { waves, sea } = bay(), at = land.shoreline(-640) - 352, isle = new SeaIsle({ ...sea, height: () => 0, splash() {} } as never, -640, at, -.35, {})
  for (const [side, yaw] of [[0, -.35], [9, -.35], [-14, -.25], [5, -.6]]) {
    const boat = new SeaDrive(sea), back = 95, x = -640 + Math.sin(.35) * back + Math.cos(.35) * side, z = at + Math.cos(.35) * back - Math.sin(.35) * side
    boat.launch(x, waves.height(x, z, sea.now), z, yaw, 22, 0)
    let inside = false
    for (let i = 0; i < 60 * 8; i++) {
      waves.at(sea.now)
      isle.guide(boat, 1 / 60)
      boat.update(1 / 60, hands(), isle.ground)
      sea.now += 1 / 60
      assert.ok(isle.ground(boat.x, boat.z) < boat.y + 1, 'in the rock')
      if ((boat.x + 640) ** 2 + (boat.z - at) ** 2 < 25) inside = true
    }
    assert.ok(inside, side + ' ' + yaw + ' missed the tunnel: ' + (boat.x + 640) + ' ' + (boat.z - at))
    assert.ok((boat.x + 640) ** 2 + (boat.z - at) ** 2 > 40 ** 2, 'it goes on')
  }
})
test('a boat that comes in anywhere near is led over the ramp and on through the tunnel by W alone', () => {
  const { waves, sea } = bay(), at = land.shoreline(-600), isle = new SeaIsle({ ...sea, height: () => 0, splash() {} } as never, -600, at - 356, 0, {}), ramp = { x: -600, z: at - 215, yaw: 0, reach: 125, wide: 32, both: false }
  for (const x of [-622, -606, -588]) {
    const boat = new SeaDrive(sea), z = at - 80
    boat.launch(x, waves.height(x, z, sea.now), z, .06, 20, 0)
    let over = false, inside = false
    for (let i = 0; i < 60 * 14; i++) {
      waves.at(sea.now)
      isle.guide(boat, 1 / 60); lead(boat, ramp, 1 / 60)
      boat.update(1 / 60, hands(), isle.ground)
      sea.now += 1 / 60
      if (Math.abs(boat.z - ramp.z) < 3 && Math.abs(boat.x - ramp.x) < 2.6) over = true
      if (Math.abs(boat.z - isle.z) < 4) inside ||= Math.abs(boat.x - isle.x) < 4.3
    }
    assert.deepEqual([over, inside], [true, true], 'from ' + x)
  }
})
test('the boat goes the same way whatever the picture rate', () => {
  const a = sail('day', 5, { steer: .4 }, { off: 200, yaw: 0, speed: 20 }, 1 / 60).boat, b = sail('day', 5, { steer: .4 }, { off: 200, yaw: 0, speed: 20 }, 1 / 30).boat
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 3)
})
test('a car may run into the sea from the strand, but not into the river or off a cliff', () => {
  const open = openStrand(land), x = -600, z = land.shoreline(x)
  assert.ok(strand(land, x))
  assert.equal(land.wet(x, z - 8), true)
  assert.equal(open.wet(x, z - 8), false)
  assert.equal(open.wet(x, z - 60), true)
  assert.equal(strand(land, 400), false)
  const river = land.streams[0].points.at(-20)!
  if (land.wet(river.x, river.z)) assert.equal(open.wet(river.x, river.z), true)
})
test('what floats comes to rest on the water and its mooring brings it back', () => {
  const { waves, sea } = bay()
  const buoy = new Floater(-600, land.shoreline(-600) - 200, { ride: .1, stiff: 26, calm: 3.2, flat: .3, drift: .5, moor: .35 })
  buoy.step(sea as never, 0, sea.now)
  buoy.knock(9, 0, 2)
  for (let i = 0; i < 60 * 25; i++) { waves.at(sea.now); buoy.step(sea as never, 1 / 60, sea.now); sea.now += 1 / 60 }
  assert.ok(Math.hypot(buoy.x - buoy.homeX, buoy.z - buoy.homeZ) < 3)
  assert.ok(Math.abs(buoy.y - waves.height(buoy.x, buoy.z, sea.now)) < .7)
})
test('every machine unfolds into a boat of its own and folds back to exactly the car it was', () => {
  const bike = cars.find(car => car.id === 'motorbike')!, still = { dt: 1 / 60, seconds: 1, speed: 10, throttle: 1, steer: 0, boost: false, air: 0 }, names = new Set<string>()
  const all = [...cars.map(car => ({ id: car.id as string, car, model: makeVehicle(car, makeTune(car)) })), ...(['quad', 'six'] as const).map(id => ({ id: id as string, car: bike, model: makeTrailVehicle(id, bike, makeTune(bike), () => 0) }))]
  for (const { id, car, model } of all) {
    const craft = new SeaCraft(model, car, id), hubs = model.root.children.filter(node => node instanceof T.Group && node !== model.lamps.frame && node !== craft.root)
    names.add(craft.form.name[0])
    const pose = () => { model.update(1 / 60, 0, 0, false, false, false); return hubs.map(h => [...h.position.toArray(), h.rotation.x, h.rotation.y, h.rotation.z]) }
    const before = pose()
    craft.pose(0, still)
    assert.equal(craft.root.visible, false, id)
    for (let o = 0; o <= 1.0001; o += .05) { pose(); craft.pose(Math.min(1, o), still) }
    assert.equal(craft.root.visible, true, id)
    model.root.updateMatrixWorld(true)
    const box = new T.Box3().setFromObject(craft.root), size = box.getSize(new T.Vector3())
    assert.ok(size.z > 2.4 && size.z < 9 && size.x > .9 && size.x < 4.6 && box.min.y > -1.4, id + ' ' + size.toArray())
    assert.ok(craft.jets.length > 0, id)
    for (let o = 1; o >= -.0001; o -= .05) { pose(); craft.pose(Math.max(0, o), still) }
    pose(); craft.pose(0, still)
    assert.equal(craft.root.visible, false, id)
    const after = hubs.map(h => [...h.position.toArray(), h.rotation.x, h.rotation.y, h.rotation.z])
    before.forEach((a, i) => a.forEach((v, k) => assert.ok(Math.abs(v - after[i][k]) < 1e-6, id + ' wheel ' + i + ' ' + k)))
  }
  assert.equal(names.size, all.length)
})

test('seven hundred metres out the helm turns home in a wide arc without slowing, and W alone reaches the strand', () => {
  const { waves, sea } = bay(), boat = new SeaDrive(sea), x = -920, shore = land.shoreline(x), z = shore - 640
  boat.launch(x, waves.height(x, z, sea.now), z, 0, 24, 0)
  let homing = false, farthest = 0, slowest = Infinity, home = false
  for (let i = 0; i < 60 * 90 && !home; i++) {
    const off = sea.offshore(boat.x, boat.z)
    waves.at(sea.now)
    if (off > 700) homing = true
    if (homing) homing = homeward(boat, { x, z: shore + 12 }, 1 / 60) || off > 700
    boat.update(1 / 60, hands())
    sea.now += 1 / 60
    farthest = Math.max(farthest, off)
    if (i > 120) slowest = Math.min(slowest, Math.hypot(boat.vx, boat.vz))
    home = i > 600 && off < 12
  }
  assert.ok(home, 'home')
  assert.ok(farthest > 700 && farthest < 860, 'out to ' + farthest)
  assert.ok(slowest > 15, 'never slower than ' + slowest)
})
