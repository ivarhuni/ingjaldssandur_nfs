import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { Breakables } from '../src/arena-breakables'
import { townTowerShapes, townTowerSteps } from '../src/arena-guidance'
import { ArenaRound, arenaDuration, arenaRate, arenaReady, keepTowers, loopCrawl, stuntPoints, towerPoints, townPart, unitPoints } from '../src/arena-sim'
import { deltaE, tapeYellow, tapeZone } from '../src/arena-signal'
import { TownSet } from '../src/arena-town'
import { loftHeight, townPlan, townUnits } from '../src/arena-town-plan'
import { ArenaWorld, airSlide, aimLoop, loopView, penetration } from '../src/arena-world'
import { cars, hasTallCab } from '../src/cars'
import { ArenaEventDigest } from '../src/arena-audio'
import { townFx, wordBox } from '../src/arena-fx'
import type { Car, Drive } from '../src/types'

const idle: Drive = { steer: 0, throttle: 0, brake: 0, clutch: 0, boost: false, handbrake: false, shiftUp: false, shiftDown: false, reset: false }
const gas: Drive = { ...idle, throttle: 1 }
function town(roster: Car['id'][] = ['cx30'], seed = 0) {
  const game = new ArenaRound(roster, 'town', seed)
  game.tick = arenaReady * arenaRate
  return game
}
const step = 1 / arenaRate

test('an airborne car passes over a rival without contact; two grounded cars still collide', () => {
  for (const air of [true, false]) {
    const game = town(['cx30', 'rover'])
    const [me, rival] = game.field
    game.field.slice(2).forEach((d, i) => Object.assign(d, { x: -30 + i * 3, z: 30 }))
    Object.assign(me, { x: 20, z: 20, yaw: 0, vx: 0, vz: 0, y: air ? 2 : 0, vy: 0, air })
    Object.assign(rival, { x: 20.5, z: 20, yaw: 0, vx: 0, vz: 0 })
    game.advance(step, [idle, idle])
    const moved = Math.abs(rival.x - 20.5)
    if (air) assert.ok(moved < .01, 'the rival under a flying car moved ' + moved.toFixed(3))
    else assert.ok(moved > .1, 'grounded cars pushed apart ' + moved.toFixed(3))
  }
})

test('a car dropped anywhere lands on the ground, never inside a solid or under a raised edge', () => {
  const game = town()
  const t = game.town!, world = t.world
  const me = game.field[0]
  const park = () => game.field.slice(1).forEach((d, i) => Object.assign(d, { x: -30 + i * 3, z: 37, vx: 0, vz: 0 }))
  let drops = 0
  for (let x = -34; x <= 34; x += 4) for (let z = -34; z <= 34; z += 4) {
    if (!world.free(x, z, me.radius)) continue
    const heading = (x * 7 + z * 13) % 8 * Math.PI / 4
    Object.assign(me, { x, z, yaw: heading, vx: Math.sin(heading) * 12, vz: -Math.cos(heading) * 12, y: 5, vy: 2, air: true })
    drops++
    game.tick = arenaReady * arenaRate
    // Two seconds, and on until it is down: a spring pad may hop it again.
    for (let i = 0; i < 4 * arenaRate && (i < 2 * arenaRate || me.air); i++) {
      park()
      game.advance(step, [idle])
      for (const s of world.solids) {
        const hit = penetration(s, me.x, me.z, me.radius - .1)
        assert.ok(!hit || s.height <= me.y + .02, 'inside ' + s.id + ' at ' + me.x.toFixed(1) + ',' + me.z.toFixed(1) + ' y ' + me.y.toFixed(2))
      }
      if (!me.air) {
        const probe = { x: me.x, z: me.z, y: me.y, vx: 0, vz: 0 }
        assert.deepEqual(world.edges(probe, me.radius - .1, false).map(c => c.solid), [], 'under a raised edge at ' + me.x.toFixed(1) + ',' + me.z.toFixed(1))
      }
    }
    assert.equal(me.air, false, 'landed after a drop at ' + x + ',' + z)
    assert.ok(Math.abs(me.y - world.ground(me.x, me.z).height) < .05, 'on the ground at ' + me.x.toFixed(1) + ',' + me.z.toFixed(1))
  }
  assert.ok(drops > 200, String(drops))
})

