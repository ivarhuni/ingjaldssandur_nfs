import * as T from 'three'
import { AirField } from '../../air-field'
import type { FieldContext } from '../../field'
import { activeGraphics } from '../../graphics'
import { heaped } from '../../ground-map'
import { lampField } from '../../lamp-field'
import { Bikes, prints, stance, type Team } from '../motokross/bikes'
import { lampAt, trayAt, type BikeStance } from '../motokross/bike-model'
import { doing, Rider } from '../motokross/rider'
import { Bits } from '../motokross/roost'
import { Departure } from './departure'
import type { Cake } from './cake'
import { CakeModel } from './cake-model'
import { Hill } from './hill'
import { Party } from './party'
import { Soil } from './soil'
import { clamp, cragTop, curveAt, ease, part, partAt, smooth, spotAt, stair, type Trail } from './trail'
import type { Trials } from './trials'

// One half of the way with everything on it: the ground, whatever stands beside
// it, the bike with its two riders, and the cake.

const teams: readonly Team[] = [
  { first: 0x17a99f, second: 0xfff1d6, number: '90', name: 'KAKA' },
  { first: 0xd8231f, second: 0xf4f5f3, number: '4', name: 'ARON' },
  { first: 0x17305c, second: 0xf4f5f3, number: '62', name: 'JÓI AFI' },
]
const euler = new T.Euler(0, 0, 0, 'YXZ'), spot = { x: 0, z: 0, fx: 0, fz: 0 }, up = new T.Vector3(), frame = new T.Matrix4(), moved = new T.Matrix4(), way = new T.Vector3()
let turn = 3
const lot = () => (turn = turn * 16807 % 2147483647) / 2147483647

export class Mountain {
  readonly root = new T.Group()
  readonly soil: Soil
  readonly hill: Hill
  readonly bikes: Bikes
  readonly aron: Rider
  readonly afi: Rider
  readonly stance: BikeStance = stance()
  readonly cake = new CakeModel()
  readonly party: Party
  readonly air?: AirField
  readonly departure?: Departure
  /** What the cake stands on while it travels. */
  readonly rack = new T.Group()
  /** The middle of the cake, in the valley. */
  readonly at = new T.Vector3()
  readonly bike = new T.Vector3()
  yaw = 0
  joy = 0
  guard = 0
  /** They are seen waiting at the table, wherever the bike is. */
  waiting = false
  /** How bright the headlamp burns. */
  beam = 1
  /** What is left of the candles, 0 to 1. */
  light = 1
  private readonly doing = doing()
  private readonly lampGlass: T.Mesh
  private readonly drops: Bits
  private readonly flakes: Bits
  private readonly over: NonNullable<typeof heaped.over>
  private clock = 0
  private debt = 0
  private blown = 0
  private steer = 0

  constructor(ctx: FieldContext, readonly trail: Trail, from: number, to: number, readonly night: boolean) {
    this.root.name = 'Over the mountain'
    this.soil = new Soil(trail, from, to)
    this.hill = new Hill(trail, from, to, night, this.soil.stone)
    const texture = prints(teams)
    this.bikes = new Bikes(teams.slice(0, 1), texture, 'trail')
    this.aron = new Rider(teams[1], 1, texture, 'crown', 'front')
    this.afi = new Rider(teams[2], 2, texture, 'cap', 'behind')
    this.rack.name = 'The rack'; this.rack.matrixAutoUpdate = false
    this.rack.add(this.cake.root)
    this.lampGlass = new T.Mesh(new T.CircleGeometry(.080, 24).rotateY(Math.PI), new T.MeshBasicMaterial({ name: 'Headlamp', color: 0xffffff }))
    this.lampGlass.name = 'Headlamp'; this.lampGlass.matrixAutoUpdate = false; this.lampGlass.frustumCulled = false
    this.root.add(this.soil.root, this.hill.root, this.bikes.root, this.aron.root, this.afi.root, this.rack, this.lampGlass)
    this.root.add((this.party = new Party(trail)).root)
    if (!night) this.root.add((this.departure = new Departure(trail)).root)
    const ground = (x: number, z: number) => trail.ground(x, z)
    this.drops = new Bits(700, new T.MeshStandardMaterial({ name: 'Drops off the mountain', color: 0xa9c4cc, roughness: .06, transparent: true, opacity: .66 }), .10, ground)
    this.flakes = new Bits(420, new T.MeshStandardMaterial({ name: 'Snow in the wind', color: 0xf2f7fa, roughness: .8, emissive: 0x9fb4c4, emissiveIntensity: .25 }), .05, () => -1e4)
    this.root.add(this.drops.mesh, this.flakes.mesh)
    this.over = heaped.over = (x, z, land) => trail.ground(x, z, land)
    const g = activeGraphics()
    if (g.shader === 'high' && g.particles === 'high') { this.air = new AirField(ctx.track, 'dust', 0x9a8d7c); this.root.add(this.air.root) }
    ctx.root.add(this.root)
    ctx.prepareCraft?.(this.root)
    this.root.addEventListener('removed', () => this.release())
  }
  release() { if (heaped.over === this.over) heaped.over = undefined }

