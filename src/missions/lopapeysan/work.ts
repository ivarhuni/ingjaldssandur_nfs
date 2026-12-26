import { flankSeconds } from '../../wool-shear'

// The order of the work and its clock, without a picture. Held W moves it on.
// Whoever does nothing sees the sign after six seconds, hears the line once more
// after twelve, and after twenty the work goes on slowly by itself, to the end.

export interface Act {
  readonly id: ActId
  /** Which of the four parts it belongs to. */
  readonly part: 1 | 2 | 3 | 4
  readonly secs: number
  /** Nobody has to hold anything: people walk, the lens travels. */
  readonly alone?: true
  /** So many of its seconds go by in one of ours: the second time his hands know the work. */
  readonly quick?: number
}
export type ActId = 'white-1' | 'turn-1' | 'white-2' | 'away-1' | 'brown-1' | 'turn-2' | 'brown-2' | 'away-2' | 'kitchen' | 'spin-1' | 'spin-2' | 'samples' | 'pick' | 'needles' | 'knit' | 'dressing' | 'dress' | 'sleeves'
const knitSeconds = 55
/** The brown ewe is still on her way to the rack when the lens turns to the window: seconds into her walk. */
export const leaves = 3.2
export const acts: readonly Act[] = [
  { id: 'white-1', part: 1, secs: flankSeconds, quick: 1.15 }, { id: 'turn-1', part: 1, secs: 3.4, alone: true, quick: 1.2 }, { id: 'white-2', part: 1, secs: flankSeconds, quick: 1.25 }, { id: 'away-1', part: 1, secs: 9.2, alone: true, quick: 1.3 },
  { id: 'brown-1', part: 1, secs: flankSeconds, quick: 1.5 }, { id: 'turn-2', part: 1, secs: 3.4, alone: true, quick: 1.3 }, { id: 'brown-2', part: 1, secs: flankSeconds, quick: 1.5 }, { id: 'away-2', part: 1, secs: leaves, alone: true },
  { id: 'kitchen', part: 2, secs: 4.0, alone: true }, { id: 'spin-1', part: 2, secs: 15, quick: 1.25 }, { id: 'spin-2', part: 2, secs: 15, quick: 1.5 },
  { id: 'samples', part: 3, secs: 2.8, alone: true }, { id: 'pick', part: 3, secs: 24, alone: true }, { id: 'needles', part: 3, secs: 3.0, alone: true }, { id: 'knit', part: 3, secs: knitSeconds, quick: 1.2 },
  { id: 'dressing', part: 4, secs: 3.8, alone: true }, { id: 'dress', part: 4, secs: 5.2 }, { id: 'sleeves', part: 4, secs: 1.8, alone: true },
]
/** The plain rows of the body run quicker still, until the pattern begins. */
const plainRows = 32, plainly = 1.8
/** The last work of each part. One soft answer follows it. */
const lasts: ReadonlySet<ActId> = new Set(['brown-2', 'spin-2', 'knit', 'dress'])
/** Where somebody comes in who begins a part anew: at its work, not on the way there. The samples are the exception, the lens has to walk up to them. */
export const starts = (['white-1', 'spin-1', 'samples', 'dress'] as const).map(id => acts.findIndex(a => a.id === id))
/** The choice of the yoke: how long each one is lit in the first round and after it, when all three have been, and how long the one he took stays in the light. */
export const first = 1.4, lit = 2, seen = 3 * first, taken = .9