test('no side or rival moves a car more than 0.4 m in one tick: tipping off an edge, landing beside one, riding along a flank', () => {
  const world = new ArenaWorld()
  const moved = (body: { x: number, z: number, vx: number, vz: number, y: number }, air: boolean) => {
    const x = body.x, z = body.z
    world.edges(body, 1.03, air)
    return Math.hypot(body.x - x, body.z - z)
  }
  const disc = townPlan.surfaces.find(s => s.id === 'turntable')!.shape as { x: number, z: number, r: number }
  // Just off the turntable's rim, falling, still overlapping it: a 0.2 m face is no wall.
  assert.equal(moved({ x: disc.x + disc.r + .1, z: disc.z, vx: 6, vz: 0, y: .15 }, true), 0)
  // Just off the hay loft's edge, falling away from it: it slides clear, a little a tick.
  const loft = townPlan.surfaces.find(s => s.id === 'barn-loft')!.shape as { x: number, z: number, hz: number, yaw: number }
  const out = { x: Math.sin(loft.yaw + Math.PI), z: Math.cos(loft.yaw + Math.PI) }
  const edge = { x: loft.x + out.x * (loft.hz + .1), z: loft.z + out.z * (loft.hz + .1) }
  for (const y of [1.55, 1.2, .5]) assert.ok(moved({ ...edge, vx: out.x * 2, vz: out.z * 2, y }, true) <= airSlide + 1e-9, 'off the loft at ' + y)
  // Touching down beside the mound: its rim is no wall.
  assert.equal(moved({ x: 0, z: -7.4, vx: 0, vz: -6, y: -.03 }, true), 0)
  // Driving along a ramp's flank with a side over it, up to where it is a wall.
  let most = 0
  for (const id of ['jump-ramp-north', 'jump-ramp-south']) {
    const ramp = townPlan.surfaces.find(s => s.id === id)!.shape as { x: number, z: number, hz: number, yaw: number }
    const up = { x: Math.sin(ramp.yaw), z: Math.cos(ramp.yaw) }
    for (const off of [1.9, 2.15, 2.5]) for (const speed of [6, 14, 24]) {
      const car = { x: ramp.x - up.x * (ramp.hz + 1) + off, z: ramp.z - up.z * (ramp.hz + 1), vx: up.x * speed, vz: up.z * speed, y: 0 }
      for (let i = 0; i < 2 * arenaRate; i++) {
        car.x += car.vx / arenaRate
        car.z += car.vz / arenaRate
        most = Math.max(most, moved(car, false))
      }
    }
  }
  assert.ok(most <= .4, 'a ramp flank moved a car ' + most.toFixed(2) + ' m in a tick')
  // Two cars come down on top of each other: they part a little a tick.
  const game = town(['cx30', 'rover'])
  const [a, b] = game.field
  game.field.slice(2).forEach((d, i) => Object.assign(d, { x: -30 + i * 3, z: 30 }))
  Object.assign(a, { x: 20, z: 20, yaw: 0, vx: 0, vz: 0 })
  Object.assign(b, { x: 20.4, z: 20, yaw: 0, vx: 0, vz: 0 })
  game.advance(step, [idle, idle])
  assert.ok(Math.abs(a.x - 20) <= townPart + 1e-9 && Math.abs(b.x - 20.4) <= townPart + 1e-9, 'cars parted by ' + (20 - a.x).toFixed(2) + ' and ' + (b.x - 20.4).toFixed(2))
})

test('a finished stunt scores: the big jump once landed, the loop once round, a spring hop once on the loft', () => {
  const run = (setup: (game: ArenaRound) => void, seconds: number, input = gas) => {
    const game = town(['cx30'])
    const me = game.field[0]
    const park = () => game.field.slice(1).forEach((d, i) => Object.assign(d, { x: -30 + i * 3, z: -30, vx: 0, vz: 0 }))
    park()
    setup(game)
    const awards: number[] = []
    let last = me.stunts
    for (let i = 0; i < seconds * arenaRate; i++) {
      game.advance(step, [input])
      park()
      if (me.stunts !== last) { awards.push(me.award / Math.max(1, me.chain)); last = me.stunts }
    }
    return { me, awards }
  }
  const jump = run(game => Object.assign(game.field[0], { x: 0, z: 19, yaw: 0, vx: 0, vz: 0 }), 2.5)
  assert.deepEqual(jump.awards, [stuntPoints.jump])
  assert.equal(jump.me.jumps, 1)
  const loop = townPlan.loop, ux = Math.sin(loop.yaw), uz = Math.cos(loop.yaw)
  const ride = run(game => Object.assign(game.field[0], { x: loop.x - ux * 3.2, z: loop.z - uz * 3.2, yaw: Math.atan2(ux, -uz), vx: 0, vz: 0 }), 2.5)
  assert.deepEqual(ride.awards, [stuntPoints.loop])
  assert.equal(ride.me.loops, 1)
  const spring = townPlan.pads.find(p => p.lift)!
  const sx = Math.sin(spring.yaw), sz = Math.cos(spring.yaw)
  const hop = run(game => Object.assign(game.field[0], { x: spring.x - sx * 2.5, z: spring.z - sz * 2.5, yaw: Math.atan2(sx, -sz), vx: sx * 8, vz: sz * 8 }), 1, { ...idle, throttle: .5, steer: .2 })
  assert.deepEqual(hop.awards, [stuntPoints.spring])
  // Driving across a jump pad and off its ramp's side is no stunt.
  const off = run(game => Object.assign(game.field[0], { x: 0, z: 19, yaw: .9, vx: 0, vz: 0 }), 2)
  assert.deepEqual(off.awards, [])
})

