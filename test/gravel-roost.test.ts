import assert from 'node:assert/strict'
import test from 'node:test'
import type { InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three'
import { cars, makeTune } from '../src/cars'
import { activateGraphics, type Tier } from '../src/graphics'
import { Race } from '../src/race'
import { makeSpray } from '../src/spray'
import { withOpenSides } from '../src/open-track'
import { racingTracks, tracks } from '../src/tracks'
import { road624 } from '../src/road-624'

type Layer = Mesh<InstancedBufferGeometry, ShaderMaterial>
const farm = withOpenSides(racingTracks.find(t => t.id === 'brekka')!, false)
const car = cars.find(c => c.id === 'cx30')!
test.afterEach(() => activateGraphics({ quality: 'low' }))

function run(yaw: number, winter: boolean, motion = true, hz = 60, particles: Tier = 'high') {
  activateGraphics({ quality: 'low', graphics: { particles } })
  const spray = makeSpray(farm, 'sunset', motion, undefined, winter)
  const race = new Race(farm, car, makeTune(car), false, 'club', 1)
  race.countdown = 0
  race.drifting = !!yaw
  Object.assign(race.player, { yaw, speed: 42, lateral: 0 })
  for (let i = 0; i <= hz; i++) {
    race.player.distance = 110 + 42 * i / hz
    spray.update(1 / hz, race)
  }
  const layer = (kind: string) => spray.root.getObjectByName('Wheel effect ' + kind) as Layer
  const cloud = layer('CLOUD'), print = layer('PRINT')
  const { birth, motion: velocity, shape, shade } = cloud.geometry.attributes
  const wheels = [-1,1].map(() => ({ count: 0, out: 0, lift: 0, density: 0 }))
  for (let i = 0; i < cloud.geometry.instanceCount; i++) {
    const distance = 110 + 42 * (birth.getW(i) - 1 / hz)
    const { position, right } = farm.at(distance)
    // Project back onto each wheel, accounting for the yawed rear axle.
    const delta = (birth.getX(i) - position.x) * right.x + (birth.getZ(i) - position.z) * right.z
    const side = Math.sign(delta + 1.36 * Math.sin(yaw))
    const wheel = wheels[side < 0 ? 0 : 1]
    wheel.count++
    wheel.out += side * (velocity.getX(i) * right.x + velocity.getZ(i) * right.z)
    wheel.lift += shape.getZ(i)
    wheel.density += shade.getW(i)
  }
  for (const w of wheels) {
    assert.ok(w.count > 30)
    w.out /= w.count
    w.lift /= w.count
    w.density /= w.count
  }
  return { wheels, cloud, print, count: cloud.geometry.instanceCount }
}

test('dry High slides lift the outside fan on either lock with no extra billboards', () => {
  for (const winter of [false,true]) for (const direction of [-1,1]) {
    const drift = run(direction * .28, winter)
    const quiet = run(direction * .28, winter, false)
    const outer = direction > 0 ? 0 : 1
    const fan = drift.wheels[outer], inside = drift.wheels[1 - outer]
    assert.ok(fan.out > inside.out + 8)
    assert.ok(fan.out > quiet.wheels[outer].out + 4)
    assert.ok(fan.lift > quiet.wheels[outer].lift * 1.16)
    assert.ok(fan.density > quiet.wheels[outer].density * 1.3)
    assert.equal(drift.count, quiet.count)
    assert.equal(drift.cloud.geometry.index!.count, 6)
    assert.equal(drift.cloud.geometry.attributes.birth.count, 448)
  }
})

test('snow and gravel share the same track geometry, with powder lips only on High winter gravel', () => {
  const summer = run(0,false)
  const winter = run(0,true)
  assert.equal(summer.print.material.defines.POWDER,undefined)
  assert.equal(winter.print.material.defines.POWDER,1)
  assert.equal(run(0,true,true,60,'medium').print.material.defines.POWDER,undefined)
  assert.deepEqual(summer.print.geometry.attributes.birth.array, winter.print.geometry.attributes.birth.array)
  assert.equal(summer.count, winter.count)
  for (const hz of [30,120]) {
    const other = run(0,true,true,hz)
    assert.ok(Math.abs(winter.count - other.count) <= 2)
  }
})

test('fresh ruts join end to end along both yawed rear contacts at mixed frame rates', () => {
  activateGraphics({ quality: 'high' })
  const spray = makeSpray(farm, 'day')
  const race = new Race(farm, car, makeTune(car), false, 'club', 1)
  race.countdown = 0
  race.drifting = true
  const print = spray.root.getObjectByName('Wheel effect PRINT') as Layer
  const { birth, motion, shape, shade } = print.geometry.attributes
  const paths: [number, number][][] = [[], []]
  let distance = 325 // dry approach, before the first jump
  for (let n = 0; n < 54; n++) {
    const dt = 1 / [30, 60, 120][n % 3]
    distance += 40 * dt
    const yaw = .39 * Math.sin(.13 * n), lateral = 1.2 * Math.cos(.09 * n)
    Object.assign(race.player, { distance, lateral, yaw, speed: 40 })
    spray.update(dt, race)
    const { position, right, forward } = farm.at(distance)
    for (const side of [-1, 1]) {
      // Rotate the actual CX-30 rear axle into the road frame.
      const contact = position.clone().addScaledVector(right, lateral)
        .addScaledVector(forward, -1.36 * Math.cos(yaw) - .82 * side * Math.sin(yaw))
        .addScaledVector(right, -1.36 * Math.sin(yaw) + .82 * side * Math.cos(yaw))
      paths[side > 0 ? 1 : 0].push([contact.x, contact.z])
    }
  }
  const count = print.geometry.instanceCount
  assert.ok(count > 2 * .9 * 40 * 54 / 60 / .45 / 2)
  // Each wheel's prints form one chain: every print but the first starts
  // exactly where an earlier one ended, with the same heading and time.
  let firsts = 0
  for (let k = 0; k < count; k++) {
    let previous = -1
    for (let j = 0; j < k; j++) {
      if (motion.getX(j) === birth.getX(k) && motion.getZ(j) === birth.getZ(k)) previous = j
    }
    if (previous < 0) {
      firsts++
      continue
    }
    assert.equal(shape.getX(k), shape.getZ(previous))
    assert.equal(shape.getY(k), shape.getW(previous))
    assert.ok(Math.abs(birth.getW(k) + shade.getW(k) - birth.getW(previous)) < 1e-6)
    assert.ok(shade.getW(k) < 0, 'soft gravel prints carry their time span')
  }
  assert.equal(firsts, 2)
  // Every print ends on its wheel's path, one spacing of travel on.
  for (let k = 0; k < count; k++) {
    const x = motion.getX(k), z = motion.getZ(k)
    const onPath = paths.some(path => path.some(([bx, bz], m) => {
      if (!m) return false
      const [ax, az] = path[m - 1]
      const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz)
      const along = ((x - ax) * dx + (z - az) * dz) / length
      const across = ((x - ax) * dz - (z - az) * dx) / length
      return Math.abs(across) < 1e-4 && along > -1e-4 && along < length + 1e-4
    }))
    assert.ok(onPath, String(k))
    const chord = Math.hypot(x - birth.getX(k), z - birth.getZ(k))
    assert.ok(chord > .43 && chord < .4501, String(chord))
  }
})

