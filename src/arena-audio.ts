import type { ImpactKind, ImpactMix } from './impact-kit'
import type { ArenaDriver } from './arena-sim'
import type { PackSource } from './engine-pack'
import type { FieldPlace } from './field-session'
import type { TownSound } from './field'

// Kassaveisla's sounds on the shared impact bus. Every arena event maps to
// one playImpact kind, so the mode adds no bus, compressor or voice of its
// own; a material accent (dry wood, a hollow panel, a rubber tyre) rides the
// shared effects bus beside it so the child hears what was hit.
// Pure: no Web Audio and no three.js, so the mix rules are testable.
//
// The town is busy, so the round is mixed for the player, not for the town:
// what is near or the player's own is big and may duck the music; what is far
// is small, rare and never ducks; only a large boom close by ducks; and at
// most one boom in each 0.6 s uses the large sample, so a big one stands out.

export type ArenaSound = 'break' | 'topple' | 'blast' | 'solid' | 'tyre' | 'bump'
export const arenaSounds:readonly ArenaSound[] = ['break', 'topple', 'blast', 'solid', 'tyre', 'bump']

/** One impact kind per event. A solid always plays the same kind. */
export const arenaImpactKind = {
  break:'crash', topple:'boom', blast:'boom', solid:'landing', tyre:'landing', bump:'crash',
} as const satisfies Record<ArenaSound, ImpactKind>

/** The material accent each event adds on the effects bus, if any. */
export const arenaAccent:Readonly<Record<ArenaSound, TownSound | undefined>> = {
  break:'break', topple:'topple', blast:undefined, solid:'solid', tyre:'tyre', bump:undefined,
}

/**
 * Starts per rolling second. Near (or the player's own) booms and breaks have
 * their caps to themselves; far ones are background and never take a slot a
 * near one needs: a far boom plays only while fewer than two booms have
 * started, and only one a second; far breaks and far rival bumps are limited
 * on their own.
 */
export const arenaSoundCaps = { boom:3, break:8, farBoom:1, farBreak:2, farBump:1 } as const
export const arenaCapWindow = 1
/** Metres from which an event counts as far. */
export const arenaFar = 25
/** Metres beyond which an event is not heard (and uses no cap). */
export const arenaHearing = 60
/** Arena impacts duck the music only within this distance, never below this ceiling, never longer. */
export const arenaDuck = { within:20, ceilingDb:6, releaseMax:.7 } as const
/** A rival's stack smaller than this plays the small boom; one large boom per window. */
export const largeBoom = { units:6, window:.6 } as const
/** Intensity at and below which a boom plays the small sample (impactVoice switches at .5). */
export const smallBoom = .45

const clamp01 = (x:number) => Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0

/**
 * Loudness of an event before distance, 0-1. size: crates broken at once for
 * a break, units in the stack for a topple, metres per second for a solid or
 * tyre hit, bump strength 0-1 for a bump. A blast is always full.
 */
export function arenaIntensity(event:ArenaSound, size:number) {
  const n = Number.isFinite(size) ? Math.max(0, size) : 0
  switch (event) {
    case 'break': return Math.min(.6, .3 + .08 * Math.max(0, n - 1))
    case 'topple': return Math.min(1, .25 + .75 * Math.min(1, n / 12))
    case 'blast': return 1
    case 'solid': case 'tyre': return Math.max(.2, clamp01(n / 12))
    case 'bump': return Math.max(.2, clamp01(n))
  }
}

export type ArenaListener = { x:number, z:number, azimuth:number }
export type ArenaPosition = { pan:number, distance:number }

/** The last cue played. One object, rewritten by every call that plays. */
export type ArenaCue = {
  event:ArenaSound, kind:ImpactKind, intensity:number, position:ArenaPosition, large:boolean,
  near:boolean, mix:ImpactMix, accent:TownSound | undefined, accentLevel:number,
}

const noDuck:ImpactMix = { duck:false }
const nearDuck:ImpactMix = { ceilingDb:arenaDuck.ceilingDb, releaseMax:arenaDuck.releaseMax }

// Start times of one class in the last second, in a fixed ring (no garbage).
class Window {
  private readonly times:Float64Array
  private head = 0
  private size = 0
  constructor(capacity:number) { this.times = new Float64Array(capacity) }
  count(time:number) {
    while (this.size && time - this.times[(this.head - this.size + this.times.length) % this.times.length] >= arenaCapWindow) this.size--
    return this.size
  }
  push(time:number) {
    this.times[this.head] = time
    this.head = (this.head + 1) % this.times.length
    this.size = Math.min(this.times.length, this.size + 1)
  }
}

/**
 * Places, sizes and caps arena events. hear() returns true when the event
 * played; cue then describes it. Nothing allocates per call.
 */
export class ArenaAudio {
  private readonly nearBooms = new Window(8)
  private readonly farBooms = new Window(8)
  private readonly nearBreaks = new Window(16)
  private readonly farBreaks = new Window(8)
  private readonly farBumps = new Window(8)
  private lastLarge = -Infinity
  readonly cue:ArenaCue = {
    event:'break', kind:'crash', intensity:0, position:{ pan:0, distance:0 }, large:false, near:true,
    mix:noDuck, accent:undefined, accentLevel:0,
  }
  constructor(
    private readonly impact?:(kind:ImpactKind, intensity:number, position:ArenaPosition, mix:ImpactMix) => unknown,
    private readonly accent?:(kind:TownSound, level:number, pan:number) => void,
  ) {}

