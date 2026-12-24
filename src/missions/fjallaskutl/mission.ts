import * as T from 'three'
import type { FieldContext } from '../../field'
import { tr } from '../../i18n'
import { lampField } from '../../lamp-field'
import { storyVoiceClips } from '../../story-voices'
import { terrainFor } from '../../terrain-height'
import type { Drive } from '../../types'
import type { MissionField } from '../mission'
import { dialOf, frameOf, moveFrame, type Dial, type Frame, type Shot } from '../motokross/frame'
import { brave, Cake } from './cake'
import { Lens } from './lens'
import { Mountain } from './mountain'
import { Panel } from './panel'
import { tableAt } from './party'
import { cairns, clamp, cloudAt, ease, length, mix, part, partAt, place, spotAt, Trail, type PartId } from './trail'
import { noHands, Trials } from './trials'
import { words } from './words'

// A birthday cake with ten burning candles, on the back of a trials bike, over
// the mountain from the next fjord. In the last sun along the edge of the
// plateau, through the cloud, and over the sand to the table at night.

export function begin(ctx: FieldContext, resume: boolean, confirm: () => string): MissionField { return new OverTheMountain(ctx, resume, confirm) }
type Beat = 'film' | 'ride' | 'cloud' | 'end' | 'won'
/** Where they come out of the cloud: on the sand, with the table in sight. */
const sandAt = length - 78
const starts = [17, part('crag').from - 12, part('rim').from - 8, sandAt] as const
/** Seconds without a key: the sign comes back, the bike goes by itself. */
const sign = 6, alone = 20
/** What the engine is told: one steady gear for as long as they roll, so that it hums and does not howl. */
const revs = (vs: number) => Math.min(vs * 4.2, 18.2 + .55 * vs)
const soft = { x: 0, y: 0, z: 0 }, a = new T.Vector3(), b = new T.Vector3()

export class OverTheMountain implements MissionField {
  phase: MissionField['phase'] = 'intro'
  readonly parts = starts.length
  readonly trail: Trail
  readonly frame: Frame
  readonly panel?: Panel
  readonly dial?: Dial
  readonly ride: Trials
  readonly cake = new Cake()
  world!: Mountain
  lens!: Lens
  beat: Beat = 'film'
  time = 0
  /** Photographs: beside the bike, or anywhere. */
  still?: readonly [readonly number[], readonly number[], number]
  view?: readonly [readonly number[], readonly number[], number]
  dabs = 0
  private readonly hands = noHands()
  private sway = 0
  private idle = 0
  private driven = false
  /** Seconds they have ridden, and seconds since the table. */
  private ridden = 0
  private won = 0
  private lantern = 0
  private last: PartId | '' = ''
  private flight = -1
  private readonly takeOff = new T.Vector3()
  private relit = 0
  private readonly quiet: Record<string, number> = {}
  private leapt = false

  constructor(private readonly ctx: FieldContext, resume: boolean, confirm: () => string) {
    void resume; void confirm
    const land = terrainFor(ctx.track)
    this.trail = new Trail({ height: (x, z) => land.height(x, z) })
    this.ride = new Trials(this.trail)
    this.frame = frameOf(ctx)
    this.frame.words(words)
    this.frame.wipes('cloud')
    if (ctx.hud && typeof document !== 'undefined') { this.panel = new Panel(ctx.hud, this.trail); this.panel.quiet(true) }
    this.dial = dialOf(ctx, 'bike')
    this.build(0, cloudAt + 34, false)
    this.ride.put(starts[0], 0)
    this.world.waiting = true
    this.settle()
    this.frame.film(this.opening(), { after: () => this.go(), land: 1.6 })
  }
  private build(from: number, to: number, night: boolean) {
    const { ctx } = this
    this.world?.release()
    this.world = new Mountain(ctx, this.trail, from, to, night)
    this.lens = new Lens(this.trail)
  }
  /** Everything stands where it is, for the first picture after a cut. */
  private settle() {
    this.lens.cut()
    this.lens.update(0, this.ride, this.time)
    this.world.update(0, this.ride, this.cake, this.lens.eye, 0, true)
    this.lantern = cairns.filter(c => c.s < this.ride.s).length
  }
  /** Whatever was skipped before it: all candles burn, and nobody is waiting in the picture. */
  private go() { this.beat = 'ride'; this.phase = 'drive'; this.world.waiting = false; if (!this.ridden) this.cake.light(10); this.panel?.quiet(false); this.idle = 0 }

