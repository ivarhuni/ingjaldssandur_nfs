// Small shared parts for sounds that are computed once and played from a
// buffer: a seeded random stream, one filter, and a way to spread the work over
// frames. Pure, so the sound lab and the tests run the same code in Node.

export type Rng = () => number
export type Samples = Float32Array<ArrayBuffer>

export function rng(seed: number): Rng {
  let s = seed | 0
  return () => {
    s = s + 0x6D2B79F5 | 0
    let t = Math.imul(s ^ s >>> 15, 1 | s)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

// A state variable filter. Its three outputs share one pass, and the cutoff can
// move on every sample without a click.
export class Band {
  low = 0
  band = 0
  high = 0
  private a = 0
  private b = 0
  private g = 0
  private k = 1
  private h = 0
  constructor(private readonly rate: number, hz = 1000, q = Math.SQRT1_2) { this.tune(hz, q) }

  tune(hz: number, q?: number) {
    this.g = Math.tan(Math.PI * Math.min(hz, this.rate * .47) / this.rate)
    if (q) this.k = 1 / q
    this.h = 1 / (1 + this.g * (this.g + this.k))
  }

  // band is 1 at the centre, whatever q is.
  step(x: number) {
    const {g, k, h} = this
    const high = this.high = (x - (g + k) * this.a - this.b) * h
    const mid = g * high + this.a
    this.a = g * high + mid
    this.low = g * mid + this.b
    this.b = g * mid + this.low
    this.band = mid * k
    return this.low
  }
}

// Work that stops to breathe at every yield.
export type Work<T> = Generator<void, T>

export function finish<T>(work: Work<T>): T {
  for (;;) {
    const step = work.next()
    if (step.done) return step.value
  }
}

// At most a few milliseconds a turn, so a loop can be baked while a menu is
// open or a race is loading without a dropped frame. The sound lab sets this to
// Infinity: its clock stands still while the game works.
export const baking = {budgetMs: 3}
export async function inSlices<T>(work: Work<T>): Promise<T> {
  for (;;) {
    const until = performance.now() + baking.budgetMs
    do {
      const step = work.next()
      if (step.done) return step.value
    } while (performance.now() < until)
    await new Promise<void>(done => setTimeout(done, 0))
  }
}

// Bakes one at a time. Several at once would share each frame between them and
// hold it for the sum of their slices.
let queue: Promise<unknown> = Promise.resolve()
export function bakeNext<T>(make: () => Work<T>): Promise<T> {
  const job = queue.then(() => inSlices(make()))
  queue = job.catch(() => {})
  return job
}
export const allBaked = () => queue

// Adds a short sound at a sample position. What passes the end of a loop comes
// in at its start, so nothing is cut at the seam.
export function addAround(loop: Float32Array, at: number, sound: ArrayLike<number>, gain: number) {
  let j = Math.floor(at) % loop.length
  if (j < 0) j += loop.length
  for (let i = 0; i < sound.length; i++) {
    loop[j] += sound[i] * gain
    if (++j === loop.length) j = 0
  }
}
