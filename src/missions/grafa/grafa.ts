import * as T from 'three'
import { CalmLens, type Sight } from '../../calm-lens'
import { EarthGround } from '../../earth-ground'
import { EarthSite, sitePlan } from '../../earth-site'
import type { FieldContext } from '../../field'
import { tr } from '../../i18n'
import { missionKit, type MissionKit } from '../../mission-kit'
import { OneKey } from '../../one-key'
import { Rocks, type RockPiece } from '../../rock-body'
import { SoloCrew } from '../../roadworks-crew'
import { DigControl } from '../../roadworks-dig'
import { bigDigger, reachLeast } from '../../roadworks-digger'
import { Haul, roadSpot } from '../../roadworks-haul'
import { DigShift, type Bed } from '../../roadworks-shift'
import { heapSight, loadSight } from '../../roadworks-sights'
import type { Drive } from '../../types'
import type { BeginMission, MissionField } from '../mission'
import { readKept, writeKept } from './kept'
import { Seep } from './seep'
import { deepest, from, heapAt, lay, loads, pit, site as ground, stand, strew, way } from './place'
import { Sods } from './sods'
import { closing } from '../../closing'

// Stóra grafan. The big digger stands by a bank at Hraun and the lorry beside
// it. One held key: the arm bites, lifts, swings and tips. Four buckets, and the
// same key drives the lorry to its heap and back. While the third load goes there
// one looks from over the hole, and then the hole and the heap lie there, and
// that is the whole of it.

type Shot = 'dig' | 'ride' | 'heap' | 'hole'
/** How far to both sides of the way its tracks point it digs, and how much further round it reaches for a piece of rock. */
const arc = [-.06, .28] as const, around = 1.45
/** How much of its own time the arm has: on the first load he learns what it does, after that he knows. */
const haste = [.95, 1.2] as const

export class Grafa implements MissionField {
  phase: MissionField['phase'] = 'drive'
  readonly parts = loads
  readonly kit: MissionKit
  readonly site: EarthSite
  readonly rocks: Rocks
  readonly dig: DigControl
  readonly haul: Haul
  readonly shift: DigShift
  readonly key: OneKey
  readonly lens: CalmLens
  readonly sights: Record<Shot, Sight>
  /** The lens is on its way back from the heap, or there. */
  private far = false
  readonly boulders: RockPiece[] = []
  /** For pictures: a lens of its own, eye and aim from the digger: metres along the road, to its right, and up. */
  still?: { eye: [number, number, number], aim: [number, number, number], fov?: number }
  /** Seconds of play, and the end: seconds since the last load lay there. */
  time = 0
  private over = -1
  private wait = 0
  private readonly at: { u: number, v: number }
  private readonly heap: { u: number, v: number }
  private readonly crew: SoloCrew
  private readonly seep: Seep
  private readonly sods: Sods
  private readonly mate: SoloCrew
  private readonly middle = new T.Vector3()
  private readonly box: Bed = { x: 0, z: 0, rim: 0, radius: .8 }
  private thud = 0; private rattle = 0; private pour = 0

