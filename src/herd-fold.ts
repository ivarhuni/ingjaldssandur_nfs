import type { Flock, Sheep, Wall } from './herd-mind'
import { heapOf } from './herd-mind'

// The round fold of the valley, a wheel of fences: the middle where all come in
// together, and the wedges round it, one for each farm. Out of the middle leads a
// narrow race with a swinging gate at its end. Whoever stands at the gate sorts them.
// Here are its measures and its rules; herd-fold-view.ts builds and draws it.

const turn = 2 * Math.PI
const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x
/** Metres from the middle: the inner ring, the outer ring, the race and its end. North is where it goes out. */
export const foldPlan = { inner: 8.6, outer: 18.6, mouth: 2.6, race: 5.4, wide: .62, leaf: 2.1, bay: 23.4 } as const
/** The heaps: white to the east, dark to the west, brown and spotted straight on. Angles from north towards east, in radians. */
export const heaps = [
  { from: .42, to: 2.5, way: 1 }, { from: -1.9, to: -.42, way: -1 }, { from: -.33, to: .33, way: 0 },
] as const
/** Where the wedge walls stand. The brown ones have a bay of their own, out through the ring to the north. */
export const wedges = [2.5, -1.9] as const
/** How the two leaves of the gate stand, from north towards east: the eastern one and the western one. */
export const leaves = (swing: number) => [swing < 0 ? .95 * swing : 1.75 * swing, swing > 0 ? .95 * swing : 1.75 * swing] as const
/** A place in the fold, from the angle and the distance to its middle. */
export const inFold = (c: { x: number; z: number }, a: number, r: number) => ({ x: c.x + Math.sin(a) * r, z: c.z - Math.cos(a) * r })

/** The fences for the flock's mind. entry stands open until they are in. */
export function foldWalls(c: { x: number; z: number }) {
  const walls: Wall[] = [], n = 28
  for (let i = 0; i < n; i++) {
    const a = turn * i / n, b = turn * (i + 1) / n, mid = (a + b) / 2
    if (Math.abs(mid - Math.PI) < foldPlan.mouth / foldPlan.outer) continue
    const p = inFold(c, a, foldPlan.outer), q = inFold(c, b, foldPlan.outer)
    walls.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z })
  }
  // Two arms that take them in from the pasture.
  for (const s of [-1, 1]) {
    const p = inFold(c, Math.PI + s * foldPlan.mouth / foldPlan.outer, foldPlan.outer), q = { x: p.x - s * 7.5, z: p.z + 13 }
    walls.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z })
  }
  return walls
}

/** Every place in every heap, in the order in which they fill. */
export const heapPlaces = (c: { x: number; z: number }) => heaps.map(({ from, to }, heap) => {
  const list: { x: number; z: number; k: number }[] = [], bay = heap === 2, wide = to - from
  for (let r = (bay ? foldPlan.bay : foldPlan.outer) - 1.4, row = 0; r > (bay ? 17.4 : foldPlan.inner + 1.2); r -= 1.6, row++) {
    const many = Math.max(1, Math.floor((wide * r - 1.6) / 1.75))
    for (let i = 0; i < many; i++) {
      const a = from + (.8 + (i + .5 + .24 * Math.sin(i * 7.1 + row * 3.7)) / many * (wide * r - 1.6)) / r, q = r + .22 * Math.sin(i * 5.3 + row * 2.1)
      // Where the way in from the gate lies, it fills last.
      list.push({ ...inFold(c, a, q), k: bay ? Math.abs(a) * 3 - (q - 17) * .5 : Math.max(0, 1.12 - Math.abs(a)) * 6 + Math.abs(Math.abs(a) - 1.62) * 1.2 + Math.max(0, r - 15.5) * .12 })
    }
  }
  return list.sort((a, b) => a.k - b.k)
})

