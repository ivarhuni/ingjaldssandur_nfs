import * as T from 'three'
import { cars, makeTune } from '../../cars'
import { Contacts } from '../../cast-kit'
import { Kolla, kollaAt } from '../../kolla-ghost'
import { missionKit } from '../../mission-kit'
import { mountFor } from '../../item-mounts'
import { allNeon, neon } from '../../neon-save'
import { shelterSite } from '../../sandsheidi'
import { lampField } from '../../lamp-field'
import { Shadows } from '../../shadows'
import { dialOf } from '../../speedo'
import { terrainFor } from '../../terrain-height'
import { makeVehicle } from '../../vehicle'
import { aimHeadlights, coneLies } from '../../vehicle-light'
import { setLamp } from '../../lamp-light'
import { rideGuide } from '../../way-ride'
import type { FieldContext } from '../../field'
import type { Drive } from '../../types'
import type { MissionField } from '../mission'
import { Candles } from './candles'
import { Drifts, nose } from './drifts'
import { Homecoming } from './ending'
import { plain } from './plain'
import { Powder } from './powder'
import { Homeward, cues, smooth, valleyWay } from './route'
import { Sky } from './sky'
import { spruce } from './spruce'
import { Wayside } from './wayside'
import { words } from './words'

// Heim fyrir jól. Christmas Eve, the tree on the roof, and one key: the car
// goes home by itself as long as he wants it to. Windows light, the sky opens,
// the door stands open. Nobody can lose their way and nothing is counted.

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const mix = (a: number, b: number, u: number) => a + (b - a) * u
const wrap = (r: number) => Math.atan2(Math.sin(r), Math.cos(r))
const rolling = 14
/** Seconds without a key before the car drives by itself, and how fast it then goes. */
const alone = 19.9, slow = .42

class Jol implements MissionField {
  phase: MissionField['phase'] = 'drive'
  readonly parts = 3
  private readonly kit
  private readonly home: Homeward
  private readonly model
  /** What the ear gets: the same car in a high gear, at the low even hum of somebody who is in no hurry. */
  private readonly ride
  private readonly tune
  private readonly tree
  private readonly drifts: Drifts
  private readonly snow: Powder
  /** His own lamps: dipped, and their light falls on whatever lies ahead. */
  private readonly beams = [new T.SpotLight(), new T.SpotLight()] as const
  private readonly halos: { material: T.SpriteMaterial, was: number }[] = []
  private readonly road = V()
  private readonly lamp = V()
  private readonly before = { x: 0, z: 0, yaw: 0 }
  private readonly ahead = V()
  private readonly candles: Candles
  private readonly wayside: Wayside
  private readonly end: Homecoming
  private readonly sky
  private readonly kolla = new Kolla()
  private readonly hooves = new Contacts(1)
  private fence
  private readonly yard
  private clock = 0
  private readonly dial
  /** Seconds since the heath went over into the valley, and how lens and car stood just then. */
  private crossed = 9
  private readonly kept = { eye: 3.6, aim: .86, nod: 0, roll: 0 }
  /** Seconds since the car stood still at the house, or -1. */
  private stood = -1
  private still = 0
  private quiet = 99
  private pressed = false
  private readonly said = new Set<string>()
  private bearing = 0
  private sink = 0
  private sinking = 0
  private pitch = 0
  private pitching = 0
  private dip = 1
  private dipping = 0
  private since = 9
  private back = 0
  private lean = 0
  private readonly eye = V()
  private readonly aim = V()
  private fov = 58
  private height = 0