  /** Everything as it is at this moment. on: whether the cake still travels. */
  update(dt: number, r: Trials, cake: Cake, eye: T.Vector3, sway: number, on: boolean) {
    this.clock += dt
    const { stance: b, doing: d, hill } = this, t = this.clock
    this.air?.begin(t)
    hill.glow?.begin()
    spotAt(r.s, r.lat, spot)
    const yaw = this.yaw = Math.atan2(spot.fx, -spot.fz) + r.yaw
    b.turn.setFromEuler(euler.set(r.pitch, -yaw, -r.lean))
    const free = r.air ? smooth(0, .3, r.airTime) : 0
    up.set(0, .78, 0).applyQuaternion(b.turn)
    b.x = spot.x - up.x * free; b.y = r.y + (.78 - up.y) * free; b.z = spot.z - up.z * free
    b.front = r.front; b.rear = r.rear
    const narrow = partAt(r.s).narrow
    this.steer = ease(this.steer, clamp(-curveAt(r.s) * 2.6 - r.vl * .05 - (narrow > .2 ? r.lean * .9 + .05 * Math.sin(t * 3.1) : r.lean * .1), -.6, .6), 9, dt)
    b.steer = this.steer
    b.rollF += r.vs * dt / .352; b.rollR += (r.air ? r.vs + 5 * r.gas : r.vs * (1 + .5 * r.slip)) * dt / .342
    b.dirt = Math.min(.6, b.dirt + r.vs * dt * .0003)
    this.bikes.set(0, b); this.bikes.flush()
    this.bike.set(b.x, b.y, b.z)
    d.lean = r.lean * .8; d.duck = Math.max(r.duck, r.air ? 0 : .12 * clamp(-r.pitch)); d.air = r.air; d.airTime = r.airTime; d.gas = r.gas; d.speed = r.vs; d.steer = 0
    // Whoever feels the bike tip leans the other way.
    d.sway = clamp(sway - (narrow > .2 ? r.lean * 2.6 + r.tip * .35 : 0), -1, 1); d.time = t; d.glance = clamp(-curveAt(r.s + 6) * 5, -.6, .6); d.cheer = this.joy
    this.guard = ease(this.guard, on ? cake.shelter : 0, 9, dt)
    d.guard = this.guard
    this.aron.update(dt, b, d); this.afi.update(dt, b, { ...d, glance: d.glance + this.guard * 1.0 })

    if (this.empty) this.aron.root.visible = this.afi.root.visible = false
    Bikes.frame(b, frame)
    this.lampGlass.matrix.multiplyMatrices(frame, moved.makeTranslation(lampAt[0], lampAt[1], lampAt[2] - .024))
    ;(this.lampGlass.material as T.MeshBasicMaterial).color.setRGB(.25 + 7 * this.beam, .23 + 6.2 * this.beam, .18 + 4.6 * this.beam)
    if (on) { this.rack.matrix.multiplyMatrices(frame, moved.makeTranslation(trayAt[0], trayAt[1] + .003, trayAt[2])); this.rack.matrixWorldNeedsUpdate = true }
    this.at.set(0, .25, 0).applyMatrix4(this.rack.matrix)
    const cover = 1 - .8 * cake.shelter, blow = clamp(Math.abs(r.wind)) * cover
    this.light = this.cake.update(dt, cake, on ? { x: r.wind * 5 * cover, z: Math.min(4.5, r.vs * .35) * cover } : { x: .3 * Math.sin(t), z: .2 }, this.night ? 1 : .25)
    if (this.light > .01) lampField.add(this.at.x, this.at.y + .35, this.at.z, 5.5 + 7 * this.light + 4 * (1 - this.beam), 0xffb67c, (this.night ? 1.5 : .25) * this.light * (1 + .6 * (1 - this.beam)))
    if (this.night && this.beam > .02) for (const [ahead, reach, power] of [[2.6, 6, 3.0], [6, 8, 4.2], [11, 11, 4.8], [18, 15, 4.8], [28, 20, 4.2]] as const) { spotAt(r.s + ahead, r.lat * .8, spot); lampField.add(spot.x, Math.max(this.trail.floor(r.s + ahead) + this.trail.rise(r.s + ahead), this.trail.height(r.s + ahead, r.lat * .8)) + 1.25, spot.z, reach, 0xffefd0, power * this.beam) }
    hill.update(dt, r.s, r.lat, r.vs, eye)
    this.departure?.update(dt, r.s)
    this.party.update(dt, hill.glow, this.waiting || this.night)
    this.gust(dt, r, blow)
    this.wheels(dt, r)
    this.mist(dt, r)
    this.air?.car(b.x, b.z, .35, 1, spot.fx * r.vs, spot.fz * r.vs)
    this.air?.grains.flush()
    this.drops.update(dt); this.flakes.update(dt)
    hill.glow?.end()
  }
  /** Snow, or the sea, comes flying across the way wherever it blows. */
  private gust(dt: number, r: Trials, _blow: number) {
    const wind = r.wind, k = Math.abs(wind)
    if (k < .12) return
    this.blown += dt * 150 * k
    const sea = partAt(r.s).id === 'sand', side = Math.sign(wind)
    while (this.blown > 1) {
      this.blown--
      spotAt(r.s + 1 + (lot() - .45) * 13, -side * (4.5 + 4 * lot()), spot)
      const rx = -spot.fz * side, rz = spot.fx * side, fast = 9 + 7 * lot(), y = r.y + (sea ? .1 : .2) + 2.4 * lot()
      if (sea) this.drops.add(spot.x, y, spot.z, rx * fast + spot.fx * r.vs * .6, 1.5 + 2.6 * lot(), rz * fast + spot.fz * r.vs * .6, .008 + .018 * lot() ** 2, 1.1)
      else this.flakes.add(spot.x, y, spot.z, rx * fast + spot.fx * r.vs * .7, 3.4 + 1.6 * lot(), rz * fast + spot.fz * r.vs * .7, .007 + .011 * lot(), .95)
    }
  }
  /** Where the falls strike a step it smokes. */
  private smoke = 0
  private mist(dt: number, r: Trials) {
    if (!this.air || this.night || r.s < part('crag').from - 26 || r.s > cragTop + 12) return
    this.smoke += dt * 11
    while (this.smoke > 1) { this.smoke--; const at = stair[Math.floor(lot() * stair.length)].at - .5; if (Math.abs(at - r.s) > 24) continue; spotAt(at, -.9 - 2.5 * lot(), spot); this.air.puff(spot.x, spot.z, .45 + .35 * lot(), -spot.fx * .7, -spot.fz * .7, .5 + .6 * lot(), .5, .055, .5) }
  }
  /** They climb down: from now on they are somewhere else. */
  dismount() { this.empty = true }
  private empty = false
  private wheels(dt: number, r: Trials) {
    if (r.air || r.vs < 1.5) return
    const id = partAt(r.s).id, dry = id === 'scree' ? 1 : id === 'heath' || id === 'sand' ? .45 : id === 'rim' || id === 'start' ? .3 : 0
    if (!dry || !this.air) return
    spotAt(r.s - .7, r.lat, spot)
    this.air.puff(spot.x, spot.z, .5 + .3 * dry, spot.fx * r.vs * .2, spot.fz * r.vs * .2, .8 + dry, .8, .035 * dry * (.4 + clamp(r.vs / 14)), .4 + .4 * dry)
    if (id !== 'scree') return
    this.debt += dt * 46
    while (this.debt > 1) { this.debt--; this.air.grains.add(1, spot.x + (lot() - .5) * .5, r.y + .05, spot.z + (lot() - .5) * .5, this.clock, spot.fx * r.vs * .5 + (lot() - .5) * 3, .8 + 2.4 * lot(), spot.fz * r.vs * .5 + (lot() - .5) * 3, .012 + .02 * lot(), 6, 0x6d665c, lot(), r.y) }
  }
  /** Water off the wheels, 0 to 1. */
  splash(r: Trials, k: number) {
    spotAt(r.s, r.lat, spot)
    for (let i = 0; i < 90 * k; i++) {
      const s = lot() < .5 ? -1 : 1, w = s * (1 + 4 * lot() ** .6) * k, f = r.vs * (.25 + .6 * lot())
      way.set(-spot.fz, 0, spot.fx)
      this.drops.add(spot.x + way.x * s * .2 + (lot() - .5) * .8, r.y + .1, spot.z + way.z * s * .2 + (lot() - .5) * .8, spot.fx * f + way.x * w, (1.2 + 4 * lot()) * k, spot.fz * f + way.z * w, .006 + .015 * lot() ** 2, 1.5)
    }
  }
  /** Dust or snow where they came down. */
  land(r: Trials, hard: number) {
    for (const x of [this.aron, this.afi]) x.thud(hard)
    if (!this.air) return
    spotAt(r.s, r.lat, spot)
    const k = clamp(hard / 9)
    for (let i = 0; i < 6; i++) { const q = i / 6 * 6.283; this.air.puff(spot.x + Math.cos(q) * .5, spot.z + Math.sin(q) * .5, .6, spot.fx * r.vs * .3 + Math.cos(q) * (1.4 + 2 * k), spot.fz * r.vs * .3 + Math.sin(q) * (1.4 + 2 * k), 1 + k, .8, .05 + .13 * k, .5) }
  }
}
