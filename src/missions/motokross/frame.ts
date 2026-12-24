import { Vector3 } from 'three'
import type { FieldContext } from '../../field'
import type { Drive, VehicleModel } from '../../types'

// The frame round a mission: films, changes of place, the host and the
// celebration. The game's own kit (src/mission-kit.ts) does it when it is there;
// a plain one that flies the lens and draws a curtain of mud stands in until then.

type V3 = readonly [number, number, number]
type Spot = V3 | (() => { x: number, y: number, z: number })
export interface Look { readonly eye: Spot, readonly aim: Spot, readonly fov?: number }
export interface Shot {
  readonly secs: number, readonly from: Look, readonly to?: Look, readonly via?: readonly V3[]
  readonly on?: () => { x: number, z: number, yaw: number }
  readonly ease?: 'soft' | 'in' | 'out' | 'even'
  readonly wipe?: string, readonly join?: number, readonly say?: string
  readonly begin?: () => void, readonly act?: (t: number, dt: number) => void
}
export interface FilmOptions { readonly after?: () => void, readonly land?: number, readonly wipe?: string }
export interface Win {
  readonly summary: string, readonly score?: number, readonly stars?: 0 | 1 | 2 | 3
  readonly count?: { readonly value: number, readonly unit?: string, readonly best?: number }
  readonly at?: { x: number, z: number, yaw: number }, readonly from?: Readonly<Record<'aron' | 'joi', { readonly x: number, readonly y: number, readonly z: number }>>, readonly machine?: import('three').Object3D
  readonly dance?: (t: number, beat: number) => void, readonly who?: readonly string[], readonly last?: boolean
  readonly medal?: { enamel?: number, ribbon?: readonly [number, number], picture?: string }
}
export interface GuideStep {
  readonly key?: string, readonly press?: 'hold' | 'tap', readonly seat?: 'driver' | 'helper'
  readonly at?: () => Vector3, readonly glow?: import('three').Object3D, readonly after?: readonly [number, number], readonly auto?: (dt: number) => void
}
export type Words = Readonly<Record<string, { readonly who: string, readonly is: string, readonly en: string }>>
export interface Frame {
  readonly playing: boolean
  /** The lens of the last picture, a film's as well. */
  readonly cuts?: { readonly last: { readonly eye: Vector3, readonly aim: Vector3, readonly fov: number } }
  film(shots: readonly Shot[], options?: FilmOptions): void
  cut(kind: string, change?: () => void | Promise<void>, options?: { seconds?: number, play?: boolean, after?: () => void }): void
  words(lines: Words): void
  say(id: string, now?: boolean): void
  before(view: { eye: Vector3, aim: Vector3, fov?: number }): void
  wipes(...kinds: string[]): void
  win(win: Win): void
  readonly guide: { step(id: string, step: GuideStep): void, did(): void, clear(): void }
}

const kits = import.meta.env?.MODE ? import.meta.glob<{ missionKit?(ctx: FieldContext): Frame }>('../../mission-kit.ts', { eager: true }) : {}
const dials = import.meta.env?.MODE ? import.meta.glob<{ speedo?(ctx: FieldContext, kind: string): Dial }>('../../speedo.ts', { eager: true }) : {}
const ways = import.meta.env?.MODE ? import.meta.glob<{ wayFinder?(ctx: FieldContext, options?: object): Way }>('../../way.ts', { eager: true }) : {}
export interface Dial { update(dt: number, state: Record<string, unknown>): void, show?(on: boolean): void, dispose(): void }
export interface Way { to(goal: object | undefined): void, update(dt: number, at: object): number, show(on: boolean): void, dispose(): void }
export const dialOf = (ctx: FieldContext, kind: string): Dial | undefined => Object.values(dials)[0]?.speedo?.(ctx, kind)
export const wayOf = (ctx: FieldContext, options?: object): Way | undefined => Object.values(ways)[0]?.wayFinder?.(ctx, options)
export const frameOf = (ctx: FieldContext): Frame => Object.values(kits)[0]?.missionKit?.(ctx) ?? new Plain(ctx)
/** What the kit hung into a world that is about to be taken down moves on to the next one. */
export function moveFrame(from: import('three').Group, change: () => void, to: () => import('three').Group) {
  const kept = from.children.filter(o => o.name === 'Celebration' || o.name === 'Guide')
  for (const o of kept) o.removeFromParent()
  change()
  for (const o of kept) to().add(o)
}

interface View { eye: Vector3, aim: Vector3, fov: number }
const view = (): View => ({ eye: new Vector3(), aim: new Vector3(), fov: 50 })
const soft = (u: number) => u * u * (3 - 2 * u)