  /** Whoever leaves and comes back starts at the last of these places that he passed. */
  get reached() { return this.world.night ? starts.length : Math.max(1, starts.filter(s => s <= this.ride.s).length) }
  skipTo(at: number) {
    const i = clamp(Math.round(at), 1, starts.length) - 1, s = starts[i], night = s >= sandAt
    if (night !== this.world.night) { if (night) this.dusk(); else this.world.root.visible = true }
    this.ride.put(s, 0)
    this.last = ''
    this.settle()
    // No film and no line a second time: the bike stands there, and the key sign with it.
    this.frame.film([this.beside(.2)], { after: () => this.go(), land: .5 })
  }
  private dusk() {
    const { ctx } = this
    this.world.release()
    lampField.wanted = true
    moveFrame(ctx.root, () => ctx.nextCircuit?.(ctx.track, 'aurora'), () => ctx.root)
    this.build(part('sand').from - 6, length, true)
  }

  // ---- films ----
  private at(s: number, lat: number, up: number) { return () => { const p = place(this.trail, s, lat, 0); return { x: p[0], y: Math.max(p[1], this.trail.skin(s, lat)) + up, z: p[2] } } }
  /** Metres from the cake: right, up, ahead. */
  private byCake(x: number, y: number, z: number) { return () => { const w = this.world, c = Math.cos(w.yaw), s = Math.sin(w.yaw); return { x: w.at.x + c * x + s * z, y: w.at.y + y, z: w.at.z + s * x - c * z } } }
  /** Behind them and never inside the slope. */
  private behind(back: number, lat: number, up: number) { return () => this.at(this.ride.s - back, lat, up)() }
  private beside(secs: number): Shot { return { secs, ease: 'even', from: { eye: this.byCake(2.1, .5, -1.9), aim: this.byCake(0, .02, .3), fov: 40 }, to: { eye: this.byCake(1.6, .55, -2.4), aim: this.byCake(0, .05, .4), fov: 42 } } }
  private opening(): Shot[] {
    let n = 0
    return [
      // They sit there with an empty plate. The way to the cake is the way they will have to come.
      { secs: 4.2, on: () => { const p = this.world.party!.at; return { x: p.x, z: p.z, yaw: p.yaw } }, begin: () => { this.world.waiting = true; this.cake.flame.fill(0); this.cake.flame[brave] = 1 }, from: { eye: [-4.3, 1.95, 3.5], aim: [.1, 1.2, .42], fov: 43 }, to: { eye: [-3.6, 1.7, 2.8], aim: [.1, 1.2, .42], fov: 43 }, act: t => { if (t > 3) this.once('fjall-1') } },
      { secs: 3, join: .5, ease: 'even', from: { eye: this.over_(0), aim: this.over_(-52), fov: 64 }, to: { eye: this.over_(0), aim: this.over_(-52), fov: 58 }, act: t => { this.sweep = clamp(t / 3) } },
      // The candles catch, one after the other. Both riders are whole in the picture.
      { secs: 3.4, join: .9, begin: () => { this.world.waiting = false }, from: { eye: this.byCake(1.8, .42, -2.2), aim: this.byCake(0, .03, .35), fov: 46 }, to: { eye: this.byCake(.5, .5, -2.7), aim: this.byCake(0, .03, .4), fov: 46 },
        act: t => { const k = Math.min(9, Math.floor((t - .3) / .28)); while (n < k) { this.cake.light(1); n++ } } },
    ]
  }
  /** Flying the whole way backwards, from the table up to the cake. */
  private sweep = 0
  private over_(ahead: number) {
    return () => {
      const u = this.sweep, k = u * u * u * (u * (u * 6 - 15) + 10), s = mix(length - 34, 29, k), at = Math.max(0, s + ahead), p = spotAt(at, mix(-2, 5, k) * (ahead ? .2 : 1))
      let y = 0
      for (const d of [-48, -32, -16, 0, 16, 32, 48]) { const q = clamp(at + d, 0, length); y += (this.trail.floor(q) + this.trail.rise(q)) / 7 }
      return { x: p.x, y: y + (ahead ? 1.5 : mix(3.2, 4.2, k) + 13 * Math.sin(Math.PI * k)), z: p.z }
    }
  }
  private cloudFilm(): Shot[] {
    return [
      // Behind them, high enough to see all of it: the bay, the sky, and a small light far away where they are going.
      { secs: 4.2, begin: () => { this.dusk(); this.ride.put(sandAt, 0); this.last = ''; this.settle(); this.world.party?.update(0, undefined, true) },
        from: { eye: this.behind(3.6, -3.4, 1.9), aim: this.byCake(2.6, -1.6, 9), fov: 60 }, to: { eye: this.behind(4.6, -2.0, 2.1), aim: this.byCake(1.2, -1.5, 10), fov: 60 } },
    ]
  }
  /** Whoever is in these pictures is in them whole: first the bike beside the table, then the table and its five. */
  private finale(): Shot[] {
    const party = this.world.party!, on = () => ({ x: party.at.x, z: party.at.z, yaw: party.at.yaw })
    return [
      { secs: 2.4, on, join: 0, begin: () => { this.ride.put(tableAt.s - .2, 0); this.ride.lat = .55; this.flight = 0 }, from: { eye: [-4.7, 1.75, 4.4], aim: [-.35, 1.0, 0], fov: 46 }, to: { eye: [-4.5, 1.72, 4.2], aim: [-.3, 1.0, 0], fov: 46 } },
      { secs: 4.4, on, join: 0, from: { eye: [-3.7, 1.72, 2.95], aim: [.1, 1.22, .42], fov: 43 }, to: { eye: [-3.6, 1.7, 2.8], aim: [.1, 1.22, .42], fov: 43 },
        begin: () => { const w = this.cake.shape; const id = w === 'tower' ? 'fjall-16' : w === 'leaning' ? 'fjall-17' : 'fjall-18'; this.once(storyVoiceClips[id] ? id : 'fjall-19') },
        act: t => { if (t > .6 + this.relit * .24 && this.cake.lit < 10) { this.relit++; this.cake.light(1) } } },
    ]
  }

