import * as T from 'three'
import { lapLength, paceAt, spotAt, curveAt, wrap, jumps, type Pit } from './course'
import { Bikes, prints, stance, type Team } from './bikes'
import type { BikeStance } from './bike-model'
import { noHands, Ride, type Hands } from './ride'
import { doing, Rider } from './rider'
import type { Crown } from './rider-model'

// The four bikes of the race: where each stands in the world, who sits on it, and
// how the three others ride. They jump beside you, wait a little when they are
// ahead and hurry when they are behind.

export const teams: readonly Team[] = [
  { first: 0xd8231f, second: 0xf4f5f3, number: '4', name: 'ARON' },
  { first: 0x1c6dd0, second: 0xffc61a, number: '17', name: 'HALLI' },
  { first: 0xf28a18, second: 0x14213d, number: '88', name: 'BIRNA' },
  { first: 0x26a65b, second: 0xf4f5f3, number: '6', name: 'GUMMI' },
  { first: 0x17305c, second: 0xf4f5f3, number: '62', name: 'JÓI AFI' },
]
const crowns: readonly Crown[] = ['puffin', 'ram', 'comb', 'cow']
/** How well each of the three rides, and where on the track they like to be. */
const manner = [{ skill: .905, bias: -1.8 }, { skill: .89, bias: 2.6 }, { skill: .875, bias: 1.7 }]
const field = 1 + manner.length

const euler = new T.Euler(0, 0, 0, 'YXZ'), spot = { x: 0, z: 0, fx: 0, fz: 0 }, up = new T.Vector3()
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * -Math.expm1(-rate * dt)

export class Rig {
  readonly ride: Ride
  readonly stance: BikeStance = stance()
  readonly riders: Rider[]
  readonly doing = doing()
  readonly hands = noHands()
  /** Where it is, for everybody who follows it. */
  readonly at = new T.Vector3()
  yaw = 0
  place = 1
  /** Too close to the lens to be seen. */
  away = false
  /** Arms up, 0 to 1. */
  joy = 0
  private wobble = 0
  private readonly clock: number
  constructor(readonly index: number, pit: Pit, riders: Rider[], skill: number) {
    this.ride = new Ride(pit, skill)
    this.riders = riders
    this.clock = index * 1.7
  }
  /** How the machine stands, from how it rides. */
  settle(dt: number, time: number) {
    const { ride: r, stance: b, doing: d } = this
    spotAt(r.s, r.lat, spot)
    const yaw = this.yaw = Math.atan2(spot.fx, -spot.fz) + r.yaw
    b.turn.setFromEuler(euler.set(r.pitch, -yaw, -r.lean))
    // On the ground it turns about its tyres, in the air about its middle.
    const free = r.air ? smooth(0, .3, r.airTime) * smooth(0, .25, r.toGround + .05) : 0
    up.set(0, .78, 0).applyQuaternion(b.turn)
    b.x = spot.x - up.x * free
    b.y = r.y + (.78 - up.y) * free
    b.z = spot.z - up.z * free
    this.at.set(spot.x, r.y, spot.z)
    b.front = r.front; b.rear = r.rear
    this.wobble = ease(this.wobble, r.air ? -r.whip * .5 : -clamp(curveAt(r.s) * 3.2 + r.vl * .035 - r.lean * .14, -.55, .55), 10, dt)
    b.steer = this.wobble + (r.slip > .8 ? .03 * Math.sin(time * 37) : 0)
    b.rollF += r.vs * dt / .352
    b.rollR += (r.air ? Math.max(r.vs, 20 * r.gas) : r.vs * (1 + .5 * r.slip)) * dt / .342
    d.lean = r.lean; d.duck = r.duck; d.air = r.air; d.airTime = r.airTime; d.gas = r.gas; d.speed = r.vs; d.steer = clamp(r.vl / 4, -1, 1)
    d.cheer = this.joy; d.sway = r.sway
    d.trick = r.trick?.id; d.pose = r.pose; d.time = time + this.clock
    d.glance = clamp(-curveAt(r.s + 9) * 7, -.8, .8)
    d.down = ease(d.down, r.down > .35 ? 1 : 0, 9, dt)
    b.dirt = Math.min(1, b.dirt + r.vs * dt * (.00016 + .0011 * r.wet))
    b.wet = ease(b.wet, r.wet, .4, dt)
    for (const rider of this.riders) rider.update(dt, b, d)
  }
  /** What one of the three does with the pedals. */
  think(hero: Ride, bias: number) {
    const { ride: r, hands: h } = this, gap = r.far - hero.far
    h.gas = 1; h.steer = 0; h.brake = 0; h.boost = false
    // Behind the heroes they leave the view free.
    r.bias = gap < 0 && gap > -9 ? bias + (bias > 0 ? 1.6 : -1.6) : bias
    r.help = clamp(1 - gap * (gap > 0 ? .0062 : .0042), .80, 1.17)
    h.press = false
  }
}

