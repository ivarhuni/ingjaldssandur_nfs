import * as T from 'three'
import type { FieldContext } from './field'
import type { RoamDrive } from './roam-drive'
import type { SeaCraft } from './sea-craft'
import { SeaDrive } from './sea-drive'
import { SeaIsle } from './sea-isle'
import { homeward, lead, type Gate } from './sea-lead'
import { SeaLife } from './sea-life'
import { SeaSpray } from './sea-spray'
import { SeaToys } from './sea-toys'
import { AirDome, SeaUnder } from './sea-under'
import { seaOf, type Sea } from './sea-water'
import { GlassKey } from './glass'
import type { Car, Drive, Tune, VehicleModel } from './types'

const downward = '<svg viewBox="0 0 40 40" aria-hidden="true"><path fill="#fff" d="M14 4h12v15h9L20 37 5 19h9Z"/></svg>'

// Driving into the sea and out of it again. At the water's edge the machine
// leaps off the last wave, time slows down, and in the air it unfolds into its
// own boat; it comes down like a bomb and is a boat from then on. Near the
// strand it does the same the other way round and runs up the sand with its
// wheels already turning.

type Field = Pick<FieldContext, 'root' | 'track' | 'light' | 'ground' | 'motion'> & Partial<Pick<FieldContext, 'sceneCue' | 'prepareCue' | 'impact' | 'chime' | 'trick' | 'submerge' | 'hint' | 'hud'>>
export interface SeaRide { run: RoamDrive, model: VehicleModel, craft: SeaCraft, car: Car, tune: Tune }
export type SeaState = 'land' | 'leap' | 'sea' | 'beach'

/** Metres from the wheels up to the middle of a machine. */
const heart = .85
/** How far a car may wade before it has to be a boat: metres off the tide line. */
const wade = 17
/** Seconds of real time the change takes, out and in. */
const unfold = 1.7, fold = 1.15
/** From here on, metres off the strand, the helm turns home by itself; so far along the coast too. */
const far = 700, aside = 2300

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }

interface Shore { wet(x: number, z: number): boolean, deep?(x: number, z: number): boolean, inYard(x: number, z: number): boolean, height(x: number, z: number): number, shoreline(x: number): number }
/** The ground of the valley for a car that may run into the sea from the strand. Rivers and cliffs stay what they are. */
export function openStrand<G extends Shore>(land: G): Pick<Shore, 'wet' | 'inYard' | 'deep'> {
  const open = (x: number, z: number) => {
    const off = land.shoreline(x) - z
    return off > -3 && off < wade + 6 && strand(land, x)
  }
  return {
    inYard: (x, z) => land.inYard(x, z),
    wet: (x, z) => land.wet(x, z) && !open(x, z),
    deep: (x, z) => !!land.deep?.(x, z) && !open(x, z),
  }
}
/** Is there sand here to drive up on, or a cliff? */
export function strand(land: Pick<Shore, 'height' | 'shoreline'>, x: number) {
  const z = land.shoreline(x), h = land.height(x, z + 14)
  return h > .05 && h < 2.4 && land.height(x, z + 34) < 6
}

export class SeaPlay {
  state: SeaState = 'land'
  readonly drive: SeaDrive
  /** 0 a car, 1 a boat. */
  open = 0
  private sea?: Sea
  private spray?: SeaSpray
  private toys?: SeaToys
  private isle?: SeaIsle
  private life?: SeaLife
  private under?: SeaUnder
  private gates: Gate[] = []
  private readonly calmly: { x: number, z: number, r: number, push: number }[] = []
  private dome?: AirDome
  /** How far the lens has gone down with the boat, 0 to 1, and how long it has been there. */
  private dunk = 0
  private sunk = false
  private dives = 0
  private sign?: GlassKey
  /** Where it left the strand, and whether the helm is on its way back there. */
  private readonly left = { x: 0, z: 0 }
  private homing = false
  private readonly about = { x: 0, y: 0, z: 0, vx: 0, vz: 0, r: 2.6 }
  private clock = 0
  private calm = 0
  private wrung = 0
  private side = 1
  private shake = 0
  private camera = 0
  private bearing = 0
  private fov = 60
  private readonly was = new T.Vector3()
  private readonly point = new T.Vector3()
  private rush?: { move(at: { gain?: number }): void, stop(fade?: number): void }
  private readonly controls: Drive = { steer: 0, throttle: 1, brake: 0, clutch: 0, boost: false, handbrake: false, shiftUp: false, shiftDown: false, reset: false }