  advance() {}

  // ---- play ----
  update(dt: number, input: Drive) {
    lampField.clear()
    const { ctx, frame, ride: r, cake, hands } = this, playing = frame.playing && this.beat === 'ride', w = this.world
    this.time += dt
    const second = ctx.pedals?.() ? ctx.second?.() : undefined
    hands.gas = playing ? input.throttle : 0; hands.brake = playing ? input.brake : 0; hands.steer = playing ? input.steer : 0
    hands.boost = playing && input.boost
    this.sway = ease(this.sway, second && playing ? clamp(second.steer, -1, 1) : 0, 8, dt)
    hands.sway = this.sway
    if (hands.gas) this.driven = true
    // Nobody waits for ever: after a while the bike goes on by itself.
    this.idle = playing && hands.gas < .05 ? this.idle + dt : 0
    if (this.idle > alone) hands.gas = .6
    r.update(dt, hands)
    for (const e of r.events) this.happen(e)
    r.events.length = 0
    const wind = r.vs * .32 + Math.abs(r.wind) * 16.5
    if (this.beat === 'cloud') { const f = r.felt; soft.x = f.x * .2; soft.y = f.y * .2; soft.z = f.z * .2 }
    cake.update(dt, this.beat === 'cloud' ? soft : r.felt, this.beat === 'ride' ? wind : 0)
    for (const e of cake.events) this.cakeHappens(e)
    cake.events.length = 0
    if (playing) this.play(dt)
    if (this.flight >= 0) this.fly(dt)
    // Once it is done nobody drives any more: the lens is the frame's, and the engine is off.
    // During the film at the table it waits where that film is, so that nothing jumps between the two.
    const film = this.flight >= 0 ? frame.cuts?.last : undefined
    if (film) { this.lens.eye.copy(film.eye); this.lens.aim.copy(film.aim); this.lens.fov = film.fov } else if (this.beat !== 'won') this.lens.update(dt, r, this.time)
    if (this.beat !== 'won') this.sound(dt)
    w.update(dt, r, cake, this.lens.eye, this.sway, this.flight < 0)
    // The ridge ends in the clouds. They do not stop to ask, and it is said while the edge is still ahead.
    if (playing && !w.night && r.s > cloudAt - 45) this.once('fjall-11')
    if (playing && !w.night && !this.leapt && r.s > cloudAt - 15) { this.leapt = true; r.fling(8.4, 11); ctx.sceneCue?.('gust', { gain: .8 }); frame.guide.clear() }
    if (this.beat === 'ride' && !w.night && this.leapt && r.airTime > .62 && frame.playing) { this.beat = 'cloud'; this.panel?.quiet(true); frame.film(this.cloudFilm(), { wipe: 'cloud', after: () => this.go(), land: 1.5 }) }
    if (this.beat === 'ride' && w.night && playing && tableAt.s - 1.6 - r.s < r.vs * r.vs / 11) this.arrive()
    if (this.beat === 'end' && this.flight < 0 && r.vs < 2.2 && frame.playing) { this.panel?.quiet(true); frame.film(this.finale(), { after: () => this.over(), land: 0 }) }
    if (this.beat === 'won') { const before = this.won; this.won += dt; if (before < 1 && this.won >= 1) this.once('fjall-19') }
    this.panel?.along(r.s)
    this.dial?.show?.(playing)
    this.dial?.update(dt, { speed: r.vs, boost: 1, nitro: hands.boost, steer: hands.steer, roll: r.lean, pitch: r.pitch })
    if (this.still) { const [e, l, fov] = this.still, h = w.bike, put = (p: readonly number[], out: T.Vector3) => out.set(h.x + Math.cos(w.yaw) * p[0] + Math.sin(w.yaw) * p[2], h.y + p[1], h.z + Math.sin(w.yaw) * p[0] - Math.cos(w.yaw) * p[2]); put(e, this.lens.eye); put(l, this.lens.aim); this.lens.fov = fov }
    if (this.view) { const [e, l, fov] = this.view; this.lens.eye.set(...this.on(e)); this.lens.aim.set(...this.on(l)); this.lens.fov = fov }
    ctx.draw(this.lens.eye, this.lens.aim, this.lens.fov, dt, undefined, r.vs)
  }
  /** [s, metres up, lat] in the valley. */
  private on(p: readonly number[]): [number, number, number] { const q = spotAt(p[0], p[2]); return [q.x, Math.max(this.trail.skin(p[0], p[2]), this.trail.height(p[0], p[2])) + p[1], q.z] }

