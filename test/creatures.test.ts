import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { horseRow } from '../src/creatures/coats'
import { Drove, lengthOf, stripFor } from '../src/creatures/drove'
import { Fold, lots, type Car, type Home, type Land } from '../src/creatures/flock'
import { Herd } from '../src/creatures/herd'
import { keepPack, packOf } from '../src/creatures/pack'
import { foldsOf, Obstacles, pastureLand, posted, verge } from '../src/creatures/pasture'
import { Beast, Rig, sheepWay } from '../src/creatures/rig'
import { makeScenery } from '../src/scenery'
import { terrainFor } from '../src/terrain-height'
import { racingTracks } from '../src/tracks'
import type { Track } from '../src/types'

const bytes = readFileSync(new URL('../public/animals/sheep.beast', import.meta.url))
const loaded = () => {
  keepPack('sheep', bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
  return packOf('sheep')!
}

// A straight road along z, eighteen metres wide, in a flat field.
const flat: Land = { height: () => 0, roadEdge: x => Math.abs(x) - 9, open: x => Math.abs(x) > 11 }
const home = (x: number, z: number, more: Partial<Home> = {}): Home => ({ x, z, yaw: 0, size: 1.1, coat: new Array(17).fill(0), ...more })
const dry = { rain: false, snow: false, night: false }
const car = (x: number, z: number, speed: number, heading = 0): Car => ({ x, z, vx: Math.sin(heading) * speed, vz: Math.cos(heading) * speed, speed, half: 2.2, wide: .95, tall: 1.45, noseX: Math.sin(heading), noseZ: Math.cos(heading) })
const drive = (c: Car, dt: number) => { c.x += c.vx * dt; c.z += c.vz * dt }
// The body of a sheep reaches about this far from its middle, for each metre of its size.
const touches = (f: Fold, c: Car) => f.sheep.find(({ body: b }) => {
  const rx = b.x - c.x, rz = b.z - c.z
  return Math.abs(rx * c.noseX + rz * c.noseZ) < c.half + .5 * b.size && Math.abs(rx * c.noseZ - rz * c.noseX) < c.wide + .3 * b.size && b.air < c.tall
})

test('no car ever touches a sheep, at any speed and on any line', () => {
  const random = lots(41)
  for (let run = 0; run < 260; run++) {
    const homes = Array.from({ length: 6 }, (_, i) => home(13 + i * 2.4, (random() - .5) * 6, i === 5 ? { lamb: true, mother: 4, size: .6 } : {}))
    const fold = new Fold(flat, homes, run * 97, dry), speed = 3 + 90 * random(), dt = 1 / (30 + 90 * random())
    const cars = [car((run % 2 ? 18 : 0) + (random() - .5) * 14, -160, speed, (random() - .5) * .1), car((random() - .5) * 14, -190, speed * .97)]
    for (let t = 0; t < 420 / speed; t += dt) {
      for (const c of cars) drive(c, dt)
      fold.step(dt, cars)
      for (const c of cars) assert.equal(touches(fold, c), undefined, 'run ' + run + ' at ' + speed.toFixed(0) + ' m/s')
    }
  }
})

test('a car that flies over a flock leaves it standing, one that comes down on it does not', () => {
  for (let seed = 0; seed < 30; seed++) for (const high of [true, false]) {
    const fold = new Fold(flat, [home(14, -2), home(16.5, 0), home(19, 1), home(16, 4)], seed * 13, dry), c = car(16.5, -120, 34)
    let top = 0
    for (let t = 0; t < 7; t += 1 / 60) {
      drive(c, 1 / 60)
      // Off a ramp at -22, as high as it goes over the sheep, or down again among them.
      const s = c.z + 22, long = high ? 48 : 24, y = Math.max(0, 14 * s * (long - s) / (2 * 34 * 34) * (high ? 1.5 : 1))
      c.climb = (y - (c.low ?? 0)) * 60
      c.low = y
      c.tall = 1.45 + y
      fold.step(1 / 60, [c])
      for (const { body: b } of fold.sheep) {
        const rx = b.x - c.x, rz = b.z - c.z
        if (Math.abs(rz) < c.half + .5 * b.size && Math.abs(rx) < c.wide + .3 * b.size) assert.ok(b.air >= c.tall || b.air + b.size < c.low, 'seed ' + seed + (high ? ' over' : ' down') + ', sheep at ' + b.air.toFixed(2) + ', car at ' + y.toFixed(2))
        if (c.low > 1.6 && Math.abs(rz) < 9) top = Math.max(top, b.air)
      }
    }
    if (high) assert.ok(top < 1.2, 'nobody leaps ' + top.toFixed(1) + ' m up into a car in the air')
  }
})

test('a flock beside the road stands where it is, silent and unhurried, whoever drives by', () => {
  for (let seed = 0; seed < 12; seed++) {
    const fold = new Fold(flat, Array.from({ length: 5 }, (_, i) => home(9 + verge + i * 1.7, (i % 2) * 2)), seed * 13 + 1, dry), c = car(-6 + seed, -200, 20 + 3 * seed)
    for (let t = 0; t < 400 / c.speed; t += 1 / 60) {
      drive(c, 1 / 60)
      fold.step(1 / 60, [c])
      assert.equal(fold.mood, 'calm')
      for (const { body: b } of fold.sheep) assert.ok(Math.hypot(b.vx, b.vz) < 1.5 && !b.air, 'seed ' + seed)
    }
  }
})

test('a flock goes off in a line when a car comes through its grass, and returns', () => {
  let left = 0
  for (let seed = 0; seed < 12; seed++) {
    const fold = new Fold(flat, Array.from({ length: 5 }, (_, i) => home(14 + i * 1.7, (i % 2) * 2)), seed * 13 + 1, dry), c = car(11, -120, 40)
    let furthest = 0
    for (let t = 0; t < 12; t += 1 / 60) { drive(c, 1 / 60); fold.step(1 / 60, [c]); furthest = Math.max(furthest, ...fold.sheep.map(s => s.body.x)) }
    if (furthest > 26) left++
    for (let t = 0; t < 70; t += 1 / 60) fold.step(1 / 60, [])
    for (const s of fold.sheep) assert.ok(Math.hypot(s.body.x - s.home.x, s.body.z - s.home.z) < 7)
  }
  assert.ok(left >= 6, left + ' of 12 flocks moved off')
})

test('a restart puts every sheep back and they do the same again', () => {
  const homes = Array.from({ length: 5 }, (_, i) => home(13 + i * 2, i)), fold = new Fold(flat, homes, 77, dry)
  const run = () => {
    const c = car(4, -90, 38)
    for (let t = 0; t < 9; t += 1 / 60) { drive(c, 1 / 60); fold.step(1 / 60, [c]) }
    return fold.sheep.map(s => [s.body.x, s.body.z, s.body.yaw])
  }
  const first = run()
  fold.reset()
  for (const s of fold.sheep) assert.deepEqual([s.body.x, s.body.z], [s.home.x, s.home.z])
  assert.deepEqual(run(), first)
})

test('a hoof on the ground stays where it was put, at a walk, a trot and a gallop', () => {
  const pack = loaded(), rig = new Rig(pack, sheepWay), into = new Float32Array(rig.count * 12), hoof = ['hoofL', 'hoofR', 'toeL', 'toeR'].map(n => pack.bone(n))
  for (const speed of [.45, .9, 2, 4.5, 6]) {
    const b = new Beast(0, 0, .4, 1.1, .3), dt = 1 / 120
    let worst = 0, steps = 0
    const down = [false, false, false, false], at = hoof.map(() => [0, 0])
    for (let i = 0; i < 900; i++) {
      b.vx = Math.sin(b.yaw) * speed
      b.vz = Math.cos(b.yaw) * speed
      b.x += b.vx * dt
      b.z += b.vz * dt
      rig.write(b, dt, () => 0, into, 0)
      if (i < 240) continue
      hoof.forEach((_, k) => {
        const on = !b.foot[7 * k + 6], p = [b.foot[7 * k], b.foot[7 * k + 2]]
        if (on && down[k]) worst = Math.max(worst, Math.hypot(p[0] - at[k][0], p[1] - at[k][1]))
        if (on && !down[k]) steps++
        down[k] = on
        at[k] = p
      })
    }
    assert.ok(steps > 8, speed + ' m/s takes steps')
    assert.ok(worst < .004, speed + ' m/s slides ' + worst.toFixed(3) + ' m between two frames')
    assert.ok(into.every(Number.isFinite))
  }
})

// The same road as a course, for the horses in the field beside it.
const straight = { width: 18, length: 900, seed: 5, at: (d: number) => ({ position: new T.Vector3(0, 0, d), forward: new T.Vector3(0, 0, 1), right: new T.Vector3(-1, 0, 0) }) } as unknown as Track
const seven = ['bay', 'chestnut', 'grey', 'black', 'dun', 'pinto', 'silver'].map(horseRow)

test('the horses graze on when a car goes by: none follows it, none comes near the road', () => {
  const strip = stripFor(straight, flat)!
  assert.ok(lengthOf(strip) > 170)
  for (const speed of [16, 28, 40]) for (let seed = 0; seed < 8; seed++) {
    const drove = new Drove(straight, flat, strip, seven, seed * 17 + 2, dry), c = car(0, strip.from - 200, speed), from = drove.horses.map(h => h.body.z)
    for (let t = 0; t < 420 / speed; t += 1 / 60) {
      drive(c, 1 / 60)
      drove.step(1 / 60, [c])
      for (const { body: b } of drove.horses) {
        assert.ok(Math.abs(b.x) > 11, 'off the road')
        assert.ok(Math.hypot(b.vx, b.vz) < 1.5 && !b.air, 'at a walk')
      }
    }
    drove.reset()
    assert.deepEqual(drove.horses.map(h => h.body.z), from)
  }
})

test('a car that leaves the road and drives through the herd finds only air under them', () => {
  const strip = stripFor(straight, flat)!, random = lots(9)
  for (let run = 0; run < 60; run++) {
    const drove = new Drove(straight, flat, strip, seven, run * 7 + 1, dry), h = drove.horses[run % 7].body, a = 6.28 * random(), speed = 8 + 40 * random(), c = car(h.x - Math.sin(a) * 90, h.z - Math.cos(a) * 90, speed, a)
    for (let t = 0; t < 180 / speed; t += 1 / 60) {
      drive(c, 1 / 60)
      drove.step(1 / 60, [c])
      for (const { body: b } of drove.horses) {
        const rx = b.x - c.x, rz = b.z - c.z
        assert.ok(Math.abs(rx * c.noseX + rz * c.noseZ) > c.half + .9 || Math.abs(rx * c.noseZ - rz * c.noseX) > c.wide + .4 || b.air >= c.tall, 'run ' + run)
      }
    }
  }
})

test('every course has flocks beside it, never on the road and never close to it', () => {
  loaded()
  for (const track of racingTracks) {
    const land = terrainFor(track), farm = makeScenery(track, 'day'), open = pastureLand(land, land.height, new Obstacles([farm], land)), old = posted(farm)
    const folds = foldsOf(track, land, open, farm, { more: true, lambs: true })
    assert.ok(folds.length >= 8, track.id + ' has ' + folds.length + ' flocks')
    assert.ok(folds.some(f => f.homes.some(h => h.lamb)))
    for (const f of folds) for (const h of f.homes) {
      // The few that the farms put out themselves stand where they always did.
      const farmed = old.some(o => Math.hypot(o.x - h.x, o.z - h.z) < 1.3)
      assert.ok(land.roadEdge(h.x, h.z) > (farmed ? 1 : verge), track.id + ' ' + land.roadEdge(h.x, h.z).toFixed(1))
    }
    farm.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose() })
  }
})

