import * as T from 'three'
import type { FieldContext } from './field'
import { fieldSpray } from './field-spray'
import { grassTracks } from './grass-tracks'
import { FlockBody } from './herd-body'
import { HerdBus } from './herd-bus'
import { DogBody } from './herd-dog'
import { droneView } from './herd-drone-view'
import { foldView } from './herd-fold-view'
import type { News, Sheep } from './herd-mind'
import { herdTrail } from './herd-trail'
import { pawSign } from './herd-paw'
import { stoneWall, Timber } from './herd-walls'
import { foldFire } from './herd-fire'
import { inFold } from './herd-fold'
import { washLine } from './herd-wash'
import { dippedBeams } from './roam-lights'
import { Shadows } from './shadows'
import type { Seen } from './shepherd-camera'
import { fold, gapPosts, gapWall, oldWall } from './shepherd-land'
import type { ShepherdPlay } from './shepherd-play'
import { terrainFor } from './terrain-height'
import { makeTrailVehicle } from './trail-vehicles'
import type { Tune } from './types'

// Everything one sees of the round-up: the flock, the dog, the quad with both
// heroes, the drone, the old walls, the bus and the fold with the whole valley round it.

/** How deep the quad stands in the shallow place. */
const draught = .40
const mint = 0x43e6d0

/** A ring that lies on the ground, wherever that goes. */
function ringOn(ctx: FieldContext, segments = 56) {
  const mesh = new T.Mesh(new T.RingGeometry(.9, 1, segments, 2), new T.MeshBasicMaterial({ name: 'Ring on the grass', color: mint, side: T.DoubleSide, transparent: true, depthWrite: false, toneMapped: false, fog: false }))
  mesh.name = 'Ring on the grass'
  mesh.frustumCulled = false
  mesh.renderOrder = 3
  const points = mesh.geometry.getAttribute('position')
  ctx.root.add(mesh)
  return (x: number, z: number, r: number, wide: number, opacity: number, color: number) => {
    mesh.visible = opacity > .01
    if (!mesh.visible) return
    mesh.material.opacity = opacity
    mesh.material.color.setHex(color).multiplyScalar(1.25)
    for (let k = 0; k < 3; k++) for (let i = 0; i <= segments; i++) {
      const a = i * Math.PI * 2 / segments, q = r - wide + k * wide / 2, px = x + q * Math.sin(a), pz = z + q * Math.cos(a)
      points.setXYZ(k * (segments + 1) + i, px, ctx.ground(px, pz) + .10, pz)
    }
    points.needsUpdate = true
  }
}

