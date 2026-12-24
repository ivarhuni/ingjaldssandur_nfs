import { driverPortrait } from './driver-art'
import type { DriverId } from './driver-roster'
import { blastGap } from './horn-signature'
import { parts } from './race-cast'
import type { Race } from './race'
import type { MindEvent, RivalMinds } from './rival-minds'
import type { SplitChoice } from './split-layout'

// Whoever greets you, comes from behind or is cross with you looks in at the
// edge of the picture, on the side where he drives, with his two colours round
// him. Nobody honks: eleven horns are a siren. That is how a child who cannot
// read learns eleven names.

export type Why = 'horn' | 'after' | 'tow' | 'wave'
export interface Call {
  readonly who: DriverId
  readonly why: Why
  // The edge he looks in at: beside you, or behind you to the left or right.
  readonly edge: 'left' | 'right' | 'back-left' | 'back-right'
  /** Seconds until he does. */
  readonly wait: number
  readonly face: boolean
  readonly horn: boolean
  readonly metres: number
  // Left to right, for the ears.
  readonly pan: number
}
const reach = 64

/** What one happening in the field means to the person at racers[seat], if anything. */
export function callOf(e: MindEvent, race: Pick<Race, 'racers'>, minds: RivalMinds, seat: number): Call | undefined {
  const mind = minds.of(e.racer), me = race.racers[seat], him = race.racers[e.racer]
  if (!mind || !me || !him || me.finished !== null) return
  const mine = e.on === seat, along = him.distance - me.distance, metres = Math.abs(along)
  if (metres > reach) return
  const side = him.lateral - me.lateral, right = side > 0
  const base = { who: mind.sheet.id, wait: 0, metres, pan: Math.max(-.8, Math.min(.8, side / 6)), edge: `${along < -6 ? 'back-' : ''}${right ? 'right' : 'left'}` as const }
  if (e.kind === 'greet') return { ...base, why: 'horn', face: mine, horn: true }
  if (e.kind === 'even') return { ...base, why: 'horn', face: mine, horn: true, wait: .7 }
  if (e.kind === 'train') return { ...base, why: 'horn', face: mine, horn: mind.sheet.id === 'oskar' || mine }
  if (e.kind === 'grudge') return mine ? { ...base, why: 'after', face: true, horn: true, wait: .9 } : undefined
  if (e.kind === 'tow') return mine ? { ...base, why: 'tow', face: true, horn: false } : undefined
  if (e.kind === 'wave') return mine ? { ...base, why: 'wave', face: true, horn: true } : undefined
  if (e.kind === 'quarrel') return { ...base, why: 'horn', face: false, horn: true }
  // Logi laughs at himself: a double beep, and on he goes.
  if (e.kind === 'slip' && mind.sheet.slips > .85) return { ...base, why: 'horn', face: metres < 45, horn: true, wait: 1.35 }
}

const signs: Record<Why, string> = {
  horn: '<path d="M8 20q6 12 0 24M20 12q11 20 0 40M32 4q16 28 0 56"/>',
  after: '<path d="M4 18H34M4 32H42M4 46H34"/>',
  // Off you go.
  wave: '<path d="M6 34L24 14L42 34M6 56L24 36L42 56"/>',
  tow: '<path d="M4 14q16 8 34 0M4 32q18 9 40 0M4 50q16 8 34 0"/>',
}

/** The waves beside a face, lit while his horn sounds, as shares of ms. The face stays until the last blast is over. */
export function hornBeat(blasts: readonly number[], least = 1500) {
  const ms = Math.max(least, blasts.reduce((sum, blast) => sum + (blast + blastGap) * 1000, 160))
  const frames: { opacity: number, offset: number }[] = [{ opacity: 0, offset: 0 }]
  let at = 60
  for (const blast of blasts) {
    const end = at + blast * 1000
    frames.push({ opacity: 0, offset: at / ms }, { opacity: 1, offset: (at + 20) / ms }, { opacity: 1, offset: end / ms }, { opacity: 0, offset: (end + 30) / ms })
    at = end + blastGap * 1000
  }
  return { ms, frames: [...frames, { opacity: 0, offset: 1 }] }
}