  private play(dt: number) {
    const { ride: r, cake, frame, ctx, world: w } = this, before = this.ridden
    this.ridden += dt
    if (before < 4 && this.ridden >= 4 && !w.night) this.once('fjall-2')
    // Lanterns: each gives two candles back. Whoever tells of it tells it when it happens.
    while (this.lantern < cairns.length && r.s > cairns[this.lantern].s - .5) {
      if (w.hill.flare(this.lantern) && cake.lit < 10) { cake.light(2); ctx.sceneCue?.('glint', { gain: .7 }); this.once('fjall-4') }
      this.lantern++
    }
    if (w.night && tableAt.s - r.s < 45 && !this.quiet.hail) { this.quiet.hail = 1; w.party.hail() }
    const p = partAt(r.s), now = r.s > p.to ? '' : p.id
    if (now && now !== this.last) { this.last = now; if (now === 'crag') this.once('fjall-6') }
    if ((!this.leapt || w.night) && (!this.driven || this.idle > sign)) frame.guide.step('gas', { key: 'throttle', press: 'hold', seat: 'driver', after: [999, 999] })
    else frame.guide.clear()
  }
  /** They let go of the gas by themselves, and stop beside the table. */
  private arrive() {
    this.beat = 'end'
    this.frame.guide.clear()
  }
  /** The cake jumps off by itself. It knows where it belongs. */
  private fly(dt: number) {
    const { world: w, cake } = this, all = 1.05, before = this.flight
    if (before === 0) this.takeOff.setFromMatrixPosition(w.rack.matrix)
    if (before <= .55) { w.rack.matrix.copyPosition(w.rack.matrix); this.flight += dt; if (this.flight <= .55) { this.takeOff.setFromMatrixPosition(this.parked()); w.rack.matrix.copy(this.parked()); w.rack.matrixWorldNeedsUpdate = true; return } } else this.flight += dt
    const u = clamp((this.flight - .55) / all), party = w.party!
    party.top(b)
    a.lerpVectors(this.takeOff, b, u); a.y += 1.5 * 4 * u * (1 - u) * .62
    w.rack.matrix.makeRotationY(-w.yaw + u * Math.PI * 2 + u * 2.2).setPosition(a); w.rack.matrixWorldNeedsUpdate = true
    if (u >= 1 && party.joy < 0) {
      party.joy = 0
      for (const l of cake.layers) l.vq -= 5.5
      this.ctx.impact?.('landing', .5, { pan: 0, distance: 3 })
    }
  }
  private parked() { const m = new T.Matrix4(), w = this.world, s = w.stance; m.compose(new T.Vector3(s.x, s.y, s.z), s.turn, new T.Vector3(1, 1, 1)); return m.multiply(new T.Matrix4().makeTranslation(0, 1.038, .905)) }
  private over() {
    const { cake, world: w } = this, shape = cake.shape, party = w.party!, out = Math.atan2(-Math.cos(party.at.yaw), Math.sin(party.at.yaw))
    // Before the table, so that everybody behind it and the cake between them are in the picture.
    w.dismount()
    // The bike stands behind the lens, beside the poles.
    this.ride.put(tableAt.s - 6, 0); this.ride.lat = 2.9
    cake.light(10)
    this.ctx.parkMotor?.()
    this.beat = 'won'
    this.phase = 'outro'
    // They stand there already: nobody leaps over the table.
    const floor = (right: number) => { const x = party.at.x + Math.sin(out) * 1.0 + Math.cos(out) * right, z = party.at.z - Math.cos(out) * 1.0 + Math.sin(out) * right; return { x, y: this.ctx.ground(x, z), z } }
    this.frame.win({
      // One at each end of the table: Langamma and the burning cake are between them.
      from: { aron: floor(2.5), joi: floor(-2.5) }, stay: true,
      summary: shape === 'tower' ? tr('The finest cake in the valley', 'Fínasta kaka í dalnum') : shape === 'leaning' ? tr('A leaning tower of cake', 'Skakkur kökuturn') : tr('The best pancake in the valley', 'Besta pönnukaka í dalnum'),
      stars: 3, at: { x: party.at.x + Math.sin(out) * 1.85, z: party.at.z - Math.cos(out) * 1.85, yaw: out }, who: [], last: false,
    })
    setTimeout(() => { this.phase = 'done' })
  }