  constructor(private readonly ctx: Field, private readonly ride: () => SeaRide) {
    const play = this
    this.drive = new SeaDrive({
      get now() { return play.sea!.now },
      read: (x, z, t, out) => play.sea!.read(x, z, t, out),
      depth: (x, z) => play.sea!.depth(x, z),
      offshore: (x, z) => play.sea!.offshore(x, z),
      deck: (x, z) => play.toys?.deck(x, z),
    })
    this.find()
    for (const name of ['ratchet', 'thunk', 'cloth', 'launch', 'surf', 'glint'] as const) ctx.prepareCue?.(name)
  }

  private find() {
    if (this.sea) return this.sea
    const sea = this.sea = seaOf(this.ctx.track)
    if (!sea) return
    const { ctx } = this, z = (x: number, off: number) => sea.land.shoreline(x) - off
    this.spray = new SeaSpray(sea, ctx.light)
    const toys = this.toys = new SeaToys(sea, ctx)
    // The ramp throws whoever goes straight out towards the skerry, and its tunnel lies in line with it.
    const isle = this.isle = new SeaIsle(sea, -600, z(-600, 356), 0, ctx)
    this.calmly.push({ x: -330, z: z(-330, 560), r: 95, push: 74 }, { x: -352, z: z(-352, 185), r: 40, push: 160 })
    this.life = new SeaLife(sea, ctx.light, {
      skerry: { x: -352, z: z(-352, 185) }, whale: { x: -330, z: z(-330, 560) }, dolphins: { x: -560, z: z(-560, 470) },
    }, this.spray, (what, gain, away) => { ctx.sceneCue?.(what, { gain, distance: away }) })
    this.life.dolphins.shy = (x, at) => isle.covers(x, at, 3)
    this.gates = toys.ramps.map(({ x, z, yaw }) => ({ x, z, yaw, reach: 125, wide: 32, both: false }))
    this.under = new SeaUnder(sea, -1030, -170, (x, at) => isle.covers(x, at, 1) || (x + 352) ** 2 + (at - z(-352, 185)) ** 2 < 15 ** 2)
    this.dome = new AirDome()
    ctx.root.add(this.spray.root, toys.root, this.life.root, this.under.root, this.dome.mesh)
    isle.addTo(ctx.root as T.Group)
    return sea
  }

  get afloat() { return this.state !== 'land' }

  /** Time as the change wants it: it holds its breath while the parts fly. */
  pace(dt: number) {
    if (this.state === 'land' || this.ctx.motion === false) return dt
    this.clock += dt
    if (this.state === 'leap') return dt * (1 - .68 * smooth(0, .16, this.clock) * (1 - smooth(unfold - .15, unfold + .30, this.clock)))
    if (this.state === 'beach') return dt * (1 - .52 * smooth(0, .14, this.clock) * (1 - smooth(fold - .2, fold + .2, this.clock)))
    return dt
  }