  constructor(private readonly ctx: FieldContext, _resume: boolean, confirm?: () => string) {
    neon.show(allNeon('off'))
    const kit = this.kit = missionKit(ctx)
    kit.words(words)
    kit.wipes('fade')
    const car = cars.find(c => c.id === 'cx30')!, tune = { ...makeTune(car), neon: false, wing: false }
    this.home = new Homeward(terrainFor(ctx.track), car, tune)
    this.ride = { ...car, topSpeed: car.topSpeed * 2.8 }
    this.tune = tune
    const model = this.model = makeVehicle(car, tune)
    plain(model, tune.paint)
    const fit = mountFor('cx30', model.root)
    this.tree = spruce(fit.roof, fit.roof?.at(0, fit.z) ?? 1.48)
    model.root.add(this.tree.mesh)
    ctx.prepareVehicle?.(model)
    Shadows.prepare(model.root)
    this.drifts = new Drifts(ctx.ground)
    this.snow = new Powder(ctx.ground)
    model.root.traverse(o => { if (o instanceof T.Sprite && o.name === 'Headlight glow') this.halos.push({ material: o.material, was: o.material.opacity }) })
    // Behind a dark car the road takes only a breath of its red.
    model.lamps.emission = new T.Vector4(-.66, 0, 0, 0)
    this.sky = new Sky(ctx.root.parent)
    this.candles = new Candles(ctx)
    this.wayside = new Wayside(ctx)
    this.end = new Homecoming(ctx, kit, confirm)
    // Kolla stands by the fence, four metres off the lane, and looks at who is coming.
    const by = valleyWay.at(cues.kolla), kx = by.x + Math.cos(by.yaw) * 4, kz = by.z + Math.sin(by.yaw) * 4
    this.fence = { x: kx, z: kz, yaw: Math.PI - by.yaw + .9 }
    // And later at the garden fence, when they are home.
    const gate = this.end.beside(8.5, 9.4)
    this.yard = { x: gate.x, z: gate.z, yaw: gate.yaw + .5 }
    this.ewe(0)
    // The black ewe by moonlight, not by the fire of the saga.
    ;(this.kolla.mesh.material as T.MeshLambertMaterial).color.setRGB(.55, .78, .95)
    Shadows.prepare(this.kolla.root)
    ctx.root.add(model.root, this.drifts.root, this.snow.root, this.kolla.root, this.hooves.mesh, this.wayside.root)
    this.dial = rideGuide(ctx, dialOf(car), false)
    this.bearing = this.home.run.yaw
    this.pose(0)
    this.lens(0)
  }

  // ---------- the opening ----------
  private opened = false
  private readonly landing = { land: 2.5, after: () => this.candles.hut(9) }
  private film() {
    const { ctx, kit, home } = this, hut = shelterSite(ctx.track), floor = ctx.ground(hut.x, hut.z), c = Math.cos(hut.yaw), s = Math.sin(hut.yaw)
    // The middle pane of the orange wall: right of the door, facing the road.
    const at = (x: number, y: number, z: number) => { const p = V(hut.x + c * x + s * z, floor + y, hut.z - s * x + c * z); return () => p }
    const car = () => ({ x: home.run.x, z: home.run.z, yaw: home.run.yaw, y: this.height })
    kit.film([
      { secs: 3.5, from: { eye: at(.17, 1.5, 4.14), aim: at(.17, 1.29, 1.74), fov: 34 }, to: { eye: at(.17, 1.47, 3.84), aim: at(.17, 1.28, 1.74), fov: 34 }, ease: 'even', act: t => this.candles.hut(t - .6) },
      { secs: 3, join: 1.3, on: car, from: { eye: [7.5, .9, 1.0], aim: [-.35, 1.0, -.5], fov: 40 }, to: { eye: [7.8, .9, .6], aim: [-.35, 1.0, -.5], fov: 40 }, ease: 'even', act: t => { this.shown = 1; this.candles.hut(9); if (t > .3) this.call('jol-1a') } },
    ], this.landing)
  }