  // ---- everything that is heard and seen ----
  private happen(e: Trials['events'][number]) {
    const { ctx, world: w, ride: r } = this
    if (e.kind === 'land') {
      this.lens.thud(e.hard)
      w.land(r, e.hard)
      ctx.impact?.('landing', clamp(e.hard / 14, .06, .7), { pan: 0, distance: 3 })
      if (r.trail.wet(r.s, r.lat)) w.splash(r, .7)
    } else if (e.kind === 'dab') { this.dabs++; ctx.sceneCue?.('thump', { gain: .6, pan: e.side * .4 }) }
    else if (e.kind === 'off') { ctx.sceneCue?.('clatter', { gain: .5, pan: e.side * .4 }); if (r.trail.wet(r.s, r.lat)) w.splash(r, .8) }
    else if (e.kind === 'wet') { w.splash(r, clamp(e.speed / 9) * .5); if (this.often('wet', .7)) ctx.sceneCue?.('plip', { gain: .7 }) }
    else if (e.kind === 'crack') { w.soil.crack(e.bridge); ctx.sceneCue?.('crunch', { gain: .6 }); if (e.bridge === 0) this.once('fjall-8') }
  }
  private cakeHappens(e: Cake['events'][number]) {
    if (e.kind === 'splat') { if (this.often('splat', .8)) this.ctx.sceneCue?.('plip', { gain: 1 }) }
    else if (e.kind === 'rim' && this.often('rim', .5)) this.ctx.townSound?.('tyre', .15, e.side * .3)
  }
  private once(id: string) { if (this.quiet[id]) return; this.quiet[id] = 1; this.say(id) }
  /** He cannot read yet: a line that nobody has spoken does not stand on the glass. */
  private say(id: string) { if (storyVoiceClips[id]) this.frame.say(id) }
  private often(id: string, seconds: number) { if (this.time < (this.quiet['t ' + id] ?? -1)) return false; this.quiet['t ' + id] = this.time + seconds; return true }
  private sound(dt: number) {
    const { ctx, ride: r, world: w } = this, { eye, aim } = this.lens, id = partAt(r.s).id
    ctx.motor?.(dt, revs(r.vs), r.gas, r.slip > .7, 0, this.hands.boost, undefined, undefined, { x: w.bike.x, z: w.bike.z, airborne: r.air, surface: r.trail.wet(r.s, r.lat) ? 'water' : id === 'snow' ? 'snow' : id === 'sand' ? 'sand' : id === 'bog' ? 'grass' : 'gravel', heading: Math.atan2(aim.x - eye.x, -(aim.z - eye.z)) })
  }
  dispose() { this.world.release(); this.panel?.dispose(); this.dial?.dispose() }
}