  /** One frame at sea or at its edge. False while the car is on its own ground. */
  update(dt: number, input: Drive): boolean {
    const sea = this.find()
    if (!sea) return false
    if (this.ctx.motion === false && this.state !== 'land') this.clock += dt
    const { drive } = this, { run, craft } = this.ride()
    // Somebody has put the car elsewhere: the reset key here, or a mode of its own before this frame.
    if ((input.reset || run.recovered) && this.state !== 'land') { this.land(); return false }
    if (this.state === 'land') {
      this.calm = Math.max(0, this.calm - dt)
      const fx = Math.sin(run.yaw), fz = -Math.cos(run.yaw), way = Math.sign(run.speed || 1), nose = craft.length * .3
      const off = sea.offshore(run.x + fx * nose * way, run.z + fz * nose * way), seaward = sea.offshore(run.x + fx * 4, run.z + fz * 4) - sea.offshore(run.x, run.z)
      if (off > 1.2 && this.calm <= 0 && seaward * way > .8 && Math.abs(run.speed) > 1.5 && strand(sea.land, run.x)) this.leap(sea, run, craft)
      else return false
    }
    const before = this.was.set(drive.x, 0, drive.z), t = sea.now + dt, out = sea.offshore(drive.x, drive.z)
    if (this.state === 'beach') {
      this.ashore(sea, run, dt, input)
      // Turned round in the shallows: it is a boat again.
      if (dt > 0 && out > 1 && sea.offshore(drive.x, drive.z) >= out) { this.state = 'sea'; this.wrung = 0 }
    }
    else {
      const c = this.controls
      if (this.state === 'leap') { c.steer = input.steer * .35; c.throttle = 1; c.brake = 0; c.boost = false; c.handbrake = c.item = false }
      else { c.item = input.item; c.steer = input.steer; c.throttle = input.throttle; c.brake = input.brake; c.boost = input.boost; c.handbrake = input.handbrake }
      this.bounds(sea, dt)
      if (this.state === 'sea') { this.isle?.guide(drive, dt); for (const gate of this.gates) lead(drive, gate, dt) }
      drive.update(dt, c, this.floor)
      const { landed } = drive
      if (drive.plunged) { this.dives++; this.plunge(drive.plunged, t) }
      this.advise(this.state === 'sea' && this.dives < 2 && !drive.submerged && sea.offshore(drive.x, drive.z) > 115)
      if (drive.breached) this.breach(drive.breached, t)
      if (drive.stunts) { drive.nitro = 1; this.ctx.trick?.(2, .8, 0); this.ctx.sceneCue?.('glint', { gain: .7 }) }
      if (landed && landed.air > .2) this.smack(landed.hard, landed.air, t)
      if (this.state === 'leap' && (this.clock > unfold && !drive.flying || this.clock > 4)) this.state = 'sea'
      const depth = sea.depth(drive.x + Math.sin(drive.yaw) * 2.2, drive.z - Math.cos(drive.yaw) * 2.2)
      const off = sea.offshore(drive.x, drive.z)
      // Only on its way in: whoever has just leapt off the strand at an angle is in the shallows too.
      if (this.state === 'sea' && depth < .72 && off < wade && out - off > .5 * dt && !drive.flying && !drive.submerged) {
        if (strand(sea.land, drive.x) && !(sea.land.wet(drive.x, sea.land.shoreline(drive.x) + 9))) this.land_ho()
        else drive.push(0, 0, -6 * dt)
      }
    }
    this.open = this.state === 'leap' ? clamp(this.clock / unfold) : this.state === 'beach' ? 1 - clamp(this.clock / fold) : Math.min(1, this.open + 3 * dt)
    this.wake(sea, craft, before, dt, t)
    // The rest of the valley follows the same vehicle as before.
    run.x = drive.x; run.z = drive.z; run.yaw = drive.yaw; run.speed = drive.speed; run.steer = drive.steer
    run.nitro = drive.nitro; run.boosting = drive.boosting; run.braking = drive.braking && this.state === 'sea'
    run.impact = drive.impact; run.recovered = false
    if (this.state === 'beach' && this.clock >= fold + .1 && sea.offshore(run.x, run.z) < wade - 2) this.land()
    return true
  }

  private readonly floor = (x: number, z: number) => Math.max(this.sea!.land.height(x, z), this.isle!.ground(x, z))

  /** Head first into a wave, with a last breath of air. */
  private plunge(speed: number, t: number) {
    const { drive } = this, fx = Math.sin(drive.yaw), fz = -Math.cos(drive.yaw)
    this.spray?.crown(drive.x + fx * 2, drive.z + fz * 2, 1.6, .7, drive.vx * .55, drive.vz * .55, t)
    this.under?.blow(drive.x, drive.y - .4, drive.z, 90, 1.5, drive.vx * .6, -1, drive.vz * .6, 1.3)
    this.ctx.impact?.('landing', .35 + Math.min(.3, speed * .012), { pan: 0, distance: 3, material: 'water' } as never)
    this.ctx.sceneCue?.('launch', { gain: .35 })
  }
  /** Out of the deep like a dolphin, and the sea goes up with it. */
  private breach(up: number, t: number) {
    const { drive } = this
    this.spray?.crown(drive.x, drive.z, 2.3, .95, drive.vx * .75, drive.vz * .75, t)
    this.shake = Math.max(this.shake, .5)
    this.ctx.impact?.('boom', .5, { pan: 0, distance: 4, material: 'water' } as never)
    this.ctx.sceneCue?.('launch', { gain: .5 + up * .03 })
  }

