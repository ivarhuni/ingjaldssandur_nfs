import * as T from 'three'
import { makeHeroes } from './story-acting-rig'
import type { FieldContext } from './field'
import type { WashState } from './coat-sound'
import { Washer, type Face } from './coat-wash'
import { Water } from './coat-water'
import type { Washable } from './coat'
import { Aim, type Wish } from './hands-aim'
import type { ToolName } from './hands-tools'
import { Worker, Spring } from './hands-worker'

// Aron Máni and Jói afi with tools in their hands, for a mission that washes something:
// they walk where they are sent, work on what is named, get wet, laugh, and are heard.
// The mission says where and at what; this does the rest once a frame.

export type Who = 0 | 1
export const both = [0, 1] as const
/** Seconds of doing nothing: the step's line once more, and then it goes on by itself. */
export const lineAgain = 12, byItself = 20
export interface Carry { o: T.Object3D, up: number, x: number, z: number }
export const still: Readonly<Wish> = { x: 0, y: 0, press: 0, own: false, item: false, boost: false, jump: false, back: false }

export class Crew {
  readonly root = new T.Group()
  readonly water: Water
  readonly hands: [Worker, Worker]
  readonly washers: [Washer, Washer]
  readonly noise: WashState = { jet: 0, wall: 0, dirt: 0, foam: 0, tin: 0, squeak: 0, pump: 0 }
  readonly goal = [new T.Vector3(), new T.Vector3()]
  readonly at = [new T.Vector3(), new T.Vector3()]
  readonly look = [new T.Vector3(), new T.Vector3()]
  readonly giggle = [0, 0]
  /** How high he hops above the ground right now: metres, for a mission that throws him about. */
  readonly air = [new Spring(0, 60, 9), new Spring(0, 60, 9)]
  readonly carry: (Carry | undefined)[] = [undefined, undefined]
  /** Metres a second at a run. */
  readonly top = [5.2, 5.2]
  /** What the player wants, whether somebody plays, how much the other one helps, two pedals. */
  wish: Wish = { ...still }
  help = 0
  pair = false
  idle = 0
  private readonly aimer = new Aim()
  private readonly alone: Wish = { ...still, press: .6 }
  private readonly pace = [new T.Vector3(), new T.Vector3()]
  private readonly way: T.Vector3[][] = [[], []]
  private readonly v = new T.Vector3()
  /** What each did this frame, so nobody holds a running lance for nothing. */
  private readonly busy = [false, false]
  constructor(private readonly ctx: FieldContext, readonly ground: (x: number, z: number) => number, tools: readonly ToolName[]) {
    const water = this.water = new Water(ground, 2), pair = makeHeroes('bale'), first = ctx.driverHero?.() ?? 'aron', second = first === 'aron' ? 'joi' : 'aron'
    this.hands = [new Worker(pair[first]), new Worker(pair[second])]
    this.washers = [new Washer(ctx, this.hands[0], water, 0), new Washer(ctx, this.hands[1], water, 1)]
    const shelf = new T.Group()
    for (const w of this.washers) shelf.add(...w.ready(...tools))
    shelf.visible = false; shelf.name = 'Shelf of tools'
    this.root.add(water.root, shelf, this.hands[0].root, this.hands[1].root)
    this.root.name = 'Two at work'
  }
  /** Which pair of hands is Aron's, and which grandfather's. */
  get aron(): Who { return this.hands[0].hero.who === 'aron' ? 0 : 1 }
  get joi(): Who { return 1 - this.aron as Who }
  get sound() { return this.washers[0].sound }
  go(i: Who, x: number, z: number, ...by: [number, number][]) { this.goal[i].set(x, this.ground(x, z), z); this.way[i] = by.map(([a, b]) => new T.Vector3(a, 0, b)) }
  /** Simply there. */
  jump(i: Who, yaw = 0) {
    this.way[i].length = 0
    const c = this.carry[i], at = this.at[i]
    if (c) this.ride(i, c); else { at.copy(this.goal[i]); at.y = this.ground(at.x, at.z) }
    this.pace[i].set(0, 0, 0)
    this.hands[i].place(at.x, at.y, at.z, yaw)
  }
  near(i: Who, far = 1.1) { return !this.way[i].length && Math.hypot(this.at[i].x - this.goal[i].x, this.at[i].z - this.goal[i].z) < far }
  private ride(i: Who, c: Carry) { c.o.updateWorldMatrix(true, false); this.at[i].set(c.x, c.up, c.z).applyMatrix4(c.o.matrixWorld) }
  /** Once a frame before anything else: what the player wants, and the other one's pedal. */
  read(dt: number, input: import('./types').Drive, playing: boolean) {
    const { noise, ctx } = this
    let wish: Wish = playing ? this.aimer.read(dt, input) : still as Wish
    this.idle = !playing || wish.press > .1 || wish.own ? 0 : this.idle + dt
    // Nobody does anything for a long while: it goes on by itself, slowly and steadily.
    if (this.idle > byItself) wish = this.alone
    this.wish = wish
    const pedals = ctx.pedals?.()
    this.pair = !!pedals && pedals.length > 1
    this.help = !playing ? 0 : this.pair ? +pedals![1] : wish.press > .1 ? .8 : 0
    noise.jet = noise.wall = noise.dirt = noise.foam = noise.tin = noise.squeak = noise.pump = 0
    this.busy[0] = this.busy[1] = false
    if (wish.boost && this.washers[0].kind === 'lance') this.washers[0].blast()
    return wish
  }
  /** He works with what he holds. */
  work(i: Who, dt: number, press: number, coats: readonly Washable[], f: Face, tin = 0) {
    const w = this.washers[i]
    this.busy[i] = true
    this.look[i].copy(w.target)
    w.work(dt, press, coats, f)
    w.hear(this.noise, tin)
    const o = 1 - i as Who, p = this.v.copy(this.at[o])
    p.y += .8
    if (w.press > .4 && (w.kind === 'lance' || w.kind === 'foamer') && !this.giggle[o]) {
      p.sub(this.hands[i].tip)
      const along = p.dot(this.hands[i].way)
      if (along > .5 && along < Math.min(9, w.hit.far + .3) && p.addScaledVector(this.hands[i].way, -along).length() < .42) this.splash(o)
    }
  }
  /** A bucket of water over somebody. */
  splash(i: Who, much = 1) {
    this.giggle[i] = 2.1
    this.hands[i].wet = 1
    this.sound?.hit('slap', .6 * much, 1.3)
    const p = this.at[i], r = () => Math.random()
    for (let k = 0; k < 26 * much; k++) { const a = r() * 7; this.water.drop(p.x, p.y + .5 + r() * .8, p.z, Math.cos(a) * 3 * r(), 1 + 3 * r(), Math.sin(a) * 3 * r(), .9, .012) }
    for (let k = 0; k < 2 * much; k++) this.water.heap(p.x, p.y + .7, p.z, r() * 3 - 1.5, 1.4, r() * 3 - 1.5, .4, .17, .34, .2)
  }
  /** Water flies off somebody in all directions: at, how wide it is, how much. */
  fling(x: number, y: number, z: number, wide: number, much: number, soap = 0) {
    const r = () => Math.random(), { water } = this
    for (let k = 0; k < much; k++) { const a = r() * 6.3, q = 2.4 + 3.6 * r(), up = -.3 + 1.5 * r(); water.drop(x + Math.cos(a) * wide * r(), y + (r() - .3) * wide, z + Math.sin(a) * wide * r(), Math.cos(a) * q, up * 2.4, Math.sin(a) * q, .5 + .6 * r(), .006 + .012 * r() * r()) }
    // Little mist: one sees him shake.
    for (let k = much / 30; k > r(); k--) { const a = r() * 6.3; water.heap(x, y, z, Math.cos(a) * 3.4, 1 + r(), Math.sin(a) * 3.4, .35 + .2 * r(), .16 + soap * .08, .20 + .16 * soap, .35) }
  }
  /** After the mission's own update: they walk, turn and stand in their poses. */
  step(dt: number, sounds: boolean) {
    for (const i of both) {
      this.walk(i, dt)
      this.giggle[i] = Math.max(0, this.giggle[i] - dt)
      const h = this.hands[i], mood = h.mood, { at } = this, up = Math.max(0, this.air[i].to(0, dt))
      if (!this.busy[i] && this.washers[i].press > .01) this.washers[i].work(dt, 0, [], nowhere)
      if (this.giggle[i] > .3 && mood === 'work') h.mood = 'laugh'
      at[i].y += up
      h.step(dt, at[i], this.look[i], this.washers[i].press)
      at[i].y -= up
      h.mood = mood
    }
    this.water.update(dt)
    if (sounds) this.sound?.update(this.noise); else this.sound?.silence()
  }
  private walk(i: Who, dt: number) {
    const c = this.carry[i], at = this.at[i]
    if (c) { this.ride(i, c); this.goal[i].copy(at); return }
    const next = this.way[i][0] ?? this.goal[i], v = this.pace[i], dx = next.x - at.x, dz = next.z - at.z, far = Math.hypot(dx, dz)
    if (this.way[i].length && far < .8) this.way[i].shift()
    const last = !this.way[i].length, top = this.top[i], want = Math.min(top, last ? far * 5 : top), k = 1 - Math.exp(-dt * 9)
    v.x += ((far > .01 ? dx / far * want : 0) - v.x) * k; v.z += ((far > .01 ? dz / far * want : 0) - v.z) * k
    at.x += v.x * dt; at.z += v.z * dt
    const floor = this.ground(at.x, at.z)
    at.y = at.y > floor + .05 ? Math.max(floor, at.y - 4.5 * dt) : floor
  }
  /** The figures and tools hang on: the stage sweeps them out with everything else of the mission. */
  dispose() { this.aimer.dispose(); this.water.dispose() }
}
const nowhere: Face = { at: new T.Vector3(), normal: new T.Vector3(0, 0, 1), up: new T.Vector3(0, 1, 0), wide: 1, high: 1 }
