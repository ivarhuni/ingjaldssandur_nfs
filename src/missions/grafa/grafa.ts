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
import { Haul, roadSpot } from '../../roadworks-haul'
import { DigShift, type Bed } from '../../roadworks-shift'
import type { Drive } from '../../types'
import type { BeginMission, MissionField } from '../mission'
import { readKept, writeKept } from './kept'
import { deepest, from, heapAt, lay, loads, pit, site as ground, stand, way } from './place'

// Stóra grafan. The big digger stands by a bank at Hraun and the lorry beside
// it. One held key: the arm bites, lifts, swings and tips. Four buckets and the
// lorry drives to its heap by itself. After the third load the hole and the heap
// lie there, and that is the whole of it.

type Shot = 'work' | 'heap'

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
  private readonly mate: SoloCrew
  private readonly middle = new T.Vector3()
  private readonly box: Bed = { x: 0, z: 0, rim: 0, radius: .8 }
  private thud = 0; private rattle = 0; private pour = 0

  constructor(private readonly ctx: FieldContext, resume = true) {
    const kept = readKept()
    this.kit = missionKit(ctx)
    this.key = new OneKey(ctx)
    this.site = new EarthSite(ctx, sitePlan(ctx.track, ground))
    const f = this.site.field, spot = roadSpot(ctx.track, stand.station, stand.lateral), pile = roadSpot(ctx.track, heapAt.station, heapAt.lateral)
    this.at = { u: f.along(spot.x, spot.z), v: f.across(spot.x, spot.z) }
    this.heap = { u: f.along(pile.x, pile.z), v: f.across(pile.x, pile.z) }
    const begun = resume ? kept.loads : 0
    lay(f, this.at, this.heap, begun, kept.done)
    this.before = kept.done
    this.rocks = new Rocks(this.site, ctx.root)
    // A boulder at either side of the hole: one for each time the lorry comes back.
    for (const [a, b, wide, deep, tall, seed, red] of [[4.0, 5.6, .84, .74, .70, 4, 0], [-3.4, 5.6, .86, .74, .72, 7, .5]] as const) this.boulders.push(this.rocks.add({ wide, deep, tall, seed, column: .52 }, f.worldX(this.at.u + a, this.at.v + b), f.worldZ(this.at.u + a, this.at.v + b), .26, seed, 1, red))
    this.boulders.forEach((b, i) => { if (i < begun) this.rocks.away(b) })
    this.dig = new DigControl(this.site, spot.x, spot.z, spot.heading + Math.PI / 2)
    this.dig.rocks = this.rocks
    this.dig.most = .92
    this.rocks.shy = this.dig.digger.root.position
    this.rocks.bed(this.dig.digger.root, this.dig.digger.shell)
    this.haul = new Haul(this.site, ctx.track, this.rocks, way)
    this.dig.over = this.haul.over
    this.haul.stand('digger', begun)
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
      arc: [-.36, .42],
      rest: spot.heading + Math.PI / 2 - 1,
      bed: () => {
        if (!this.haul.waits || this.haul.full) return undefined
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
    this.haul.tipped = () => {
      writeKept({ loads: this.haul.heaped % loads, done: kept.done || this.haul.heaped === loads })
      this.haul.stay = this.haul.heaped === loads - 1
      if (this.haul.heaped < loads) { this.key.begin(); this.answer() }
    }
    const see = (eye: readonly [number, number, number], aim: readonly [number, number, number], fov: number): Sight => ({ eye: this.spot(...eye), aim: this.spot(...aim), fov })
    this.sights = {
      work: see([15.2, 5.6, 7.9], [1, -.9, 1.3], 42),
      // Over the heap to the hole: the lorry comes along the road and tips towards the lens, and at the end all of it is there to see.
      heap: see([74.5, 4.2, 4.0], [58.5, -1.0, .7], 44),
    }
    for (const sight of Object.values(this.sights)) sight.eye.y = Math.max(sight.eye.y, this.site.height(sight.eye.x, sight.eye.z) + 2.2)
    this.lens = new CalmLens(this.sights.work, (x, z) => this.site.height(x, z))
    this.site.update(0)
    this.draw(0)
    this.film()
  }
  private readonly before: boolean
  /** A place seen from the digger: metres along the road, to its right, and over the ground it stands on. */
  private spot(a: number, b: number, up: number) {
    const f = this.site.field, u = this.at.u + a, v = this.at.v + b
    return new T.Vector3(f.worldX(u, v), this.dig.digger.root.position.y + up, f.worldZ(u, v))
  }
  /** One slow look at the place, and into the view of play. */
  private film() {
    this.kit.film([{ secs: 4.4, from: { eye: () => this.spot(-11, -13, 6.5), aim: () => this.spot(3, 4, 1), fov: 46 }, to: { eye: () => this.spot(-1, -14.5, 7.5), aim: () => this.spot(1.5, 3, .8), fov: 46 } }], { land: 2.2, after: () => this.key.begin() })
  }
  /** Two soft notes: this load is there. */
  private answer() { this.ctx.chime?.(440); this.note = .17 }
  private note = 0
  private hit(kind: 'thunk' | 'rattle', level: number) { this.ctx.works?.()?.hit(kind, level) }
  private knock(level: number) { if (this.rattle > 0) return; this.rattle = .22 + Math.random() * .2; this.hit('thunk', level) }

  advance() {}
  update(dt: number, input: Drive) {
    const { haul, shift, key, dig, kit, lens, sights } = this, playing = kit.playing && this.phase === 'drive', away = lens.sight !== sights.work || lens.there < .8
    const work = this.over < 0 && !away && (dig.mode !== 'free' || (haul.waits ? !haul.full : !!shift.plan.boulder?.()?.tough || haul.state === 'comes' && !dig.loaded))
    if (playing) this.time += dt
    key.update(dt, input.throttle > .3, playing && work, playing && key.pair && (haul.state === 'goes' || haul.state === 'comes' || this.ready))
    if (!playing) key.hide()
    // It is a heavy machine and takes its time.
    // While the lorry is on its way nobody holds a key: the arm goes to its rest by itself.
    const own = dt * (playing && !haul.waits && haul.state !== 'comes' ? 1 : key.pace) * .88
    if (haul.stay && !haul.waits && haul.state !== 'comes' && dig.mode === 'free') this.fold(dt); else shift.update(own, input.steer)
    // Its springs have come to rest: off it goes, and with two people at the word of the second.
    this.wait = this.ready ? this.wait + dt : 0
    if (playing && this.wait > .9 && (!key.pair || key.mate > .5)) haul.send()
    haul.update(dt, key.pair ? Math.max(.35, key.mate) : 1)
    this.look(dt, playing)
    this.rocks.update(dt)
    this.crew.update(dt, 0)
    this.mate.update(dt, haul.waits ? .9 : 0)
    this.site.update(dt)
    this.sound(dt, own > 0 ? dig.strain * key.pace : 0)
    this.draw(dt)
  }
  private off = 3
  /** The last load is away: the arm goes round from where the lorry stood, and rests. */
  private fold(dt: number) {
    const { dig } = this, { digger } = dig
    this.off = dig.lead(dt, digger.heading + .6, 4.8, this.off > .9 ? Math.max(4.3, digger.y) : 2.3, -.5, 2.4)
  }
  /** Full, and the bucket is out of the way. */
  private get ready() { const { haul, dig } = this; return haul.waits && haul.full && dig.mode === 'free' }
  private look(dt: number, playing: boolean) {
    const { haul, lens, sights, dig, shift } = this
    if (playing && this.over < 0) {
      // With the lorry when it is nearly at its heap, and back when it has tipped.
      if ((haul.state === 'goes' && haul.gone > .3 && (haul.stay || shift.state === 'idle' || haul.gone > .62 && dig.mode !== 'strike')) || haul.state === 'tips') lens.go(sights.heap, 2.4)
      if (haul.state === 'comes' && haul.gone < .93) lens.go(sights.work, 2.4)
      if (haul.state === 'rests' && haul.heaped === loads) this.over = 0
    } else if (this.over >= 0) {
      this.over += dt
      if (this.over > 6 && this.phase === 'drive') {
        this.phase = 'done'
        const f = this.site.field, u = this.at.u + 45, v = this.at.v - 4, party = this.ctx.root.getObjectByName('Celebration')
        if (party) EarthGround.above(party)
        this.kit.win({ summary: tr('The hole is dug and the heap is there.', 'Holan er grafin og haugurinn kominn.'), score: loads, stars: 3, last: false, machine: undefined, at: { x: f.worldX(u, v), z: f.worldZ(u, v), yaw: dig.digger.heading - Math.PI / 2 } })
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
    this.boulders.forEach((b, i) => { if (i < n) for (const p of rocks.pieces) if (p.rock === b.rock) rocks.away(p) })
    dig.digger.box.empty()
    dig.settle()
    haul.stand('digger', n)
    haul.stay = n === loads - 1
    shift.again()
    this.over = -1; this.phase = 'drive'; this.off = 3
    lens.at(sights.work)
    this.key.begin()
    this.site.mow()
  }
  dispose() { this.key.dispose(); this.rocks.dispose() }
}
export const begin: BeginMission = (ctx, resume) => new Grafa(ctx, resume)
