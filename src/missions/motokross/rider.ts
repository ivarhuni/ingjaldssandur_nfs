import * as T from 'three'
import { limb, SkinRig } from '../../cast-kit'
import { grips, head as steer, kidGrips, kidPegs, pegs, steerAxis, type BikeStance } from './bike-model'
import { Bikes, solidMaterial, type Team } from './bikes'
import { capGeometry, grown, joints, rest, riderGeometry, shadeRider, small, type Body, type Crown, type Joint } from './rider-model'
import type { TrickId } from './tricks'

// How somebody sits, stands, hangs off and flies on a motocross bike. The poser
// works in the bike's own frame turned round (facing +z, left on +x), finds a place
// for hips, hands and feet, and lets two-bone limbs do the rest.

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * -Math.expm1(-rate * dt)
const smooth = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t) }

export interface Doing {
  /** Radians into the bend, and how much of a wall it is. */
  lean: number
  /** 0 to 1: ducked before a jump. */
  duck: number
  air: boolean, airTime: number
  gas: number, brake: number
  speed: number
  steer: number
  /** How far the one behind hangs out of the bike by his own will, -1 left to 1 right. */
  sway: number
  trick?: TrickId, pose: number
  /** Which way the head turns, radians to the left. */
  glance: number
  /** Seconds, a clock of its own for whatever swings. */
  time: number
  /** 0 to 1 arms up. */
  cheer: number
  /** 0 to 1 tumbling. */
  down: number
  /** 0 to 1: the one behind turns round and holds a hand over what stands on the rack. */
  guard?: number
}
export const doing = (): Doing => ({ lean: 0, duck: 0, air: false, airTime: 0, gas: 0, brake: 0, speed: 0, steer: 0, sway: 0, pose: 0, glance: 0, time: 0, cheer: 0, down: 0 })

const flat = new T.MeshStandardMaterial()
void flat
const qa = new T.Quaternion(), qb = new T.Quaternion(), qc = new T.Quaternion(), qd = new T.Quaternion(), hipTurn = new T.Quaternion(), chestTurn = new T.Quaternion(), headTurn = new T.Quaternion(), one = new T.Quaternion()
const e = new T.Euler(), p = V(), q = V(), r = V(), pole = V(), middle = V(), base = V(), chestAt = V(), neckAt = V(), knee = V()
const X = V(1), Y = V(0, 1)
type Seat = 'alone' | 'front' | 'behind'

/** What a pose asks for. Two of them are blended on the way into a trick. */
class Ask {
  hip = V(); bow = 0; roll = 0; twist = 0; curl = 0; nod = 0; tip = 0
  hand = [V(), V()]; foot = [V(), V()]
  /** Where elbows and knees point. */
  elbow = [V(1, .35, -.2), V(-1, .35, -.2)]; knee = [V(.35, 0, 1), V(-.35, 0, 1)]
  toe = [0, 0]
  blend(o: Ask, t: number) {
    this.hip.lerp(o.hip, t)
    this.bow = mix(this.bow, o.bow, t); this.roll = mix(this.roll, o.roll, t); this.twist = mix(this.twist, o.twist, t); this.curl = mix(this.curl, o.curl, t); this.nod = mix(this.nod, o.nod, t); this.tip = mix(this.tip, o.tip, t)
    for (const i of [0, 1]) { this.hand[i].lerp(o.hand[i], t); this.foot[i].lerp(o.foot[i], t); this.elbow[i].lerp(o.elbow[i], t); this.knee[i].lerp(o.knee[i], t); this.toe[i] = mix(this.toe[i], o.toe[i], t) }
  }
}

export class Rider {
  /** Stands in the bike's frame. */
  readonly root = new T.Group()
  readonly rig: SkinRig<Joint>
  readonly state = new T.Vector4()
  private readonly body: Body
  private readonly bones: Record<Joint, T.Vector3>
  private readonly size: number
  private readonly now = new Ask()
  private readonly next = new Ask()
  private readonly cap?: T.Mesh
  private capUp = 0
  private capFast = 0
  /** The give of the legs: metres down, and its speed. */
  private sink = 0
  private sinking = 0
  private hang = 0
  private look = 0
  private tuck = 0
  private wasSpeed = 0
  private surge = 0