test('ground and edges answer from reused objects: nothing new per call on the hot path', () => {
  const world = new ArenaWorld()
  assert.equal(world.ground(0, 0), world.ground(0, -10))
  const body = { x: 0, z: 0, vx: 0, vz: 0, y: 0 }
  assert.equal(world.edges(body, 1, false), world.edges(body, 1, true))
})

test('from a standstill the boost pad clears the big jump on throttle alone, in every car and both ways', () => {
  const hoops = townPlan.sites.filter(s => s.kind === 'hoop').length
  assert.equal(hoops, 2)
  for (const car of cars) for (const dir of [1, -1]) {
    const game = town([car.id])
    const me = game.field[0], b = game.town!.breakables
    const park = () => game.field.slice(1).forEach((d, i) => Object.assign(d, { x: -30 + i * 3, z: 30 * dir, vx: 0, vz: 0 }))
    park()
    Object.assign(me, { x: 0, z: 19 * dir, yaw: dir > 0 ? 0 : Math.PI, vx: 0, vz: 0 })
    let top = 0, landed = NaN, flying = false
    for (let i = 0; i < 2.5 * arenaRate; i++) {
      game.advance(step, [gas])
      park()
      top = Math.max(top, me.y)
      if (flying && !me.air && Number.isNaN(landed)) landed = me.z
      flying = me.air
    }
    const label = car.id + (dir > 0 ? ' southbound start' : ' northbound start')
    assert.ok(top > 3.5, label + ' peaked at ' + top.toFixed(2))
    assert.ok(-landed * dir > 17, label + ' landed at ' + landed.toFixed(1))
    assert.equal(me.y, 0, label + ' back on the deck')
    assert.deepEqual(game.town!.hits.map(h => h.solid), [], label + ' hit a solid')
    const hoopStates = b.sites.flatMap((s, i) => s.kind === 'hoop' ? [b.siteState(i)] : [])
    assert.deepEqual(hoopStates, ['down', 'down'], label + ' burst both hoops')
  }
})

test('toppling the keep scores a tower and, from half time after four shapes, fills the last one (G4)', () => {
  const keepAt = (time: number, towers: number) => {
    const game = town()
    game.tick = (arenaReady + time) * arenaRate
    const me = game.field[0]
    me.towers = towers
    const before = me.score
    const broken = game.blast(0, 0, 2.5, 0)
    return { me, broken, gained: me.score - before }
  }
  const late = keepAt(arenaDuration / 2, townTowerSteps[3] + 1)
  assert.equal(late.gained, late.broken * unitPoints + towerPoints)
  assert.equal(late.me.keeps, 1)
  assert.equal(late.me.towers, keepTowers)
  assert.equal(townTowerShapes(late.me.towers), townTowerSteps.length)
  // Early, or before four shapes are full, the keep counts as one tower.
  for (const [time, towers] of [[arenaDuration / 2 - 1, townTowerSteps[3] + 1], [arenaDuration / 2, 3]]) {
    const { me, gained, broken } = keepAt(time, towers)
    assert.equal(gained, broken * unitPoints + towerPoints)
    assert.equal(me.towers, towers + 1)
  }
})

test('the hoops are taped breakables; the mound, ramps and pads are untaped solids clear of tape yellow', () => {
  const set = new TownSet(new Breakables(), { textures: { wood: new T.Texture(), cardboard: new T.Texture(), floor: new T.Texture() }, pieces: 64 })
  const declared = set.declarations()
  const hoop = declared.find(d => /hoop/.test(d.id) && d.class === 'breakable')
  assert.ok(hoop?.tape, 'the hoop sheet carries tape')
  for (const s of townPlan.surfaces) assert.equal(s.class, 'solid', s.id)
  for (const p of townPlan.pads) assert.equal(p.class, 'solid', p.id)
  const raised = new Set([...townPlan.surfaces, ...townPlan.pads].map(p => p.id))
  assert.ok(townPlan.sites.every(s => !raised.has(s.id)))
  for (const d of declared.filter(d => /mound|ramps|pad|hoop frames/.test(d.id))) {
    assert.equal(d.class, 'solid', d.id)
    assert.ok(!d.tape, d.id + ' has no tape')
    for (const hex of d.colours) assert.ok(deltaE(hex, tapeYellow) >= tapeZone, d.id + ' draws ' + hex.toString(16))
  }
  set.dispose()
})