  /** Nobody gets lost out there: a wide arc, and home to the strand it came from. */
  private bounds(sea: Sea, dt: number) {
    const { drive } = this, off = sea.offshore(drive.x, drive.z), side = Math.abs(drive.x)
    if (off > far || side > aside) this.homing = true
    // Whoever steers has the last word at first, further out the sea has.
    if (this.homing) this.homing = homeward(drive, this.left, dt, Math.max(smooth(far + 150, far + 300, off), smooth(aside, aside + 300, side))) || off > far || side > aside
    // Round the whale and the seals' rock the water itself carries a boat past, at a good distance.
    for (const c of this.calmly) {
      const dx = drive.x - c.x, dz = drive.z - c.z, d = Math.hypot(dx, dz) || 1
      if (d > c.r) continue
      const much = c.push * (1 - d / c.r) * dt, turn = Math.sin(Math.atan2(dx, -dz) - drive.yaw)
      drive.push(dx / d * much, 0, dz / d * much)
      drive.yaw += Math.sign(turn) * Math.min(1, Math.abs(turn) + .3) * 1.5 * (1 - d / c.r) * dt
    }
  }

  private leap(sea: Sea, run: RoamDrive, craft: SeaCraft) {
    const { drive } = this, speed = Math.max(13, Math.abs(run.speed)), yaw = run.speed < -1 ? run.yaw + Math.PI : run.yaw, y = this.ride().model.root.position.y
    this.state = 'leap'
    this.clock = 0
    this.homing = false
    this.left.x = run.x; this.left.z = sea.land.shoreline(run.x) + 12
    drive.tune = craft.form.tune
    drive.launch(run.x, y, run.z, yaw, speed, 5.6 + Math.min(2.4, speed * .07), run.nitro)
    this.camera = y
    this.bearing = yaw
    // The camera goes to the side the sun shines on.
    this.side = Math.cos(yaw) * -.8 + Math.sin(yaw) * .3 > 0 ? 1 : -1
    this.spray?.crown(run.x + Math.sin(yaw) * 1.6, run.z - Math.cos(yaw) * 1.6, 1.3, .55, Math.sin(yaw) * speed * .5, -Math.cos(yaw) * speed * .5, sea.now)
    this.ctx.sceneCue?.('launch', { gain: .8 })
    this.ctx.impact?.('landing', .5, { pan: 0, distance: 3 , material: 'water' } as never)
  }

  private land_ho() {
    const { drive } = this
    this.state = 'beach'
    this.clock = 0
    drive.vy = Math.max(drive.vy, 3.1)
    this.ctx.sceneCue?.('ratchet', { gain: .8 })
  }

  /** Over the last metres and up the sand. */
  private ashore(sea: Sea, run: RoamDrive, dt: number, input: Drive) {
    const { drive } = this, sin = Math.sin(drive.yaw), cos = Math.cos(drive.yaw)
    let ahead = drive.speed
    const off = sea.offshore(drive.x, drive.z), want = Math.max(off > 1 ? 9 : 5, input.throttle * 22)
    ahead += clamp(want - ahead, -12 * dt, 14 * dt)
    drive.vx = sin * ahead; drive.vz = -cos * ahead
    drive.yaw += input.steer * .7 * dt
    drive.x += drive.vx * dt; drive.z += drive.vz * dt
    drive.vy -= 9.81 * dt
    drive.y += drive.vy * dt
    const ground = this.ctx.ground(drive.x, drive.z) + .023
    if (drive.y < ground) {
      if (drive.vy < -2) { this.ctx.impact?.('landing', .45, { pan: 0, distance: 3 }); this.shake = Math.max(this.shake, .3) }
      drive.y = ground
      drive.vy = 0
    }
    const { front, rear } = this.ride().model.axles, f = this.ctx.ground(drive.x - front * sin, drive.z + front * cos), b = this.ctx.ground(drive.x - rear * sin, drive.z + rear * cos)
    const k = -Math.expm1(-dt * 7)
    drive.pitch += (Math.atan2(f - b, rear - front) - drive.pitch) * k
    drive.roll -= drive.roll * k
    drive.steer += (input.steer - drive.steer) * k
    drive.impact = 0
    this.wrung = 1.6
    void run
  }

  private land() {
    this.state = 'land'
    this.open = 0
    this.calm = .9
    this.rush?.stop(.4)
    this.rush = undefined
    this.surface()
    this.advise(false)
    if (this.sea) this.sea.focus.held = false
  }
  private surface() { if (this.sunk) { this.sunk = false; this.dunk = 0; this.ctx.submerge?.(false) } }