  constructor(readonly team: Team, column: number, texture: T.Texture, crown: Crown, private readonly seat: Seat = 'alone') {
    this.body = seat === 'front' ? small : grown
    this.size = seat === 'front' ? .655 : 1
    this.state.set(0, column, 0, 0)
    const material = solidMaterial(texture, 'Motocross rider ' + team.name, false, { team, state: this.state })
    material.side = T.DoubleSide
    this.rig = new SkinRig('Rider ' + team.name, geometryFor(this.body, crown), material, joints, rest(this.body), 1)
    this.bones = this.rig.rest
    this.rig.mesh.frustumCulled = false
    this.root.name = 'Rider ' + team.name
    this.root.add(this.rig.root)
    this.rig.root.rotation.y = Math.PI
    if (crown === 'cap') {
      const cap = this.cap = new T.Mesh(capGeometry(), material)
      cap.name = 'The cap'
      cap.castShadow = true
      cap.frustumCulled = false
      this.rig.root.add(cap)
    }
  }
  /** The ground came up: metres a second. */
  thud(hard: number) { this.sinking += Math.min(3.4, hard * .30) }

  update(dt: number, stance: BikeStance, d: Doing) {
    if (stance.gone) { this.root.visible = false; return }
    this.root.visible = true
    Bikes.frame(stance, this.root.matrix)
    this.root.matrix.decompose(this.root.position, this.root.quaternion, this.root.scale)
    this.state.x = stance.dirt; this.state.z = stance.wet
    // Legs are springs too.
    const h = Math.min(dt, .033)
    this.sinking += (-this.sink * 210 - this.sinking * 19) * h
    this.sink = clamp(this.sink + this.sinking * h, -.10, .30)
    this.hang = ease(this.hang, d.air ? d.sway * .5 : clamp(d.lean * 1.5 + d.sway * 1.1, -1.25, 1.25), 6, dt)
    this.look = ease(this.look, clamp(d.glance + d.lean * .5, -1.1, 1.1), 8, dt)
    this.tuck = ease(this.tuck, d.air ? 1 : 0, 9, dt)
    this.surge = ease(this.surge, clamp((d.speed - this.wasSpeed) / Math.max(.001, dt) / 14, -1, 1), 5, dt)
    this.wasSpeed = d.speed
    this.ride(this.now, d, stance)
    if (d.trick && d.pose > 0) { this.trick(this.next, this.now, d, stance); this.now.blend(this.next, smooth(d.pose)) }
    if (d.cheer > 0) { this.cheer(this.next, this.now, d); this.now.blend(this.next, smooth(d.cheer)) }
    if (d.down > 0) { this.tumble(this.next, this.now, d); this.now.blend(this.next, smooth(d.down)) }
    this.pose(this.now)
    this.fly(dt, d)
  }

  /** Where the bars bring a hand. side 0 is the left. */
  private grip(out: T.Vector3, side: 0 | 1, turn: number) {
    const g = this.seat === 'front' ? kidGrips : grips, s = side ? 1 : -1
    out.set(g[0] * s, g[1], g[2]).sub(p.set(steer[0], steer[1], steer[2])).applyQuaternion(qa.setFromAxisAngle(steerAxis, turn)).add(p)
    return out.set(-out.x, out.y + .012, -out.z)
  }
  private peg(out: T.Vector3, side: 0 | 1) {
    const g = this.seat === 'front' ? kidPegs : pegs, s = side ? 1 : -1
    return out.set(-g[0] * s, g[1] + this.body.ankle + .012, -g[2] - .02 * this.size)
  }