test('a ramp flank is a solid: a side hit bounces the car and reports the ramp', () => {
  const game = town()
  const t = game.town!, me = game.field[0]
  game.field.slice(1).forEach((d, i) => Object.assign(d, { x: -30 + i * 3, z: 30 }))
  Object.assign(me, { x: -5, z: -10, yaw: Math.PI / 2, vx: 14, vz: 0 })
  for (let i = 0; i < 40; i++) game.advance(step, [idle])
  assert.ok(me.vx < 0, 'bounced off the ramp flank')
  assert.ok(me.y < .05, 'stayed on the deck')
  assert.ok(t.hits.some(h => h.solid === 'jump-ramp-north' && h.slot === 0))
})

test('from a standstill on its pad, every car rides the loop once round and out, horizon level', () => {
  const loop = townPlan.loop, ux = Math.sin(loop.yaw), uz = Math.cos(loop.yaw)
  const heading = Math.atan2(ux, -uz)
  for (const car of cars) {
    const game = town([car.id])
    const me = game.field[0]
    const park = () => game.field.slice(1).forEach((d, i) => Object.assign(d, { x: -30 + i * 3, z: 30, vx: 0, vz: 0 }))
    park()
    // At the back of the pad, stopped.
    Object.assign(me, { x: loop.x - ux * 3.2, z: loop.z - uz * 3.2, yaw: heading, vx: 0, vz: 0 })
    let top = 0, rode = 0, turned = 0, rolled = 0, pitch = 0
    for (let i = 0; i < 4 * arenaRate && !me.loops; i++) {
      game.advance(step, [gas])
      park()
      if (!me.looping) continue
      rode += step
      top = Math.max(top, me.y)
      pitch = Math.max(pitch, me.pitch)
      // The camera trails the car's yaw with world up: a fixed yaw and no
      // roll keep the horizon level all the way round (DESIGN.md:33).
      turned = Math.max(turned, Math.abs(me.yaw - heading))
      rolled = Math.max(rolled, Math.abs(me.roll))
    }
    assert.equal(me.loops, 1, car.id + ' went round')
    assert.ok(Math.abs(top - 2 * loop.r) < .05, car.id + ' reached the crown at ' + top.toFixed(2))
    assert.ok(pitch > 6, car.id + ' turned right over')
    assert.ok(rode > 1 && rode < 2 * Math.PI * loop.r / loopCrawl + 1, car.id + ' rode ' + rode.toFixed(2) + ' s')
    assert.equal(turned, 0)
    assert.equal(rolled, 0)
    assert.equal(me.y, 0)
    assert.equal(me.pitch, 0)
    assert.ok(me.speed > 15, car.id + ' left at ' + me.speed.toFixed(1))
  }
})

