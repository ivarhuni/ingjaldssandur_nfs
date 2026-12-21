// One rule and one vocabulary for impacts. Detectors turn per-frame
// signals into discrete onsets; the bus carries the events that cross
// systems (camera, particles, sound). Pure: no three.js and no DOM.
// Events are presentation only. The simulation never reads them, and no
// emitter sends one in a prime draw, a replay or while paused.
// Particles: in a race the stage paints every world event (seat -1) from
// the road spray's pools at the event's position and cause. A seat event is
// the player's own contact or landing, which the spray already paints at
// the contact patch, so it brings shake only.

export type ImpactKind = 'boom' | 'crash' | 'landing'
export type ImpactCause = 'car'|'fence'|'steel'|'bale'|'tyre'|'landing'|'item'|'blast'|'break'|'solid'|'water'|'snow'
export type Impact = {
  kind: ImpactKind
  intensity: number            // 0..1, clamped by emit
  x: number; y: number; z: number   // world metres; default the listener position
  cause: ImpactCause           // default 'solid'
  seat: number                 // 0 or 1 when it belongs to one driver's view, -1 (default) for the world
  audio: boolean               // default true; false when RaceFoley or StuntSound already plays it
  shake: number                // explicit trauma for seat, no distance falloff; 0 (default) derives it
  kick: number                 // metres of lens pull-back for seat; default 0
  punch: number                // degrees of FOV punch for seat; default 0
  delay?: number               // seconds the sound waits (the hole after a weapon's latch); default 0
}
export type ImpactPosition = { pan: number, distance: number, cause?: ImpactCause }
type Listener = (e: Readonly<Impact>) => void

const ear = { x: 0, y: 0, z: 0, rx: 1, ry: 0, rz: 0 }

/**
 * Pan and distance of a world point for the current listener. Pan is the
 * dot of the unit offset with the listener's right vector.
 */
export function heard(x: number, y: number, z: number, out: ImpactPosition) {
  const dx = x - ear.x, dy = y - ear.y, dz = z - ear.z
  const distance = Math.sqrt(dx * dx + dy * dy + dz * dz)
  out.distance = distance
  out.pan = distance > 1e-6 ? Math.max(-1, Math.min(1, (dx * ear.rx + dy * ear.ry + dz * ear.rz) / distance)) : 0
  return out
}

const finite = (v: number | undefined) => v !== undefined && Number.isFinite(v) && v > 0 ? v : 0

function blank(): Impact {
  return { kind: 'crash', intensity: 0, x: 0, y: 0, z: 0, cause: 'solid', seat: -1, audio: true, shake: 0, kick: 0, punch: 0, delay: 0 }
}

// One record per nesting level: a subscriber may emit a follow-up event
// (a break that sets off a boom) without overwriting the event in hand.
const records: Impact[] = []
const position: ImpactPosition = { pan: 0, distance: 0 }
const listeners: (Listener | undefined)[] = []
let depth = 0
let holes = false

function compact() {
  let j = 0
  for (let i = 0; i < listeners.length; i++) if (listeners[i]) listeners[j++] = listeners[i]
  listeners.length = j
  holes = false
}

export const impacts: {
  emit(e: Partial<Impact> & Pick<Impact, 'kind' | 'intensity'>): void
  subscribe(fn: (e: Readonly<Impact>) => void): () => void   // the record is reused: do not keep it
  listen(x: number, y: number, z: number, rx: number, ry: number, rz: number): void
  sound?: (kind: ImpactKind, intensity: number, position: Readonly<ImpactPosition>, delay: number) => unknown
  reset(): void
} = {
  emit(e) {
    const record = records[depth] ??= blank()
    record.kind = e.kind
    record.intensity = Math.min(1, finite(e.intensity))
    record.x = e.x ?? ear.x
    record.y = e.y ?? ear.y
    record.z = e.z ?? ear.z
    record.cause = e.cause ?? 'solid'
    record.seat = e.seat ?? -1
    record.audio = e.audio ?? true
    record.shake = Math.min(1, finite(e.shake))
    record.kick = finite(e.kick)
    record.punch = finite(e.punch)
    record.delay = finite(e.delay)
    depth++
    try {
      // Subscribers added during this event hear the next one.
      for (let i = 0, n = listeners.length; i < n; i++) listeners[i]?.(record)
    } finally {
      depth--
      if (!depth && holes) compact()
    }
    if (record.audio && impacts.sound) {
      heard(record.x, record.y, record.z, position)
      position.cause = record.cause
      impacts.sound(record.kind, record.intensity, position, record.delay ?? 0)
    }
  },
  subscribe(fn) {
    const listener: Listener = e => fn(e)
    listeners.push(listener)
    return () => {
      const i = listeners.indexOf(listener)
      if (i < 0) return
      listeners[i] = undefined
      holes = true
      if (!depth) compact()
    }
  },
  listen(x, y, z, rx, ry, rz) {
    const length = Math.sqrt(rx * rx + ry * ry + rz * rz)
    ear.x = x; ear.y = y; ear.z = z
    if (length > 1e-9) {
      ear.rx = rx / length; ear.ry = ry / length; ear.rz = rz / length
    }
  },
  reset() {
    ear.x = ear.y = ear.z = ear.ry = ear.rz = 0
    ear.rx = 1
  },
}

/**
 * The racing foley's contact rule, so pictures and sound start on the same
 * frame: an onset when the impact envelope rises by more than .055 and the
 * previous onset is more than .14 s old. Returns sqrt(impact) on an onset.
 */
export class ContactOnset {
  private last = 0
  private since = Infinity

  step(impact: number, dt: number) {
    this.since += dt
    const rise = impact - this.last
    this.last = impact
    if (rise > .055 && this.since > .14) {
      this.since = 0
      return Math.sqrt(impact)
    }
    return 0
  }

  reset() {
    this.last = 0
    this.since = Infinity
  }
}

/**
 * Fed the body's lift in metres each frame. After at least 0.25 s above
 * 0.05 m, the frame it comes down returns a weight from the peak height
 * and the airtime, 0..1; every other frame returns 0.
 */
export class LandingOnset {
  private air = 0
  private peak = 0

  step(lift: number, dt: number) {
    if (lift > .05) {
      this.air += dt
      this.peak = Math.max(this.peak, lift)
      return 0
    }
    const landed = this.air >= .25 ? Math.max(0, Math.min(1, .2 + .22 * this.peak + .25 * this.air)) : 0
    this.air = this.peak = 0
    return landed
  }

  reset() {
    this.air = this.peak = 0
  }
}
