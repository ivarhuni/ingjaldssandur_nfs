import type * as T from 'three'
import { ShaderMaterial, type Material } from 'three'
import { aheadNow } from './ahead'
import { linkAhead } from './link-ahead'
import { materialsOf } from './pristine'
import { dispose } from './scene-assets'
import { advance, type Steps } from './steps'
import type { Car, Tune, VehicleModel } from './types'

// Nothing in the workshop is drawn before its programs have linked. The driver
// links beside the game, but whoever draws too early waits for it, and for all
// that stands before it in the queue: up to four seconds on the first tractor.
// So the next car waits outside until it is ready, and while nobody presses
// anything the others are built once, linked and put away again.

type Program = { usedTimes: number, isReady(): boolean }
type Properties = { get(material: Material): { programs?: Map<string, Program> } }

const programsOf = (renderer: T.WebGLRenderer, root: T.Object3D) =>
  [...materialsOf(root)].flatMap(material => [...(renderer.properties as Properties).get(material).programs?.values() ?? []])

/** Starts linking everything under root as scene lights it. Ask the answer whether it is done. */
export function link(renderer: T.WebGLRenderer, root: T.Object3D, view: T.Camera, scene: T.Object3D, patience = 3000) {
  linkAhead(renderer, root, view, scene)
  renderer.getContext().flush()
  const until = performance.now() + patience
  let left = [...new Set(programsOf(renderer, root))]
  return () => {
    // A driver that never answers must not lock the door.
    if (performance.now() > until) left = []
    left = left.filter(program => !program.isReady())
    return !left.length
  }
}

/** The vehicles round one in a ring, the nearest first. */
export function ring<A>(all: readonly A[], at: number): A[] {
  const out: A[] = []
  for (let d = 1; d <= all.length >> 1; d++) for (const i of new Set([(at + d) % all.length, (at - d + all.length) % all.length])) out.push(all[i])
  return out
}

/** Two builds with the same key look the same. The nitrous is not in it: nobody sees the bottles. */
export const buildKey = ({ id }: Pick<Car, 'id'>, t: Tune) => [id, t.kit, t.paint, t.accent, t.wing, t.neon, !!t.bolt, t.spoiler, t.rim, t.finish, t.tyres, t.cab].join('/')
/** Vehicles built alike share nearly all their programs. */
export const buildOf = ({ id }: Pick<Car, 'id'>) => ['massey', 'motorbike', 'lundi', 'toggi', 'rover'].find(own => id.startsWith(own)) ?? 'road'

/** Who shares nearly all programs with the rest comes last: one of every build first, then the neighbours. */
export function order<A>(near: readonly A[], build: (one: A) => string, here: string): A[] {
  const seen = new Set([here]), first = near.filter(one => !seen.has(build(one)) && !!seen.add(build(one)))
  return [...first, ...near.filter(one => !first.includes(one))]
}

/** Links the vehicles that are not on the table yet, a slice of idle time at a time. */
export class GarageAhead {
  private steps?: Steps<VehicleModel>
  private waiting?: { root: T.Object3D, ready: () => boolean }
  private readonly held = new Set<Program>()
  // A shader of its own is looked up by a number that dies with its last material.
  private readonly shaders = new Set<Material>()

  constructor(private readonly renderer: T.WebGLRenderer, private readonly queue: Car[],
    private readonly build: (car: Car) => Steps<VehicleModel>, private readonly start: (root: T.Object3D) => () => boolean) {}

  /** True once every vehicle has been through. One that cannot be made is left to whoever chooses it. */
  step(budgetMs: number) {
    let done = false
    if (aheadNow('garage', () => { done = this.slice(budgetMs) }, 'a vehicle of the workshop')) return done
    if (this.waiting) dispose(this.waiting.root)
    this.waiting = this.steps = undefined
    return false
  }
  private slice(budgetMs: number) {
    if (this.waiting) {
      if (!this.waiting.ready()) return false
      this.keep(this.waiting.root)
      this.waiting = undefined
      return false
    }
    if (!this.steps) {
      const car = this.queue.shift()
      if (!car) return true
      this.steps = this.build(car)
    }
    const { done, value } = advance(this.steps, budgetMs)
    if (!done) return false
    this.steps = undefined
    this.waiting = { root: value.root, ready: this.start(value.root) }
    return false
  }
  private keep(root: T.Object3D) {
    for (const program of programsOf(this.renderer, root)) if (!this.held.has(program)) {
      this.held.add(program)
      program.usedTimes++
    }
    for (const material of materialsOf(root)) if (material instanceof ShaderMaterial) this.shaders.add(material)
    dispose(root, undefined, this.shaders)
  }
  close() {
    if (this.waiting) this.keep(this.waiting.root)
    this.waiting = this.steps = undefined
    this.queue.length = 0
    for (const material of this.shaders) material.dispose()
    this.shaders.clear()
    // As three lets go of a program when its last material goes.
    const programs = (this.renderer.info.programs ?? []) as unknown as (Program & { destroy(): void })[]
    for (const program of this.held) {
      if (--program.usedTimes) continue
      const i = programs.indexOf(program as Program & { destroy(): void })
      if (i < 0) continue
      const [gone] = programs.splice(i, 1)
      gone.destroy()
    }
    this.held.clear()
  }
}