test('the trackside loop camera keeps the car in sight and in frame all the way round and out', () => {
  const set = new TownSet(new Breakables(), { textures: { wood: new T.Texture(), cardboard: new T.Texture(), floor: new T.Texture() }, pieces: 64 })
  set.root.updateMatrixWorld(true)
  // Every triangle of the loop's art: track, kerbs and gantry.
  const tris: T.Vector3[][] = []
  set.root.getObjectByName('Kassaborgin · loop')!.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    const pos = o.geometry.getAttribute('position'), index = o.geometry.index!
    const at = (k: number) => new T.Vector3().fromBufferAttribute(pos, index.getX(k)).applyMatrix4(o.matrixWorld)
    for (let k = 0; k < index.count; k += 3) tris.push([at(k), at(k + 1), at(k + 2)])
  })
  const ray = new T.Ray(), hit = new T.Vector3(), seen = (eye: T.Vector3, p: T.Vector3) => {
    const length = ray.origin.copy(eye).distanceTo(p)
    ray.direction.subVectors(p, eye).normalize()
    return !tris.some(([a, b, c]) => ray.intersectTriangle(a, b, c, false, hit) && hit.distanceTo(eye) < length - .3)
  }
  const loop = townPlan.loop, ux = Math.sin(loop.yaw), uz = Math.cos(loop.yaw), sx = Math.cos(loop.yaw), sz = -Math.sin(loop.yaw)
  for (const id of ['cx30', 'rover'] as const) for (const side of [-1, 1]) {
    const game = town([id]), me = game.field[0]
    const park = () => game.field.slice(1).forEach((d, i) => Object.assign(d, { x: -30 + i * 3, z: 30, vx: 0, vz: 0 }))
    Object.assign(me, { x: loop.x - ux * 3.2 + sx * side, z: loop.z - uz * 3.2 + sz * side, yaw: Math.atan2(ux, -uz), vx: 0, vz: 0 })
    park()
    let ride = 0, after = 0, exitAt = NaN, azimuth = me.yaw, look0: T.Vector3 | undefined, weight0 = 0, blendIn = 0, handBack = 0, back = NaN
    for (let i = 0; i < 4 * arenaRate && !(i - exitAt > 1.5 * arenaRate); i++) {
      game.advance(step, [gas])
      park()
      // The chase heading trails the car's as in src/arena.ts.
      azimuth += Math.atan2(Math.sin(me.yaw - azimuth), Math.cos(me.yaw - azimuth)) * -Math.expm1(-10.2 * step)
      if (!me.looping && !me.loops) continue
      if (me.loops && Number.isNaN(exitAt)) exitAt = i
      // The chase view as src/arena.ts sets it before the loop view blends in.
      const fx = Math.sin(azimuth), fz = -Math.cos(azimuth), range = (id === 'rover' ? 9.65 : 8.65) + Math.abs(me.speed) * .04
      const eye = new T.Vector3(me.x - fx * range, (id === 'rover' ? 6.35 : 5.25) + me.y * .75, me.z - fz * range)
      const target = new T.Vector3(me.x + fx * 4, .62 + me.y, me.z + fz * 4)
      const weight = aimLoop(loop, me, game.time, eye, target)
      // The car body: its middle, its roof and both ends, along the track.
      const up = me.looping ? new T.Vector3(-ux * Math.sin(me.pitch), Math.cos(me.pitch), -uz * Math.sin(me.pitch)) : new T.Vector3(0, 1, 0)
      const along = me.looping ? new T.Vector3(ux * Math.cos(me.pitch), Math.sin(me.pitch), uz * Math.cos(me.pitch)) : new T.Vector3(ux, 0, uz)
      const body = [[.6, 0], [1.2, 0], [.6, 1.4], [.6, -1.4]].map(([h, t]) => new T.Vector3(me.x, me.y, me.z).addScaledVector(up, h).addScaledVector(along, t))
      const where = id + ' lane ' + side + (me.looping ? ' at ' + me.loopAngle.toFixed(2) + ' rad' : ' ' + ((i - exitAt) / arenaRate).toFixed(2) + ' s after the exit')
      assert.ok(body.some(p => seen(eye, p)), 'the car is hidden behind the loop: ' + where)
      const look = target.clone().sub(eye), to = body[0].clone().sub(eye)
      assert.ok(look.angleTo(to) < 25 * Math.PI / 180, 'the car is out of frame: ' + where)
      // How fast the view turns while it blends in and while it hands back, in degrees a second.
      const turn = look0 ? look0.angleTo(look) * 180 / Math.PI * arenaRate : 0
      if (weight < 1 || weight0 < 1) {
        if (me.looping) blendIn = Math.max(blendIn, turn)
        else if (weight0 > 0) handBack = Math.max(handBack, turn)
      }
      if (!me.looping && weight === 0 && Number.isNaN(back)) back = (i - exitAt) / arenaRate
      look0 = look
      weight0 = weight
      if (me.looping) {
        ride++
        if (me.loopAngle >= loopView.blend) assert.equal(weight, 1, 'the trackside view is in by ' + where)
      } else after++
    }
    assert.ok(ride > 100 && after > 100, id + ' rode the loop and out')
    // The hand back is no whip: it turns no faster than the blend in, and
    // the chase view is back soon after the exit.
    assert.ok(handBack <= Math.min(650, blendIn), id + ' lane ' + side + ' hands back at up to ' + handBack.toFixed(0) + ' degrees a second, blends in at ' + blendIn.toFixed(0))
    assert.ok(back <= .65, id + ' lane ' + side + ' is back in the chase view ' + back.toFixed(3) + ' s after the exit')
    // Once the ride is over the chase view is left alone.
    for (let i = 0; i < loopView.hold * arenaRate; i++) game.advance(step, [gas])
    const eye = new T.Vector3(1, 2, 3), target = new T.Vector3(4, 5, 6)
    assert.equal(aimLoop(loop, me, game.time, eye, target), 0)
    assert.deepEqual([eye.toArray(), target.toArray()], [[1, 2, 3], [4, 5, 6]])
  }
})