  /** own: the player caused it, which makes it near whatever the distance. */
  hear(event:ArenaSound, x:number, z:number, size:number, time:number, listener:ArenaListener, own = false):boolean {
    const dx = x - listener.x, dz = z - listener.z
    const distance = Math.hypot(dx, dz)
    if (!(distance <= arenaHearing) || !Number.isFinite(time)) return false
    const near = own || distance < arenaFar
    const kind = arenaImpactKind[event]
    let intensity = arenaIntensity(event, size), large = false
    if (kind === 'boom') {
      const nearCount = this.nearBooms.count(time), farCount = this.farBooms.count(time)
      if (near ? nearCount >= arenaSoundCaps.boom
        : farCount >= arenaSoundCaps.farBoom || nearCount + farCount >= 2) return false
      // One large boom per window: a near blast always, else the player's own
      // stack of any size or a near stack of six or more. The rest play small.
      large = near && (event === 'blast' ||
        ((own || Math.max(0, size) >= largeBoom.units) && time - this.lastLarge >= largeBoom.window))
      intensity = large ? Math.max(.5, intensity) : Math.min(smallBoom, intensity)
      if (large) this.lastLarge = time
      ;(near ? this.nearBooms : this.farBooms).push(time)
    } else if (event === 'break') {
      if (near ? this.nearBreaks.count(time) >= arenaSoundCaps.break
        : this.farBreaks.count(time) >= arenaSoundCaps.farBreak) return false
      ;(near ? this.nearBreaks : this.farBreaks).push(time)
    } else if (event === 'bump' && !near) {
      if (this.farBumps.count(time) >= arenaSoundCaps.farBump) return false
      this.farBumps.push(time)
    }
    // Pan across the lens: screen right is +1, as the ring's trick cues.
    const across = dx * Math.cos(listener.azimuth) + dz * Math.sin(listener.azimuth)
    const cue = this.cue
    cue.event = event
    cue.kind = kind
    cue.intensity = intensity
    cue.large = large
    cue.near = near
    cue.position.pan = Math.max(-1, Math.min(1, across / (distance + 5)))
    cue.position.distance = distance
    // Only a large boom close by ducks the music: crate breaks, bumps, wall
    // hits and small or far booms ride over it.
    cue.mix = large && distance < arenaDuck.within ? nearDuck : noDuck
    cue.accent = arenaAccent[event]
    cue.accentLevel = (.5 + .5 * intensity) / (1 + distance * .11)
    this.impact?.(kind, intensity, cue.position, cue.mix)
    if (cue.accent && cue.accentLevel > 0) this.accent?.(cue.accent, Math.min(1, cue.accentLevel), cue.position.pan)
    return true
  }
}

/**
 * One frame's town events folded into one sound per kind: crates broken
 * together, each toppled stack with its unit count, and a blast at its
 * crates' centre. Fixed arrays, reused every frame: nothing allocates.
 */
export class ArenaEventDigest {
  readonly crates = { n:0, x:0, y:0, z:0, own:false }
  readonly blast = { n:0, x:0, y:0, z:0, own:false }
  /** Toppled stacks this frame: site, units and whether the player toppled it. */
  stackCount = 0
  readonly stackSite = new Int32Array(32)
  readonly stackUnits = new Int32Array(32)
  readonly stackOwn = new Uint8Array(32)
  reset() {
    const c = this.crates, b = this.blast
    c.n = c.x = c.y = c.z = 0; c.own = false
    b.n = b.x = b.y = b.z = 0; b.own = false
    this.stackCount = 0
  }
  private stack(site:number) {
    for (let i = 0; i < this.stackCount; i++) if (this.stackSite[i] === site) return i
    if (this.stackCount >= this.stackSite.length) return -1
    const i = this.stackCount++
    this.stackSite[i] = site
    this.stackUnits[i] = 0
    this.stackOwn[i] = 0
    return i
  }
  tower(site:number, own:boolean) {
    const i = this.stack(site)
    if (i < 0) return
    this.stackUnits[i]++
    if (own) this.stackOwn[i] = 1
  }
  /** y: the unit's height above the deck, so a pop on the mound or a loft stands on it. */
  break(cause:string, site:number, x:number, z:number, own:boolean, y = 0) {
    if (cause === 'topple') { const i = this.stack(site); if (i >= 0) this.stackUnits[i]++; return }
    const sum = cause === 'blast' ? this.blast : this.crates
    sum.n++; sum.x += x; sum.y += y; sum.z += z
    if (own) sum.own = true
  }
}

// Stable identities keep a rival in the same engine slot as it moves across
// the ring. The vehicle coordinates are relative to the arena. The microphone,
// wildlife and other effects all use world metres.
export class ArenaMotors {
  private readonly others: ArenaDriver[]
  private readonly pack: PackSource[]
  private readonly at: FieldPlace

  constructor(private readonly field: readonly ArenaDriver[], private readonly local: number, winter: boolean) {
    this.others = field.filter(d => d.slot !== local)
    this.pack = this.others.map(d => ({x:0, z:0, speed:0, car:d.car}))
    this.at = {x:0, z:0, pack:this.pack, surface:winter ? 'packed' : 'gravel'}
  }

  frame(origin: {x:number,z:number}, heading: number) {
    const me = this.field[this.local], at = this.at
    at.x = me.x + origin.x
    at.z = me.z + origin.z
    at.heading = heading
    at.airborne = me.y > .1 || !!me.outUntil
    for (let i = 0; i < this.others.length; i++) {
      const car = this.others[i], source = this.pack[i]
      source.x = car.x + origin.x
      source.z = car.z + origin.z
      source.speed = Math.hypot(car.vx, car.vz)
      source.boost = car.boosting
      source.brake = car.brake
      source.gone = !!car.outUntil
    }
    return at
  }
}
