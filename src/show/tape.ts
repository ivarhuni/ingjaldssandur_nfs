import type { Race } from '../race'
import { toyWorth } from '../rough-plan'
import type { Drive } from '../types'

// A race on tape. The simulation has no clock and no dice of its own, so the
// buttons somebody pressed, tick by tick, are the whole race: 34 bytes a tick,
// under a megabyte for three laps. Beside them lies a thin film of where every
// car was, thirty times a second, for whoever decides where to put a camera.

/** The race as it stood before the first tick, built again from the same parts. */
export type Twin = { first: Race, second?: Race, step(a: Drive, b?: Drive): void }

/** power of a flight in the heath is its height in metres, of toys how much they were worth. */
export type Moment = { tick: number, kind: 'hit' | 'block' | 'blast' | 'bump' | 'turbo' | 'leap' | 'toys', racer: number, by?: number, power: number, from?: number, to?: number }
/** stand is the height of the wheels of a car beside the road, NaN on it. */
export type Spot = { distance: number, lateral: number, speed: number, stand: number }
export const spot = (): Spot => ({ distance: 0, lateral: 0, speed: 0, stand: NaN })

/** Every how many ticks the film has a picture. */
export const filmStep = 4
const shelf = 4096
// Order is the format. itemBack and what follows stay undefined unless pressed, as the pads leave them.
const flags = ['boost', 'handbrake', 'shiftUp', 'shiftDown', 'reset', 'item', 'itemBack', 'itemNext', 'itemHold', 'itemAuto'] as const
const loose = 6
// One entry of a packed tape: four levels, the flags and the count.
const entry = 36
type Shelf = { levels: Float64Array, bits: Uint16Array }

class Buttons {
  private readonly shelves: Shelf[] = []
  write(tick: number, drive: Drive) {
    const shelf_ = this.shelves[Math.floor(tick / shelf)] ??= { levels: new Float64Array(shelf * 4), bits: new Uint16Array(shelf) }, n = tick % shelf
    shelf_.levels[n * 4] = drive.steer
    shelf_.levels[n * 4 + 1] = drive.throttle
    shelf_.levels[n * 4 + 2] = drive.brake
    shelf_.levels[n * 4 + 3] = drive.clutch
    let bits = 0
    for (let i = 0; i < flags.length; i++) if (drive[flags[i]]) bits |= 1 << i
    shelf_.bits[n] = bits
  }
  read(tick: number, out: Drive) {
    const { levels, bits } = this.shelves[Math.floor(tick / shelf)], n = tick % shelf
    out.steer = levels[n * 4]
    out.throttle = levels[n * 4 + 1]
    out.brake = levels[n * 4 + 2]
    out.clutch = levels[n * 4 + 3]
    for (let i = 0; i < flags.length; i++) {
      const on = !!(bits[n] & 1 << i)
      if (i < loose) (out[flags[i]] as boolean) = on
      else if (on) (out[flags[i]] as boolean) = true
      else delete out[flags[i]]
    }
    return out
  }
  /** Every change of the buttons and for how many ticks it held, as text. */
  pack(ticks: number) {
    let runs = 0, last = -1
    const bytes = new Uint8Array(ticks * entry), view = new DataView(bytes.buffer)
    for (let tick = 0; tick < ticks; tick++) {
      const { levels, bits } = this.shelves[Math.floor(tick / shelf)], n = tick % shelf, at = runs * entry
      for (let i = 0; i < 4; i++) view.setFloat64(at + 8 * i, levels[n * 4 + i])
      view.setUint16(at + 32, bits[n])
      let same = last >= 0 && view.getUint16(last + 34) < 0xffff
      for (let i = 0; same && i < 34; i++) same = bytes[at + i] === bytes[last + i]
      if (same) view.setUint16(last + 34, view.getUint16(last + 34) + 1)
      else { view.setUint16(at + 34, 1); last = at; runs++ }
    }
    let text = ''
    for (let i = 0; i < runs * entry; i += 8190) text += btoa(String.fromCharCode(...bytes.subarray(i, Math.min(runs * entry, i + 8190))))
    return text
  }
}

/** Reads what RaceTape.pack wrote: the buttons of one seat, tick after tick. */
export function pressed(text: string) {
  const raw = atob(text), view = new DataView(Uint8Array.from(raw, c => c.charCodeAt(0)).buffer)
  let at = 0, left = view.byteLength ? view.getUint16(34) : 0
  return (): Drive | undefined => {
    if (!left) {
      at += entry
      if (at + entry > view.byteLength) return
      left = view.getUint16(at + 34)
    }
    left--
    const out = blank(), bits = view.getUint16(at + 32)
    out.steer = view.getFloat64(at)
    out.throttle = view.getFloat64(at + 8)
    out.brake = view.getFloat64(at + 16)
    out.clutch = view.getFloat64(at + 24)
    flags.forEach((flag, i) => { if (bits & 1 << i) (out[flag] as boolean) = true })
    return out
  }
}

const blank = (): Drive => ({ steer: 0, throttle: 0, brake: 0, clutch: 0, boost: false, handbrake: false, item: false, shiftUp: false, shiftDown: false, reset: false })

export class RaceTape {
  /** Ticks of 1/120 s on the tape. */
  ticks = 0
  /** The tick the lamps went green. */
  green = 0
  readonly moments: Moment[] = []
  private readonly own = new Buttons()
  private readonly other = new Buttons()
  private pair = false
  private film = new Float32Array(1 << 16)
  private readonly cars: number
  private seen = 0
  private bumped = -1e9
  private turbo = 0
  private touches = 0
  private readonly flights: (Moment | undefined)[] = []

  /** race is the one being driven. build makes it again as it stood on the grid. */
  constructor(private readonly race: Race, readonly build: () => Twin) { this.cars = race.racers.length }