test('only a car heading into the loop takes it; its frame bounces anything else', () => {
  const loop = townPlan.loop, ux = Math.sin(loop.yaw), uz = Math.cos(loop.yaw), sx = Math.cos(loop.yaw), sz = -Math.sin(loop.yaw)
  const game = town()
  const me = game.field[0], t = game.town!
  game.field.slice(1).forEach((d, i) => Object.assign(d, { x: -30 + i * 3, z: 30 }))
  // Across the mouth, sideways and fast: not taken.
  Object.assign(me, { x: loop.x + ux * .3 + sx * 3, z: loop.z + uz * .3 + sz * 3, yaw: Math.atan2(-sx, sz), vx: -sx * 14, vz: -sz * 14 })
  for (let i = 0; i < 60; i++) game.advance(step, [idle])
  assert.equal(me.loops + Number(me.looping), 0)
  // Into the side of the frame from the town: a bounce and a white flash.
  Object.assign(me, { x: loop.x + ux * 6 + sx * 5, z: loop.z + uz * 6 + sz * 5, yaw: Math.atan2(-sx, sz), vx: -sx * 12, vz: -sz * 12 })
  for (let i = 0; i < 40; i++) game.advance(step, [idle])
  assert.equal(me.looping, false)
  assert.ok((me.vx * sx + me.vz * sz) > 0, 'bounced back towards the town')
  assert.ok(t.hits.some(h => h.solid === 'loop-frame' && h.slot === 0))
})

test('the spring pads hop a car up onto the hay loft, where the taped pallets are', () => {
  for (const spring of townPlan.pads.filter(p => p.lift)) {
    const game = town()
    const me = game.field[0], b = game.town!.breakables
    game.field.slice(1).forEach((d, i) => Object.assign(d, { x: 30 - i * 3, z: -30 }))
    const ux = Math.sin(spring.yaw), uz = Math.cos(spring.yaw)
    Object.assign(me, { x: spring.x - ux * 2.5, z: spring.z - uz * 2.5, yaw: Math.atan2(ux, -uz), vx: ux * 8, vz: uz * 8 })
    let top = 0
    for (let i = 0; i < arenaRate; i++) {
      game.advance(step, [{ ...idle, throttle: .5, steer: .2 }])
      top = Math.max(top, me.y)
    }
    assert.ok(top > loftHeight + .5, spring.id + ' hopped ' + top.toFixed(2))
    assert.equal(me.air, false)
    assert.equal(me.y, loftHeight, spring.id + ' landed on the loft')
    const loft = b.sites.flatMap((s, i) => s.base === loftHeight ? b.members[i] : [])
    assert.ok(loft.some(u => !b.standing(u)), spring.id + ' broke a loft pallet')
  }
})

test('the turntable turns a parked car round and slings it outward', () => {
  const disc = townPlan.surfaces.find(s => s.kind === 'turntable')!
  const game = town()
  const me = game.field[0]
  game.field.slice(1).forEach((d, i) => Object.assign(d, { x: -30 + i * 3, z: 30 }))
  const r0 = 2, cx = disc.shape.x, cz = disc.shape.z
  Object.assign(me, { x: cx + r0, z: cz, yaw: 0, vx: 0, vz: 0 })
  for (let i = 0; i < arenaRate; i++) game.advance(step, [idle])
  const angle = Math.atan2(me.z - cz, me.x - cx), r = Math.hypot(me.x - cx, me.z - cz)
  assert.ok(angle > .5, 'carried round ' + angle.toFixed(2))
  assert.ok(r > r0 + .1, 'slung out to ' + r.toFixed(2))
  assert.ok(Math.abs(me.yaw) > .5, 'turned with the disc')
})

test('a car driven into a quarter-pipe rides up the wall, leans and rolls back down', () => {
  for (const pipe of townPlan.surfaces.filter(s => s.kind === 'pipe')) {
    const game = town()
    const me = game.field[0]
    const park = () => game.field.slice(1).forEach((d, i) => Object.assign(d, { x: -3 + i * 1.5, z: 0, vx: 0, vz: 0 }))
    park()
    const d = Math.hypot(pipe.shape.x, pipe.shape.z), ux = pipe.shape.x / d, uz = pipe.shape.z / d
    Object.assign(me, { x: ux * (d - 16), z: uz * (d - 16), yaw: Math.atan2(ux, -uz), vx: ux * 18, vz: uz * 18 })
    let top = 0, lean = 0, air = 0
    for (let i = 0; i < 3 * arenaRate; i++) {
      game.advance(step, [idle])
      park()
      top = Math.max(top, me.y)
      lean = Math.max(lean, Math.abs(me.pitch), Math.abs(me.roll))
      if (me.air) air++
    }
    assert.ok(top > 1.2, pipe.id + ' rode up to ' + top.toFixed(2))
    assert.ok(lean > .4, pipe.id + ' leaned ' + lean.toFixed(2))
    assert.ok(air < 10, pipe.id + ' left the rubber for ' + air + ' ticks')
    assert.equal(me.y, 0, pipe.id + ' rolled back down')
  }
})