  // ---------- parts, for whoever comes back, and for pictures ----------
  advance() { if (this.phase === 'outro') this.end.press(this.stood) }
  /** The key he has driven with all evening works in the last picture too, once he has let go of it; and either seat's. */
  private readonly down = [true, true, true]
  private again(input: Drive) {
    // Each pedal by itself: one that is still held from the drive does not silence the other. Only what the kit holds down for nobody is no hand.
    const { down } = this, seats = this.ctx.pedals?.(), own = !this.kit.alone, now = [seats ? seats[0] : own && input.throttle > .5, !!seats?.[1], own && !!input.item]
    const fresh = now.some((on, i) => on && !down[i])
    now.forEach((on, i) => { down[i] = on })
    if (fresh) this.advance()
  }
  get reached() { return this.phase !== 'drive' || this.home.part === 'heath' ? 0 : this.home.s < cues.junction ? 2 : 3 }
  skipTo(part: number) {
    const { home, kit } = this
    if (part > 1) this.opened = true
    // From a film that has begun, straight to the place.
    this.landing.land = 0
    // And if a picture of the old place is still up, it dissolves into the new one.
    kit.pick = () => { kit.pick = undefined; return 'fade' }
    kit.cuts.stay(); kit.cuts.leave(); kit.guide.clear(); kit.host.hush()
    this.crossed = 9; this.stood = -1; this.phase = 'drive'; this.back = this.lean = 0; this.still = 0; this.pressed = part > 1
    if (part >= 2) home.place('valley', part >= 3 ? cues.junction + 24 : cues.open - 30, part >= 3 ? 6 : rolling)
    else home.place('heath', 0, 0)
    this.drifts.from(home.part)
    this.candles.from(home.part, home.s)
    this.wayside.from(home.part, home.s)
    if (part >= 3) this.sky.wide(); else this.sky.sleep()
    this.said.clear()
    this.bearing = home.run.yaw
  }

  // ---------- every frame ----------
  update(dt: number, input: Drive & { kvitta?: boolean, go?: boolean }) {
    // Whoever comes back further on has seen the film.
    if (!this.opened) { this.opened = true; this.film() }
    const { ctx, kit, home } = this, driving = kit.playing && this.phase === 'drive'
    this.quiet = kit.host.busy ? 0 : this.quiet + dt
    let throttle = 0
    this.crossed += dt
    if (driving) {
      // Nobody at the wheel: the car takes them home, in no hurry.
      const down = input.throttle > .25
      // Somebody takes the pedal back from the car that drove by itself.
      if (down && input.go && this.still > alone + .4) this.still = 0
      const own = down && !(this.still >= alone)
      if (!own || Math.abs(input.steer) > .25 || input.brake > .25) this.still = Math.abs(input.steer) > .25 || input.brake > .25 || input.kvitta ? 0 : this.still + dt
      if (own) { this.pressed = true; this.still = 0 }
      throttle = down ? own ? input.throttle : slow : 0
      home.update(dt, { throttle, brake: input.brake, steer: input.steer })
      if (home.part === 'heath' && home.s >= cues.heathEnd) this.cross()
      if (home.arrived) this.arrive()
    }
    if (this.stood >= 0) { this.stood += dt; this.again(input) }
    this.weather(dt, driving)
    if (this.phase === 'drive') this.tell(driving)
    this.sky.update(dt)
    this.candles.update(dt, home, input.kvitta && driving)
    this.pose(dt)
    this.wayside.update(dt, home, this.eye, this.model.root.position)
    this.moonlight(dt)
    if (home.part === 'valley' && home.s > cues.west) {
      // Behind them and out of every picture she goes home too.
      if (home.s > cues.kolla + 32) this.fence = this.yard
      this.ewe(this.clock += dt)
    }
    this.end.update(dt, this.stood)
    this.shine()
    this.snow.update(dt, this.lamp, this.ahead)
    const { run } = home, seen = this.stood < 0
    this.dial.update(dt, { x: run.x, z: run.z, yaw: run.yaw, speed: run.speed, steer: run.steer }, undefined, seen)
    ctx.hud.toggleAttribute?.('data-jol-end', !seen)
    if (this.stood < .5) ctx.motor?.(dt, Math.abs(run.speed), throttle * .5, false, 0, false, this.ride, this.tune, run)
    else if (!this.parked) { this.parked = true; ctx.parkMotor?.() }
    this.lens(dt)
    if (this.phase === 'outro' && this.end.over) this.win()
  }
  /** In the powder of the last drift the heath goes over into the valley. Car, tree, powder and lens stay in the picture as they are: only the land around them is another. */
  private cross() {
    const { home, kit, model, eye, aim, kept } = this, { run } = home, { x, z, yaw, speed } = run, y = this.height, gap = wrap(yaw - this.bearing)
    kit.cuts.dissolve(1.2)
    Object.assign(kept, { eye: eye.y - y, aim: aim.y - y, nod: model.root.rotation.x, roll: model.root.rotation.z })
    this.crossed = 0
    home.place('valley', cues.open, speed)
    this.bearing = run.yaw - gap
    model.resetMotion?.()
    this.pose(0)
    this.snow.carry(x, y, z, run.x, this.height, run.z, run.yaw - yaw)
  }
  /** While the lens stands beside the car the moon is on this side of it. */
  private shown = 0
  private glow = 0
  private moonlight(dt: number) {
    this.glow += (this.shown - this.glow) * -Math.expm1(-dt * 1.6)
    this.shown = 0
    const { run } = this.home, s = Math.sin(run.yaw), c = Math.cos(run.yaw)
    if (this.glow > .01) lampField.add(run.x + c * 5 + s * .8, this.height + 3.4, run.z + s * 5 - c * .8, 13, 0xc4d4f0, 1.3 * this.glow)
  }
  private ewe(t: number) { const stand = this.fence; this.kolla.pose(kollaAt([], t, { stand }), this.ctx.ground, t); this.hooves.place(0, stand.x, stand.z, stand.yaw, .62, 1.05, this.ctx.ground) }
  private parked = false

