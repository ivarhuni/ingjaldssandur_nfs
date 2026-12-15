import type { Race } from './race'
import type { Car, Racer, Track } from './types'

// Flat rows keep the pose history bounded for both laps and short runs.
const time = 0, distance = 1, progress = 2, lateral = 3, speed = 4
const yaw = 5, steer = 6, flags = 7, stride = 8
const braking = 1, boosting = 2, jump = 4, impact = 8
export class GhostFrames {
  private readonly data: Float64Array
  private end = -stride
  private interval = 1 / 60
  private car?: Car
  private finish: number | null = null

  constructor(rows: number) {
    this.data = new Float64Array(rows * stride)
  }

  get duration() { return this.finish }

  clear() {
    this.end = -stride
    this.interval = 1 / 60
    this.car = undefined
    this.finish = null
  }

  // The player can spend arbitrarily long on one lap. Thin older and newer
  // samples equally and protect the boundaries of stops and recoveries.
  private thin() {
    const rows = this.data
    let out = stride
    for (let i = stride; i < this.end; i += stride) {
      const before = i - stride, after = i + stride
      const edge = ((rows[i + flags] | rows[after + flags]) & (jump | impact)) ||
        (rows[before + distance] === rows[i + distance]) !== (rows[i + distance] === rows[after + distance])
      if (i % (2 * stride) && !edge) continue
      rows.copyWithin(out, i, i + stride)
      out += stride
    }
    rows.copyWithin(out, this.end, this.end + stride)
    this.end = out
    // Guarantee space even under a continuous stream of reset commands.
    if (this.end >= rows.length * .75) {
      out = stride
      for (let i = 2 * stride; i < this.end; i += 2 * stride) {
        rows.copyWithin(out, i, i + stride)
        out += stride
      }
      rows.copyWithin(out, this.end, this.end + stride)
      this.end = out
    }
    this.interval *= 2
  }

  recordFrame(p: Racer, t: number, d: number, done: boolean) {
    if (this.finish !== null) return
    const rows = this.data
    const b = this.end, a = b - stride
    if (b >= 0 && t <= rows[b + time]) return

    let bits = (p.brake ? braking : 0) | (p.boost ? boosting : 0)
    if (b >= 0 && t - rows[b + time] < .02) {
      if (Math.abs(p.lateral - rows[b + lateral]) > .4) bits |= jump
      if (Math.abs(p.speed - rows[b + speed]) > .4) bits |= impact
    }
    // The latest pose is provisional until one sample period elapses. Keep
    // both sides of light changes, recoveries and changes of travel direction.
    const replace = a >= 0 && rows[b + flags] === bits && rows[a + flags] === bits &&
      Math.sign(rows[b + distance] - rows[a + distance]) === Math.sign(d - rows[b + distance]) &&
      (rows[b + time] - rows[a + time] < this.interval - 1e-9 ||
        (d === rows[a + distance] && p.steer === rows[a + steer] && p.yaw === rows[a + yaw]))
    if (!replace) {
      if (b + stride === rows.length) this.thin()
      this.end += stride
    }

    this.car = p.car
    if (done) this.finish = t
    const i = this.end
    rows[i + time] = t
    rows[i + distance] = d
    // Contact can push the player back. The maximum remains searchable
    // while the raw distance still reproduces the actual movement.
    rows[i + progress] = i ? Math.max(rows[i - stride + progress], d) : d
    rows[i + lateral] = p.lateral
    rows[i + speed] = p.speed
    rows[i + yaw] = p.yaw
    rows[i + steer] = p.steer
    rows[i + flags] = bits
  }

  private lowerBound(column: number, value: number) {
    let lo = 0, hi = this.end / stride
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (this.data[mid * stride + column] < value) lo = mid + 1
      else hi = mid
    }
    return lo * stride
  }

  // Race time in seconds. The ghost disappears after its own finish.
  sample(seconds: number): Racer | undefined {
    const rows = this.data
    if (!this.car || !Number.isFinite(seconds) || seconds < rows[time] || seconds > rows[this.end + time]) return
    const b = this.lowerBound(time, seconds)
    const a = b === 0 || rows[b + time] === seconds ? b : b - stride
    const ratio = a === b ? 0 : (seconds - rows[a + time]) / (rows[b + time] - rows[a + time])
    const factor = rows[b + flags] & jump ? 0 : ratio
    const blend = (field: number) => rows[a + field] + (rows[b + field] - rows[a + field]) * factor
    return {
      car: this.car,
      distance: rows[a + distance] + (rows[b + distance] - rows[a + distance]) * ratio,
      lateral: blend(lateral), speed: blend(speed), steer: blend(steer), yaw: blend(yaw),
      brake: !!(rows[a + flags] & braking), boost: !!(rows[a + flags] & boosting),
      finished: seconds === this.finish ? this.finish : null,
    }
  }

  // Compare first arrivals at the same distance, including the run-in from
  // the starting grid. Positive means player two is behind, negative ahead.
  delta(metres: number, seconds: number): number | undefined {
    const rows = this.data
    if (!this.car || !Number.isFinite(metres) || !Number.isFinite(seconds) ||
        metres < rows[distance] || metres > rows[this.end + progress]) return
    const b = this.lowerBound(progress, metres)
    if (b === 0) return seconds - rows[time]
    const a = b - stride
    const ratio = (metres - rows[a + distance]) / (rows[b + distance] - rows[a + distance])
    return seconds - (rows[a + time] + (rows[b + time] - rows[a + time]) * ratio)
  }
}

// Budget 60 Hz samples for a 12 m/s average lap. A long course gets a
// larger recording once, not a growing buffer or coarser steering samples.
export class LapGhost extends GhostFrames {
  constructor(private readonly track: Track) {
    // Bounded at 4 MiB for the 13 km pass, including recovery samples.
    const rows = Math.min(65536, Math.max(8192, Math.ceil(track.length * 5)))
    super(rows)
  }

  // A pass-and-play lap shares its route with the three-lap race. A
  // different layout at the same farm can have the same location ID.
  matches(track: Track) {
    return track.id === this.track.id && track.at === this.track.at && track.length === this.track.length
  }

  // Call after each fixed step, including the countdown (the clock is zero).
  record(race: Race) {
    if (this.duration !== null || !this.matches(race.track)) return
    const p = race.player
    const done = p.distance >= this.track.length || p.finished !== null
    const t = done ? p.finished ?? race.lapTimes[0] ?? race.time : race.time
    this.recordFrame(p, t, done ? this.track.length : p.distance, done)
  }
}