class Plain implements Frame {
  private shots?: readonly Shot[]
  private options: FilmOptions = {}
  private i = 0
  private t = 0
  private land = 0
  private readonly now = view()
  private readonly end = view()
  private cover?: HTMLElement
  private hold = false
  constructor(private readonly ctx: FieldContext) {
    const send = ctx.draw
    ctx.draw = (eye, aim, fov, dt, driver?: VehicleModel, speed?: number) => { const v = this.see(eye, aim, fov, dt); send(v.eye, v.aim, v.fov, dt, driver, speed) }
  }
  get playing() { return !this.shots && !this.hold && this.land <= 0 }
  film(shots: readonly Shot[], options: FilmOptions = {}) { this.shots = shots; this.options = options; this.i = this.t = 0; shots[0]?.begin?.() }
  cut(_kind: string, change?: () => void | Promise<void>, options: { play?: boolean, after?: () => void } = {}) {
    this.hold = !options.play
    this.curtain()
    setTimeout(() => { void Promise.resolve(change?.()).then(() => { this.hold = false; options.after?.() }) }, 380)
  }
  private curtain() {
    if (typeof document === 'undefined') return
    if (!this.cover) {
      this.cover = document.createElement('div')
      this.cover.style.cssText = 'position:absolute;inset:-20%;pointer-events:none;background:radial-gradient(closest-side at 50% 50%,#3a2616 88%,transparent 100%),#3a2616;opacity:0'
      this.ctx.hud.append(this.cover)
    }
    this.cover.animate([{ transform: 'translateX(-120%)', opacity: 1 }, { transform: 'none', opacity: 1, offset: .32 }, { transform: 'none', opacity: 1, offset: .62 }, { transform: 'translateX(120%)', opacity: 1 }], { duration: 1200, easing: 'ease-in-out' })
  }
  private look(shot: Shot, look: Look, out: View) {
    const on = shot.on?.(), put = (s: Spot, to: Vector3) => {
      if (typeof s === 'function') { const p = s(); to.set(p.x, p.y, p.z) }
      else if (on) { const x = on.x + Math.cos(on.yaw) * s[0] + Math.sin(on.yaw) * s[2], z = on.z + Math.sin(on.yaw) * s[0] - Math.cos(on.yaw) * s[2]; to.set(x, this.ctx.ground(x, z) + s[1], z) }
      else to.set(s[0], this.ctx.ground(s[0], s[2]) + s[1], s[2])
    }
    put(look.eye, out.eye); put(look.aim, out.aim); out.fov = look.fov ?? 45
  }
  private see(eye: Vector3, aim: Vector3, fov: number, dt: number): View {
    const { now, end } = this
    if (this.shots) {
      const shot = this.shots[this.i]
      this.t += dt
      shot.act?.(this.t, dt)
      this.look(shot, shot.from, now)
      if (shot.to) { this.look(shot, shot.to, end); const u = soft(Math.min(1, this.t / shot.secs)); now.eye.lerp(end.eye, u); now.aim.lerp(end.aim, u); now.fov += (end.fov - now.fov) * u }
      if (this.t >= shot.secs) {
        this.t = 0
        if (++this.i >= this.shots.length) { this.shots = undefined; this.land = this.options.land ?? 1.2; this.t = 0; this.last.eye.copy(now.eye); this.last.aim.copy(now.aim); this.last.fov = now.fov; this.options.after?.() }
        else { if (this.shots[this.i].wipe) this.curtain(); this.shots[this.i].begin?.() }
      }
      return now
    }
    now.eye.copy(eye); now.aim.copy(aim); now.fov = fov
    if (this.land > 0) {
      const all = this.options.land ?? 1.2, u = soft(1 - this.land / all)
      this.land -= dt
      now.eye.lerpVectors(this.last.eye, eye, u); now.aim.lerpVectors(this.last.aim, aim, u); now.fov = this.last.fov + (fov - this.last.fov) * u
    }
    return now
  }
  private readonly last = view()
  words(lines: Words) { void lines }
  say(id: string) { this.ctx.say?.(id) }
  before() {}
  wipes() {}
  win(win: Win) { this.ctx.end(win.summary, win.score) }
  readonly guide = { step() {}, did() {}, clear() {} }
}
/** Pedals nobody has a foot on. */
export const still = (input: Drive): Drive => ({ ...input, throttle: 0, brake: 0, steer: 0, boost: false, item: false, handbrake: false, reset: false })
