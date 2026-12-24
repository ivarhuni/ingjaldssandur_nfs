import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { CameraMotion } from '../src/camera-motion'
import { cars, makeTune } from '../src/cars'
import { Cockpit, type CockpitFrame } from '../src/cockpit'
import { mapScreen } from '../src/cockpit/fittings'
import { CentreScreen } from '../src/cockpit/instruments'
import type { RearView } from '../src/cockpit/mirror'
import { quietReading, signOf, type Reading } from '../src/cockpit/signals'
import { flightFrame } from '../src/item-flight'
import { Race } from '../src/race'
import { applyReaction, pressCar, type ReactionMark } from '../src/reaction-pose'
import { Motion } from '../src/replay'
import { Stage } from '../src/stage'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import type { Racer } from '../src/types'
import { makeVehicle } from '../src/vehicle'

// What the driver sees from the seat while the race does things to the car.

const brekka = racingTracks.find(t => t.id === 'brekka')!
const sit = (id: string) => {
  const car = cars.find(c => c.id === id)!, vehicle = makeVehicle(car, makeTune(car))
  vehicle.root.updateMatrixWorld(true)
  return { car, vehicle, cockpit: Cockpit.for(car, vehicle)! }
}
const frame = (reading: Partial<Reading> = {}, steer = 0): CockpitFrame => ({
  player: { steer, speed: reading.speed ?? 0, yaw: 0 } as Racer, track: brekka, reading: { ...quietReading(), field: 12, ...reading },
  dots: [], bend: 0, slide: 0, slip: 0, motion: true, wet: 0, time: 0,
})
/** Where the needles stand, 0 to 1 of their dials. */
const needles = (root: T.Object3D) => {
  const out: number[] = []
  root.traverse(o => { if (o.name === 'Needle') out.push((.75 - o.parent!.rotation.z / Math.PI) / 1.5) })
  return out
}
const lampsOf = (c: Cockpit) => (c as unknown as { fit: { bench: { light: { signs: { value: number[] } } } } }).fit.bench.light.signs.value

test('whoever takes the seat in the middle of a race sees the speed there is, and no alarm', () => {
  const { cockpit } = sit('cx30')
  cockpit.reset()
  for (const speed of [0, 30]) {
    cockpit.show(true)
    for (let i = 0; i < 50; i++) {
      cockpit.update(1 / 60, frame({ speed, time: 20 + i / 60 }))
      const [shown] = needles(cockpit.root)
      assert.ok(Math.abs(shown - speed * 3.6 / 240) < .02, 'after ' + (i + 1) + ' pictures at ' + speed + ' m/s the needle stands at ' + shown * 240)
      assert.ok(lampsOf(cockpit)[signOf('rocket')] < .01)
    }
    cockpit.show(false)
  }
  // On the grid the needles still swing over their dials as the key is turned.
  cockpit.reset()
  cockpit.show(true)
  for (let i = 0; i < 49; i++) cockpit.update(1 / 60, frame())
  assert.ok(needles(cockpit.root)[0] > .9)
})

test('the gauges on the pillar go on while the other half of the screen is drawn', () => {
  const run = (split: boolean) => {
    const { cockpit } = sit('lancer'), before = needles(cockpit.root).length
    assert.ok(before >= 4, before + ' needles')
    cockpit.reset()
    for (let i = 0; i < 120; i++) {
      cockpit.show(true)
      cockpit.update(1 / 60, frame({ rpm: 4000, drift: .6, time: i / 60 }))
      if (split) cockpit.show(false, true)
    }
    return needles(cockpit.root)
  }
  const alone = run(false), split = run(true)
  alone.forEach((n, i) => assert.ok(Math.abs(n - split[i]) < 1e-6, 'needle ' + i + ': ' + split[i] + ' for ' + n))
  assert.ok(split.some(n => Math.abs(n - .6) < .05), 'the slide: ' + split)
})

