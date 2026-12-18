import { featureAnchor } from './course-cards'
import { GhostFrames } from './lap-ghost'
import type { Racer } from './types'

// Metres along this lap, right of the centreline and above the road.
// Slopes are per metre of station, so the nose follows the sweep.
export interface TernPose {
  readonly lap: number
  readonly visible: boolean
  readonly station: number
  readonly lateral: number
  readonly altitude: number
  readonly lateralSlope: number
  readonly altitudeSlope: number
  readonly boost: boolean
  readonly exit: number
  readonly result: 'player' | 'tern' | undefined
  readonly replaying: boolean
  readonly elapsed: number
}

// The player starts at `start`, the tern at `launch`, and both finish
// at `finish`. The bird sweeps in from the field beforehand.
const start = featureAnchor('villingadalur.tern', 'tern.start')
const launch = featureAnchor('villingadalur.tern', 'tern.launch')
const finish = featureAnchor('villingadalur.tern', 'tern.finish')
const span = finish - start, flight = finish - launch
const perch = start - 30, sighted = start - 100, climb = launch + 100, sink = launch + 190
const clamp = (x: number) => Math.max(0, Math.min(1, x))
const ease = (t: number) => t * t * (3 - 2 * t)
const slope = (t: number) => 6 * t * (1 - t)

// A flying start for the tern. The player can try a different line or
// save a bottle for the next lap without affecting the main race.
export class TernRace implements TernPose {
  lap = 0
  visible = false
  station = perch
  lateral = -50
  altitude = 7.5
  lateralSlope = 0
  altitudeSlope = 0
  boost = false
  exit = 0
  result: TernPose['result']
  elapsed = 0

  private furthest = 0
  private running = false
  private interrupted = false
  private departure?: {time: number, station: number, altitude: number}
  // Two bounded histories, each big enough for all 16 seconds at 120 Hz.
  private recording = new GhostFrames(2048)
  private reference = new GhostFrames(2048)

  constructor(private readonly length: number) {}

  get replaying() { return this.reference.duration !== null }

  cancel() {
    if (!this.running || this.result || this.interrupted) return
    this.interrupted = true
    this.boost = false
    // Peel away from the current pose. A bump during an existing climb
    // must neither rewind it nor start a second one.
    this.departure ??= {time:this.elapsed, station:this.station, altitude:this.altitude}
  }

  private newLap(lap: number) {
    // Change pace only at the seam. If the player finished first, the
    // bird still has to finish flying the old route on its own clock.
    if (this.recording.duration !== null && (this.replaying || this.result === 'player')) {
      const old = this.reference
      this.reference = this.recording
      this.recording = old
    }
    this.recording.clear()
    this.lap = lap
    this.result = this.departure = undefined
    this.interrupted = false
    this.running = this.visible = this.boost = false
    this.elapsed = this.exit = this.lateralSlope = this.altitudeSlope = 0
    this.station = perch
    this.lateral = -50
    this.altitude = 7.5
  }

  step(before: number, p: Racer, dt: number) {
    if (!(dt > 0) || !Number.isFinite(dt)) return
    const d = p.distance
    if (!Number.isFinite(before) || !Number.isFinite(d)) return this.cancel()
    const lap = Math.floor(d / this.length)
    if (lap < this.lap) return this.cancel()
    if (lap > this.lap) this.newLap(lap)
    const base = lap * this.length, line = base + start
    // Use absolute metres for exact crossings on fractional-length laps.
    // Pushback or a second approach can never start a second attempt.
    const previous = this.furthest
    this.furthest = Math.max(previous, d)
    if (this.furthest < line) {
      const at = this.furthest - base
      if (at < sighted) return
      this.visible = true
      this.station = launch + 1.2 * (at - start)
      const approach = clamp((at - sighted) / 80)
      this.lateral = -50 + 34 * ease(approach)
      this.lateralSlope = 34 * slope(approach) / (80 * 1.2)
      return
    }

    const jump = d - before > Math.max(2, 150 * dt)
    if (previous < line) {
      this.visible = false
      if (before >= line || jump) return
      this.running = true
      this.recording.recordFrame(p, 0, 0, false)
      this.elapsed = dt * (d - line) / (d - before)
    } else {
      if (!this.running) return
      if (before !== previous || d < before || jump) this.cancel()
      this.elapsed += dt
    }

    // Both crossings are fractional. Keep the full clock for the flight.
    const duration = this.reference.duration ?? 10.9
    if (!this.result && !this.interrupted) {
      const end = base + finish, done = d >= end
      const time = done ? this.elapsed - dt * (d - end) / (d - before) : this.elapsed
      // The tern has won by the recording limit. Keep the last full replay.
      if (time > 16 + 1e-9) this.result = 'tern'
      else {
        this.recording.recordFrame(p, time, done ? span : d - line, done)
        if (done) this.result = time <= duration + .10 + 1e-9 ? 'player' : 'tern'
      }
    }
    this.fly(duration)
  }

  private fly(duration: number) {
    this.visible = true
    this.lateral = -16
    this.lateralSlope = 0
    if (this.departure || this.elapsed > duration) {
      this.departure ??= {time:duration, station:finish, altitude:7.5}
      const u = this.exit = clamp((this.elapsed - this.departure.time) / 1.75)
      this.station = this.departure.station + 70 * u
      this.lateral -= 40 * u * u
      this.altitude = this.departure.altitude + 38 * u * u
      this.lateralSlope = -80 * u / 70
      this.altitudeSlope = 76 * u / 70
      this.boost = false
      this.visible = u < 1
      if (!this.visible && (this.result || this.interrupted)) this.running = false
      return
    }
    const pose = this.reference.sample(this.elapsed)
    this.boost = pose?.boost ?? false
    this.station = launch + flight * (pose ? pose.distance / span : this.elapsed / duration)
    // Clear the fork signs even when the player races down the left lane.
    const rise = clamp((this.station - climb) / 60), fall = clamp((this.station - sink) / 60)
    this.altitude = 7.5 + 4 * (ease(rise) - ease(fall))
    this.altitudeSlope = 4 * (slope(rise) - slope(fall)) / 60
  }
}
