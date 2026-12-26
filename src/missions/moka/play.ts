import * as T from 'three'
import type { FieldContext } from '../../field'
import { activeGraphics } from '../../graphics'
import { turnViews } from '../../mission-cut'
import { missionKit } from '../../mission-kit'
import { write } from '../../party/album'
import type { Drive } from '../../types'
import type { MissionField } from '../mission'
import { TwoHands, type Own } from './hands'
import { lorryKey, tapSigns } from './card'
import { Ledger, same, stands } from './litres'
import { makeField, makeFleet, makeHouse, seven } from './parts'
import { MokaSound, warmSounds } from './sound'
import { both, type Beat, type Sign, type View, type Visit, type Who } from './stage'
import { endLine, signs, tasks, words } from './words'

// Moka fjárhúsin, in two parts and seven beats: shovels, little loaders, the last lump; then the lorries,
// the tip, the spreader and the green field with the sheep on it. This file is only the frame: whose turn it
// is, the clock, the hands, the lens between two beats, and the save. What one sees and does stands in the beats.

type Loose = { -readonly [K in keyof Own]: Own[K] }
const V = () => new T.Vector3()
const tick = 1 / 120
/** The first beat of part 2. */
const outside = 3
/** The one after which there is no more work. */
const spreading = 5
const makeView = (): View => ({ eye: V(), aim: V(), fov: 50 })
/** The beat a part begins with: 0 and 1 part 1, 2 part 2 (what the save knows), 11 to 17 one of the seven. */
const beatOf = (part: number) => part > 10 ? Math.min(6, part - 11) : part === 2 ? outside : 0
const tapped = Object.keys(tapSigns) as readonly Sign[]
/** These they may leave alone: the sign goes by itself after a while. The others wait for a press. */
const mayBe: readonly Sign[] = ['dance', 'toss', 'kick', 'leap']
/** Seconds the two full lorries are looked at before a press drives them off: the tap before that was still a dance. */
const lookAt = 2
/** Every second visit has a line that the first one did not. */
const count = 'sandur.moka.visits'
export function visits(store?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>) { try { const s = store ?? localStorage, n = (Number(s.getItem(count)) || 0) % 1000; write(s, count, String(n + 1)); return n } catch { return 0 } }
const copy = (from: View, to: View) => { to.eye.copy(from.eye); to.aim.copy(from.aim); to.fov = from.fov }
const soft = (u: number) => { const v = Math.min(1, Math.max(0, u)); return v * v * v * (v * (6 * v - 15) + 10) }

export class Moka implements MissionField {
  phase: MissionField['phase'] = 'drive'
  readonly parts = 2
  readonly visit: Visit
  readonly hands = new TwoHands()
  private readonly beats: readonly Beat[]
  /** Which of the seven, from 0. */
  at = 0
  /** Part 1 is done and the lorries wait: one press, and they drive. Seconds since then, or -1. */
  rest = -1
  private readonly kit
  private entered = false
  private begun = false
  /** The work is done and written down: what is left is to look at it. */
  private won = false
  private over = 0
  private going = false
  /** Whose seat is Aron Máni's, where two play. */
  private boy?: 'driver' | 'helper'
  private sign = -1
  /** What a tap does now besides the work, how often they have done it in this beat, and for how long the sign has said so. */
  private extra?: Sign
  /** And whose key it is, when it is not everybody's. */
  private whose?: Who
  private readonly known = new Map<Sign, { taps: [number, number], shown: number }>()
  private untouched = true
  private readonly mine: readonly [Loose, Loose] = [{ held: false, steer: 0 }, { held: false, steer: 0 }]
  private readonly solo: readonly [Own, undefined] = [this.mine[0], undefined]
  private readonly now = makeView()
  private readonly want = makeView()
  private readonly from = makeView()
  private readonly was = makeView()
  private glide = 0
  private gliding = 0
  private roofed = false
  private sun = false
  /** How bright the picture is developed: more once the shower has gone, or the loads stay dark against a dark slope. */
  private bright = 1
  private gone = false
  private bales?: () => void