test('eight set-pieces, none taped, and every unit stands on the ground under it', () => {
  const ids = townPlan.setPieces.map(p => p.id)
  assert.equal(ids.length, 8)
  assert.equal(new Set(ids).size, 8)
  const used = new Set([...townPlan.surfaces, ...townPlan.pads, townPlan.loop].map(p => p.setPiece))
  for (const id of used) assert.ok(ids.includes(id), id)
  assert.deepEqual(ids.filter(id => !used.has(id)), ['conveyor', 'plane'])
  for (const p of townPlan.setPieces) assert.equal(p.class, 'solid')
  const set = new TownSet(new Breakables(), { textures: { wood: new T.Texture(), cardboard: new T.Texture(), floor: new T.Texture() }, pieces: 64 })
  const raised = new Set([...townPlan.surfaces, ...townPlan.pads].map(p => p.id).concat(townPlan.loop.id))
  set.root.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    if ([o.userData.plan ?? []].flat().some((id: string) => raised.has(id))) assert.notEqual(o.userData.propClass, 'breakable', o.name)
  })
  for (const d of set.declarations().filter(d => /loop|turntable|spring|loft|pipes/.test(d.id))) {
    assert.ok(!d.tape && d.class === 'solid', d.id)
    for (const hex of d.colours) assert.ok(deltaE(hex, tapeYellow) >= tapeZone, d.id + ' draws ' + hex.toString(16))
  }
  set.dispose()
  // Units rest on whatever is under them; only the hoops hang in the air.
  const world = new ArenaWorld()
  for (const u of townUnits()) {
    const site = townPlan.sites[u.site]
    if (site.kind === 'hoop' || u.level) continue
    assert.ok(Math.abs(world.ground(u.x, u.z).height - (site.base ?? 0)) < .05, site.id + ' sits on its ground')
  }
})

test('a boom up on the mound bursts and labels where it happened, not inside the mound', () => {
  const digest = new ArenaEventDigest()
  digest.reset()
  for (const y of [3, 3.6]) digest.break('blast', 0, 0, 0, true, y)
  digest.break('touch', 0, 1, 1, false)
  assert.equal(digest.blast.y / digest.blast.n, 3.3)
  assert.equal(digest.crates.y, 0)
  digest.reset()
  assert.equal(digest.blast.y, 0)
  const mound = townPlan.surfaces.find(s => s.kind === 'mound')!.shape.height
  // The lowest puff and the word, a moment after a blast at height y.
  const burst = (y?: number) => {
    const root = new T.Group(), fx = townFx(root)
    fx.view(0, 8, 9, 0, -1)
    fx.pop('blast', 0, 0, 1, true, y)
    fx.update(.05, true)
    const puffs = root.getObjectByName('Pop puffs') as T.InstancedMesh, m = new T.Matrix4(), p = new T.Vector3()
    let puff = Infinity
    for (let i = 0; i < puffs.count; i++) { puffs.getMatrixAt(i, m); puff = Math.min(puff, p.setFromMatrixPosition(m).y) }
    const word = root.children.find(o => o.name === 'Comic word' && o.visible)!.position.y
    fx.dispose()
    return { puff, word }
  }
  const deck = burst(), top = burst(mound)
  assert.ok(Math.abs(top.puff - deck.puff - mound) < 1e-9 && top.puff > mound, 'puffs stand on the mound top')
  assert.ok(Math.abs(top.word - deck.word - mound) < 1e-9)
})

