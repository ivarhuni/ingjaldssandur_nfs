import type * as T from 'three'

// What grows is drawn a model at a time, and each model has one long list of
// seats: the squares of the valley that the lens sees, the nearest first. From
// one picture to the next most of that list is the same. Only what follows the
// first square that differs is written again and sent to the graphics card.

/** Numbers to a plant: where it stands, a number of its own with the bits of the cars near it on top, its size. */
export const each = 4
export type Plants = readonly { readonly kind: number, readonly seats: Float32Array }[]

/** The plants of one model in one picture. */
export class Seats {
  /** Plants in it so far. */
  count = 0
  private readonly squares: Float32Array[] = []
  private readonly guests: number[] = []
  private read = 0
  private same = true
  private first = 0

  constructor(private readonly list: T.InstancedBufferAttribute) {}

  begin() {
    this.count = this.read = 0
    this.same = true
  }

  /** The plants of one more square, and the cars that may touch them. */
  add(seats: Float32Array, guests: number) {
    const { squares, list } = this, k = this.read++, first = this.count * each, n = Math.min(list.count - this.count, seats.length / each)
    this.count += n
    if (this.same) {
      if (squares[k] === seats && this.guests[k] === guests) return
      this.same = false
      this.first = first
    }
    squares[k] = seats
    this.guests[k] = guests
    const all = list.array as Float32Array
    all.set(n * each === seats.length ? seats : seats.subarray(0, n * each), first)
    if (guests) for (let i = 0; i < n; i++) all[first + i * each + 2] += guests
  }

  /** No more squares. What is new goes to the card with the next picture that shows it. */
  end() {
    if (this.same) return
    const { list } = this, end = this.count * each
    // What stood behind the last square lies somewhere else now, or nowhere.
    this.squares.length = this.guests.length = this.read
    if (end === this.first) return
    send(list, this.first, end)
  }
}

/** These numbers of a list have changed. They go to the card with the next picture, with what the last ones left to send: three empties the ranges when it does. */
export function send(list: T.BufferAttribute, from: number, to: number) {
  for (const { start, count } of list.updateRanges) {
    from = Math.min(from, start)
    to = Math.max(to, start + count)
  }
  list.clearUpdateRanges()
  list.addUpdateRange(from, to - from)
  list.needsUpdate = true
}

/** One square of the valley. */
export type Bed = {
  readonly i: number, readonly j: number, readonly x: number, readonly z: number
  /** How high it lies. Not known before a lens comes near it. */ y?: number
  /** No farther than this can anything in it be seen. */ far: number
  /** What stands in it. Nothing is drawn of a square until it is sown. */ plants?: Plants
}

/** The squares of the valley that lenses have come near. */
export class Beds {
  private readonly all = new Map<number, Bed>()
  // Two lenses at most, and one that drives along the edge of a square.
  private readonly rounds = [{ i: NaN, j: NaN, beds: [] as Bed[] }, { i: NaN, j: NaN, beds: [] as Bed[] }]
  private last = 0

  /** squares: those round a lens, the nearest first. many: how many are kept. far: how far a square may be seen before anybody looked. */
  constructor(private readonly tile: number, private readonly squares: readonly { readonly i: number, readonly j: number }[], private readonly many: number, private readonly far: (i: number, j: number) => number) {}

  // Small enough for a whole number, and no two places of one valley share it.
  private key(i: number, j: number) { return (i & 32767) * 32768 + (j & 32767) }

  at(x: number, z: number) { return this.all.get(this.key(Math.floor(x / this.tile), Math.floor(z / this.tile))) }

  /** Those round a lens in which something stands, or may stand. The nearest first. */
  round(x: number, z: number): readonly Bed[] {
    const { all, tile, rounds } = this, i0 = Math.floor(x / tile), j0 = Math.floor(z / tile)
    const known = rounds.findIndex(r => r.i === i0 && r.j === j0)
    if (known >= 0) return rounds[this.last = known].beds
    if (all.size > this.many) this.drop(i0, j0)
    const round = rounds[this.last = 1 - this.last]
    round.i = i0
    round.j = j0
    round.beds.length = 0
    for (const { i: di, j: dj } of this.squares) {
      const i = i0 + di, j = j0 + dj, key = this.key(i, j)
      let bed = all.get(key)
      if (!bed) all.set(key, bed = { i, j, x: i * tile, z: j * tile, far: this.far(i, j) })
      if (bed.plants?.length !== 0) round.beds.push(bed)
    }
    return round.beds
  }

  /** Forget those that no lens is near. */
  private drop(i: number, j: number) {
    const [a, b] = this.rounds, n = Math.max(...this.squares.map(s => Math.abs(s.i))) + 2
    const near = (bed: Bed, i: number, j: number) => Math.abs(bed.i - i) <= n && Math.abs(bed.j - j) <= n
    for (const [key, bed] of this.all) if (!near(bed, i, j) && !near(bed, a.i, a.j) && !near(bed, b.i, b.j)) this.all.delete(key)
  }

  get size() { return this.all.size }

  clear() {
    this.all.clear()
    for (const round of this.rounds) { round.i = NaN; round.beds.length = 0 }
  }
}