  constructor(private readonly ctx: FieldContext, _resume: boolean, private readonly start = 0) {
    const kit = this.kit = missionKit(ctx), { shader, model } = activeGraphics(), rich = shader === 'high' ? 2 : model === 'low' ? 0 : 1
    kit.words(words)
    kit.wasd = 'aron'
    kit.wipes('door', 'bale')
    const litres = new Ledger(), house = makeHouse(ctx, rich), fleet = makeFleet(ctx, rich, litres), field = makeField(ctx, rich)
    this.visit = { ctx, kit, house, fleet, field, rich, alone: !ctx.pedals?.(), turn: visits(), litres, sound: this.ears() }
    this.beats = seven.map(p => p.make())
    for (const b of this.beats) b.ready?.(this.visit)
    // One of the farm's bales lies where the lens of the tipping stands, and in the first picture of the end.
    this.bales = ctx.clearBales?.(field.heap.x, field.heap.z, 20)
    if (ctx.soundKit) warmSounds()
    // The very first picture is already that of the part they came for.
    this.go(beatOf(start))
    this.look(0)
  }
  /** The sounds of this visit, for as long as they can sound; before that every one of them is silence. */
  private ears() {
    const { ctx } = this, breath = (s: number) => ctx.breath?.(s), make = (c: BaseAudioContext, out: AudioNode) => new MokaSound(c, out, breath), known = new Map<string, (...a: unknown[]) => unknown>()
    const ear = (name: string) => {
      let say = known.get(name)
      if (!say) known.set(name, say = (...args) => { const k = ctx.soundKit?.('moka', make) as unknown as Record<string, ((...a: unknown[]) => unknown) | undefined> | undefined; return k?.[name]?.(...args) })
      return say
    }
    return new Proxy({} as MokaSound, { get: (_, name: string) => ear(name) })
  }

  // ---------- which beat ----------
  /** The world as it stands when this beat begins, whatever was before it, and then the beat. */
  private go(n: number) {
    const { visit } = this, { house, fleet, field, litres } = visit
    this.leave()
    this.at = n; this.rest = -1; this.going = false
    litres.set(stands[n]())
    house.inside(n < outside)
    house.open(n === 2 ? 1 : 0)
    if (n >= outside) house.tidy()
    if (n < outside) { fleet.toHouse(house); house.faces(0) }
    for (const w of both) fleet.crew(w, n === 3 || n === 4)
    if (n === 6) fleet.stop()
    if (n < 6) field.grown(false)
    this.hands.open(seven[n].rhythm)
    this.quiet(); this.extra = undefined; this.known.clear()
    this.beats[n].enter(visit, litres.now())
    this.entered = true
    this.weather()
  }
  /** What each beat that was played to its end left lying somewhere else than the next one finds it: nothing, or somebody saw litres jump. */
  readonly strays: string[] = []
  private leave() {
    if (!this.entered) return
    this.entered = false
    this.beats[this.at].leave()
  }
  /** Before anything is kept or won: the litres lie where this beat has to end, and not only after somebody has tidied up. */
  private audit() {
    const { visit: { litres }, at } = this, now = litres.now()
    if (same(now, stands[at + 1]())) return
    // The beat has to put it right itself, so that what is seen agrees. Only then the books are written anew.
    this.beats[at].skip()
    const gap = 'moka: beat ' + (at + 1) + ' ends with ' + JSON.stringify(now)
    this.strays.push(gap); console.warn(gap)
    litres.set(stands[at + 1]())
  }
  /** A beat has said that it is complete. */
  private next() {
    const { at } = this
    this.audit()
    if (at === outside - 1) { this.rest = 0; this.quiet(); this.hands.open(); return }
    if (at === seven.length - 1) { this.win(); return }
    if (at === outside) { this.change('bale', at + 1); return }
    if (at === spreading) this.wins()
    copy(this.now, this.from)
    this.leave()
    this.go(at + 1)
    this.glide = 0; this.gliding = seven[at + 1].glide
  }
  /** The wagon is empty and nothing is in the air any more: written down now. The joke, the way up and the sheep only follow, and whoever leaves in the middle of them has done it all the same. */
  private wins() {
    if (this.won) return
    this.won = true; this.kit.won()
  }
  /** To another place, behind something that passes. */
  private change(wipe: 'door' | 'bale', to: number) {
    if (this.going) return
    this.going = true
    this.quiet()
    this.kit.cut(wipe, () => { if (this.gone || !this.going) return; this.go(to); this.gliding = 0 })
  }
  /** 0 and 1 part 1, 2 part 2 (what the save knows); 11 to 17 the beginning of one of the seven, for tests and pictures; 20 the lorries wait. */
  skipTo(part: number) {
    const { kit } = this
    // The host says once more what it said to begin().
    if (this.untouched && part === this.start && part !== 20) { kit.cuts.stay(); return }
    this.untouched = false
    kit.cuts.stay(); kit.cuts.leave(); kit.host.hush()
    this.phase = 'drive'; this.gliding = 0; this.going = false
    if (part === 20) { this.go(2); this.beats[2].skip(); this.audit(); this.rest = 0 }
    else this.go(beatOf(part))
    kit.cuts.here()
    this.look(0)
  }
  /** Part 2 from the moment the floor is clean. */
  get playing() { return this.at >= outside || this.rest >= 0 ? 2 : 0 }
  get reached() { return this.won || this.phase === 'done' ? 0 : this.playing }
  get errand() { return (this.rest >= 0 ? tasks[outside] : this.extra && signs[this.extra] || tasks[this.at])() }
  /** W is the boy's, always: there is nothing to swap. */
  readonly keepsSeats = true