export function shepherdWorld(ctx: FieldContext, play: ShepherdPlay, tune: Tune, heard: (news: News, sheep: Sheep) => void) {
  const land = terrainFor(ctx.track), { flock, run } = play, { ground } = ctx, root = new T.Group()
  root.name = 'Göngur og réttir'
  ctx.root.add(root)
  const water = (x: number, z: number) => {
    if (!land.wet(x, z)) return
    return land.river(x, z).y + .04
  }
  // ---- animals
  const trail = herdTrail(ctx, flock, water)
  const setting = { ground, light: ctx.light, winter: ctx.winter, water, heard: (news: News, s: Sheep) => { if (news.what === 'splash') trail.entered(s); heard(news, s) } }, sheep = new FlockBody(flock, setting), dog = new DogBody(play.dog, setting)
  root.add(sheep.root, dog.root)
  // ---- the quad, with both of them on it
  // The meadow stays off it, as in the ride with the trailer: no blades through the riders.
  const quad = Object.assign(makeTrailVehicle('quad', ctx.car, tune, ground, ctx.driverHero, () => false), { clean: true })
  ctx.prepareVehicle?.(quad)
  Shadows.prepare(quad.root)
  root.add(quad.root)
  const riders = ['Aron Máni', 'Jói'].map(name => quad.root.getObjectByName(name))
  const grass = grassTracks(ctx, land), spray = fieldSpray(ctx, land), beams = dippedBeams(ctx, quad)
  const drone = droneView(ctx)
  // ---- what stands in the valley
  root.add(stoneWall(ground, ctx.light, [{ a: oldWall.ends[0], b: oldWall.ends[1], high: oldWall.high, fallen: oldWall.middle }], oldWall.middle))
  const [a, b] = gapPosts
  root.add(stoneWall(ground, ctx.light, [{ a: gapWall.ends[0], b: a, high: gapWall.high }, { a: b, b: gapWall.ends[1], high: gapWall.high }], gapWall.middle, 38))
  const stakes = new Timber()
  for (const p of gapPosts) stakes.post(p.x, ground(p.x, p.z) - .3, p.z, 2.1, .11)
  root.add(stakes.build('Gap posts'))
  const bus = new HerdBus(ctx), pen = foldView(ctx, fold, false)
  const wash = washLine(ctx), movers = [{ x: 0, z: 0, vx: 0, vz: 0 }, { x: 0, z: 0, vx: 0, vz: 0 }], headOf = (into: T.Matrix4) => sheep.headOf(play.tup.id, into)
  const fire = foldFire(ctx, inFold(fold, 1.93, 23.2))
  root.add(bus.root, pen.root, wash.root, fire.root)
  const place = ringOn(ctx), mine = ringOn(ctx, 28), paw = pawSign(ctx), ringAt = { x: 0, z: 0, r: 1 }

  const eyes: T.Vector3[] = [new T.Vector3()]
  let time = 0, wading = 0, glow = 0
  const under = (x: number, z: number) => { const w = water(x, z); return w === undefined ? ground(x, z) : Math.max(ground(x, z), w - draught) }

  function drive(dt: number) {
    const { x, z, speed, yaw, recovered } = run, dx = Math.sin(yaw), dz = -Math.cos(yaw), front = -quad.axles.front, back = quad.axles.rear
    const f = under(x + front * dx, z + front * dz), r = under(x - back * dx, z - back * dz), bank = under(x - dz, z + dx) - under(x + dz, z - dx), h = (f * back + r * front) / (front + back) + .025
    const shiver = play.part > 1 && play.part < 6 ? .004 * Math.sin(time * 71) : 0
    quad.root.position.set(x, h + shiver, z)
    quad.root.rotation.set(Math.atan2(f - r, front + back), -yaw, Math.atan2(bank, 2), 'YXZ')
    if (recovered) quad.resetMotion?.()
    quad.update(dt, speed, run.steer, run.braking, run.boosting, true)
    grass?.(dt, quad, speed, recovered)
    spray?.(dt, quad, speed, recovered)
    beams(run)
    // The bow wave of a small machine that thinks it is a boat.
    const w = water(x, z)
    if (w !== undefined && Math.abs(speed) > 1 && (wading -= dt) < 0) {
      wading = .07
      for (const s of [-1, 1]) sheep.air.splash(x + dx * front + dz * -s * .5, w, z + dz * front + dx * s * .5, dx * speed * .5 - dz * s * 1.6, dz * speed * .5 + dx * s * 1.6, .7, 4)
    }
  }
  function coach(dt: number) {
    const { x, z, yaw, speed, horn, door, on } = play.bus, dx = Math.sin(yaw), dz = -Math.cos(yaw)
    bus.root.visible = on || !time
    if (!bus.root.visible) return
    const f = ground(x + dx * 2.4, z + dz * 2.4), r = ground(x - dx * 2.4, z - dz * 2.4)
    bus.place(x, (f + r) / 2 + .02, z, yaw, Math.atan2(f - r, 4.8), speed, horn, door, dt)
    bus.root.updateMatrixWorld()
  }
  const busAt: Seen['busAt'] = (x, y, z, into) => bus.root.localToWorld(into.set(x, y, z))

  return {
    root, sheep, dog, pen, fire, quad, bus,
    seen: { muzzle: (id: number, into: T.Vector3) => sheep.muzzle(id, into), busAt, water } satisfies Seen,
    /** After play.update. eye is where the lens stood a moment ago. */
    update(dt: number, eye: T.Vector3) {
      time += dt
      eyes[0].copy(eye)
      drive(dt)
      coach(dt)
      sheep.update(dt, eyes)
      trail.update(dt)
      dog.update(dt, eyes)
      { const [q, r] = movers, { tup } = play; q.x = run.x; q.z = run.z; q.vx = Math.sin(run.yaw) * run.speed; q.vz = -Math.cos(run.yaw) * run.speed; r.x = tup.x; r.z = tup.z; r.vx = tup.vx; r.vz = tup.vz; wash.update(dt, movers, play.pants, headOf) }
      drone.update(dt, play.drone, play.part === 1 || !time)
      const { sorter, part, film, target, phase } = play, far = Math.hypot(eye.x - fold.x, eye.z - fold.z), over = phase === 'outro' || phase === 'done'
      // In the end they stand at the gate themselves. They leave the quad while the lens looks away from it.
      const atGate = part === 6 || over && (phase === 'done' || film!.t > .5)
      pen.update(dt, { swing: sorter?.swing ?? 0, burst: sorter?.burst ?? 0, closed: part === 6 || over || film?.name === 'home' && film.t > film.long - 1.6, wants: sorter && phase === 'drive' && !film ? sorter.wants : 9, singing: over, seen: far < 300 || time === dt, heroes: atGate && phase !== 'done' })
      fire.update(dt, over)
      for (const r of riders) if (r) r.visible = !atGate
      // Where to: a still ring, until whoever drives is in it.
      const on = target.lit
      glow += ((on ? 1 : 0) - glow) * Math.min(1, dt * 5)
      if (on) { ringAt.x = target.x; ringAt.z = target.z; ringAt.r = target.r }
      place(ringAt.x, ringAt.z, ringAt.r, part === 1 ? .55 : .34, glow * .75, mint)
      // Whoever plays the dog finds it again by a warm ring round its paws and a sign over it.
      const led = play.pair && phase === 'drive' && !film && part > 1 && part < 6
      mine(play.dog.x, play.dog.z, 1.2, .26, led ? .85 : 0, 0xff8a3c)
      paw?.(dt, play.dog.x, play.dog.z, 1.35, eye, led)
    },
    dispose() { sheep.dispose(); trail.dispose(); dog.dispose(); fire.dispose() },
  }
}