test('the picture from behind does not come back with a warning that is over', () => {
  const { cockpit } = sit('cx30'), bench = (cockpit as unknown as { fit: { bench: Parameters<typeof mapScreen>[0] } }).fit.bench, mount = new T.Group()
  const { warn } = mapScreen(bench, mount, '#ffffff', .2, { glass: () => new T.MeshBasicMaterial(), alarm: { value: 0 } } as unknown as RearView, false)
  const rear = mount.getObjectByName('Rear camera')!, quiet = quietReading()
  warn(1 / 60, { ...quiet, danger: true }, false)
  assert.ok(rear.visible)
  warn(1 / 60, quiet, false)
  assert.ok(rear.visible, 'it stays on for a moment')
  // The driver looks from outside for a while, and comes back.
  warn(1 / 60, quiet, true)
  assert.ok(!rear.visible)
})

const upright = (o: T.Object3D) => new T.Vector3(0, 1, 0).applyQuaternion(o.getWorldQuaternion(new T.Quaternion())).y

test('the hot spring turns the car over once, and the eyes go round with it without a jump', () => {
  const { car, vehicle, cockpit } = sit('cx30'), lens = new T.PerspectiveCamera(60, 16 / 9), was = new T.Quaternion(), body = new T.Quaternion()
  let worst = 0, over = false
  for (const side of [-1, 1] as const) {
    const mark: ReactionMark = { kind: 'flip', pose: 'soar', soft: false, side, power: 1, seed: 138 }
    for (let i = 0; i < 400; i++) {
      vehicle.root.position.set(0, 0, 0)
      vehicle.root.quaternion.identity()
      applyReaction(vehicle.root, mark, i / 120, { distance: 300, lateral: 0, car }, brekka, 0, true, false)
      vehicle.root.updateMatrixWorld(true)
      cockpit.place(lens, true)
      cockpit.rise()
      // It turns about a leaning axis, so its roof never points straight down.
      over ||= upright(vehicle.root) < -.5
      if (i) worst = Math.max(worst, lens.quaternion.angleTo(was) - 1.7 * vehicle.root.quaternion.angleTo(body))
      was.copy(lens.quaternion); body.copy(vehicle.root.quaternion)
    }
  }
  assert.ok(over, 'it goes over')
  assert.ok(worst < .3 * Math.PI / 180, 'a jump of ' + worst * 180 / Math.PI + ' degrees')
  // In a bend on a slope the neck holds the head up as before.
  vehicle.root.quaternion.setFromAxisAngle(new T.Vector3(0, 0, 1), .2)
  cockpit.place(lens, false)
  assert.ok(Math.abs(new T.Euler().setFromQuaternion(lens.quaternion, 'YXZ').z - .11) < .003)
})

test('flat as a waffle or small as an elf, the driver sits in a whole cabin and the others see it as it is', () => {
  const { vehicle, cockpit } = sit('cx30'), lens = new T.PerspectiveCamera(60, 16 / 9), waffle: ReactionMark = { kind: 'flip', pose: 'waffle', soft: false, side: 1, power: 1, seed: 3 }
  cockpit.place(lens, false)
  cockpit.rise()
  const eye = lens.position.clone(), size = new T.Vector3(), root = vehicle.root
  assert.ok(flightFrame(waffle, 1).squash > .8)
  for (const [mark, small] of [[waffle, 1], [null, .42]] as const) {
    pressCar(root, mark, 1, true, 1, small)
    const pressed = root.scale.clone()
    assert.ok(pressed.y < .5)
    cockpit.place(lens, false)
    root.updateMatrixWorld(true)
    assert.ok(lens.position.distanceTo(eye) < 1e-6, 'eyes at ' + lens.position.y + ' instead of ' + eye.y)
    assert.ok(cockpit.root.getWorldScale(size).distanceTo(new T.Vector3(1, 1, 1)) < 1e-6)
    cockpit.rise()
    assert.ok(root.scale.equals(pressed))
  }
})

test('the shutter knows for each driver what stood still: a cabin that is whole for one and flat for the other', () => {
  const motion = new CameraMotion(), root = new T.Group(), lenses = [0, 1].map(i => { const c = new T.PerspectiveCamera(60, 1); c.position.set(i * 4 - 2, 1, 9); c.updateMatrixWorld(true); return c })
  for (let i = 0; i < 4; i++) {
    for (const lens of [0, 1] as const) {
      root.scale.set(1, lens ? .13 : 1, 1)
      root.updateMatrixWorld(true)
      const seen = motion.measure(lens, lenses[lens], 1 / 60, 1 / 100, [{ root }])
      if (!i) continue
      // Nothing moves, so the car's past is where its present is.
      assert.equal(seen.bodies.length, i > 1 ? 1 : seen.bodies.length)
      for (const b of seen.bodies) new T.Matrix4().multiplyMatrices(b.gone, b.inside).elements.forEach((n, k) => assert.ok(Math.abs(n - seen.past.elements[k]) < 1e-6))
    }
    motion.settle()
  }
})