test('animals near the lens move with every picture, and far ones take turns', () => {
  const pack = loaded(), moved: number[][] = [], lens = new T.Vector3()
  let now: number[] = []
  const herd = new Herd<Beast>(pack, { count: pack.bones.length, write(a, dt) { a.fresh = false; a.time += dt; now.push(a.x) } }, 40, 'sheep', pack.measure.tall)
  for (let i = 0; i < 40; i++) herd.beasts.push(new Beast(i < 4 ? 6 + i : 150, 0, 0, 1.1, 0))
  for (let n = 0; n < 120; n++) { now = []; herd.update(1 / 120, [lens], () => 0); moved.push(now) }
  assert.equal(moved[0].length, 40, 'everybody has a pose from the start')
  for (const one of moved.slice(1)) {
    assert.equal(one.filter(x => x < 20).length, 4)
    assert.ok(one.length < 4 + 16, one.length + ' at once')
  }
  // Nobody loses time by it.
  for (const a of herd.beasts) assert.ok(Math.abs(a.time - herd.beasts[0].time) < .2, a.time + ' of ' + herd.beasts[0].time)
  // One that the lens jumps to moves at once.
  herd.beasts[30].fresh = true
  herd.update(1 / 120, [lens], () => 0)
  lens.set(148, 0, 0)
  now = []
  herd.update(1 / 120, [lens], () => 0)
  assert.equal(now.filter(x => x === 150).length, 36)
  herd.dispose()
})

test('the next stop of the tour does not take the shadow from under the sheep of all that follow', async () => {
  const { spots } = await import('../src/creatures/afar'), { dispose } = await import('../src/scene-assets'), { Group } = await import('three')
  const picture = (mesh: ReturnType<typeof spots>) => (mesh.material as import('three').MeshBasicMaterial).map!
  const last = spots(4, 'sheep'), scene = new Group().add(last), next = spots(4, 'sheep')
  // This is how a stop goes when the tour goes on: its pixels are let go too.
  dispose(scene, new Set())
  assert.equal(picture(last).image, null)
  for (const mesh of [next, spots(4, 'sheep')]) assert.equal(picture(mesh).image?.width, 32)
})