  /** A line of the radio, once in the evening. */
  private call(id: string) { if (this.said.has(id)) return; this.said.add(id); this.kit.say(id) }
  private tell(driving: boolean) {
    const { home, kit, said } = this, { s, part } = home
    if (part === 'heath') {
      if (driving && s >= cues.through && s < cues.through + 230 && this.quiet > 8) this.call('jol-1b')
    } else {
      if (s >= cues.there && s < cues.there + 260 && !said.has('jol-2a')) { this.call('jol-2a'); this.call('jol-2b') }
      if (s >= cues.up && s < cues.look + 60) this.call('jol-3a')
      if (s >= cues.look) this.sky.open()
      if (s >= cues.look + 40 && s < cues.back + 60) this.call('jol-3b')
    }
    // One sign at a time: the pedal until he has it, and again when he has let go for a while.
    if (!driving) { kit.guide.clear(); return }
    kit.steps(Math.max(0, this.reached - 1), this.parts)
    if (!this.pressed || this.still > 6) kit.guide.step('go', { key: 'throttle', press: 'hold', seat: 'driver', waited: this.still > 6, after: [6, 999] })
    else kit.guide.clear()
  }
  private arrive() {
    if (this.phase !== 'drive') return
    this.phase = 'outro'
    this.stood = 0
    this.down.fill(true)
    // They are home: whoever leaves at the last picture has finished it too.
    this.kit.won()
    this.kit.guide.clear()
    this.candles.all()
    this.sky.wide()
  }
  private win() {
    this.phase = 'done'
    // The page waits in silence, without the wind.
    this.kit.house.sound?.still?.(true)
    this.kit.win({ summary: 'Gleðileg jól' })
  }