// The chase view as src/arena.ts sets it, and the town events as it pops
// them (every one, uncapped: more words and puffs than the game shows).
// Counts, per tick of each flight, the car's four body points that no live
// word box and no puff covers on screen.
function flightCover(game: ArenaRound, stop: () => boolean, park = () => {}) {
  const root = new T.Group(), fx = townFx(root), me = game.field[0], b = game.town!.breakables
  const puffs = root.getObjectByName('Pop puffs') as T.InstancedMesh, m = new T.Matrix4(), p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3()
  const tall = hasTallCab(me.car) || me.car.id === 'rover'
  let azimuth = me.yaw, cursor = b.events.head, flight = 0, flying = false
  const ticks: { flight: number, time: number, clear: number, words: number, puffs: number }[] = []
  for (let i = 0; i < arenaDuration * arenaRate && !stop(); i++) {
    park()
    game.advance(step, [gas])
    park()
    for (const e of b.events.since(cursor)) {
      if (e.kind === 'tower') { const site = b.sites[e.site]; fx.pop('topple', site.x, site.z, 1, e.driver === 0, site.base ?? 0) }
      else if (e.kind === 'break') { const u = b.units[e.unit]; fx.pop(e.cause === 'blast' ? 'blast' : 'break', u.x, u.z, 1, e.driver === 0, u.y) }
    }
    cursor = b.events.head
    fx.rider(me.x, me.y, me.z, me.air)
    fx.update(step, true)
    azimuth += Math.atan2(Math.sin(me.yaw - azimuth), Math.cos(me.yaw - azimuth)) * -Math.expm1(-10.2 * step)
    const lx = Math.sin(azimuth), lz = -Math.cos(azimuth), range = (tall ? 9.65 : 8.65) + Math.abs(me.speed) * .04
    const lens = { x: me.x - lx * range, y: (tall ? 6.35 : 5.25) + me.y * .75, z: me.z - lz * range, fx: lx, fz: lz }
    fx.view(lens.x, lens.y, lens.z, lx, lz)
    if (!me.air) { flying = false; continue }
    if (!flying) flight++
    flying = true
    const screen = (v: T.Vector3) => {
      const dx = v.x - lens.x, dz = v.z - lens.z, depth = dx * lens.fx + dz * lens.fz
      return { depth, across: (dx * -lens.fz + dz * lens.fx) / depth, up: (v.y - lens.y) / depth }
    }
    const words = fx.live().flatMap(w => wordBox(lens, w.x, w.y, w.z, w.size) ?? [])
    const blobs: { across: number, up: number, r: number }[] = []
    for (let k = 0; k < puffs.count; k++) {
      puffs.getMatrixAt(k, m)
      m.decompose(p, q, s)
      const c = screen(p)
      // The ink outline is 1.13 times the puff.
      if (c.depth >= 1) blobs.push({ ...c, r: s.x * 1.13 / c.depth })
    }
    const hx = Math.sin(me.yaw), hz = -Math.cos(me.yaw)
    const clear = [[.6, 0], [1.2, 0], [.6, 1.4], [.6, -1.4]].filter(([h, t]) => {
      const c = screen(new T.Vector3(me.x + hx * t, me.y + h, me.z + hz * t))
      return !words.some(w => Math.abs(w.across - c.across) < w.w && Math.abs(w.up - c.up) < w.h) &&
        !blobs.some(o => Math.hypot(o.across - c.across, o.up - c.up) < o.r)
    }).length
    ticks.push({ flight, time: game.time, clear, words: words.length, puffs: blobs.length })
  }
  fx.dispose()
  return ticks
}

test('the keep\'s boom under the big jump never hides the flying car', () => {
  const keep = townPlan.sites.findIndex(s => s.id === 'castle-keep')
  const check = (ticks: ReturnType<typeof flightCover>, where: string) => {
    for (const t of ticks) assert.ok(t.clear >= 2, where + ': ' + (4 - t.clear) + ' of the car\'s four body points covered at ' + t.time.toFixed(3) + ' s')
    assert.ok(ticks.some(t => t.words > 0) && ticks.some(t => t.puffs > 0), where + ': a word and a pop were up during the flight')
  }
  // Posed: flat out from the south jump pad, through the standing keep.
  const posed = town(), me = posed.field[0], b = posed.town!.breakables
  const pad = townPlan.pads.find(p => p.id === 'jump-pad-south')!
  Object.assign(me, { x: pad.x, z: pad.z + 3, yaw: 0, vx: 0, vz: 0 })
  let landed = false, was = false
  const ticks = flightCover(posed, () => { landed ||= was && !me.air; was = me.air; return landed },
    () => posed.field.slice(1).forEach((d, i) => Object.assign(d, { x: -36 + i * 2.5, z: 36 - i * 2.5, vx: 0, vz: 0 })))
  assert.equal(b.siteState(keep), 'down', 'the posed jump toppled the keep')
  assert.ok(me.keeps >= 1 && ticks.length > .8 * arenaRate, 'the car flew the whole jump')
  check(ticks, 'posed jump')
  // A seeded round on gas alone, up to the landing after its first keep
  // topple in the air.
  const round = town(['cx30'], 0), rider = round.field[0], sites = round.town!.breakables
  let at = -1
  let seen = sites.events.head
  const roundTicks = flightCover(round, () => {
    for (const e of sites.events.since(seen)) if (e.kind === 'tower' && e.site === keep && e.driver === 0 && rider.air && at < 0) at = round.time
    seen = sites.events.head
    return at >= 0 && !rider.air
  })
  assert.ok(at >= 0, 'the seeded round toppled the keep from the air')
  const last = roundTicks.at(-1)!.flight
  check(roundTicks.filter(t => t.flight === last), 'seed 0 keep jump at ' + at.toFixed(2) + ' s')
})

test('a reset just after the loop drops the trackside loop camera with the ride', () => {
  const round = new ArenaRound(['cx30', 'cx30'], 'town')
  round.tick = (arenaReady + 10) * arenaRate
  const d = round.field[0]
  d.loopOut = round.time - .2
  const ready = d.resetReady
  round.advance(.1, [{ ...idle, reset: true }, idle])
  assert.ok(d.resetReady > ready, 'the car was put back')
  assert.ok(round.time - d.loopOut > loopView.hold, 'the loop camera still holds the respawned car')
})