export class Pack {
  readonly root = new T.Group()
  readonly bikes: Bikes
  readonly rigs: Rig[] = []
  readonly hero: Rig
  readonly aron: Rider
  readonly afi: Rider

  constructor(readonly pit: Pit) {
    this.root.name = 'Motocross · riders'
    const texture = prints(teams)
    this.bikes = new Bikes(teams.slice(0, field), texture)
    this.root.add(this.bikes.root)
    this.aron = new Rider(teams[0], 0, texture, 'puffin', 'front')
    this.afi = new Rider(teams[field], field, texture, 'cap', 'behind')
    for (let i = 0; i < field; i++) {
      const riders = i ? [new Rider(teams[i], i, texture, crowns[i])] : [this.aron, this.afi]
      for (const r of riders) this.root.add(r.root)
      this.rigs.push(new Rig(i, pit, riders, i ? manner[i - 1].skill : 1))
    }
    this.hero = this.rigs[0]
  }
  /** On the line, side by side. */
  line(s: number) {
    this.rigs.forEach((rig, i) => {
      const slot = [3, 1, 7, 5][i]
      rig.ride.put(s, (slot - 4) * 1.02, 0)
      rig.ride.lap = 0
      rig.away = rig.stance.gone = false
      rig.settle(0, 0)
    })
    this.rank()
    this.show()
  }
  update(dt: number, time: number, hands: Hands, go: boolean) {
    const { hero } = this
    Object.assign(hero.hands, hands)
    for (const rig of this.rigs) {
      if (rig !== hero && go) rig.think(hero.ride, manner[rig.index - 1].bias)
      if (go) rig.ride.update(dt, rig.hands)
      rig.settle(dt, time)
    }
    if (go) this.elbow(dt)
    this.dig(dt)
    this.rank()
    this.show()
  }
  /** Whoever would fill the lens is not drawn. */
  clear(eye: T.Vector3) {
    for (const rig of this.rigs) {
      const near = rig !== this.hero && Math.hypot(rig.at.x - eye.x, rig.at.y + .8 - eye.y, rig.at.z - eye.z) < (rig.away ? 4.1 : 3.6)
      if (near === rig.away) continue
      rig.away = rig.stance.gone = near
    }
  }
  show() {
    this.rigs.forEach((rig, i) => this.bikes.set(i, rig.stance))
    this.bikes.flush()
  }
  /** Side by side they lean on one another and nobody falls. */
  private elbow(dt: number) {
    for (let i = 0; i < field; i++) for (let j = i + 1; j < field; j++) {
      const a = this.rigs[i].ride, b = this.rigs[j].ride
      let ds = a.far - b.far
      if (Math.abs(ds) > 2.3) { ds = wrap(a.s - b.s); if (ds > lapLength / 2) ds -= lapLength }
      if (Math.abs(ds) > 2.2 || Math.abs(a.y - b.y) > 1.1) continue
      const dl = a.lat - b.lat, room = .98 * smooth(2.2, 1.2, Math.abs(ds)), miss = room - Math.abs(dl)
      if (miss <= 0) continue
      const side = dl >= 0 ? 1 : -1, push = Math.min(miss, 5 * dt)
      a.lat += side * push * (i ? .5 : .3); b.lat -= side * push * (i ? .5 : .7)
      a.vl += side * 1.4 * dt * 10; b.vl -= side * 1.4 * dt * 10
      if (Math.abs(ds) > 1.2) { const back = ds > 0 ? b : a; back.vs -= 2.5 * dt }
    }
  }
  /** Every wheel leaves its mark. */
  private dig(dt: number) {
    for (const rig of this.rigs) {
      const r = rig.ride
      if (r.air || r.vs < .5) continue
      const d = r.vs * dt, soft = 1 + 1.6 * this.pit.soft
      this.pit.roll(r.s - .72 - d, r.s - .72, r.lat - r.yaw * .7, (.0042 + .010 * r.slip) * soft, .13)
      this.pit.roll(r.s + .76 - d, r.s + .76, r.lat, .0026 * soft, .11)
    }
  }
  private rank() {
    const order = [...this.rigs].sort((a, b) => b.ride.far - a.ride.far)
    order.forEach((rig, i) => { rig.place = i + 1 })
  }
}
void jumps; void paceAt
