import * as T from 'three'
import type { Stands } from './body-ground'
import type { Focus } from './focus'
import type { GarageInspection, InspectionPart } from './garage-inspection'
import { barnTurn, type BarnRoom } from './barn-room'
import type { GarageCue } from './garage-sound'
import { GarageSparks } from './garage-sparks'
import { dispose } from './scene-assets'
import type { Tune, VehicleModel } from './types'

// The workshop alive (barn-room.ts is the room itself): who rolls in and who
// rolls out, what flies when something is fitted, and where the lens stands.
// The lens has a few good places in the room. To show another side of a car
// the turntable turns it. Left alone, the garage cuts to a wheel, the lamps
// and the tail, as a film about a car does, until somebody touches something.

/** From where the lens looks at a car in the garage, 0 being straight at its nose. */
export const homeAngle = -.78

export type Change = 'car' | 'kit' | 'paint' | 'accent' | 'bolt' | 'wing' | 'wheels' | 'neon' | 'cab' | ''
/** What is new about a build, the largest thing first. */
export function changeOf(before: Tune, after: Tune): Change {
  const differs = (...keys: (keyof Tune)[]) => keys.some(key => before[key] !== after[key])
  return differs('kit') ? 'kit' : differs('wing', 'spoiler') ? 'wing' : differs('rim', 'finish', 'tyres') ? 'wheels' : differs('cab') ? 'cab'
    : differs('paint') ? 'paint' : differs('neon') ? 'neon' : differs('bolt') ? 'bolt' : differs('accent') ? 'accent' : ''
}

/** Whether strips burn below its sills. */
const glowsBelow = (root: T.Object3D) => (root.getObjectByName('Tyre shadows and sill light')?.userData.stands as Stands | undefined)?.sill !== undefined

interface Roll {
  model: VehicleModel
  /** Seconds since it set off, below 0 while it waits. */
  t: number
  long: number
  leaves: boolean
  /** Tail first. */
  backwards: boolean
  path: readonly [T.Vector2, T.Vector2, T.Vector2, T.Vector2]
  speed: number
}
interface Lens { azimuth: number, far: number, high: number, x: number, y: number, z: number, fov: number }
interface Cut extends Lens { angle: number, turn: number, long: number, spin: number, soft: number, wide?: boolean }

const at2 = new T.Vector2(), way2 = new T.Vector2(), spot = new T.Vector3(), way = new T.Vector3(), tint = new T.Color()
const smoke = new T.Color(.12, .115, .11), dust = new T.Color(.30, .26, .21)
const lerpAngle = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

export class GarageShow {
  /** Where the lens stands as the car sees it. */
  angle = homeAngle
  readonly sparks = new GarageSparks()
  focus: Focus = { at: 9, deep: 2.6, lens: .09 }
  private model?: VehicleModel
  private coming?: Roll
  private going?: Roll
  private readonly lens: Lens = { azimuth: 0, far: 0, high: 0, x: 0, y: 0, z: 0, fov: 38 }
  private settled = false
  private spin = 0
  private time = 0
  private still = 0
  private cut = -1
  private cutTime = 0
  private lift = 0
  private fall = 0
  private nod = 0
  private nodding = 0
  private bounced = false
  private struck = 9
  private flicker = 9
  private engine = -1

  /** hear: every sound falls in the frame its picture does. */
  constructor(private readonly barn: BarnRoom, private readonly inspection: GarageInspection, private readonly hear: (cue: GarageCue, value?: number) => void = () => {}) {
    barn.root.parent?.add(this.sparks.mesh)
    barn.table.add(inspection.lamp)
    // Somebody holds a lamp up to what was just fitted.
    inspection.lamp.color.set(0xffead0)
    inspection.lamp.intensity = 11
  }

  // ---- what happens to the car --------------------------------------------------

