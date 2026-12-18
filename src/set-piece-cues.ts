import { MathUtils } from 'three'
import { pieceKinds, type KindId, type PieceSpec } from './set-piece'
import { coursePieces } from './set-piece-director'
import type { Track } from './types'

// Every kind names moments at fractions of a piece's span: a launch, a
// landing, a ring's keys. This module places them on the lap and reports
// the ones a driver crosses, so sound and other readers know when a piece
// happens. The sound lane owns what each cue sounds like.

export interface PieceCue {
  readonly piece: PieceSpec
  readonly kind: KindId
  readonly name: string
  // The cue's place among its piece's cues of the same name, from 0.
  readonly ordinal: number
  // Lap metres.
  readonly at: number
}

const tables = new WeakMap<Track['at'], [readonly PieceCue[], readonly PieceCue[]]>()

// The raced course's cues on a lap, piece by piece in card order, each
// piece's in its kind's order. A kind's per-piece hook answers for its
// profile and lap; lap two differs only where a piece has lap-two settings.
export function pieceCues(track: Track, lap = 0): readonly PieceCue[] {
  let known = tables.get(track.at)
  if (!known) tables.set(track.at, known = [table(track, 0), table(track, 1)])
  return known[lap >= 1 ? 1 : 0]
}

function table(track: Track, lap: number): readonly PieceCue[] {
  return coursePieces(track).flatMap(piece => cuesOf(piece, lap))
}

// One piece's cues on a lap, in lap metres.
export function cuesOf(piece: PieceSpec, lap: number): PieceCue[] {
  const end = piece.start + piece.span, count = new Map<string, number>()
  const kind = pieceKinds[piece.kind]
  const cues = kind.cuesFor ? kind.cuesFor(piece, lap >= 1 && piece.lap2 ? 1 : 0) : kind.cues ?? []
  return cues.map(({name, at}) => {
    const ordinal = count.get(name) ?? 0
    count.set(name, ordinal + 1)
    return {piece, kind: piece.kind, name, ordinal, at: piece.start + at * (end - piece.start)}
  })
}

// The discontinuity guard. A seek, rewind, replay cut, stalled frame or a
// step longer than the car could drive reports a gap, and a gap crosses no
// cue: a seek can restore steady sound but cannot replay a missed moment.
export function cueGap(previous: number, distance: number, speed: number, dt: number, t: number, clock: number) {
  const moved = distance - previous
  return dt <= 0 || dt > .15 || t < clock || t - clock > .2 || moved < 0 || moved > speed * dt * 1.5 + 1
}

// The first of `cues` crossed between two race distances on the current
// lap, as race metres; NaN when none is.
export function crossedCue<C extends { readonly at: number }>(cues: readonly C[], previous: number, distance: number,
                                                               length: number, out: { cue?: C, key: number }) {
  const base = Math.floor(distance / length) * length
  out.cue = undefined
  out.key = NaN
  for (const cue of cues) {
    const key = base + cue.at
    if (previous < key && key <= distance) {
      out.cue = cue
      out.key = key
      return out
    }
  }
  return out
}

// Watches one driver: every cue crossed since the last frame, in race
// order, including across the line, and none across a gap.
export class CueWatch {
  private previous = NaN
  private clock = -Infinity

  constructor(private readonly track: Track) {}

  reset() {
    this.previous = NaN
    this.clock = -Infinity
  }

  update(distance: number, speed: number, dt: number, t: number, out: PieceCue[]): PieceCue[] {
    out.length = 0
    const previous = this.previous
    const gap = cueGap(previous, distance, speed, dt, t, this.clock)
    this.previous = distance
    this.clock = t
    if (gap || !(speed > 0) || !(distance > previous)) return out
    const {length} = this.track
    const first = Math.floor(previous / length), last = Math.floor(distance / length)
    for (let lap = first; lap <= last; lap++) for (const cue of pieceCues(this.track, lap)) {
      const key = lap * length + cue.at
      if (previous < key && key <= distance) out.push(cue)
    }
    return out
  }
}

// The weight of a soft landing on the moments a surface piece jolts the
// car without airtime: a ripple's crests, a lap-two kicker, the seesaw's
// tip and a raft's dip. A carried piece's landing comes from its lift
// (landingLift, src/set-piece-director.ts); these stay well under it.
const thumpWeights: Readonly<Partial<Record<KindId, Readonly<Record<string, number>>>>> = {
  ripple: {hump: .25, kick: .35, tip: .3, dip: .2},
}

// One driver's thumps: the heaviest thump cue crossed this frame, 0 for
// none. Across a gap it reports none, as CueWatch does. Below 12 m/s a
// thump softens, and a car crawling over a piece does not bob at all.
export class PieceThumps {
  private watch?: CueWatch
  private track?: Track
  private readonly crossed: PieceCue[] = []

  reset() {
    this.watch?.reset()
  }

  step(track: Track, distance: number, speed: number, dt: number, t: number): number {
    if (this.track !== track) {
      this.track = track
      this.watch = new CueWatch(track)
    }
    let weight = 0
    for (const {kind, name} of this.watch!.update(distance, speed, dt, t, this.crossed))
      weight = Math.max(weight, thumpWeights[kind]?.[name] ?? 0)
    return weight * MathUtils.smoothstep(speed, 2, 12)
  }
}
