import { aurora } from './aurora'

// The sky takes part in a race: it stirs while the lamps count down, breaks out
// at the start and at the finish, and stands higher as long as nitro burns.

type Seen = { counting: boolean, finished: boolean, lap: number, /** seconds */ air: number }
const seen = new WeakMap<object, Seen>()
/** One seat of a race, as race.ts keeps it. */
export type AuroraSeat = { readonly countdown: number, readonly lap: number, readonly position: number, readonly player: { readonly boost: boolean, readonly finished: number | null } }

/** Seconds in the air that are worth looking up for. */
const longFlight = 50 / 60

/** Once a frame, for everybody who sits at this screen. lifts: how high each car flies now. dt: seconds since the last frame. */
export function auroraRace(seats: readonly (AuroraSeat | undefined)[], lifts: readonly number[] = [], dt = 0) {
  if (!aurora.awake) return
  let much = 0
  for (let i = 0; i < seats.length; i++) {
    const race = seats[i]
    if (!race) continue
    const { player } = race, counting = race.countdown > 0, finished = player.finished !== null
    let now = seen.get(player)
    if (!now) seen.set(player, now = { counting, finished, lap: race.lap, air: 0 })
    if (now.counting && !counting) aurora.surge(.8)
    if (!now.finished && finished) aurora.surge(race.position > 3 ? .9 : 1.5)
    else if (race.lap > now.lap) aurora.surge(.55)
    now.counting = counting
    now.finished = finished
    now.lap = race.lap
    const flown = now.air
    now.air = (lifts[i] ?? 0) > .3 ? flown + dt : 0
    if (flown < longFlight && now.air >= longFlight) aurora.surge(.4)
    much = Math.max(much, counting ? .25 : player.boost ? 1 : 0)
  }
  aurora.lift(much)
}