  private ride(a: Ask, d: Doing, b: BikeStance) {
    const { seat, size } = this, sit = seat === 'alone' && !d.air ? smooth((Math.abs(d.lean) - .22) / .3) : 0, sink = this.sink + .09 * d.duck, front = seat === 'front', behind = seat === 'behind'
    const buzz = d.air ? 0 : Math.sin(d.time * 41) * .003 * clamp(d.speed / 12)
    if (front) a.hip.set(this.hang * .05, 1.085 - .5 * sink + buzz + .05 * this.tuck, .085 - .04 * this.surge)
    else if (behind) a.hip.set(this.hang * .40, 1.235 - sink - .15 * Math.abs(this.hang) + buzz + .02 * this.tuck, -.30 - .07 * this.surge - .05 * d.duck)
    else a.hip.set(this.hang * .10, mix(1.185 - sink, 1.055, sit) + buzz + .03 * this.tuck, mix(-.215, .02, sit) - .07 * this.surge - .05 * d.duck)
    a.bow = front ? .30 + .25 * d.duck : (behind ? .62 : mix(.86, .46, sit)) + .28 * d.duck + .10 * this.tuck + .5 * this.sink
    a.roll = -this.hang * (behind ? .52 : front ? .10 : .16) + (seat === 'alone' ? .10 : .05) * -d.steer
    a.twist = this.hang * (behind ? .30 : .10)
    a.curl = front ? .10 : .34
    a.nod = a.bow + a.curl * .6 - .08 + .25 * b.front * 0
    a.tip = -a.roll * .8 - d.lean * .35
    for (const i of [0, 1] as const) {
      const s = i ? -1 : 1
      this.grip(a.hand[i], i, b.steer)
      this.peg(a.foot[i], i)
      a.elbow[i].set(s * 1.0, front ? .1 : .42, front ? -.6 : -.12)
      a.knee[i].set(s * (front ? .55 : behind ? .50 : .30), .1, 1)
      a.toe[i] = .05
      // A foot comes off into the bend, ready for whatever slips.
      const inside = seat === 'alone' ? sit * (this.hang * s > 0 ? 1 : 0) * clamp((13.5 - d.speed) / 3) : 0
      if (inside) { a.foot[i].lerp(q.set(s * .40, .34, .52), inside); a.knee[i].set(s * .5, .35, 1); a.toe[i] = mix(a.toe[i], -.35, inside) }
    }
    const guard = behind ? d.guard ?? 0 : 0
    if (guard > 0) {
      a.twist -= .72 * guard; a.bow -= .20 * guard; a.nod -= .10 * guard; a.hip.z += .03 * guard
      a.hand[1].lerp(q.set(-.13 + .02 * Math.sin(d.time * 7), 1.52, -.68), smooth(guard)); a.elbow[1].lerp(r.set(-1, .35, -.3), guard)
    }
    void size
  }