type Yoke = 0 | 1 | 2
export interface Hands { /** The first seat's W, and the second's when two play. */ first: boolean; second?: boolean; steer: number }
export class Work {
  at = 0
  /** Seconds of the act that are done. */
  t = 0
  /** Seconds since anybody held anything, over acts that need it. */
  idle = 0
  /** Seconds this part has run, for its first sign. */
  since = 0
  /** How quickly it goes now: 0 at rest, 1 with W held. */
  pace = 0
  /** Which yoke. */
  yoke: Yoke = 1
  private steered = 0
  private quiet = 0
  /** Lines and answers it asks for, taken by whoever shows it. */
  private readonly news: ('begin' | 'done' | 'again')[] = []
  private repeated = false
  finished = false
  get act() { return acts[this.at] }
  get part() { return this.act.part }
  /** 0 to 1 through the act. */
  get u() { return Math.min(1, this.t / this.act.secs) }
  /** The act with this id: 0 before it, 1 after it, and its share in between. */
  share(id: ActId) { const i = acts.findIndex(a => a.id === id); return this.finished || this.at > i ? 1 : this.at < i ? 0 : this.u }
  /** Whether the W sign belongs on the glass: three seconds when a part begins, and when nothing has been held for six. */
  get sign(): 'first' | 'again' | 'take' | undefined {
    if (this.finished) return
    if (this.act.id === 'pick') return this.t > .5 && !this.chosen ? 'take' : undefined
    if (this.act.alone) return
    // In the dressing it is gone with the first touch: nothing stands before the two of them.
    return this.idle > 6 && this.pace < .99 ? 'again' : this.since < 3 && this.held < (this.act.id === 'dress' ? .05 : 1.2) ? 'first' : undefined
  }
  private held = 0
  take() { return this.news.splice(0) }
  begin(part: number) { this.at = starts[Math.max(0, Math.min(3, part - 1))]; this.t = this.since = this.held = this.idle = this.pace = 0; this.repeated = this.finished = this.chosen = false; this.news.length = 0; this.news.push('begin') }

  /** Returns the seconds of work done this frame. */
  update(dt: number, hands: Hands) {
    if (this.finished) return 0
    const { act } = this, press = hands.first || !!hands.second
    let speed: number
    if (act.alone) {
      speed = act.quick ?? 1
      if (act.id === 'pick') this.pick(dt, press, hands.steer)
      this.pace = 1
    } else {
      this.since += dt
      this.idle = press ? 0 : this.idle + dt
      this.held = press ? this.held + dt : this.held
      if (press) this.repeated = false
      if (this.idle > 12 && !this.repeated) { this.repeated = true; this.news.push('again') }
      // Two pairs of hands are a little quicker than one; one alone gets there as well.
      const goal = hands.first ? hands.second ? 1.12 : 1 : hands.second ? .7 : this.idle > 20 ? .55 : 0
      this.pace += (goal - this.pace) * (1 - Math.exp(-dt * (goal > this.pace ? 5 : 9)))
      if (!goal && this.pace < .02) this.pace = 0
      speed = this.pace * (act.id === 'knit' && this.t < plainRows ? plainly : act.quick ?? 1)
    }
    const step = Math.min(dt * speed, act.secs - this.t)
    this.t += dt * speed
    if (this.t >= act.secs - 1e-6) this.next()
    return step
  }
  // Three samples, and one at a time is lit. First all three have their turn, whatever is held.
  // Then W takes the one in the light: one he pressed for on the way, or the one that is there.
  // A/D moves the light by hand. Left alone it goes round, and after twenty seconds one is taken.
  private pick(dt: number, press: boolean, steer: number) {
    if (this.chosen) return
    const now = Math.abs(steer) > .5 ? Math.sign(steer) : 0, fresh = press && !this.pressed, { t } = this
    this.pressed = press
    this.quiet = press || now ? 0 : this.quiet + dt
    if (this.quiet > 12 && !this.repeated) { this.repeated = true; this.news.push('again') }
    if (now && now !== this.steered) { this.yoke = Math.max(0, Math.min(2, this.yoke + now)) as Yoke; this.byHand = true; this.since_ = 0; this.wish = undefined }
    this.steered = now
    if (fresh) this.wish = this.yoke
    this.since_ += dt
    const turn = t < seen + .1 ? first : lit
    if (!this.byHand && this.since_ > turn) { this.since_ -= turn; this.yoke = (this.yoke + 1) % 3 as Yoke }
    if (this.byHand && !press && this.since_ > 6) { this.byHand = false; this.since_ = 0 }
    if (t < seen || !(press && (!this.byHand || this.since_ > .8) || this.wish !== undefined || this.quiet > 20)) return
    this.yoke = this.wish ?? this.yoke
    this.chosen = true
    this.t = this.act.secs - taken
  }
  private since_ = 0
  private pressed = false
  private byHand = false
  private wish?: Yoke
  /** Whether the yoke is taken. */
  chosen = false
  private next() {
    const before = this.part
    if (lasts.has(this.act.id)) this.news.push('done')
    if (this.at === acts.length - 1) { this.t = this.act.secs; this.finished = true; return }
    this.at++; this.t = 0
    if (this.part !== before) { this.since = this.held = 0; this.news.push('begin') }
    if (this.act.id === 'pick') { this.quiet = this.since_ = this.steered = 0; this.byHand = this.chosen = this.repeated = false; this.wish = undefined; this.pressed = true }
  }
}