  /** Another vehicle, or the same one built anew. */
  put(model: VehicleModel, change: Change, alive: boolean) {
    const last = this.model
    this.model = model
    model.root.rotation.order = 'YXZ'
    this.touch()
    if (change !== 'car' || !last || !alive) {
      const roll = this.coming
      if (last) dispose(last.root)
      if (roll && change !== 'car') {
        // Still on its way in: the new build goes on from there.
        roll.model = model
        this.barn.root.add(model.root)
        this.barn.outline(model.root)
        this.place(roll, 0)
        return
      }
      this.coming = undefined
      this.barn.welcome(model.root)
      if (alive && last) this.fit(change)
      return
    }
    if (this.going) dispose(this.going.model.root)
    this.hear(`garage-roll${this.voice(model)}`, this.coming ? .5 : 1)
    // The last one leaves past the lens, the new one comes in from the yard.
    const from = this.coming ? this.spotOf(this.coming) : { x: 0, z: 0, yaw: this.angle - homeAngle - this.lens.azimuth - barnTurn }
    this.barn.root.add(last.root)
    const nose = way2.set(-Math.sin(from.yaw), -Math.cos(from.yaw)).clone(), backwards = nose.y < -.12
    if (backwards) nose.negate()
    const side = nose.x > .25 ? 1 : -1
    this.going = { model: last, t: 0, long: 1.25, leaves: true, backwards, speed: 0, path: [new T.Vector2(from.x, from.z), nose.multiplyScalar(9), new T.Vector2(side * 4.9, 12.5), new T.Vector2(side * 1.5, 9)] }
    const shade = last.root.getObjectByName('Tyre shadows and sill light')
    if (shade instanceof T.Mesh) {
      shade.visible = true
      // The floor draws it for the car on the table. For the one that leaves, this has to do.
      shade.material.color.setScalar(.34)
    }
    this.angle = homeAngle + this.lens.azimuth + lerpAngle(0, this.angle - homeAngle - this.lens.azimuth) * .35
    this.coming = { model, t: 0, long: 1.55, leaves: false, backwards: false, speed: 0, path: [new T.Vector2(.1, -13.6), new T.Vector2(0, 17), new T.Vector2(0, 0), new T.Vector2(Math.sin(barnTurn), -Math.cos(barnTurn)).multiplyScalar(8.5)] }
    this.lift = this.fall = this.nod = this.nodding = 0
    this.barn.root.add(model.root)
    this.barn.outline(model.root)
    this.place(this.going, 0)
    this.place(this.coming, 0)
  }

  private voice({ root: { userData: { tractor, bike } } }: VehicleModel) { return tractor ? '-tractor' : bike ? '-bike' : '' }
  private spotOf({ path: [p0, m0, p1, m1], t, long, leaves, backwards }: Roll) {
    const u = T.MathUtils.clamp(t / long, 0, 1)
    // It leaves with its foot down and arrives on its brakes.
    const s = leaves ? Math.pow(u, 1.75) : 1 - Math.pow(1 - u, 2.35), r = 1 - s
    at2.set(0, 0).addScaledVector(p0, r * r * (1 + 2 * s)).addScaledVector(m0, r * r * s).addScaledVector(p1, s * s * (3 - 2 * s)).addScaledVector(m1, -s * s * r)
    way2.set(0, 0).addScaledVector(p0, -6 * s * r).addScaledVector(m0, r * (1 - 3 * s)).addScaledVector(p1, 6 * s * r).addScaledVector(m1, s * (3 * s - 2))
    if (backwards) way2.negate()
    return { x: at2.x, z: at2.y, yaw: Math.atan2(-way2.x, -way2.y) }
  }
  private place(roll: Roll, dt: number) {
    const { root } = roll.model, { x, z, yaw } = this.spotOf(roll), gone = Math.hypot(x - root.position.x, z - root.position.z)
    if (dt > 0) roll.speed = gone / dt
    root.position.set(x, 0, z)
    root.rotation.set(0, yaw, 0)
  }
  private roll(dt: number) {
    const { going, coming } = this
    if (going) {
      going.t += dt
      this.place(going, dt)
      going.model.root.rotation.x = .018 * Math.exp(-going.t * 2)
      going.model.update(dt, going.backwards ? -going.speed : going.speed, 0, false, false)
      if (going.t >= going.long) {
        dispose(going.model.root)
        this.going = undefined
      }
    }
    if (!coming) return
    coming.t += dt
    this.place(coming, dt)
    const braking = coming.t > coming.long * .42
    coming.model.update(dt, coming.speed, -.35 * Math.sin(Math.min(1, coming.t / coming.long) * Math.PI), braking, false)
    // The nose dips under the brakes and comes up when it stands.
    this.nodding += (braking ? -.9 : .35) * dt * Math.min(1, coming.speed / 3)
    if (coming.t < coming.long) return
    this.coming = undefined
    this.barn.welcome(coming.model.root)
    this.angle = homeAngle + this.lens.azimuth
    this.nodding += .42
    this.engine = -.001
    coming.model.update(0, 0, 0, false, false)
  }