  /** The key that dives, until somebody has done it twice. */
  private advise(on: boolean) {
    const { hud, hint } = this.ctx
    if (hud && hint) (this.sign ??= new GlassKey(hud)).show(on ? hint('item') : undefined, { over: downward })
  }

  private smack(hard: number, air: number, t: number) {
    const { drive } = this, first = this.state === 'leap', force = first ? 1 : clamp((hard - 1.5) / 9) * .9
    if (first) this.state = 'sea'
    if (force < .08) return
    this.spray?.crown(drive.x, drive.z, first ? 2.6 : 1.7, force, drive.vx * .8, drive.vz * .8, t)
    this.shake = Math.max(this.shake, first ? 1 : force)
    this.ctx.impact?.(first ? 'boom' : 'landing', first ? .75 : .2 + force * .6, { pan: 0, distance: 3, material: 'water' } as never)
    void air
  }

  /** What the hull does to the water and the water to the ear. */
  private wake(sea: Sea, craft: SeaCraft, before: T.Vector3, dt: number, t: number) {
    const { drive, spray } = this, { yaw, speed } = drive, fx = Math.sin(yaw), fz = -Math.cos(yaw), deep = drive.below > .15, low = drive.air < .05 && !deep && this.state !== 'beach', half = craft.length / 2, beam = craft.beam
    sea.focus.held = true
    sea.focus.x = drive.x + fx * 26; sea.focus.z = drive.z + fz * 26
    if (dt <= 0) return
    if (low) {
      const run = Math.abs(speed), up = drive.planing
      sea.hull(drive.x, drive.z, fx, fz, half * (1 - .35 * up), beam, .34 - .12 * up, dt)
      const back = half * .86, white = smooth(2, 14, run), slide = clamp(Math.abs(drive.slip) * .12)
      sea.foam?.lay(before.x - fx * back, before.z - fz * back, drive.x - fx * back, drive.z - fz * back, beam * (.75 + .7 * slide + .25 * white), (.10 + .85 * white) * Math.min(1, dt * 22), (.2 + white) * Math.min(1, dt * 30), .55)
      if (run > 6) for (const s of [-1, 1]) {
        const a = beam * (1.05 + .6 * slide), ox = -fz * s * a, oz = fx * s * a
        sea.foam?.lay(before.x + ox + fx * .6, before.z + oz + fz * .6, drive.x + ox + fx * .6, drive.z + oz + fz * .6, .42 + .8 * slide, .55 * white * Math.min(1, dt * 24), .4 * white * Math.min(1, dt * 24), .8)
      }
      spray?.hull(drive.x, drive.z, yaw, speed, drive.slip, drive.spin, half, beam, craft.form.spray, drive.boosting, dt, t)
    }
    // Down there it leaves a trail of bubbles instead of foam.
    if (drive.submerged && this.under) for (const at of craft.jets) {
      this.point.copy(at).applyEuler(craft.model.root.rotation).add(craft.model.root.position)
      this.under.blow(this.point.x, this.point.y, this.point.z, dt * 95 / craft.jets.length, .35, -fx * 3, 0, -fz * 3)
    }
    if (drive.submerged) this.under?.blow(drive.x + fx * half * .7, drive.y + .6, drive.z + fz * half * .7, dt * 50, beam, drive.vx * .7, 0, drive.vz * .7, .7)
    if (spray && this.open > .9 && this.state === 'sea' && !deep) {
      const input = drive.boosting ? 1 : clamp(this.controls.throttle)
      if (drive.air < .5) for (const at of craft.jets) {
        this.point.copy(at).applyEuler(craft.model.root.rotation).add(craft.model.root.position)
        const y = sea.height(this.point.x, this.point.z, t)
        if (this.point.y > y - .5) { this.point.y = Math.max(this.point.y, y); spray.jet(this.point, yaw, speed, input, drive.boosting, dt, t) }
      }
    }
    if (drive.air > .1 && this.open > .5 && !deep) spray?.drip(drive.x, drive.y, drive.z, drive.vx, drive.vy, drive.vz, beam, craft.length * .8, yaw, clamp(1.1 - drive.air * .8), dt, t)
    // The rush of the water along the hull.
    this.rush ??= this.ctx.sceneCue?.('surf', { gain: .01, hold: true }) as typeof this.rush
    this.rush?.move({ gain: deep ? .02 : low ? .05 + .5 * smooth(2, 30, Math.abs(speed)) + .3 * clamp(Math.abs(drive.slip) * .1) : .06 })
  }

