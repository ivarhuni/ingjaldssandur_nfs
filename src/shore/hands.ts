import type { MenuHand, Nav } from '../input'

export type Press = {nav:Nav, hand:string, again:boolean}
/** A key that is held says it again after this long, and then this often (milliseconds). */
export const holdFirst = 340, holdNext = 115
const directions:readonly Nav[] = ['up','down','left','right']

/** held: what it was on in the last picture. mute: what of it means nothing until it is let go. */
type State = {name:string, down:Map<Nav, number>, held:ReadonlySet<Nav>, mute:Set<Nav>, rest:boolean}

/**
 * The hands on the menu: each half of the keyboard and each pad for itself, so that two people never push
 * each other's keys. A hand that is gone has let go of everything, and when it is back it must have come to rest
 * before it counts again. What was down when a page opened means nothing there until it is let go.
 */
export class Hands {
  private readonly states = new Map<string, State>()
  private readonly gone = new Set<string>()
  private silent = true

  /**
   * held: another page. Whatever is held at this moment counts for nothing there until it is let go, and what is pressed
   * after it counts at once. all: the menu opens, or the window was away: what is found then was meant for something else.
   */
  still(what:'all'|'held' = 'all') {
    if (what === 'all') this.silent = true
    else for (const state of this.states.values()) {
      state.down.clear()
      state.mute = new Set(state.held)
    }
  }

  /** The hand that holds this, if any does. */
  holds(hand:string, nav:Nav) { return !!this.states.get(hand)?.down.has(nav) }

  read(now:number, hands:readonly MenuHand[]):Press[] {
    const presses:Press[] = []
    for (const [id, state] of this.states) if (!hands.some(h => h.id === id)) {
      this.states.delete(id)
      this.gone.add(state.name)
    }
    for (const hand of hands) {
      let state = this.states.get(hand.id)
      if (!state) this.states.set(hand.id, state = {name:hand.name, down:new Map(), held:new Set(), mute:new Set(), rest:!this.gone.delete(hand.name)})
      if (!state.rest) {
        // Back again: nothing it holds is a wish.
        if (hand.held.length) continue
        state.rest = true
      }
      state.held = new Set(hand.held)
      if (this.silent) {
        state.down.clear()
        state.mute = new Set(hand.held)
        continue
      }
      for (const nav of state.mute) if (!hand.held.includes(nav) || hand.taps.includes(nav)) state.mute.delete(nav)
      for (const nav of state.down.keys()) if (!hand.held.includes(nav) || hand.taps.includes(nav)) state.down.delete(nav)
      const press = (nav:Nav) => {
        // Whoever leans the other way has let go of the first.
        if (directions.includes(nav)) for (const other of directions) if (state.down.has(other)) state.down.set(other, Infinity)
        presses.push({nav, hand:hand.id, again:false})
      }
      // A key that was down and up between two pictures was pressed all the same.
      for (const nav of hand.taps) if (!hand.held.includes(nav)) press(nav)
      for (const nav of hand.held) {
        if (state.mute.has(nav)) continue
        const next = state.down.get(nav)
        if (next === undefined) {
          press(nav)
          state.down.set(nav, directions.includes(nav) ? now + holdFirst : Infinity)
        } else if (now >= next) {
          presses.push({nav, hand:hand.id, again:true})
          // Counted from the last one and not from this picture, or a slow machine would walk slower.
          state.down.set(nav, now - next > holdNext ? now + holdNext : next + holdNext)
        }
      }
    }
    this.silent = false
    return presses
  }
}

/** A share of a second's way, and the steps an amount rests on. */
export const glideSpeed = .6, glideStep = .05

/** An amount that a held key runs through: 60 % a second, and on to the next step of 5 when the key is let go. */
export class Glide {
  private end?:number
  constructor(readonly from:number, readonly dir:1|-1, private readonly start:number) {}

  at(now:number) {
    const way = this.from + this.dir * glideSpeed * Math.max(0, now - this.start) / 1000
    const free = Math.min(1, Math.max(0, way))
    return this.end === undefined ? free : this.dir > 0 ? Math.min(free, this.end) : Math.max(free, this.end)
  }
  /** Let go: it runs on to the next step. One it has only just passed holds it. */
  release(now:number) {
    if (this.end !== undefined) return
    const steps = this.at(now) / glideStep, slack = .2
    this.end = Math.min(1, Math.max(0, (this.dir > 0 ? Math.ceil(steps - slack) : Math.floor(steps + slack)) * glideStep))
  }
  over(now:number) { return this.end !== undefined && Math.abs(this.at(now) - this.end) < 1e-9 }
  /** The step it comes to rest on. */
  get rest() { return Math.round((this.end ?? this.from) / glideStep) * glideStep }
}