  /** Something is bolted on. It shows, wherever on the car it is. */
  private fit(change: Change) {
    const { model, sparks } = this
    if (!model) return
    const { front, rear, radius, rearTyre } = model.axles, side = (rearTyre?.x ?? .7) + .1, long = rear - front, { tallCab, bike } = model.root.userData
    const from = (x: number, y: number, z: number) => model.root.localToWorld(spot.set(x, y, z))
    const to = (x: number, y: number, z: number) => way.set(x, y, z).transformDirection(model.root.matrixWorld)
    model.root.updateWorldMatrix(true, false)
    if (change === 'kit') {
      // Off the jack.
      this.lift = Math.max(this.lift, bike ? .10 : .17)
      this.fall = 0
      this.bounced = false
      this.hear('garage-drop')
    } else if (change === 'paint' || change === 'accent' || change === 'bolt') {
      const paint = tint.copy(model.lamps.paint)
      const whole = change === 'paint', steps = whole ? 7 : 3
      this.hear('garage-spray', whole ? 1 : .6)
      for (let i = 0; i < steps; i++) for (const s of [-1, 1]) {
        const z = front - .8 + (long + 1.5) * i / (steps - 1)
        sparks.cloud(from(s * side * 1.15, whole ? .75 : .5, z), to(s * .5, .25, .4), whole ? 4 : 2, paint, bike ? .34 : .55, .9, 1.0, i * .055)
      }
      sparks.sparks(from(-side, .55, front - .5), to(-.4, .5, -.5), whole ? 16 : 8, 2.4)
    } else if (change === 'wing') {
      const high = tallCab ? 2.2 : bike ? .8 : 1.05, z = bike ? front : rear + .45
      for (const s of [-1, 1]) sparks.sparks(from(s * side * .5, high, z), to(s * .5, .6, .5), 44, 3.8, s < 0 ? 0 : .09)
      this.nodding += bike ? -.25 : .55
      this.hear('garage-clank')
    } else if (change === 'wheels') {
      for (const s of [-1, 1]) sparks.sparks(from(s * side, radius, front), to(s, .4, .1), 40, 3.8, s < 0 ? 0 : .05)
      sparks.cloud(from(-side - .1, .08, front), to(-.4, .1, 0), 3, dust, .32, .7, .8)
      this.lift = Math.max(this.lift, .035)
      this.bounced = false
      this.hear('garage-wrench')
    } else if (change === 'cab') {
      for (const s of [-1, 1]) sparks.sparks(from(s * .5, 1.9, .5), to(s * .5, .5, 0), 36, 3.4, s < 0 ? 0 : .08)
      this.nodding += .3
      this.hear('garage-clank')
    } else if (change === 'neon') {
      this.flicker = 0
      if (glowsBelow(model.root)) this.hear('garage-strips')
    }
  }

  /** A vehicle is on its way in or out. */
  get rolling() { return !!(this.coming || this.going) }

  // ---- what the player does -----------------------------------------------------

  select(part: InspectionPart, burst = 0) {
    this.inspection.select(part, burst)
    this.touch()
  }
  /** The stick or a finger turns the table. */
  push(radians: number) {
    this.inspection.select('')
    this.angle += radians
    this.touch()
  }
  private touch() {
    this.still = 0
    this.cut = -1
  }
  /** The lamps come on one after the other when the door to the garage opens. */
  strike() {
    this.struck = 0
    this.engine = -.9
    this.hear('garage-lamps')
  }

  // ---- every frame ----------------------------------------------------------------

  private cuts(): Cut[] {
    const { front, rear, radius, rearTyre } = this.model!.axles, { tallCab, bike } = this.model!.root.userData
    const side = rearTyre?.x ?? .7, size = bike ? .72 : tallCab ? 1.4 : 1, lamp = this.model!.lamps, turn = this.angle
    const base = { azimuth: 0, x: 0, spin: 0, turn: 0 }
    return [
      { ...base, angle: -1.22, far: 2.75 * size, high: radius + .10, x: -side, y: radius, z: front, fov: 33, long: 4.6, spin: 1.3, soft: .10, turn: -.035 },
      { ...base, angle: -.36, far: 2.7 * size, high: lamp.front[1] + .06, x: -lamp.front[0] * .75, y: lamp.front[1] - .02, z: lamp.front[2] + .1, fov: 32, long: 4.4, soft: .10, turn: .045 },
      { ...base, angle: 2.42, far: 3.5 * size, high: lamp.rear[1] + .10, x: lamp.rear[0] * .3, y: lamp.rear[1] - .04, z: lamp.rear[2] - .1, fov: 35, long: 4.6, soft: .09, turn: -.05 },
      { ...base, azimuth: -.62, angle: turn + .2, far: 7.4, high: 2.95, y: .55, z: 0, fov: 46, long: 5.4, soft: .025, turn: .07, wide: true },
      { ...base, angle: Math.PI / 2 + .25, far: 3.3 * size, high: radius * .9, x: side * .6, y: radius + .22, z: rear * .3, fov: 40, long: 4.4, soft: .07, turn: .06 },
    ]
  }