  // ---------- every frame ----------
  update(dt: number, input: Drive) {
    const { ctx, kit, visit, hands, beats } = this, { house, fleet, field, litres, sound } = visit
    if (!this.begun) { this.begun = true; ctx.parkMotor?.(); this.weather(true) }
    this.untouched = false
    const playing = kit.playing && this.phase === 'drive' && !this.going
    // On one keyboard W is the boy's, whoever was chosen first; with a pad each has the hero he chose. Other people on the seats: nothing that was held before counts.
    const boy = ctx.wasd?.() ?? (ctx.driverHero?.() === 'joi' ? 'helper' : 'driver')
    if (boy !== this.boy) { this.boy = boy; hands.open(); this.quiet() }
    if (playing) {
      hands.read(dt, this.own(input))
      if (this.rest >= 0) this.wait(dt)
      else {
        this.over = Math.min(this.over + dt, .1 + tick)
        while (this.over >= tick) {
          this.over -= tick
          hands.tick()
          const { at } = this, said = beats[at].step(tick, hands.now)
          litres.check()
          if (at === spreading && !this.won && !litres.of('wagon') && !litres.of('air')) this.wins()
          if (this.extra) for (const w of both) if (hands.now[w].pressed && !hands.now[w].assisted && (this.whose ?? w) === w) this.knows(this.extra).taps[w]++
          if (said === 'complete') { this.next(); this.over = 0; break }
        }
      }
    } else hands.rest()
    this.help(playing, dt)
    beats[this.at].draw(dt)
    house.update(dt); fleet.update(dt); field.update(dt)
    const goal = this.sun && ctx.light === 'rain' ? 1.3 : 1
    if (this.bright !== goal) {
      this.bright = this.bright < goal ? Math.min(goal, this.bright + dt * .06) : Math.max(goal, this.bright - dt * .6)
      ctx.expose?.(this.bright)
    }
    sound.roof(this.roofed && !this.sun && ctx.light === 'rain' ? 1 : 0)
    this.look(dt)
  }
  /** Whose key is whose: Aron Máni's is always the first. */
  private own(input: Drive): readonly [Own | undefined, Own | undefined] {
    const { ctx, kit, mine } = this, seats = ctx.seats?.(), one = (o: { held: boolean, steer: number }, d: Drive) => { o.held = d.throttle > .3; o.steer = Math.abs(d.steer) > .25 ? Math.max(-1, Math.min(1, d.steer)) : 0 }
    const first = this.boy === 'helper' ? 1 : 0
    if (seats) { one(mine[first], seats.driver); one(mine[1 - first], seats.helper); return mine }
    const pedals = ctx.pedals?.()
    if (pedals) { mine[first].held = pedals[0]; mine[1 - first].held = pedals[1]; mine[0].steer = mine[1].steer = 0; return mine }
    // After twenty seconds the kit holds the one pedal down. Here the game has had it for a while by then.
    one(mine[0], input)
    if (kit.alone) { mine[0].held = false; mine[0].steer = 0 }
    return this.solo
  }
  /** The floor is clean and both lorries stand there, full. A press drives them off, and so does waiting. */
  private wait(dt: number) {
    const { hands } = this
    this.rest += dt
    hands.tick()
    const press = both.some(w => hands.now[w].pressed && !hands.now[w].assisted)
    if (this.rest > lookAt && press || this.rest > 9) this.change('door', outside)
  }
  private knows(sign: Sign) {
    let k = this.known.get(sign)
    if (!k) this.known.set(sign, k = { taps: [0, 0], shown: 0 })
    return k
  }
  /** No sign, and none that comes back by itself. */
  private quiet() { this.sign = -1; this.kit.guide.clear(true) }
  /** One key under each one's own hand, until he has had it down for a moment, and again when he has let go for long. */
  private help(playing: boolean, dt: number) {
    const { kit, hands, visit, at, boy } = this, { guide } = kit
    const said = this.beats[at].sign?.(), offer = typeof said === 'object' ? said : undefined, extra = offer ? offer.sign : said as Sign | 'none' | undefined
    this.extra = extra === 'none' ? undefined : extra
    this.whose = visit.alone ? undefined : offer?.who
    // Each has to find it out for himself: whoever has tapped three times needs it no longer, and then it stands under the other one's hand alone.
    const learn = this.extra ? both.filter(w => !(w && visit.alone) && (this.whose ?? w) === w && this.knows(this.extra!).taps[w] < 3) : [], must = !!this.extra && (!mayBe.includes(this.extra) || !!offer?.now)
    const only = visit.alone ? undefined : this.whose ?? (!must && learn.length === 1 ? learn[0] : undefined)
    let sign = -1, a = false, b = false, waited = false
    if (playing && this.rest >= 0) { if (this.rest > lookAt) sign = 99 }
    else if (playing && this.extra && (must || learn.length && this.knows(this.extra).shown < 10)) sign = 100 + tapped.indexOf(this.extra) * 3 + (only === undefined ? 0 : 1 + only)
    else if (playing && extra !== 'none' && at !== seven.length - 1) {
      a = hands.own(0) < .5 || hands.still(0) > 6; b = !visit.alone && (hands.own(1) < .5 || hands.still(1) > 6)
      waited = a && hands.still(0) > 6 || b && hands.still(1) > 6
      if (a || b) sign = at * 8 + +a + 2 * +b + 4 * +waited
    }
    if (sign >= 100) this.knows(this.extra!).shown += dt
    if (sign === this.sign) return
    this.quiet()
    this.sign = sign
    if (sign < 0) return
    const left = boy === 'helper' ? 'helper' : 'driver', right = left === 'driver' ? 'helper' : 'driver'
    const whose = (sign - 100) % 3
    if (sign === 99) guide.step('moka-99', { key: 'throttle', press: 'tap', over: lorryKey, left, after: [6, 999] })
    else if (sign >= 100) guide.step('moka-' + sign, { key: 'throttle', press: 'tap', over: tapSigns[this.extra!], left, seat: whose ? whose === 1 ? left : right : undefined, after: [6, 999] })
    else guide.step('moka-' + sign, { key: 'throttle', press: 'hold', left, seat: visit.alone || a && b ? undefined : a ? left : right, waited, after: [6, 999] })
  }
  private win() {
    const { visit, kit } = this, { field } = visit, { x, z } = field.heap
    if (this.phase === 'done') return
    this.phase = 'done'
    visit.fleet.stop()
    this.quiet()
    // The blanket is held beside the heap that was saved for this, and that one is what they fall into.
    kit.win({ summary: endLine(), at: { x: x + 4.6, z, yaw: 0 }, ...field.ownHeap ? { heap: field.ownHeap } : { pile: { gone: () => { field.hideHeap(); return undefined } } } })
  }