export class RivalCalls {
  private readonly root = document.createElement('div')
  private readonly slot = document.createElement('div')
  private heard = 0
  private readonly waiting: { call: Call, at: number }[] = []
  private readonly met = new Map<DriverId, number>()
  private shown = -9
  private stay = 0
  // They run on the clock of the race: a pause holds them.
  private playing: Animation[] = []

  constructor(host: HTMLElement, private readonly seat: 0 | 1 = 0, private readonly shared = false) {
    this.root.className = 'rival-calls'
    this.root.setAttribute('aria-hidden', 'true')
    if (shared) this.root.dataset.seat = String(seat + 1)
    this.slot.className = 'rival-call'
    this.root.append(this.slot)
    host.append(this.root)
  }

  /** race is the one that owns the field: on a shared screen the first seat's. */
  update(race: Race, motion = true, layout: SplitChoice = 'side') {
    const { minds } = race
    if (!minds) return
    if (this.shared && this.root.dataset.layout !== layout) this.root.dataset.layout = layout
    const now = race.time
    if (this.playing.length) {
      const ms = (now - this.shown) * 1000
      for (const a of this.playing) a.currentTime = ms
      if (ms > this.stay) { this.playing.forEach(a => a.cancel()); this.playing.length = 0 }
    }
    for (const e of minds.events) if (e.id > this.heard) {
      this.heard = e.id
      const call = callOf(e, race, minds, this.seat)
      if (call) this.waiting.push({ call, at: now + call.wait })
    }
    for (let i = 0; i < this.waiting.length; i++) if (this.waiting[i].at <= now) {
      const [{ call }] = this.waiting.splice(i--, 1)
      if (call.face && now > this.shown + 2 && now > (this.met.get(call.who) ?? -99) + 8) this.look(call, now, motion)
    }
  }

  private look(call: Call, now: number, motion: boolean) {
    this.shown = now
    this.met.set(call.who, now)
    const { slot } = this, { mark, horn } = parts[call.who]
    slot.dataset.edge = call.edge
    slot.dataset.why = call.why
    slot.style.setProperty('--body', mark.body)
    slot.style.setProperty('--second', mark.second)
    slot.innerHTML = '<span>' + driverPortrait(call.who) + '</span><svg viewBox="0 0 48 64">' + signs[call.why] + '</svg>'
    const back = call.edge.startsWith('back'), from = back ? 'translateY(130%)' : call.edge === 'left' ? 'translateX(-130%)' : 'translateX(130%)'
    const beat = hornBeat(horn.blasts), ms = call.why === 'after' || call.why === 'wave' ? 2100 : call.why === 'horn' ? beat.ms : 1500
    this.playing.forEach(a => a.cancel())
    this.stay = ms
    const face = slot.animate(motion
      ? [{ transform: from, opacity: 1, easing: 'cubic-bezier(.2,1.5,.45,1)' }, { transform: 'none', opacity: 1, offset: 240 / ms }, { transform: 'none', opacity: 1, offset: 1 - 190 / ms, easing: 'ease-in' }, { transform: from, opacity: 1 }]
      : [{ opacity: 1 }, { opacity: 1 }], { duration: ms, fill: 'none' })
    // The waves beat with the horn itself.
    const waves = slot.querySelector(':scope>svg')!
    if (call.why !== 'horn') {
      this.playing = [face, waves.animate([{ opacity: 1 }, { opacity: .25 }], { duration: 190, iterations: Math.ceil(ms / 190), direction: 'alternate', easing: 'steps(2)' })]
      this.playing.forEach(a => a.pause())
      return
    }
    this.playing = [face, waves.animate(beat.frames, { duration: ms })]
    this.playing.forEach(a => a.pause())
  }

  dispose() { this.root.remove() }
}