export interface Sorted { id: number; heap: 0 | 1 | 2; right: boolean; streak: number }
/** The game at the gate. */
export class Sorter {
  /** -1 the gate lets them to the west, 0 straight on, 1 to the east; and where it really is on its way there. */
  gate: -1 | 0 | 1 = 0
  swing = 0
  /** 1 when he has gone through, and the leaves spin. */
  burst = 0
  /** Seconds between one and the next: shorter and shorter. */
  every = 1.7
  streak = 0
  best = 0
  right = 0
  wrong = 0
  /** Everybody the gate has let through. */
  done = 0
  /** Counts up whenever the gate moves of its own accord. */
  helped = 0
  readonly tally = [0, 0, 0]
  readonly news: Sorted[] = []
  /** The ones on their way through the race, the first one in front. */
  readonly race: { id: number; s: number }[] = []
  private readonly queue: number[]
  private wait = 1.2
  private readonly heapAt = [0, 0, 0]
  /** Three heaps from here on. */
  readonly third: number
  constructor(readonly flock: Flock, readonly c: { x: number; z: number }, ids: readonly number[] = flock.sheep.map(s => s.id)) {
    this.cells = heapPlaces(c)
    // First only white and dark. The coloured ones wait until the hand knows the gate.
    const kind = (id: number) => heapOf(flock.sheep[id].coat), two = ids.filter(id => kind(id) < 2), rest = ids.filter(id => kind(id) === 2)
    const first = two.slice(0, Math.min(two.length, Math.round(ids.length * .34))), later = [...two.slice(first.length), ...rest]
    // A shuffle that is the same every time.
    let a = 77
    for (let i = later.length - 1; i > 0; i--) { a = a * 16807 % 2147483647; const j = a % (i + 1); [later[i], later[j]] = [later[j], later[i]] }
    // Not one colour for too long at the beginning.
    first.sort((p, q) => (kind(p) ? 1 : 0) * 2.3 + first.indexOf(p) % 3 - (kind(q) ? 1 : 0) * 2.3 - first.indexOf(q) % 3)
    // He with the temper comes last of all, and nobody holds the gate for him.
    const wild = (id: number) => flock.sheep[id].kind === 'ram' ? 1 : 0
    this.queue = [...first.filter(id => !wild(id)), ...later.filter(id => !wild(id)), ...ids.filter(wild)]
    this.third = first.filter(id => !wild(id)).length
  }
  get left() { return this.queue.length + this.race.length }
  /** The one that comes to the gate next, or nothing. */
  get next(): Sheep | undefined { const r = this.race[0]; return r && this.flock.sheep[r.id] }
  get wants(): -1 | 0 | 1 { const s = this.next; return s ? heaps[heapOf(s.coat)].way : this.gate }
  /** Seconds until the next one is at the gate. */
  get due() { const r = this.race[0]; return r ? Math.max(0, (this.long - r.s) / this.speed) : 9 }
  readonly long = foldPlan.race
  get speed() { return clamp(5.4 / Math.max(.6, this.every) + 1.2, 3.4, 8.5) }