  // ---------- rain, roof ----------
  /** It rains on the roof while they shovel, and clears up as they drive out. */
  private weather(first = false) {
    const { ctx } = this, out = this.at >= outside
    if (!this.begun) return
    // Below High the day is dry from the start, and then no shower is heard either.
    if (ctx.light !== 'rain') { if (first) ctx.weather?.(0) }
    else if (first) ctx.weather?.(out ? 0 : .72)
    else if (out !== this.sun) ctx.weather?.(out ? 0 : .72, out ? 5 : undefined)
    this.sun = out
    if (out === this.roofed || first) this.shade(!out)
  }
  /** No rain falls inside, and what is heard of it is up on the roof. */
  private shade(on: boolean) {
    this.roofed = on
    let top: T.Object3D = this.ctx.root
    while (top.parent) top = top.parent
    const { root } = this.visit.house
    root.updateWorldMatrix(true, false)
    top.getObjectByName('Windblown rain')?.traverse(o => {
      const u = (o as T.Mesh<T.BufferGeometry, T.ShaderMaterial>).material?.uniforms?.shelter as T.IUniform<T.Matrix4> | undefined
      if (!u) return
      if (on) u.value.makeScale(1 / 5.4, 1 / 3, 1 / 7).multiply(new T.Matrix4().makeTranslation(1.2, -1, -5.6)).multiply(new T.Matrix4().copy(root.matrixWorld).invert())
      else u.value.makeScale(0, 0, 0).setPosition(9, 9, 9)
    })
    this.ctx.roof?.(on ? .92 : 0)
  }

  // ---------- the lens ----------
  private look(dt: number) {
    const { now, want, from, was } = this
    this.beats[this.at].lens(want)
    if (this.gliding > 0 && this.glide < this.gliding) {
      this.glide = Math.min(this.gliding, this.glide + dt)
      copy(from, was)
      turnViews(was, want, soft(this.glide / this.gliding), now)
    } else copy(want, now)
    this.ctx.draw(now.eye, now.aim, now.fov, dt)
  }
  advance() { /* the frame round the mission does it */ }
  dispose() {
    const { visit, beats } = this
    this.gone = true
    this.bales?.(); this.bales = undefined
    this.leave()
    for (const b of beats) b.dispose?.()
    this.shade(false)
    this.ctx.expose?.(1)
    // The celebration may still have the heap. It is given back once, by the field.
    visit.field.heapBody?.removeFromParent()
    visit.field.dispose(); visit.fleet.dispose(); visit.house.dispose()
  }
}
export const begin = (ctx: FieldContext, resume: boolean, _confirm?: () => string, part = 0) => new Moka(ctx, resume, part)