  // ---------- snow under the wheels ----------
  private weather(dt: number, driving: boolean) {
    const { home, drifts, snow, tree } = this, { run } = home
    if (driving) {
      const hit = drifts.drive(home.part, home.s, home.lateral), fx = Math.sin(run.yaw), fz = -Math.cos(run.yaw)
      if (hit) {
        const { drift, met } = hit, big = drift.size === 'big', x = run.x + fx * nose, z = run.z + fz * nose, y = this.height + .15
        if (met) {
          snow.burst(x + fx * .3, y, z + fz * .3, fx, fz, Math.max(5, run.speed), big ? 1 : .6)
          this.dipping = big ? .22 : .12
          this.since = 0
          this.pitching = big ? 1.5 : 1.1
          this.sinking = big ? 1.1 : .75
          tree.knock(big ? .5 : .32)
          // A soft low thump of snow: as from far off, for the ear hears no less of it than that.
          this.ctx.impact?.('crash', big ? .34 : .24, { pan: 0, distance: 80, material: 'snow' }, { duck: false })
        }
        if (home.s + nose < drift.to - 1.5) snow.spray(x - fx * .5, y + .1, z - fz * .5, fx, fz, Math.max(4, run.speed), run.speed * dt, big ? 1 : .5)
      }
    }
    // The drift takes a little of the pace, and gives it back.
    this.since += dt
    this.dip = 1 - this.dipping * smooth(this.since, 0, .4) * (1 - smooth(this.since, .4, 1.6))
    home.drag = this.dip
    // Nose and lens sit on soft springs.
    for (let left = Math.min(dt, .1); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120)
      this.pitching += (-this.pitch * 60 - this.pitching * 9) * h
      this.pitch += this.pitching * h * 6
      this.sinking += (-this.sink * 34 - this.sinking * 8.5) * h
      this.sink += this.sinking * h
    }
    tree.update(dt)
  }

  // ---------- the car on its road ----------
  private pose(dt: number) {
    const { model, ctx, home: { run }, home } = this, { x, z, yaw } = run, dx = Math.sin(yaw), dz = -Math.cos(yaw), front = -model.axles.front, rear = model.axles.rear
    const f = ctx.ground(x + front * dx, z + front * dz) + this.drifts.under(home.part, home.s + front), b = ctx.ground(x - rear * dx, z - rear * dz) + this.drifts.under(home.part, home.s - rear)
    const slope = ctx.ground(x - dz, z + dx) - ctx.ground(x + dz, z - dx)
    this.height = (b * front + f * rear) / (front + rear) + .023
    model.root.position.set(x, this.height, z)
    const settled = smooth(this.crossed, .3, 1.5), { nod, roll } = this.kept
    model.root.rotation.set(mix(nod, Math.atan2(f - b, front + rear) + Math.max(-.2, this.pitch) * Math.PI / 180, settled), -yaw, mix(roll, Math.atan2(slope, 2), settled), 'YXZ')
    model.update(dt, run.speed, run.steer, false, false, ctx.motion !== false)
  }

  /** The dipped lamps, level on the road that lies before them. */
  private shine() {
    const { ctx, home, model, road, lamp, ahead, height } = this, { x, z, yaw } = home.run, on = home.way.at(home.s + coneLies, this.before)
    // At the end of the lane there is no more way: straight on over the yard.
    if (home.s + coneLies > home.way.length) road.set(x + Math.sin(yaw) * coneLies, 0, z - Math.cos(yaw) * coneLies)
    else road.set(on.x, 0, on.z)
    road.y = ctx.ground(road.x, road.z)
    // The lamps go out with the engine: now the door is the light.
    // On the way up to the house they are turned low, for the windows.
    const lit = 1 - smooth(this.stood, .4, 1.6), low = home.part === 'valley' ? 1 - .3 * smooth(home.s, cues.junction, cues.west) - .25 * smooth(home.s, cues.windows - 24, cues.windows) : 1
    for (const beam of this.beams) beam.intensity = lit * low
    for (const { material, was } of this.halos) material.opacity = was * lit
    aimHeadlights(this.beams, model, 0, [], road)
    ahead.set(Math.sin(yaw), -.06, -Math.cos(yaw)).normalize()
    lamp.set(x, height + .7, z).addScaledVector(ahead, 1.9)
  }

  // ---------- the lens ----------
  /** Behind the car and above it, so that the tree is in every picture. */
  private chase(dt: number, eye: T.Vector3, aim: T.Vector3) {
    const { ctx, home: { run }, height: h } = this, { x, z, yaw, speed } = run, gap = wrap(yaw - this.bearing)
    this.bearing = dt && ctx.motion !== false ? this.bearing + gap * -Math.expm1(-dt * 5) : yaw
    const s = Math.sin(this.bearing), c = -Math.cos(this.bearing), up = 3.6 - Math.min(.15, Math.max(0, this.sink))
    eye.set(x - 8.3 * s, 0, z - 8.3 * c)
    eye.y = Math.max(ctx.ground(eye.x, eye.z) + 2.25, h + up)
    aim.set(x + 6 * s, 0, z + 6 * c)
    aim.y = h + .86 + T.MathUtils.clamp((ctx.ground(aim.x, aim.z) - h) * .8, -1.4, .45)
    return 58 + (ctx.motion !== false ? Math.min(6, Math.abs(speed) * .15) : 0)
  }
  private lens(dt: number) {
    const { ctx, home, eye, aim } = this, { part, s, run } = home
    let fov = this.chase(dt, eye, aim)
    if (this.crossed < 2) {
      const u = smooth(this.crossed, .3, 2)
      eye.y = Math.max(ctx.ground(eye.x, eye.z) + 1.8, mix(this.height + this.kept.eye, eye.y, u))
      aim.y = mix(this.height + this.kept.aim, aim.y, u)
    }
    if (part === 'valley' && this.stood < 0) {
      // A farm across the river, and Kolla by the fence: the lens looks over to them for a moment.
      const want = s > cues.hraun && s < cues.hrauned ? -14 * smooth(s, cues.hraun, cues.hraun + 27) : s >= cues.hrauned && s < cues.hrauned + 40 ? -14 * (1 - smooth(s, cues.hrauned, cues.hrauned + 36)) :
        s > cues.kolla - 22 && s < cues.kolla + 4 ? 8 * smooth(s, cues.kolla - 22, cues.kolla - 12) * (1 - smooth(s, cues.kolla - 6, cues.kolla + 4)) : 0
      this.lean += (want - this.lean) * -Math.expm1(-dt * 6)
      if (Math.abs(this.lean) > .01) {
        const r = this.lean * Math.PI / 180, dx = aim.x - eye.x, dz = aim.z - eye.z
        aim.x = eye.x + dx * Math.cos(r) - dz * Math.sin(r); aim.z = eye.z + dx * Math.sin(r) + dz * Math.cos(r)
      }
      // The look back: round the right side of the car to a place ahead of it, and home again.
      const to = s >= cues.look && s < cues.back ? 1 : 0
      this.back = T.MathUtils.clamp(this.back + (to ? dt / 2.7 : -dt / 2.3), 0, 1)
      if (this.back > 0) {
        // The picture turns evenly from the bonnet to the mountain, and the car stays in it all the way.
        const u = smooth(this.back), low = aim.y, turn = this.bearing - 3.002 * u, off = turn + .185 * u, r = mix(8.3, 10.8, u), far = mix(14.3, 23.5, u)
        eye.set(run.x - Math.sin(off) * r, 0, run.z + Math.cos(off) * r)
        eye.y = Math.max(ctx.ground(eye.x, eye.z) + 1.3, this.height + mix(3.6, 3.3, u))
        aim.set(eye.x + Math.sin(turn) * far, 0, eye.z - Math.cos(turn) * far)
        aim.y = mix(low, ctx.ground(aim.x, aim.z) + .8, u)
        fov = mix(fov, 50, u)
      }
    }
    if (this.stood >= 0) fov = this.end.lens(eye, aim, fov, this.model.root, this.height)
    this.fov = fov
    ctx.draw(eye, aim, fov, dt, this.model, run.speed)
  }

  dispose() {
    this.kit.house.sound?.still?.(false)
    this.dial.dispose()
    this.end.dispose()
    this.candles.dispose()
    this.wayside.dispose()
    this.drifts.dispose()
    this.tree.dispose()
    this.snow.dispose()
    // His lamps go out with him.
    setLamp(2, 0, 1, 0, 0)
    setLamp(3, 0, 0, -1, 0)
    this.sky.dispose()
    this.ctx.hud.removeAttribute?.('data-jol-end')
    neon.show()
  }
}
export const begin = (ctx: FieldContext, resume: boolean, confirm?: () => string) => new Jol(ctx, resume, confirm)