  /** Right after every tick, with the buttons that made it. */
  record(a: Drive, b?: Drive) {
    const { race, ticks } = this
    this.own.write(ticks, a)
    if (b) { this.other.write(ticks, b); this.pair = true }
    if (ticks % filmStep === 0) this.picture()
    this.note()
    if (race.countdown > 0) this.green = ticks + 1
    this.ticks++
  }

  private picture() {
    const { race, cars } = this, at = this.ticks / filmStep * cars * 4
    if (at + cars * 4 > this.film.length) {
      const more = new Float32Array(this.film.length * 2)
      more.set(this.film)
      this.film = more
    }
    race.racers.forEach((r, i) => {
      this.film[at + i * 4] = r.distance
      this.film[at + i * 4 + 1] = r.lateral
      this.film[at + i * 4 + 2] = r.speed
      this.film[at + i * 4 + 3] = r.stand ?? NaN
    })
  }

  // What a director would shout about.
  private note() {
    const { race, ticks: tick } = this, { events } = race.items
    for (const e of events) {
      if (e.id <= this.seen) continue
      if (e.kind === 'hit' && e.reaction !== undefined) this.moments.push({ tick, kind: 'hit', racer: e.racer, by: e.owner, power: 1 })
      else if (e.kind === 'block') this.moments.push({ tick, kind: 'block', racer: e.racer, by: e.owner, power: .5 })
      else if (e.kind === 'blast') this.moments.push({ tick, kind: 'blast', racer: e.racer, by: e.owner, power: .5 })
    }
    if (events.length) this.seen = Math.max(this.seen, events[events.length - 1].id)
    if (race.impact > .5 && tick - this.bumped > 180) {
      this.bumped = tick
      this.moments.push({ tick, kind: 'bump', racer: 0, power: race.impact })
    }
    if (race.miniTurboTier > 2 && this.turbo <= 2) this.moments.push({ tick, kind: 'turbo', racer: 0, power: .6 })
    this.turbo = race.miniTurboTier
    this.wild()
  }

  // Out in the heath: who flies, and what goes flying.
  private wild() {
    const { race, ticks: tick, flights } = this, { rough } = race
    race.racers.forEach((r, i) => {
      const flight = flights[i]
      if (r.air > .04) {
        if (!flight) flights[i] = { tick, kind: 'leap', racer: i, power: r.air, from: tick }
        else if (r.air > flight.power) { flight.power = r.air; flight.tick = tick }
      } else if (flight) {
        if (flight.power > .5) this.moments.push({ ...flight, to: tick })
        flights[i] = undefined
      }
    })
    if (!rough || rough.serial === this.touches) return
    for (const { toy, seat } of rough.hits.slice(-(rough.serial - this.touches))) {
      const power = toyWorth[rough.plan.toys[toy].kind], last = this.moments.findLast(m => m.kind === 'toys' && m.racer === seat)
      if (power < .05) continue
      // One after the other is one moment.
      if (last && tick - last.to! < 90) { last.power += power; last.to = tick }
      else this.moments.push({ tick, kind: 'toys', racer: seat, power, from: tick, to: tick })
    }
    this.touches = rough.serial
  }

  /** Where a car was: metres, lane and speed, between two pictures of the film. */
  pose(tick: number, car: number, out: Spot) {
    const last = Math.max(0, Math.ceil(this.ticks / filmStep) - 1), at = Math.min(last, Math.max(0, tick / filmStep)), i = Math.min(last, Math.floor(at)), j = Math.min(last, i + 1), f = at - i
    const a = (i * this.cars + car) * 4, b = (j * this.cars + car) * 4, { film } = this
    out.distance = film[a] + (film[b] - film[a]) * f
    out.lateral = film[a + 1] + (film[b + 1] - film[a + 1]) * f
    out.speed = film[a + 2] + (film[b + 2] - film[a + 2]) * f
    // On one side of the edge it stands on the road.
    const low = film[a + 3], high = film[b + 3]
    out.stand = low === low && high === high ? low + (high - low) * f : f < .5 ? low : high
    return out
  }
  get field() { return this.cars }

  /** Ends the tape here: what came after is not on it any more. */
  trim(ticks: number) {
    if (ticks >= this.ticks) return
    this.ticks = ticks
    this.moments.splice(0, Infinity, ...this.moments.filter(m => (m.to ?? m.tick) <= ticks))
  }

  /** Everything pressed so far, a text for each seat: with the grid it is the whole race. */
  pack() { return (this.pair ? [this.own, this.other] : [this.own]).map(seat => seat.pack(this.ticks)) }

  play() { return new Playback(this, this.build(), this.own, this.other) }
}

/** The same race, driven again by the tape. */
export class Playback {
  tick = 0
  private readonly a = blank()
  private readonly b = blank()
  constructor(private readonly tape: RaceTape, readonly twin: Twin, private readonly own: Buttons, private readonly other: Buttons) {}
  get race() { return this.twin.first }
  get done() { return this.tick >= this.tape.ticks }
  step() {
    if (this.done) return
    this.twin.step(this.own.read(this.tick, this.a), this.twin.second ? this.other.read(this.tick, this.b) : undefined)
    this.tick++
  }
  /** Metres between the tape's film and this copy. Anything but nothing means the copy went its own way. */
  astray() {
    const { tick, tape, race } = this, at = spot()
    if (!tick || (tick - 1) % filmStep) return 0
    let worst = 0
    race.racers.forEach((r, i) => {
      tape.pose(tick - 1, i, at)
      worst = Math.max(worst, Math.abs(at.distance - r.distance), Math.abs(at.lateral - r.lateral))
    })
    return worst
  }
}