  constructor(private readonly ctx: FieldContext, resume = true) {
    const kept = readKept()
    // Begun anew is begun anew, also for whoever leaves before the first load.
    if (!resume && kept.loads) writeKept({ loads: 0, done: kept.done })
    this.kit = missionKit(ctx)
    this.key = new OneKey(ctx)
    this.site = new EarthSite(ctx, sitePlan(ctx.track, ground))
    const f = this.site.field, spot = roadSpot(ctx.track, stand.station, stand.lateral), pile = roadSpot(ctx.track, heapAt.station, heapAt.lateral)
    this.at = { u: f.along(spot.x, spot.z), v: f.across(spot.x, spot.z) }
    this.heap = { u: f.along(pile.x, pile.z), v: f.across(pile.x, pile.z) }
    const begun = resume ? kept.loads : 0
    lay(f, this.at, this.heap, begun, kept.done)
    this.seep = new Seep(this.site, this.at)
    this.before = kept.done
    this.sods = new Sods(this.site)
    this.sods.lay(strew(this.site, this.at, begun))
    this.site.root.add(this.sods.mesh)
    EarthGround.above(this.sods.mesh)
    this.rocks = new Rocks(this.site, ctx.root)
    // A boulder at either side of the hole: one for each time the lorry comes back.
    for (const [a, b, wide, deep, tall, seed, red] of [[4.0, 5.6, .84, .74, .70, 4, 0], [-2.3, 5.6, .86, .74, .72, 7, .5]] as const) this.boulders.push(this.rocks.add({ wide, deep, tall, seed, column: .52 }, f.worldX(this.at.u + a, this.at.v + b), f.worldZ(this.at.u + a, this.at.v + b), .26, seed, 1, red))
    this.boulders.forEach((b, i) => { if (i < begun) this.rocks.away(b) })
    this.dig = new DigControl(this.site, spot.x, spot.z, spot.heading + Math.PI / 2)
    this.dig.rocks = this.rocks
    this.dig.most = .92
    this.rocks.shy = this.dig.digger.root.position
    this.rocks.room = reachLeast * bigDigger + .5
    this.rocks.bed(this.dig.digger.root, this.dig.digger.shell)
    this.haul = new Haul(this.site, ctx.track, this.rocks, way)
    this.dig.over = this.haul.over
    this.haul.stand('digger', begun, this.backs)
    this.haul.stay = begun === loads - 1
    ctx.root.add(this.dig.digger.root, this.haul.lorry.root)
    EarthGround.above(this.dig.digger.root)
    EarthGround.above(this.haul.lorry.root)
    const hero = ctx.driverHero?.() ?? 'aron'
    this.crew = new SoloCrew(hero)
    this.crew.board(this.dig.digger.cab)
    this.mate = new SoloCrew(hero === 'aron' ? 'joi' : 'aron')
    this.mate.board(this.haul.lorry.cab)
    const base = this.dig.digger.root.position.y
    this.shift = new DigShift(this.dig, {
      floor: (x, z) => { const [a, b] = from(this.site, x, z, this.at); return base - deepest(a, b) },
      arc, around,
      rest: spot.heading + Math.PI / 2 - 1,
      bed: () => {
        if (!this.haul.waits || this.laden) return undefined
        this.haul.bed(this.middle)
        this.box.x = this.middle.x; this.box.z = this.middle.z; this.box.rim = this.middle.y
        return this.box
      },
      boulder: () => {
        // While the lorry comes back empty; the stone of this trip and what is still too big of it.
        if (this.haul.state !== 'comes') return undefined
        const mine = this.boulders[this.haul.heaped - 1]
        return mine && (this.rocks.pieces.includes(mine) ? mine : this.rocks.pieces.find(p => p.rock === mine.rock && p.tough))
      },
      // No full bucket hangs in the air while the lorry is gone.
      rests: () => !this.haul.waits && this.haul.state !== 'comes',
    })
    this.dig.limit = this.shift.plan.floor
    this.dig.tipped = () => { this.haul.buckets++ }
    this.dig.struck = () => { this.hit('thunk', 1.2); this.ctx.impact?.('landing', .5, { pan: 0, distance: 9 }) }
    this.rocks.knocked = (_x, _y, _z, volume, speed) => { if (volume * speed > .3) this.knock(Math.min(.8, volume * speed * .5)) }
    this.site.thud = (_x, _z, volume, speed, stone) => { this.pour = Math.min(1, this.pour + volume * speed * 1.4); if (stone > .5 && volume * speed > .05) this.knock(.25) }
    this.haul.filled = (volume, speed) => { this.pour = Math.min(1, this.pour + volume * speed * 1.4) }
    this.haul.left = () => { if (!this.key.pair) this.key.begin() }
    this.haul.tipped = () => {
      // The win is written before the loads are cleared: they may leave while the last picture still runs.
      if (this.haul.heaped === loads) this.kit.won(loads)
      writeKept({ loads: this.haul.heaped % loads, done: kept.done || this.haul.heaped === loads })
      this.haul.stay = this.haul.heaped === loads - 1
      if (this.haul.heaped < loads) { this.shift.fresh(); this.key.begin(); this.answer() }
    }
    const see = (eye: readonly [number, number, number], aim: readonly [number, number, number], fov: number, more?: Partial<Sight>): Sight => ({ eye: this.spot(...eye), aim: this.spot(...aim), fov, ...more })
    const low = (x: number, z: number) => this.site.height(x, z)
    this.sights = {
      // Up beside the bank, on the side away from the lorry: down into the cut, the digger with its driver before it, and the lorry's bed behind the arm. There it stays; and from the heap it comes back high over the empty lorry.
      dig: see([-5.7, 9.9, 6.1], [1.7, 2.8, .3], 43, { travel: 4, round: this.spot(34, 14, 11) }),
      // Over its load and along the road with it, round the end of the bank.
      ride: { eye: new T.Vector3(), aim: new T.Vector3(), fov: 48, travel: 3.4, round: this.spot(16, 12, 11) },
      // Beside the heap: the lorry backs up to it, and the earth comes down before the lens.
      heap: { ...heapSight(low, pile, pile.heading + Math.PI, 1), travel: 2.6 },
      // Over the hole, down into it, and along the road to the heap.
      hole: see([-7.5, 2, 5.8], [4.6, 5.1, .2], 50, { travel: 3 }),
    }
    this.sights.hole.eye.y = Math.max(this.sights.hole.eye.y, low(this.sights.hole.eye.x, this.sights.hole.eye.z) + 2.2)
    this.lens = new CalmLens(this.sights.dig, low)
    this.site.update(0)
    this.draw(0)
    this.film()
  }
  private readonly before: boolean
  /** With two people the second one backs the lorry up to the digger first: so many metres. */
  private get backs() { return this.key.pair ? 15 : 0 }
  /** A place seen from the digger: metres along the road, to its right, and over the ground it stands on. */
  private spot(a: number, b: number, up: number) {
    const f = this.site.field, u = this.at.u + a, v = this.at.v + b
    return new T.Vector3(f.worldX(u, v), this.dig.digger.root.position.y + up, f.worldZ(u, v))
  }
  /** One slow look at the place, and into the view of play. */
  private film() {
    this.kit.film([{ secs: 4.4, from: { eye: () => this.spot(13, 18, 10.5), aim: () => this.spot(2, 1, 1), fov: 46 }, to: { eye: () => this.spot(4, 16, 10), aim: () => this.spot(.5, 1.5, 1), fov: 44 } }], { land: 2.2, after: () => this.key.begin() })
  }
  /** Two soft notes: this load is there. */
  private answer() { this.ctx.chime?.(440); this.note = .17 }
  private note = 0
  private hit(kind: 'thunk' | 'rattle', level: number) { this.ctx.works?.()?.hit(kind, level) }
  private knock(level: number) { if (this.rattle > 0) return; this.rattle = .22 + Math.random() * .2; this.hit('thunk', level) }

