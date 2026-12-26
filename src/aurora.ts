import type { AuroraMood } from './aurora-mood'

// The aurora, for the rest of the game. Whoever has something to celebrate
// calls it here. By day, in rain and at sunset nothing happens.

let now: AuroraMood | undefined, left = 0, kept: number | undefined
export const aurora = {
  /** Whether it is a night with curtains. */
  get awake() { return !!now },
  /** The whole sky bursts and slowly calms down. 1 is a win, .5 a great jump. */
  surge(power = 1) { now?.surge(power) },
  /** Stands higher and runs faster as long as it is asked for: nitro, a chase. 0 to 1, once a frame. */
  lift(much: number) { now?.lift(much) },
  /** A stroke of the drum in the song, 0 to 1. */
  beat(much = 1) { now?.beat(much) },
  /** The night waits at this brightness (aurora-mood.ts), also one whose sky has not been drawn yet. Nothing: it goes on by itself. */
  hold(level?: number) { kept = level; now?.hold(level) },
  /** Seconds to the next beat of the song that plays, once a frame (audio.ts). The curtains breathe with it a little. */
  song(next: number | undefined) {
    if (now && next !== undefined && next > left + .05) now.beat(.7)
    left = next ?? 0
  },
  /** For the sky itself (sky-show.ts, sky.ts): which one people are under. */
  under(mood?: AuroraMood) { if (now !== mood) { now = mood; if (kept !== undefined) mood?.hold(kept) } },
  left(mood: AuroraMood) { if (now === mood) now = undefined },
}
