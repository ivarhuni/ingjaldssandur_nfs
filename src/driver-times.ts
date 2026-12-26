import { BestBook, type Store } from './best-book'
import { drivers, type DriverId } from './driver-roster'
import { validHandicap, type Handicap } from './handicap'
import { courseVersion, onCourse, type CourseVersion } from './profile'
import type { Track } from './types'

// The best time of every driver on every circuit, with and without corner
// assist. The records of the profile are the family's own, without a name, and
// stay as they are. These begin the day this build is first raced: no older
// time is given to anybody.
export const timesKey = 'sandur.times.v1'
export interface DriverTime {
  readonly time: number
  readonly car: string
  /** Driven with Meðbyr: it counts here, and says so. */
  readonly wind?: Handicap
}
/** A seat that has raced: Race itself, or the second view of a split race. */
interface Seat {
  readonly track: Pick<Track, 'id' | 'at' | 'length' | 'laps'>
  readonly driverId?: DriverId
  readonly assisted: boolean
  readonly handicap: Handicap
  readonly player: { readonly finished: number | null, readonly car: { readonly id: string } }
}

// layout/board/circuit/driver. A time is comparable only on the layout where
// it was driven, so the rows of every other layout lie still beside today's.
const named = /^\d{1,3}\/(alone|assist)\/[a-z0-9-]{1,40}\/[a-z]{1,20}$/
const rowId = (version: number, assisted: boolean, track: string, driver: string) =>
  [version, assisted ? 'assist' : 'alone', track, driver].join('/')

function valid(id: string, row: unknown) {
  const { time, car, wind } = (row ?? {}) as Partial<DriverTime>
  return named.test(id) && Number.isFinite(time) && time! > 0 && typeof car === 'string' && /^[a-z0-9-]{1,40}$/.test(car) &&
    (wind === undefined || validHandicap(wind) && wind > 0)
}

export class DriverTimes {
  private readonly book: BestBook<DriverTime>
  // `current` is the layout this build races; only tests pass another one.
  constructor(store?: () => Store, private readonly current: CourseVersion = courseVersion) {
    this.book = new BestBook<DriverTime>(timesKey, valid, (a, b) => a.time < b.time || a.time === b.time && !a.wind && !!b.wind, store)
  }

  of(track: string, driver: DriverId, assisted: boolean) { return this.book.get(rowId(this.current, assisted, track, driver)) }

  /** Everybody with a time on this circuit, the fastest first. */
  faces(track: string, assisted: boolean) {
    return drivers.flatMap(({ id }) => {
      const best = this.of(track, id, assisted)
      return best ? [{ driver: id, ...best }] : []
    }).sort((a, b) => a.time - b.time)
  }

  /** Every seat that came in, of a quick race or a round of the Cup. Whose best it was.
      A turn of Pass & play is one lap and a time trial is no circuit: neither is comparable, and neither is written. */
  record(...seats: readonly (Seat | undefined)[]): DriverId[] {
    const rows = seats.flatMap(seat => {
      if (!seat?.driverId || seat.player.finished === null || !onCourse(seat.track)) return []
      const { driverId, handicap, assisted, track, player } = seat
      return [{ driverId, id: rowId(this.current, assisted, track.id, driverId),
        row: { time: player.finished!, car: player.car.id, ...handicap ? { wind: handicap } : {} } as DriverTime }]
    })
    const fresh = this.book.put(rows.map(({ id, row }) => [id, row]))
    return rows.filter(({ id }) => fresh.includes(id)).map(({ driverId }) => driverId)
  }
}