  /** The next free place in a heap. */
  private place(heap: 0 | 1 | 2) { const { cells, heapAt } = this, list = cells[heap]; return list[Math.min(list.length - 1, heapAt[heap]++)] }
  /** The places of each heap, those before the eyes of whoever stands at the gate first. */
  private readonly cells: readonly (readonly { x: number; z: number }[])[]
  /** help 0 to 1: how much of the work the gate does by itself. */
  update(dt: number, help: number) {
    const { flock, c, race, queue } = this, mouthZ = c.z - foldPlan.inner, inside = c.z - foldPlan.inner + 1.2
    if (help > 0 && race.length && this.due < .42 && this.gate !== this.wants && help > (this.done * .618) % 1) { this.gate = this.wants; this.helped++ }
    this.swing += (this.gate - this.swing) * (1 - Math.exp(-16 * dt))
    this.burst = Math.max(0, this.burst - dt * .45)
    // The next ones crowd at the mouth, two by two.
    const far = (s: Sheep) => Math.hypot(s.x - c.x, s.z - inside)
    for (let k = 0; k < Math.min(9, queue.length); k++) {
      const s = flock.sheep[queue[k]], x = c.x + (k ? k % 2 ? .5 : -.5 : 0), z = inside + Math.ceil(k / 2) * 1.2
      s.haste = 1.8
      if (Math.hypot(s.keptX - x, s.keptZ - z) > .3) { s.keptX = x; s.keptZ = z; s.act = 'kept' }
    }
    this.wait -= dt
    if (this.wait <= 0 && queue.length) {
      // Whoever has pushed to the front goes first, but nobody of a colour the hand does not know yet.
      const gone = this.done + race.length, open = gone < this.third ? this.third - gone : queue.length
      let k = 0
      for (let i = 1; i < Math.min(5, queue.length, open); i++) if (far(flock.sheep[queue[i]]) < far(flock.sheep[queue[k]])) k = i
      const s = flock.sheep[queue[k]]
      if (far(s) < 2.6 || this.wait < -1) {
        queue.splice(k, 1)
        s.haste = 1
        race.push({ id: s.id, s: -1.2 })
        const n = gone + 1
        this.every = Math.max(.42, 1.65 - .025 * n + (n > this.third && n < this.third + 7 ? .5 : 0))
        this.wait = this.every
      }
    }
    for (let i = 0; i < race.length; i++) {
      const r = race[i], s = flock.sheep[r.id], v = this.speed * (s.kind === 'ram' ? 1.5 : r.s < 0 ? .8 : 1)
      r.s += v * dt
      s.act = 'charge'
      s.x += (c.x - s.x) * Math.min(1, 9 * dt)
      s.z = mouthZ - r.s
      s.yaw = Math.PI
      s.vx = 0; s.vz = -v; s.pace = v
      if (r.s < this.long) continue
      race.splice(i--, 1)
      this.through(s)
    }
    for (let i = this.hopping.length - 1; i >= 0; i--) {
      const h = this.hopping[i]
      if ((h.t -= dt) > 0) continue
      this.hopping.splice(i, 1)
      const s = flock.sheep[h.id], to = this.place(h.heap)
      s.vy = 6.6; s.air = 1e-3
      flock.keep(h.id, h.heap, to.x, to.z)
      flock.news.push({ what: 'leap', id: h.id, force: 1 })
    }
  }
  /** Those that went wrong, and are about to notice. */
  private readonly hopping: { id: number; heap: 0 | 1 | 2; t: number }[] = []
  private through(s: Sheep) {
    const heap = heapOf(s.coat), way = Math.abs(this.swing) < .5 ? 0 : Math.sign(this.swing), wild = s.kind === 'ram', right = wild || way === heaps[heap].way
    if (wild) this.burst = 1
    this.done++
    this.tally[heap]++
    const a = (wild ? heaps[heap].way : way) * .62, door = inFold(this.c, a, foldPlan.inner + 6.6)
    if (right) {
      this.right++
      this.streak++
      this.best = Math.max(this.best, this.streak)
      const to = this.place(heap)
      this.flock.keep(s.id, heap, to.x, to.z, door.x, door.z)
    } else {
      this.wrong++
      this.streak = 0
      const there = heaps.findIndex(h => h.way === way), h = heaps[there], w = inFold(this.c, (h.from + h.to) / 2 * .6 + a * .4, (there === 2 ? foldPlan.bay : foldPlan.outer) - 4.5)
      // It stands there, looks about, and jumps the fence to its own.
      this.flock.keep(s.id, there, w.x, w.z, door.x, door.z)
      this.hopping.push({ id: s.id, heap, t: 1.9 })
    }
    s.pace = Math.min(s.pace, 4)
    s.haste = 1.5
    this.news.push({ id: s.id, heap, right, streak: this.streak })
  }
  get settled() { return !this.left && !this.hopping.length }
}
/** The places in the middle, the farthest from the entrance first. */
export function middleSlots(c: { x: number; z: number }, count: number) {
  return Array.from({ length: count }, (_, k) => {
    const r = (foldPlan.inner - 1.1) * Math.sqrt((k + .5) / count), a = k * 2.39996
    return { x: c.x + r * Math.cos(a), z: c.z + r * Math.sin(a) }
  }).sort((a, b) => a.z - b.z)
}