  /** Moves everything and puts the lens in its place. small: the picture is taller than wide. */
  frame(dt: number, view: T.PerspectiveCamera, orbit: number, held: boolean, small: boolean, motion: boolean) {
    const { model, lens, barn } = this
    if (!model) return
    this.time += dt
    this.still += dt
    const { tallCab: tall, bike } = model.root.userData
    if (Math.abs(orbit) > .14) {
      this.inspection.select('')
      this.touch()
      this.spin += (orbit * 2.3 - this.spin) * -Math.expm1(-9 * dt)
    } else this.spin *= Math.exp(-3.6 * dt)
    this.angle += this.spin * dt
    if (this.going || this.coming) this.roll(dt)
    const idle = motion && !this.coming && !held && this.still > 9
    if (idle && this.still - dt <= 9) { this.cut = 0; this.cutTime = 0 }
    const cuts = this.cut >= 0 ? this.cuts() : undefined
    let shot = cuts?.[this.cut], jump = !this.settled
    if (cuts && shot) {
      if (this.cutTime === 0) jump = true
      this.cutTime += dt
      if (this.cutTime > shot.long) {
        this.cut = (this.cut + 1) % (cuts.length + 1)
        this.cutTime = 0
        shot = undefined
        // Between two rounds the whole car turns on its table for a while.
        if (this.cut === cuts.length) { this.cut = -1; this.still = 0; jump = true; this.angle = homeAngle }
      }
    }
    const pose = this.inspection.update(model, this.coming ? 0 : dt, motion)
    const k = motion ? -Math.expm1(-6.2 * dt) : 1
    // A long lens, a metre off the floor: the car fills its half of the picture and the room stays behind it.
    // The walls stop it at ten metres: a narrow window gets a wider lens instead.
    const wants = Math.max(tall ? 9.3 : 7.0, (small ? tall ? 12.4 : 10.6 : tall ? 14.6 : 12.4) / view.aspect) * (bike ? .69 : 1), home = Math.min(wants, 10.4)
    const wider = (fov: number, by: number) => 2 * T.MathUtils.RAD2DEG * Math.atan(Math.tan(fov * T.MathUtils.DEG2RAD / 2) * by)
    const goal: Lens = { azimuth: 0, far: home, high: 0, x: 0, y: tall ? 1.24 : bike ? .66 : .70, z: 0, fov: wider(32, wants / home) }
    if (shot) {
      Object.assign(goal, { azimuth: shot.azimuth, far: shot.far, high: shot.high, x: shot.x, y: shot.y, z: shot.z, fov: wider(shot.fov, small ? 1.45 : 1) })
      if (this.cutTime <= dt) this.angle = shot.angle
      this.angle += shot.turn * dt
      if (shot.spin) model.update(dt, shot.spin, 0, false, false)
    } else {
      if (pose) {
        goal.far *= pose.zoom
        goal.y += pose.y
        goal.z = pose.z
        if (!held) this.angle += lerpAngle(this.angle, pose.angle) * k
      } else if (this.coming) this.angle += lerpAngle(this.angle, homeAngle + lens.azimuth) * k
      else if (motion && this.still > 1.6 && !held) this.angle -= dt * .105 * Math.min(1, (this.still - 1.6) * .8)
      // Hip height: a car is a big thing. Higher only where a wing or a cab asks for it.
      goal.high = Math.min(2.62, (tall ? 1.30 : bike ? .86 : 1.02) + (small ? .35 : 0) + (pose?.y ?? 0) * 1.1)
      // A hand holds the lens.
      goal.azimuth = motion ? .035 * Math.sin(this.time * .21) : 0
    }
    if (jump) Object.assign(lens, goal)
    else for (const key of ['azimuth', 'far', 'high', 'x', 'y', 'z', 'fov'] as const) lens[key] += (goal[key] - lens[key]) * k
    this.settled = true

    this.spring(dt, model)
    this.lamps(dt)
    this.sparks.update(dt)

    const turn = this.angle - homeAngle - lens.azimuth, a = this.angle
    barn.turn(turn)
    barn.shade(this.coming?.model.root ?? model.root, this.lift)
    view.fov = lens.fov
    view.up.set(0, 1, 0)
    // Between two places the car is still rolling in: the lens looks at where it will stand.
    view.position.set(Math.sin(a) * lens.far + lens.x, lens.high, lens.z - Math.cos(a) * lens.far).applyAxisAngle(view.up, turn)
    view.lookAt(spot.set(lens.x, lens.y, lens.z).applyAxisAngle(view.up, turn))
    this.focus.at = lens.far
    this.focus.deep = shot && !shot.wide ? .55 : tall ? 3.1 : 2.55
    this.focus.lens = shot ? shot.soft : .085
    this.focus.widest = shot && !shot.wide ? 9 : 6
  }