  private trick(a: Ask, from: Ask, d: Doing, b: BikeStance) {
    a.hip.copy(from.hip); a.bow = from.bow; a.roll = from.roll; a.twist = from.twist; a.curl = from.curl; a.nod = from.nod; a.tip = from.tip
    for (const i of [0, 1]) { a.hand[i].copy(from.hand[i]); a.foot[i].copy(from.foot[i]); a.elbow[i].copy(from.elbow[i]); a.knee[i].copy(from.knee[i]); a.toe[i] = from.toe[i] }
    const t = d.time, front = this.seat === 'front', k = this.size
    switch (d.trick) {
      case 'wave':
        if (front) { a.nod -= .1; a.hip.y += .05; break }
        a.hip.y += .07; a.bow -= .34; a.roll += .20
        a.hand[0].set(.52, 2.10 + .05 * Math.sin(t * 15), .02 + .10 * Math.sin(t * 15)); a.hand[0].x += .16 * Math.sin(t * 13)
        a.elbow[0].set(1, -.2, -.2)
        a.tip -= .2
        break
      case 'hat':
        if (front) { a.foot[0].set(.42, .72, .20); a.foot[1].set(-.42, .72, .20); break }
        a.hip.y += .10; a.bow -= .26
        a.hand[0].set(.10, 2.04, .22); a.elbow[0].set(1, .35, -.1)
        // Both legs out like a frog's.
        a.foot[0].set(.62, .86, .12); a.foot[1].set(-.62, .86, .12); a.knee[0].set(1, .5, .4); a.knee[1].set(-1, .5, .4)
        break
      case 'nac': {
        // One leg over the back to the other side, and a look behind.
        if (front) { a.hip.x -= .05; a.roll += .15; break }
        a.hip.set(.20, 1.24, -.22); a.roll = -.36; a.twist = -.62; a.bow = .50
        a.foot[1].set(.62, .92 + .03 * Math.sin(t * 9), -.52); a.knee[1].set(.3, .4, 1); a.toe[1] = .7
        a.tip = .25; a.nod = .25
        break
      }
      case 'superman':
        if (front) { a.bow = .46; a.hip.y += .02; break }
        a.hip.set(0, 1.44 + .02 * Math.sin(t * 6), -.86); a.bow = 1.36; a.curl = .02; a.nod = 1.25; a.roll = .06 * Math.sin(t * 5)
        a.foot[0].set(.16, 1.50 + .05 * Math.sin(t * 9), -1.62); a.foot[1].set(-.16, 1.50 - .05 * Math.sin(t * 9), -1.62)
        a.knee[0].set(.3, -1, .2); a.knee[1].set(-.3, -1, .2); a.toe[0] = a.toe[1] = 1.35
        break
      case 'cod': {
        // A cod, fresh out of the sea: flat, stiff, and wriggling from nose to tail.
        const w = Math.sin(t * 12), v = Math.sin(t * 12 - 1.5)
        if (front) { a.bow = .16; a.nod -= .35; a.hip.y += .02; a.roll = .05 * w; break }
        a.hip.set(.05 * v, 1.98, -.52); a.bow = 1.50; a.curl = .02; a.nod = 1.15; a.roll = 0; a.twist = .26 * w
        a.hand[0].set(.055 + .20 * w, 2.03, .82); a.hand[1].set(-.055 + .20 * w, 2.03, .82)
        a.elbow[0].set(.5, 1, 0); a.elbow[1].set(-.5, 1, 0)
        a.foot[0].set(.06 - .30 * v, 1.97, -1.30); a.foot[1].set(-.06 - .30 * v, 1.97, -1.30)
        a.knee[0].set(.3, -1, 0); a.knee[1].set(-.3, -1, 0); a.toe[0] = a.toe[1] = 1.45
        break
      }
      case 'flip':
        a.hip.y -= .06 * k; a.bow += .18; a.nod -= .75
        break
    }
    if (front && d.trick === 'cod') { this.grip(a.hand[0], 0, b.steer); this.grip(a.hand[1], 1, b.steer) }
  }
  private cheer(a: Ask, from: Ask, d: Doing) {
    const k = this.size, up = .5 + .5 * Math.sin(d.time * 9)
    a.hip.copy(from.hip); a.hip.y += .05 * k * up; a.bow = .08; a.roll = .05 * Math.sin(d.time * 4.5); a.twist = .12 * Math.sin(d.time * 4.5); a.curl = -.05; a.nod = -.1; a.tip = 0
    for (const i of [0, 1] as const) {
      const s = i ? -1 : 1
      a.foot[i].copy(from.foot[i]); a.knee[i].copy(from.knee[i]); a.toe[i] = from.toe[i]
      a.hand[i].copy(a.hip).add(q.set(s * (.42 + .06 * up) * k, (.96 + .08 * up) * k, .10 * k)); a.elbow[i].set(s, -.4, .1)
    }
  }
  private tumble(a: Ask, from: Ask, d: Doing) {
    const t = d.time * 11, k = this.size
    a.hip.copy(from.hip); a.hip.y += .16; a.bow = .1 + .3 * Math.sin(t); a.roll = .4 * Math.sin(t * .7); a.twist = .4 * Math.sin(t * .9); a.curl = 0; a.nod = 0; a.tip = 0
    for (const i of [0, 1] as const) {
      const s = i ? -1 : 1
      a.hand[i].copy(a.hip).add(q.set(s * .62 * k, (.62 + .25 * Math.sin(t + i * 2)) * k, .3 * Math.cos(t + i) * k)); a.elbow[i].set(s, 0, -.4)
      a.foot[i].copy(a.hip).add(q.set(s * .42 * k, (-.42 + .14 * Math.sin(t + i * 3)) * k, (.42 + .2 * Math.cos(t + i * 3)) * k)); a.knee[i].set(s, .6, 1); a.toe[i] = -.3
    }
  }

