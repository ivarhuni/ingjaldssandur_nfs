import { both, type Hand, type Hands, type Who } from './stage'

// Two players, one key each. What a hand does is read once a picture; the work goes in ticks of its own,
// and a press or a letting go is there in exactly one of them.

/** What somebody does with a key and a stick. Nothing: nobody sits there, and the game plays him. */
export interface Own { readonly held: boolean, readonly steer: number }
/** How the game holds a key for somebody: so many seconds down, so many up. up 0: it stays down. */
export interface Rhythm { readonly down: number, readonly up: number }

/** Seconds without a key before the game takes the hand. */
export const patience = 4
/** A key that was down for less than this was tapped, and nobody meant to stop anything by letting go of it. */
const tap = .5

class Grip implements Hand {
  held = false
  pressed = false
  released = false
  steer = 0
  assisted = false
  /** Seconds that the last tap still goes on, and how long he has held the key this time. */
  private coast = 0
  private press = 0
  get works() { return this.held || this.coast > 0 }
  /** Seconds since he last held it himself. */
  still = 0
  /** Seconds he has held it himself in this beat. */
  own = 0
  /** What the key did since the last tick, in order: 1 down, 0 up, 2 down anew though the game held it for him. A tick takes one. */
  private readonly due: (0 | 1 | 2)[] = []
  private last = false
  private t = 0
  read(dt: number, who: Who, own: Own | undefined, { down, up }: Rhythm) {
    const hand = !!own?.held
    // Whoever taps every few seconds must not be slower than whoever does nothing: a tap goes on until the game would take the hand.
    if (hand) { this.press += dt; this.coast = 0 } else { if (this.press) this.coast = this.press < tap ? patience + .4 : 0; this.press = 0; this.coast -= dt }
    if (hand) { this.still = 0; this.own += dt } else this.still += dt
    const helped = !own || !hand && this.still >= patience
    // His first press takes the key back, also in the middle of what the game was doing for him.
    if (hand && this.assisted && this.last) this.due.push(2)
    if (helped && !this.assisted) this.t = who ? -.25 : 0
    this.assisted = helped
    this.steer = own && !helped ? own.steer : 0
    let now = hand
    if (helped) {
      this.t += dt
      if (up && this.t >= down + up) this.t -= down + up
      now = this.t >= 0 && (!up || this.t < down)
    }
    if (now !== this.last) { this.last = now; this.due.push(now ? 1 : 0) }
  }
  tick() {
    const n = this.due.shift()
    this.pressed = !!n; this.released = n === 0
    if (n !== undefined) this.held = n > 0
  }
  open() { this.held = this.pressed = this.released = this.last = false; this.due.length = this.steer = this.t = this.own = this.still = this.coast = this.press = 0 }
  rest() { this.due.length = this.steer = this.coast = this.press = 0; this.last = false; if (this.held) this.due.push(0) }
}

export class TwoHands {
  private readonly grips = [new Grip(), new Grip()] as const
  readonly now: Hands = this.grips
  rhythm: Rhythm = { down: 1, up: 0 }
  /** Once a picture, only while they play. */
  read(dt: number, own: readonly [Own | undefined, Own | undefined]) { for (const w of both) this.grips[w].read(dt, w, own[w], this.rhythm) }
  /** Before every tick: a press and a letting go are each there in one of them, however fast the pictures come. */
  tick() { for (const g of this.grips) g.tick() }
  /** A film or a change of place has the picture: both keys are up. */
  rest() { for (const g of this.grips) g.rest() }
  /** Another beat, or other seats: whoever still holds presses anew. */
  open(rhythm = this.rhythm) { this.rhythm = rhythm; for (const g of this.grips) g.open() }
  /** Seconds nobody touched this key, and seconds he has held it himself in this beat. */
  still(who: Who) { return this.grips[who].still }
  own(who: Who) { return this.grips[who].own }
}