test('only the fast, lightly loaded player wake parts in High summer sunlight', () => {
  // Sunset keeps full opacity. It shares the same road and random stream,
  // so every cloud and stone can be matched including the AI plume.
  function compare({ speed = 48, brake = false, drift = false, winter = false, animate = true,
    driver = car, particles = 'high' as Tier, track = farm, playerPack = true } = {}) {
    // The wheel pools carry the dust below High shading. There it is air (air-field.ts).
    activateGraphics({ quality: 'low', graphics: { particles } })
    const race = new Race(track, driver, makeTune(driver), false, 'club')
    race.countdown = 0
    race.drifting = drift
    const pair = (['day', 'sunset'] as const).map(light => makeSpray(track, light, true, undefined, winter, playerPack))
    for (let n = 0; n <= 24; n++) {
      Object.assign(race.player, { distance: 110 + n * speed / 60, lateral: 0, speed, brake })
      if (race.racers[1]) Object.assign(race.racers[1], { distance: 150 + n * speed / 60, lateral: 0, speed })
      for (const spray of pair) spray.update(1 / 60, race, animate)
    }
    const layers = (kind: string) => pair.map(({ root }) => (root.getObjectByName('Wheel effect ' + kind) as Layer).geometry)
    for (const [day, dusk] of [layers('CLOUD'), layers('CHIP')]) {
      assert.ok(day.instanceCount > 0)
      assert.equal(day.instanceCount, dusk.instanceCount)
      for (const key of ['birth', 'motion', 'shape']) {
        const a = day.attributes[key], b = dusk.attributes[key]
        for (let i = 0; i < day.instanceCount; i++) for (let j = 0; j < 4; j++)
          assert.equal(a.getComponent(i, j), b.getComponent(i, j))
      }
    }
    const [day, dusk] = layers('CLOUD')
    return Array.from({ length: day.instanceCount }, (_, i) =>
      Math.round(100 * day.attributes.shade.getW(i) / dusk.attributes.shade.getW(i)))
  }
  const cruise = compare()
  assert.equal(cruise[0], 65)
  assert.deepEqual(new Set(cruise), new Set([65, 100]))
  assert.deepEqual(new Set(compare({ speed: 20 })), new Set([94, 100]))
  for (const options of [{ speed: 10 }, { brake: true }, { drift: true }, { winter: true }, { animate: false },
    { playerPack: false }, { track: road624 }, { track: tracks.find(t => t.id === 'brekka')! },
    { driver: cars.find(c => c.id === 'massey')! }, { particles: 'medium' as const }, { particles: 'low' as const }])
    assert.deepEqual(new Set(compare(options)), new Set([100]))
})