  /** Puts the vehicle where the boat is, and its parts where they belong. Returns false while the car stands on the ground. */
  place(dt: number): boolean {
    const { run, model, craft } = this.ride(), { drive, sea } = this
    // The bay lives whether anybody is out there or not, as long as one can see it.
    if (sea && this.toys) {
      const near = sea.offshore(run.x, run.z) > -420
      this.toys.root.visible = near
      const out = this.state === 'sea' ? drive : undefined, now = sea.now + dt
      this.point.set(run.x, 0, run.z)
      if (near) this.toys.update(dt, out, craft.length / 2, this.spray, this.point)
      this.isle!.update(dt, out, now, this.point)
      this.life!.root.visible = this.under!.root.visible = near
      if (near) {
        const at = this.about, land = this.state === 'land'
        at.x = run.x; at.z = run.z; at.y = land ? 0 : drive.y
        at.vx = land ? Math.sin(run.yaw) * run.speed : drive.vx; at.vz = land ? -Math.cos(run.yaw) * run.speed : drive.vz
        this.life!.update(dt, out, at, now)
        this.under!.update(dt, now, at, this.sunk)
      }
    }
    if (this.state === 'land') {
      if (this.open !== 0) this.open = 0
      model.update(dt, run.speed, run.steer, run.braking, run.boosting, this.ctx.motion !== false)
      craft.pose(0, { dt, seconds: 0, speed: 0, throttle: 0, steer: 0, boost: false, air: 0 })
      if (sea) this.wet(sea, run, model, dt)
      this.dome?.update(dt, false, model.root, 1, 1, 0)
      this.spray?.flush()
      return false
    }
    const throttle = drive.boosting ? 1 : clamp(this.controls.throttle)
    model.root.position.set(drive.x, drive.y, drive.z)
    model.root.rotation.set(drive.pitch + drive.flip, -drive.yaw, drive.roll + drive.tumble, 'YXZ')
    // It turns over round its middle, not round its keel.
    if (drive.flip || drive.tumble) model.root.position.y += heart, model.root.position.sub(this.point.set(0, heart, 0).applyEuler(model.root.rotation))
    const wheels = this.state === 'beach' ? Math.max(drive.speed, 0) * (1 + .8 * this.open) : craft.spin(drive.speed, throttle, this.open)
    model.update(dt, wheels, drive.steer * (1 - this.open), false, drive.boosting, false)
    craft.pose(this.open, { dt, seconds: sea!.now, speed: drive.speed, throttle, steer: drive.steer, boost: drive.boosting, air: drive.air })
    if (craft.click > 0) { this.ctx.sceneCue?.('thunk', { gain: .35 + .5 * craft.click }); if (craft.click < .6) this.ctx.sceneCue?.('cloth', { gain: .7 }) }
    model.root.updateMatrixWorld(true)
    this.dome?.update(dt, drive.submerged, model.root, Math.max(1.25, craft.beam * 1.12), Math.max(1.7, craft.length * .42), .45)
    this.spray?.flush()
    return true
  }

  /** The car in the shallows, and the water it shakes off when it has come out. */
  private wet(sea: Sea, run: RoamDrive, model: VehicleModel, dt: number) {
    const { spray } = this, off = sea.offshore(run.x, run.z)
    if (off > -8 && spray && Math.abs(run.speed) > 2) {
      const fx = Math.sin(run.yaw), fz = -Math.cos(run.yaw), { front, rear, rearTyre } = model.axles, w = rearTyre?.x || .5
      let id = 0
      for (const a of [front, rear]) for (const s of [-1, 1]) {
        const x = run.x - fx * a - fz * s * w, z = run.z - fz * a + fx * s * w, deep = sea.height(x, z) - sea.land.height(x, z)
        spray.wheel(id++, x, z, run.yaw, s, run.speed, clamp(deep, 0, .5), a === front, dt)
        if (deep > .03) sea.foam?.lay(x, z, x - fx * run.speed * dt, z - fz * run.speed * dt, .32, .5 * Math.min(1, dt * 20), .3 * Math.min(1, dt * 20), .7)
      }
    }
    if (this.wrung > 0) {
      this.wrung -= dt
      const much = smooth(0, 1.2, this.wrung), now = sea.now
      // Like a dog: a quick shiver, and the drops fly.
      model.root.rotation.z += Math.sin(now * 46) * .030 * much
      spray?.drip(run.x, model.root.position.y + .3, run.z, Math.sin(run.yaw) * run.speed, 1, -Math.cos(run.yaw) * run.speed, 1, 3.6, run.yaw, 1.3 * much, dt, now)
    }
  }