  advance() {}
  update(dt: number, input: Drive) {
    const { haul, shift, key, dig, kit, lens } = this, playing = kit.playing && this.phase === 'drive', away = this.far
    const arm = !away && (dig.mode !== 'free' || (haul.waits ? !this.laden : !!shift.plan.boulder?.()?.tough || haul.state === 'comes' && !dig.loaded))
    // Alone he has both: the arm, and the pedal of the lorry while it is on its way.
    const work = this.over < 0 && (arm || !key.pair && !haul.waits && haul.state !== 'rests')
    if (playing) this.time += dt
    // After the first load the bucket comes up heaped, and fewer of them fill the lorry.
    dig.most = haul.heaped ? 1.12 : .92
    key.update(dt, input.throttle > .3, playing && work, playing && key.pair && (haul.state === 'goes' || haul.state === 'comes' || this.ready))
    if (!playing || lens.there < .8) key.hide()
    // It is a heavy machine and takes its time. While the lorry goes and tips the arm finds its rest by itself, and it does nothing that nobody sees.
    const own = dt * (playing && !haul.waits && haul.state !== 'comes' ? 1 : away ? 0 : key.pace) * haste[haul.heaped ? 1 : 0]
    if (haul.stay && !haul.waits && haul.state !== 'comes' && dig.mode === 'free') this.fold(dt); else shift.update(own, input.steer)
    // Its springs have come to rest: off it goes, and with two people at the word of the second.
    this.wait = this.ready ? this.wait + dt : 0
    if (playing && this.wait > .9 && (!key.pair || key.mate > .5)) haul.send()
    haul.update(dt, key.pair ? this.time ? Math.max(.35, key.mate) : 0 : this.over < 0 ? key.pace : 1)
    this.seep.update(dt, dig)
    this.look(dt, playing)
    this.rocks.update(dt)
    this.sods.update(dt)
    this.crew.update(dt, 0)
    this.mate.update(dt, haul.waits ? .9 : 0)
    this.site.update(dt)
    if (playing) this.kit.steps(haul.heaped, loads)
    this.sound(dt, own > 0 ? dig.strain * key.pace : 0)
    this.draw(dt)
  }
  private off = 3
  /** The last load is away: the arm goes round from where the lorry stood, and rests. */
  private fold(dt: number) {
    const { dig } = this, { digger } = dig
    this.off = dig.lead(dt, digger.heading - 1.8, 4.8, this.off > .9 ? Math.max(4.3, digger.y) : 2.3, -.5, 2.4)
  }
  /** Full, and the bucket is out of the way. */
  private get ready() { const { haul, dig } = this; return haul.waits && this.laden && dig.mode === 'free' }
  /** It has its load. The last time it also takes along what still lies beside it: nothing is left there. */
  private get laden() { const { haul, dig, shift } = this; return haul.full && !(haul.stay && haul.buckets < 8 && (shift.stony || dig.loaded)) }
  private look(dt: number, playing: boolean) {
    const { haul, lens, sights, dig, shift } = this
    if (playing && this.over < 0) {
      // With the lorry along the road and to its heap, and back when it has tipped. The last time it stays with the hole.
      if (haul.state === 'goes') loadSight(sights.ride, haul.lorry.root.position, haul.lorry.heading, (x, z) => this.site.height(x, z))
      if (haul.stay) { if (haul.state === 'goes' && haul.gone > .06) lens.go(sights.hole) } else if (haul.state === 'goes' && haul.gone > .05 && (shift.state === 'idle' || haul.gone > .3 && dig.mode !== 'strike') || haul.state === 'tips') { lens.go(haul.state === 'goes' && haul.s < haul.far - 7 ? sights.ride : sights.heap); this.far = true }
      if (!haul.stay || haul.waits || haul.state === 'comes') {
        if (haul.waits || haul.state === 'comes' && haul.gone < .93) lens.go(sights.dig)
        if (lens.sight === sights.dig && lens.there > .8) this.far = false
      }
      if (haul.state === 'rests' && haul.heaped === loads) this.over = 0
    } else if (this.over >= 0) {
      this.over += dt
      if (this.over > closing && this.phase === 'drive') {
        this.phase = 'done'
        // On the road, and behind them the hole.
        const f = this.site.field, u = this.at.u - 12, v = this.at.v - 7.5, party = this.ctx.root.getObjectByName('Celebration')
        if (party) EarthGround.above(party)
        this.kit.win({ summary: tr('Soil for the field is piled by the road.', 'Við tókum mold í túnið. Haugurinn bíður við veginn.'), score: loads, at: { x: f.worldX(u, v), z: f.worldZ(u, v), yaw: dig.digger.heading - Math.PI / 2 - 2.32 } })
      }
    }
    lens.update(dt)
  }
  private sound(dt: number, strain: number) {
    const { ctx, haul, dig, key } = this
    this.thud = Math.max(0, this.thud - dt); this.rattle = Math.max(0, this.rattle - dt)
    if (this.note > 0 && (this.note -= dt) <= 0) ctx.chime?.(587.33)
    this.pour *= Math.exp(-dt * 7)
    ctx.motor?.(dt, 0, Math.max(.2, strain * .8, key.pace * (.25 + .25 * dig.whine)), false, 0, false)
    ctx.works?.()?.update(dt, { speed: Math.abs(haul.lorry.speed) * .7, tracked: false, whine: 0, stone: Math.max(strain * .7, haul.pours * .5), gravel: Math.max(this.pour, haul.pours) * .8, hum: 0 })
  }
  private draw(dt: number) {
    const { lens, ctx, still } = this
    if (still) ctx.draw(this.spot(...still.eye), this.spot(...still.aim), still.fov ?? 44, dt)
    else ctx.draw(lens.eye, lens.aim, lens.fov, dt)
  }
  /** The start of a load, as if those before were on the heap. */
  skipTo(part: number) {
    const n = Math.max(0, Math.min(loads, part) - 1), { rocks, haul, dig, shift, lens, sights } = this
    this.site.fall.calm()
    lay(this.site.field, this.at, this.heap, n, this.before)
    this.seep.clear()
    this.sods.lay(strew(this.site, this.at, n))
    this.boulders.forEach((b, i) => { if (i < n) for (const p of rocks.pieces) if (p.rock === b.rock) rocks.away(p) })
    dig.digger.box.empty()
    dig.settle()
    haul.stand('digger', n, this.backs)
    haul.stay = n === loads - 1
    shift.again()
    this.over = -1; this.phase = 'drive'; this.off = 3
    this.far = false
    lens.at(sights.dig)
    this.key.begin()
    this.site.mow()
  }
  dispose() { this.key.dispose(); this.rocks.dispose() }
}
export const begin: BeginMission = (ctx, resume) => new Grafa(ctx, resume)