  private spring(dt: number, model: VehicleModel) {
    const { root } = model
    if (this.lift > 0 || this.fall !== 0) {
      this.fall -= 15 * dt
      this.lift += this.fall * dt
      if (this.lift <= 0) {
        this.lift = 0
        if (!this.bounced) this.landed(model, Math.min(1, -this.fall / 2.2))
        this.bounced = true
        this.fall = this.fall < -.5 ? -this.fall * .26 : 0
      }
    }
    this.nodding += (-210 * this.nod - 13 * this.nodding) * dt
    this.nod += this.nodding * dt
    if (!this.coming) root.position.y = this.lift
    let shiver = 0
    if (this.engine > -9) {
      const before = this.engine
      this.engine += dt
      if (before < 0 && this.engine >= 0) this.hear(`garage-cough${this.voice(model)}`, .8)
      const { exhaust } = model.lamps
      // It coughs twice and then runs.
      if (exhaust && dt > 0) for (const [when, much] of [[.02, 5], [.34, 3], [.62, 7]] as const) if (before < when && this.engine >= when) {
        root.updateWorldMatrix(true, false)
        for (const s of [-1, 1]) this.sparks.cloud(root.localToWorld(spot.set(s * exhaust[0], exhaust[1], exhaust[2] + .05)), way.set(0, .15, 1).transformDirection(root.matrixWorld), much, smoke, .16, 1.5, .9)
        this.nodding += .10 * much / 5
      }
      const run = T.MathUtils.smoothstep(this.engine, .6, .9) * (1 - T.MathUtils.smoothstep(this.engine, 5.5, 8.5))
      shiver = run * (.0011 * Math.sin(this.time * 131) + .0007 * Math.sin(this.time * 83))
      if (this.engine > 9) this.engine = -10
    }
    root.rotation.x = this.nod
    root.rotation.z = shiver * 1.4
    if (!this.coming) root.position.y += Math.max(0, shiver)
  }
  private landed(model: VehicleModel, hard: number) {
    this.hear('garage-land', hard)
    const { front, rear, rearTyre } = model.axles, side = rearTyre?.x ?? .7
    model.root.updateWorldMatrix(true, false)
    for (const x of [-side, side]) for (const z of [front, rear]) {
      this.sparks.cloud(model.root.localToWorld(spot.set(x * 1.15, .06, z)), way.set(Math.sign(x) * .8, .12, 0).transformDirection(model.root.matrixWorld), 3, dust, .30, 1.1, .85)
      this.sparks.sparks(model.root.localToWorld(spot.set(x * 1.1, .03, z)), way.set(Math.sign(x), .45, 0).transformDirection(model.root.matrixWorld), 16, 3.4)
    }
    this.nodding -= .38
  }

  private lamps(dt: number) {
    const { barn } = this
    if (this.struck < 1.5) {
      this.struck += dt
      const t = this.struck, on = (from: number) => T.MathUtils.smoothstep(t, from, from + .10)
      // A tube flickers before it burns.
      const tube = (from: number) => t < from ? 0 : t < from + .05 ? .55 : t < from + .13 ? .06 : t < from + .18 ? .8 : t < from + .24 ? .15 : 1
      barn.light(.10 + .90 * on(.10), .04 + .96 * tube(.42))
      if (t >= 1.5) barn.light(1, 1)
    }
    if (this.flicker < 1) {
      this.flicker += dt
      const t = this.flicker
      barn.strips(t < .06 ? 1.6 : t < .13 ? 0 : t < .19 ? 1.3 : t < .27 ? .1 : 1)
    }
  }

  close() {
    if (this.going) dispose(this.going.model.root)
    if (this.model) dispose(this.model.root)
    this.sparks.mesh.removeFromParent()
    this.sparks.dispose()
    this.model = this.going = this.coming = undefined
  }
}