test('an elf-small car is small in the picture too, and grows between two ticks', () => {
  const race = new Race(brekka, cars[0], makeTune(cars[0]), true, 'club', 1), motion = new Motion(race)
  assert.equal(motion.view(1).player.small, 1)
  race.player.small = .42
  assert.ok(Math.abs(motion.view(.5).player.small - .71) < 1e-9)
  motion.beforeTick()
  assert.equal(motion.view(.5).player.small, .42)
})

test('one block for everybody in the race lights up for the place one holds, up to the twelfth', () => {
  const was = Object.getOwnPropertyDescriptor(globalThis, 'document'), path = Object.getOwnPropertyDescriptor(globalThis, 'Path2D')
  const bars: { ink: unknown, x: number, wide: number }[] = []
  const pen = new Proxy({} as Record<string | symbol, unknown>, {
    get: (own, key) => key === 'fillRect' ? (x: number, _y: number, wide: number) => bars.push({ ink: own.fillStyle, x, wide })
      : key === 'measureText' ? (s: string) => ({ width: s.length * 74 })
      : String(key).startsWith('create') ? () => ({ addColorStop() {} }) : key in own ? own[key] : () => {},
    set: (own, key, value) => { own[key] = value; return true },
  })
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => ({ getContext: () => pen }) } })
  Object.defineProperty(globalThis, 'Path2D', { configurable: true, value: class { lineTo() {} moveTo() {} } })
  try {
    for (const field of [2, 6, 12]) for (let place = 1; place <= field; place++) {
      const screen = new CentreScreen('#12ab34')
      bars.length = 0
      screen.update(1, brekka, [], undefined, 0, { ...quietReading(), place, field })
      const blocks = bars.filter(b => b.ink === '#2a3644' || b.ink === '#ffd23a' || (b.ink === '#12ab34' && b.wide !== 6)), lit = blocks.filter(b => b.ink !== '#2a3644')
      assert.equal(blocks.length, field)
      assert.equal(lit.length, 1, 'place ' + place + ' of ' + field)
      assert.equal(blocks.indexOf(lit[0]), place - 1)
      for (const [i, b] of blocks.entries()) assert.ok(b.x + b.wide <= (blocks[i + 1]?.x ?? 760), 'block ' + i + ' of ' + field)
      screen.dispose()
    }
  } finally {
    for (const [key, d] of [['document', was], ['Path2D', path]] as const) if (d) Object.defineProperty(globalThis, key, d); else delete (globalThis as Record<string, unknown>)[key]
  }
})

test('each seat of a split screen has its own colours on the map, and the wipers go by the weather of the race', () => {
  const race = new Race(brekka, cars[0], makeTune(cars[0]), true, 'club'), other = race.racers[1]
  const view = { track: race.track, countdown: 0, time: 3, impact: 0, drifting: false }
  const stage = Object.assign(Object.create(Stage.prototype), { p: { winter: true }, cabinCold: false, cabinNight: 0 }) as { cabinNote(...a: unknown[]): CockpitFrame }
  for (const [racer, paint] of [[race.player, '#ac0922'], [other, '#2f8f4e']] as const) Object.assign(racer, { car: { ...racer.car, paint } })
  const top = stage.cabinNote({ ...view, racers: [race.player, other], player: race.player }, undefined, makeTrackFrame(), true)
  assert.deepEqual(top.dots.map(d => [d.self, d.paint]), [[true, '#ac0922'], [false, '#2f8f4e']])
  // A race of the story in summer, though the last quick race was in winter.
  assert.equal(top.reading.cold, false)
  const bottom = stage.cabinNote({ ...view, racers: [other, race.player], player: other }, undefined, makeTrackFrame(), true)
  assert.deepEqual(bottom.dots.map(d => [d.self, d.paint]), [[true, '#2f8f4e'], [false, '#ac0922']])
})
