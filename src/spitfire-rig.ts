// The Spitfire's rig: one inner transform on the Airframe group, the
// control surfaces from the sim's rates, and the parts the mission phase
// drives (undercarriage, flaps, hoods, engine, propeller, wheels, heads).
// It reads the play state flight.ts passes and never writes to it; the cues
// it raises are drained by the flight scene for the Merlin voice.
import * as T from 'three'
import type { SpitfireParts } from './spitfire-airframe'
import { spitfireSpec as S, airframeScale, deg, gearTransform, levelLift } from './spitfire-spec'

/** The play state the rig reads: everything is public on FlightPlay already. */
export interface FlightState {
  readonly phase: 'intro' | 'drive' | 'outro' | 'done'
  readonly goal: {readonly action: string}
  readonly progress: number
  readonly height: number
  readonly rotor: number
  readonly boost: number
  readonly speed: number
  readonly pitch: number
  readonly bank: number
  readonly yaw: number
  readonly landed: boolean
  readonly x: number
  readonly z: number
}
export type Cue = 'start' | 'run' | 'stop' | 'gear' | 'flaps' | 'canopy' | 'touchdown' | 'finish'
export type Engine = 'off' | 'starting' | 'running' | 'stopping'
export interface Head { neck: T.Object3D, front: boolean }

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const smoothstep = (x: number, a: number, b: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const approach = (x: number, target: number, step: number) => x < target ? Math.min(target, x + step) : Math.max(target, x - step)
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const TAU = Math.PI * 2
const k = airframeScale
const threePoint = deg(S.key_dims.ground_pitch_deg)
/** On the ground the attitude never drops below this, so the propeller tips clear the runway by .25 m. */
export const groundFloor = deg(.75)
const thrust = new T.Vector3(0, levelLift * k, 0), axle = new T.Vector3(0, (levelLift + S.key_dims.axle_y_m) * k, 0)
const R = S.rig.rates.normalise_rad_s, F = S.finisher.timeline_s, C = S.canopy
const shaftMax = S.prop.drawn_blade_max_rad_s, [fade0, fade1] = S.prop.blade_fade_rad_s
const longFrame = deg(36)

export class SpitfireRig {
  /** Cues waiting for the flight scene to drain them. */
  readonly cues: Cue[] = []
  /** Cues raised by the latest update only, for the effects. */
  readonly fired: Cue[] = []
  engine: Engine = 'off'
  /** Undercarriage travel 0 down .. 1 up, port then starboard. */
  readonly gear = [0, 0]
  gearUp = false
  flap = 0
  readonly hoods = [1, 1]
  /** Inner angles for tests: the visual extra roll, yaw and pitch. */
  readonly inner = {roll: 0, yaw: 0, pitch: 0}
  shaft = 0
  bladesShown = true
  private seeded = false
  private previous = 0
  private last = {pitch: 0, bank: 0, yaw: 0, x: 0, z: 0, rotor: 0, height: 0}
  private sample = 0
  /** The angles the last rate was measured from. */
  private readonly ref = {pitch: 0, bank: 0, yaw: 0}
  private stall = 0
  private readonly rate = {pitch: 0, bank: 0, yaw: 0}
  private readonly smoothRate = {pitch: 0, bank: 0, yaw: 0}
  private torque = 0
  private startClock = 0
  private stopClock = 0
  private outro = -1
  private landAt = -1
  private gearClock = [0, 0]
  private wheelSpin = 0
  private headTurn = 0
  private phase = ''
  private finished = false
  private airborne = false
  private readonly q = new T.Quaternion()
  private readonly e = new T.Euler()
  private readonly v = new T.Vector3()
  private readonly w = new T.Vector3()

  constructor(private readonly parts: SpitfireParts, private readonly root: T.Object3D, private readonly heads: () => Head[]) {
    this.apply(0, 0, 0)
  }

  /** Snap to the state the pose implies: parked, a ground start, or a clean airborne restore. */
  private reseed(s: FlightState | undefined, airborne: number) {
    const flying = s ? s.height > 2 : airborne > .5
    this.cues.length = 0
    this.rate.pitch = this.rate.bank = this.rate.yaw = 0
    this.smoothRate.pitch = this.smoothRate.bank = this.smoothRate.yaw = 0
    this.torque = this.sample = this.stall = this.startClock = this.stopClock = this.wheelSpin = this.headTurn = 0
    this.outro = this.landAt = -1
    this.finished = false
    this.gearClock = [0, 0]
    this.airborne = flying
    if (!s) {
      this.engine = 'running'
      this.gearUp = flying
      this.gear[0] = this.gear[1] = flying ? 1 : 0
      this.hoods[0] = this.hoods[1] = 0
      this.flap = 0
    } else if (flying) {
      this.engine = 'running'
      this.gearUp = s.goal.action !== 'land'
      this.gear[0] = this.gear[1] = this.gearUp ? 1 : 0
      this.hoods[0] = this.hoods[1] = 0
      this.flap = 0
      this.cue('run')
    } else {
      this.engine = s.phase === 'outro' || s.phase === 'done' ? 'off' : s.phase === 'drive' && s.speed > 1 ? 'running' : 'off'
      if (this.engine === 'running') this.cue('run')
      this.gearUp = false
      this.gear[0] = this.gear[1] = 0
      const open = s.phase === 'intro' || (s.phase === 'drive' && this.engine === 'off')
      this.hoods[0] = this.hoods[1] = open ? 1 : 0
      this.flap = 0
    }
    this.phase = s?.phase ?? ''
    if (s) {
      this.last = {pitch: s.pitch, bank: s.bank, yaw: s.yaw, x: s.x, z: s.z, rotor: s.rotor, height: s.height}
      this.ref.pitch = s.pitch; this.ref.bank = s.bank; this.ref.yaw = s.yaw
    }
    this.seeded = true
  }

  private cue(c: Cue) { this.cues.push(c); this.fired.push(c) }
  /** Seconds since the start sequence began, while starting. */
  get starting() { return this.engine === 'starting' ? this.startClock : -1 }
  /** Seconds into the finisher, or -1. */
  get finisher() { return this.outro }
  update(time: number, speed: number, airborne: number, s?: FlightState) {
    this.fired.length = 0
    const dt = time - this.previous
    const jump = s && this.seeded && Math.hypot(s.x - this.last.x, s.z - this.last.z) > 30 + Math.max(0, dt) * 80
    const restore = s && this.seeded && s.height > 2 && this.last.height < 1 && dt < .5 && s.phase === 'drive' && !this.airborne && Math.abs(s.height - this.last.height) > 3
    if (!this.seeded || dt < 0 || jump || restore || (s && s.phase === 'intro' && this.phase && this.phase !== 'intro')) {
      this.previous = time
      this.reseed(s, airborne)
      this.apply(0, speed, airborne, s)
      if (dt < 0 || time === 0) this.rest()
      return
    }
    this.previous = time
    const step = Math.min(dt, .12)
    if (s) this.phases(step, s)
    else this.fallback(step, airborne)
    this.rates(dt, s)
    this.apply(step, speed, airborne, s)
    if (s) this.last = {pitch: s.pitch, bank: s.bank, yaw: s.yaw, x: s.x, z: s.z, rotor: s.rotor, height: s.height}
  }

  /** Back to the build pose: propeller at its X, wheels still. */
  private rest() {
    this.parts.propeller.rotation.z = 0
    for (const w of this.parts.wheels) w.group.rotation.x = 0
  }

  private fallback(dt: number, airborne: number) {
    this.engine = 'running'
    const up = airborne >= .5
    if (up !== this.gearUp) { this.gearUp = up; this.gearClock = [0, 0] }
    this.moveGear(dt)
    this.hoods[0] = this.hoods[1] = 0
    this.flap = 0
  }

  private phases(dt: number, s: FlightState) {
    const ground = s.height < .05
    // Engine.
    if (s.phase === 'drive' && this.engine === 'off' && this.outro < 0) { this.engine = 'starting'; this.startClock = 0; this.cue('start') }
    if (s.phase !== this.phase) {
      if (s.phase === 'outro') { this.outro = 0; if (this.engine !== 'off') { this.engine = 'stopping'; this.stopClock = 0; this.cue('stop') } }
      this.phase = s.phase
    }
    if (this.engine === 'starting') {
      this.startClock += dt
      if (this.startClock >= S.automation.engine_start.length_s || s.speed > .5) this.engine = 'running'
    }
    if (this.engine === 'stopping') { this.stopClock += dt; if (this.stopClock >= F.engine_run_down[1]) this.engine = 'off' }
    // Undercarriage: down until 6 m after take-off, latched up, down for the land goal.
    const land = s.goal.action === 'land' && s.phase === 'drive'
    let up = this.gearUp
    if (s.phase === 'intro' || s.phase === 'outro' || s.phase === 'done') up = false
    else if (land) up = false
    else if (s.height >= 6) up = true
    if (s.landed || (!land && s.height < 1.2 && !this.gearUp)) up = false
    if (up !== this.gearUp) { this.gearUp = up; this.gearClock = [0, 0]; this.cue('gear') }
    this.moveGear(dt)
    // Flaps: down .8 s into the land goal, up once slow on the ground.
    if (land && this.landAt < 0) this.landAt = 0
    if (!land && s.phase === 'drive') this.landAt = -1
    if (this.landAt >= 0) this.landAt += dt
    const slow = ground && s.speed < 6 && (s.landed || s.phase !== 'drive' || this.landAt > 0)
    const flapsDown = this.landAt > .8 && !slow
    const flapTarget = flapsDown ? 1 : 0
    if (flapTarget !== Math.round(this.flap) && this.flap === (flapTarget ? 0 : 1)) this.cue('flaps')
    this.flap = approach(this.flap, flapTarget, dt / (flapsDown ? 1.2 : 1.5))
    // Hoods: open while parked, shut with the start, open again in the finisher.
    if (s.phase === 'intro' || (s.phase === 'drive' && this.engine === 'off')) {
      this.hoods[0] = approach(this.hoods[0], 1, dt / 1.2); this.hoods[1] = approach(this.hoods[1], 1, dt / 1.2)
    } else if (this.outro >= 0) {
      this.outro += dt
      if (this.outro >= F.front_hood_opens[0] && this.hoods[0] === 0) this.cue('canopy')
      this.hoods[0] = clamp((this.outro - F.front_hood_opens[0]) / (F.front_hood_opens[1] - F.front_hood_opens[0]), this.hoods[0], 1)
      this.hoods[1] = clamp((this.outro - F.rear_hood_opens[0]) / (F.rear_hood_opens[1] - F.rear_hood_opens[0]), this.hoods[1], 1)
      this.headTurn = S.finisher.head_turn_limit_rad * smoothstep(this.outro, F.heads_turn_to_camera[0], F.heads_turn_to_camera[1])
      if (!this.finished && this.outro >= F.burst) { this.finished = true; this.cue('finish') }
    } else {
      const fast = s.speed > 5
      if (this.hoods[0] === 1 && this.engine !== 'off') this.cue('canopy')
      const front = fast ? dt / .3 : dt / 1.2, rear = fast ? dt / .3 : this.startClock > .2 || this.engine === 'running' ? dt / 1.2 : 0
      this.hoods[0] = approach(this.hoods[0], 0, front)
      this.hoods[1] = approach(this.hoods[1], 0, rear)
    }
    // Touchdown: the first contact of the land goal after flying.
    if (!ground) this.airborne = s.height > 1 || this.airborne
    if (ground && this.airborne && (land || s.landed)) { this.airborne = false; this.cue('touchdown') }
  }

  private moveGear(dt: number) {
    // Port leads by .25 s; up over 2.4 s, down over 2.0 s.
    const target = this.gearUp ? 1 : 0, time = this.gearUp ? 2.4 : 2.0
    for (const i of [0, 1]) {
      this.gearClock[i] += dt
      if (this.gearClock[i] < (i === 1 ? .25 : 0)) continue
      this.gear[i] = approach(this.gear[i], target, dt / time)
    }
  }

  /** Bank, pitch and yaw rates from the sim's own steps, held over stalls. */
  private rates(dt: number, s?: FlightState) {
    if (!s) return
    const r = this.ref
    if (dt > .1) {
      // A stall: hold the last rate and measure afresh from here.
      this.sample = 0
      r.pitch = s.pitch; r.bank = s.bank; r.yaw = s.yaw
      return
    }
    this.sample += Math.max(0, dt)
    const moved = s.pitch !== r.pitch || s.bank !== r.bank || s.yaw !== r.yaw
    if (this.sample >= 1 / 120 - 1e-6 && moved) {
      this.rate.pitch = (s.pitch - r.pitch) / this.sample
      this.rate.bank = (s.bank - r.bank) / this.sample
      this.rate.yaw = wrap(s.yaw - r.yaw) / this.sample
      this.sample = 0
      r.pitch = s.pitch; r.bank = s.bank; r.yaw = s.yaw
    } else if (this.sample > .1) {
      // Still for a tenth of a second: the angles are not moving.
      this.rate.pitch = this.rate.bank = this.rate.yaw = 0
      this.sample = 0
    }
    const a = 1 - Math.exp(-Math.max(0, dt) / S.rig.rates.smoothing_s)
    for (const key of ['pitch', 'bank', 'yaw'] as const) this.smoothRate[key] += (this.rate[key] - this.smoothRate[key]) * a
  }

  private apply(dt: number, speed: number, airborne: number, s?: FlightState) {
    const parts = this.parts
    const height = s ? s.height : airborne * 4
    const wAir = s ? smoothstep(s.height, .5, 4) : airborne
    const bank = s?.bank ?? 0, pitch = s?.pitch ?? 0
    // Inner rotation.
    const tilt = threePoint * (1 - smoothstep(speed / 46.2, .22, .45))
    const aoa = deg(6) * (1 - smoothstep(speed, 30, 52))
    const flare = s && s.goal.action === 'land' ? deg(3) * (1 - smoothstep(height, 1, 6)) : 0
    const power = this.engine === 'running' ? (s ? s.rotor : .35 + .65 * airborne) : 0
    const dPower = s ? (s.rotor - this.last.rotor) / Math.max(dt, 1e-3) : 0
    this.torque = this.torque * Math.exp(-Math.max(0, dt) / .6) + (dt > 0 ? -deg(1.2) * dPower * dt / .6 : 0)
    const roll = -(clamp(1.2 * bank, -.74, .74) - bank) + this.torque * wAir
    const yaw = -.06 * bank * wAir
    // On the ground the attitude stays between the propeller floor and the three-point stance.
    const ground = clamp(pitch + tilt, groundFloor, threePoint) - pitch
    const nose = (1 - wAir) * ground + wAir * (tilt + aoa + flare)
    this.inner.roll = roll; this.inner.yaw = yaw; this.inner.pitch = nose
    const a = parts.airframe
    a.quaternion.setFromEuler(this.e.set(nose, yaw, roll, 'ZYX'))
    // Translation: about the thrust line in the air, about the axle on the ground.
    const rootInverse = this.q.copy(this.root.quaternion).invert()
    const air = this.v.copy(thrust).applyQuaternion(rootInverse).sub(this.w.copy(thrust).applyQuaternion(a.quaternion)).multiplyScalar(wAir)
    const onGround = this.w.copy(axle).applyQuaternion(rootInverse).sub(new T.Vector3().copy(axle).applyQuaternion(a.quaternion)).multiplyScalar(1 - wAir)
    a.position.copy(air).add(onGround)
    // Undercarriage and flaps.
    parts.gear.forEach(({group, side}) => group.quaternion.copy(gearTransform(side, this.gear[side < 0 ? 0 : 1]).rotation))
    parts.flaps.forEach(f => f.quaternion.setFromAxisAngle(parts.hingeAxes.get(f)!, deg(85) * this.flap))
    parts.hoods.front.position.z = C.front_slide_m * this.hoods[0]
    parts.hoods.rear.position.z = C.rear_slide_m * this.hoods[1]
    // Control surfaces from the rates.
    const ail = deg(14) * clamp(this.smoothRate.bank / R.bank, -1, 1) * wAir
    parts.ailerons.forEach((g, i) => g.quaternion.setFromAxisAngle(parts.hingeAxes.get(g)!, i === 0 ? ail : -ail))
    if (parts.elevator) parts.elevator.quaternion.setFromAxisAngle(parts.hingeAxes.get(parts.elevator)!, -deg(12) * clamp(this.smoothRate.pitch / R.pitch, -1, 1) * wAir)
    if (parts.rudder) parts.rudder.quaternion.setFromAxisAngle(parts.hingeAxes.get(parts.rudder)!, deg(10) * clamp(this.smoothRate.yaw / R.yaw, -1, 1))
    // Propeller.
    const boost = s?.boost ?? 0
    const rpm = this.engine === 'running' ? 650 + 2000 * power ** .8 + 350 * boost
      : this.engine === 'starting' ? 650 * smoothstep(this.startClock, 0, S.automation.engine_start.length_s) * (.6 + .4 * Math.abs(Math.sin(this.startClock * 9)))
      : this.engine === 'stopping' ? 650 * (1 - smoothstep(this.stopClock, 0, F.engine_run_down[1] * .8)) : 0
    this.shaft = rpm * S.prop.reduction * TAU / 60
    const p = parts.propeller
    const drawn = Math.min(this.shaft, shaftMax)
    if (this.engine === 'off' || (this.engine === 'stopping' && this.stopClock > F.engine_run_down[1] * .8)) {
      // Ease to the X rest pose (any quarter turn), then exactly 0.
      const quarter = Math.PI / 2, r = ((p.rotation.z % quarter) + quarter) % quarter
      const to = r > quarter / 2 ? quarter - r : -r
      const next = approach(0, to, dt * 1.5)
      p.rotation.z = Math.abs(to) < 1e-3 ? 0 : (p.rotation.z + next) % TAU
    } else p.rotation.z = (p.rotation.z - drawn * dt) % TAU
    const fade = smoothstep(this.shaft, fade0, fade1)
    this.bladesShown = drawn * dt <= longFrame && fade < 1
    const blades = parts.blades.material as T.MeshStandardMaterial, disc = parts.disc.material as T.MeshBasicMaterial
    parts.blades.visible = this.bladesShown
    blades.opacity = 1 - fade
    blades.transparent = false
    parts.disc.visible = fade > 0 || !this.bladesShown
    disc.opacity = S.prop.disc_opacity * (this.bladesShown ? fade : 1)
    // Wheels: speed / radius on the ground, running down over 1.5 s after lift-off.
    if (s) {
      if (height < .05) this.wheelSpin = speed
      else this.wheelSpin = approach(this.wheelSpin, 0, Math.abs(this.wheelSpin) * dt / S.rig.wheels.spin_down_s + 1e-3)
    } else this.wheelSpin = speed * (1 - airborne)
    for (const w of parts.wheels) w.group.rotation.x = (w.group.rotation.x - this.wheelSpin / (w.radius * k) * dt) % TAU
    // Heads: idle glances, and the turn to the camera in the finisher.
    const t = this.previous
    for (const [i, h] of this.heads().entries()) {
      const tt = t + (i ? 1.44 : 0)
      h.neck.rotation.set(.058 * Math.cos(tt * 1.73) * (1 - this.headTurn / 1.2), Math.PI + this.headTurn + Math.sin(tt * 1.44) * (h.front ? .093 : .29) * (1 - this.headTurn / 1.2),
        .037 * Math.sin(tt * 1.84), 'YXZ')
    }
  }
}