  private pose(a: Ask) {
    const { rig, bones, body } = this
    hipTurn.setFromEuler(e.set(a.bow * .72, a.twist * .5, a.roll, 'ZYX'))
    chestTurn.copy(hipTurn).multiply(qa.setFromEuler(e.set(a.bow * .28 + a.curl, a.twist * .7, 0, 'YXZ')))
    base.copy(a.hip)
    rig.set('pelvis', base, hipTurn)
    chestAt.subVectors(bones.chest, bones.pelvis).applyQuaternion(hipTurn).add(base)
    rig.set('chest', chestAt, chestTurn)
    neckAt.subVectors(bones.head, bones.chest).applyQuaternion(chestTurn).add(chestAt)
    headTurn.copy(chestTurn).multiply(qa.setFromEuler(e.set(-a.nod, clamp(this.look - a.twist, -1.2, 1.2), a.tip, 'YXZ')))
    rig.set('head', neckAt, headTurn)
    for (const i of [0, 1] as const) {
      const L = i ? 'R' as const : 'L' as const
      // Shoulder to grip.
      p.subVectors(bones[`arm${L}`], bones.chest).applyQuaternion(chestTurn).add(chestAt)
      pole.copy(a.elbow[i])
      limb(p, a.hand[i], body.upper, body.lower + .055 * this.size, pole, -1, qb, qc, middle)
      rig.set(`arm${L}`, p, qb)
      rig.set(`fore${L}`, middle, qc)
      r.subVectors(bones[`hand${L}`], bones[`fore${L}`]).applyQuaternion(qc).add(middle)
      rig.set(`hand${L}`, r, qc)
      // Hip to peg.
      p.subVectors(bones[`leg${L}`], bones.pelvis).applyQuaternion(hipTurn).add(base)
      limb(p, a.foot[i], body.hip[1] - body.knee, body.knee - body.ankle, a.knee[i], 1, qb, qc, knee)
      rig.set(`leg${L}`, p, qb)
      rig.set(`shin${L}`, knee, qc)
      r.subVectors(bones[`foot${L}`], bones[`shin${L}`]).applyQuaternion(qc).add(knee)
      // Toes ahead and a little out, however the shin stands; pointed when it flies.
      qd.setFromAxisAngle(Y, (i ? -1 : 1) * .16).multiply(qa.setFromAxisAngle(X, a.toe[i]))
      if (a.toe[i] > .6) qd.slerp(qc, 0).copy(qc).multiply(qa.setFromAxisAngle(X, .9))
      rig.set(`foot${L}`, r, qd)
    }
    void one
  }
  /** The cap has a life of its own. */
  private fly(dt: number, d: Doing) {
    if (!this.cap) return
    const held = d.trick === 'hat' ? smooth(d.pose) : 0, want = d.air && d.airTime > .25 ? .16 + .10 * Math.sin(d.time * 7) : 0
    this.capFast += ((want * (1 - held) - this.capUp) * 60 - this.capFast * 7) * Math.min(dt, .03)
    this.capUp = Math.max(0, this.capUp + this.capFast * Math.min(dt, .03))
    if (!this.capUp) this.capFast = Math.max(0, -this.capFast * .35)
    const k = this.body.skull
    this.cap.position.set(0, (.165 + .098) * k + this.capUp, -.020).applyQuaternion(headTurn).add(neckAt)
    this.cap.quaternion.copy(headTurn).multiply(qa.setFromEuler(e.set(-.10 - this.capUp * 1.6 * Math.cos(d.time * 5), this.capUp * 3 * Math.sin(d.time * 3), this.capUp * 1.4 * Math.sin(d.time * 6))))
  }
}
const shapes = new Map<string, T.BufferGeometry>()
function geometryFor(b: Body, crown: Crown) {
  const key = (b === grown ? 'g' : 's') + crown
  // The stage takes away what a field used, so a shape is good for one visit only: keep the numbers, not the buffers.
  let g = shapes.get(key)
  if (!g) shapes.set(key, g = shadeRider(riderGeometry(b, crown)))
  const own = new T.BufferGeometry()
  for (const [name, value] of Object.entries(g.attributes)) own.setAttribute(name, value)
  own.setIndex(g.index)
  return own
}