  /** The lens at sea. Returns its field of view, or nothing while the car has its own. */
  view(eye: T.Vector3, target: T.Vector3, dt: number): number | undefined {
    if (this.state === 'land' || !this.sea) { this.shake = 0; return }
    const { drive, sea } = this, still = this.ctx.motion === false, speed = Math.abs(drive.speed)
    const go = speed > 5 ? Math.atan2(drive.vx, -drive.vz) : drive.yaw, mid = drive.yaw + Math.atan2(Math.sin(go - drive.yaw), Math.cos(go - drive.yaw)) * (drive.speed > 0 ? .45 : 0), gap = mid - this.bearing
    this.bearing = still || dt <= 0 ? mid : this.bearing - Math.atan2(Math.sin(gap), Math.cos(gap)) * Math.expm1(-dt * 5.2)
    this.camera += (drive.y - this.camera) * (still ? 1 : -Math.expm1(-dt * (drive.y > this.camera ? 3.4 : 4.6)))
    // During the change it swings round to the side and low over the water, so that one sees every part of it.
    const look = still ? 0 : this.state === 'leap' ? smooth(0, .45, this.clock) * (1 - smooth(unfold + .15, unfold + 1.1, this.clock)) : this.state === 'sea' ? 1 - smooth(unfold + .15, unfold + 1.1, this.clock) : smooth(0, .35, this.clock) * .55 * (1 - smooth(fold - .15, fold + .5, this.clock))
    const turn = this.bearing + this.side * look * 1.95, sx = Math.sin(turn), sz = -Math.cos(turn), boom = 8.4 + Math.min(2.2, speed * .055) - look * 1.1
    eye.set(drive.x - sx * boom + Math.sin(this.bearing) * look * 1.2, 0, drive.z - sz * boom - Math.cos(this.bearing) * look * 1.2)
    const high = this.camera + 3.25 - look * 1.75, over = sea.covers(eye.x, eye.z) ? sea.height(eye.x, eye.z, sea.now + dt) + .75 : this.ctx.ground(eye.x, eye.z) + 1
    eye.y = Math.max(high, over)
    // Never inside the rock.
    this.isle?.steady(eye, drive)
    // Down with the boat, and through the surface in one go: the lens never stands half in it.
    this.dunk += ((drive.submerged && drive.below > .5 ? 1 : 0) - this.dunk) * (still ? 1 : -Math.expm1(-dt * (drive.submerged ? 7 : 11)))
    if (this.dunk > .02 && sea.covers(eye.x, eye.z)) {
      const level = sea.height(eye.x, eye.z, sea.now + dt), bed = sea.land.height(eye.x, eye.z) + .7, low = Math.max(bed, Math.min(level - .7, drive.y + 1.45)), y = eye.y + (low - eye.y) * this.dunk
      eye.y = Math.abs(y - level) > .45 ? y : y < level ? level - .45 : level + .45
    }
    const sunk = sea.covers(eye.x, eye.z) && eye.y < sea.height(eye.x, eye.z, sea.now + dt)
    if (sunk !== this.sunk) { this.sunk = sunk; this.ctx.submerge?.(sunk) }
    const bx = Math.sin(this.bearing), bz = -Math.cos(this.bearing), lead = 6.4 * (1 - look)
    target.set(drive.x + bx * lead, this.camera + .95 - .55 * this.dunk + look * (drive.y - this.camera + .05), drive.z + bz * lead)
    if (this.shake > .01 && !still) {
      const s = this.shake, n = sea.now
      eye.y += Math.sin(n * 61) * .10 * s; target.y += Math.sin(n * 47 + 1) * .13 * s; target.x += Math.sin(n * 53) * .07 * s
      this.shake *= Math.exp(-dt * 5.5)
    }
    const want = 59 + (still ? 0 : Math.min(9, speed * .22) + (drive.boosting ? 7 : 0)) - look * 9
    this.fov += (want - this.fov) * (still ? 1 : -Math.expm1(-dt * 4))
    return this.fov
  }

  dispose() { this.rush?.stop(.1); this.surface(); this.sign?.dispose(); if (this.sea) this.sea.focus.held = false }
}
