import type { Heat, ItemKind as WeaponKind, ReactionClass } from './item-core'
import type { Flight, FlightPose } from './item-flight'
import type { LegacyKind } from './item-legacy'
import type { Running } from './item-rack'
import type { ItemDriver, ItemEvent, ItemKind, ItemShot, ItemState } from './race-items'

// The weapon seam's contract: a leaf module. Weapon and show modules import
// values only from here, item-core.ts, item-models, three, their own sibling
// item modules and the presentation leaves impact-events, impact-kit and
// item-blasts; from race-items.ts, track-powers.ts, item-behaviours.ts and
// item-show.ts they import types only, because the roster loads them while
// race-items.ts is still initialising.
// test/item-behaviours.test.ts checks this file, item-legacy.ts and every
// module the two rosters import.

// What a step hook returns besides the index of the racer its shot struck.
export const keepShot=-1
export const spendShot=-2

// Seconds of warning before a hit, and a car's footprint in metres.
export const warningTime=1.25
export const carHalf={length:2.25, width:1.83} as const
// Metres over the road where a shot flies unless its item says otherwise:
// a rocket's height; a bale, a mine or a slick counts as this too.
export const shotHeight=1.15

// What one event carries over the LAN: a pelt count and a blast radius
// in metres. strike and the wire writer clamp to these.
export const maxPelts=12
export const maxBlastRadius=20

// The item of this kind still running on a seat after its use, if any. A
// seat may run several at once: a guard holds while a turbo burns.
export const running=(state:Pick<ItemState,'actives'>|undefined, kind:ItemKind)=>state?.actives?.find(run=>run.kind===kind)
export function stopRunning(state:Pick<ItemState,'actives'>, kind:ItemKind) {
  const at=state.actives.findIndex(run=>run.kind===kind)
  if(at>=0)state.actives.splice(at,1)
}

// A shot or an event wears its flames only when it has some, so a plain one
// keeps the shape it always had.
export const flames=(heat:Heat|undefined):{heat?:1|2|3}=>heat ? {heat} : {}

export interface StrikeOptions {
  // Pelts landed in this burst, 1 to maxPelts (strike rounds and clamps);
  // the hit or block event carries the count.
  count?:number
  // false: no pass boost for the attacker (pelts, blasts on a pack).
  reward?:boolean
  // true: a guard soaks this pelt and stays up (a block event per pelt).
  soak?:boolean
}

// The roster swaps tests use (ItemBehaviours.withWeapons, ItemShows.withShows):
// run runs between install and restore; a promise restores when it settles.
export function swapped<T>(install:()=>void, run:()=>T, restore:()=>void):T {
  let later=false
  try {
    install()
    const result=run()
    if(result instanceof Promise){later=true;return result.finally(restore) as T}
    return result
  } finally {if(!later)restore()}
}

// The race services a behaviour may use. Distances are absolute metres
// along the course; lateral is metres right of the centre line. One host
// per race: the host race, its split view and each Retry have their own.
export interface ItemHost {
  readonly racers:readonly ItemDriver[]
  readonly states:readonly ItemState[]
  readonly shots:readonly ItemShot[]
  readonly events:readonly ItemEvent[]
  readonly length:number
  readonly difficulty:'rookie'|'club'|'pro'
  // Training and scenic decks; circuits are false.
  readonly legacyDeck:boolean
  // Seats driven on this machine: 1, or 2 in split screen.
  readonly localCount:number
  live(index:number):boolean
  // A local assisted seat, or a LAN seat that asked for assists.
  helps(index:number):boolean
  // The nearest live car strictly ahead within range, or -1.
  next(index:number, range:number):number
  // A last place more than 100 m clear of everyone.
  separated(index:number):boolean
  // Without a lateral, return the ordinary road edge. Fields differ on each side.
  edgeAt(distance:number, lateral?:number):number
  event(kind:ItemEvent['kind'], racer:number, item:ItemKind|null, distance?:number, lateral?:number, owner?:number):ItemEvent
  // Adds a shot with a fresh id, retiring the oldest past the wire's
  // 32-shot cap. While shots travel it lands after the current tick.
  launch(shot:ItemShot):void
  // Takes a shot off the road; while shots travel, after the current tick.
  remove(shot:ItemShot):void
  // The 1.25 s warning on a target, and its withdrawal.
  alert(shot:ItemShot, target:number):void
  clearWarning(shot:ItemShot):void
  // Seconds since this shot's warning began, if it has one.
  warned(shot:ItemShot):number|undefined
  // The first car this shot's straight line reaches within the warning
  // time, or -1; and the same forecast raising or moving the warning.
  crossing(shot:ItemShot, prime:number, before?:number, at?:number):number
  warnPath(shot:ItemShot, prime:number, at?:number):void
  // The homing bale's chase on shot.target: speed, commit, cut-in and warning.
  chase(shot:ItemShot, dt:number, airborne:number):void
  // Metres over the road this shot flies at: its item's height, else
  // shotHeight. Shots meet in the air only near the same height.
  height(shot:ItemShot):number
  // Advances a shot along the road; true when it touched the edge (it bounces).
  move(shot:ItemShot, dt:number):boolean
  // The car this shot overlaps, or -1; only limits it to one racer.
  contact(shot:ItemShot, halfWidth:number, only?:number):number
  // A hit with blocks, severity, pose, shove and the attacker's pass boost.
  strike(index:number, shot:ItemShot, reaction:ReactionClass, hit?:StrikeOptions):void
  // An item boost: never shortens a longer one. Thrust follows the length.
  boost(index:number, seconds:number):void
  popTrail?(index:number,owner:number):void
  // Up in the air without a blow (the hot spring); nothing is lost by it.
  fly(index:number, pose:FlightPose, side?:-1|1, power?:number):Flight|undefined
  // The front item of that seat goes into a free pocket of this one.
  swipe(index:number, from:number):ItemKind|undefined
  // A guard bubble for this long, clearing mud and slip.
  guard(index:number, seconds:number):void
  // An assisted child just hit: bots hold their projectiles off them.
  coolingOff(index:number):boolean
  // A seeded roll in [0, 1); the same race seed replays the same rolls.
  roll():number
  // State for one kind in this race only, created on first use.
  memory<T>(kind:ItemKind, create:()=>T):T
  // Today's prizes, until I12 retires them.
  readonly legacy:LegacyItems
}

export interface LegacyItems {
  use(index:number, kind:LegacyKind, dt:number, back:boolean):void
  step(shot:ItemShot, dt:number):number
  strike(index:number, shot:ItemShot):void
  forecast(index:number, guarded:boolean):number
  bot(index:number):boolean
}

export interface ItemBehaviour {
  readonly kind:ItemKind
  // Legacy prizes this kind retires on circuits: its deck column dealt them
  // as stand-ins (item-legacy.ts standIns) until it was registered. The
  // v2 draw resolves columns itself; the registry checks the names. The
  // Training Ground keeps them.
  readonly replaces:readonly LegacyKind[]
  // The shot kinds this item puts on the road, named "<kind>.<name>".
  readonly shots:readonly string[]
  // Can fire behind, and lights the in-range cue ahead.
  readonly aimBack:boolean
  // Answers a warning: the reel stops early for it and bots save it.
  readonly guard:boolean
  // Uses per draw (3 for the bazooka), at least spacing seconds apart.
  readonly charges?:number
  readonly spacing?:number
  // Seconds the item keeps running after use (an entry of state.actives).
  readonly duration?:number
  // After the held item is spent or a charge taken, and the use event logged.
  // heat is the flames this one charge leaves with; a shot carries it on.
  use(host:ItemHost, index:number, use:{dt:number, back:boolean, heat?:Heat, air?:boolean, level?:1|2|3}):void
  // Advance one of this item's shots once a tick: keepShot, spendShot or a racer.
  step(host:ItemHost, shot:ItemShot, dt:number):number
  // The shot reached that racer. RaceItems removes it afterwards.
  collide(host:ItemHost, shot:ItemShot, racer:number):void
  // The racer this seat's held item would reach now, or -1; guarded asks
  // about a rival who can block.
  forecast(host:ItemHost, index:number, guarded:boolean):number
  // Whether a bot fires now, asked after the shared bot gates pass.
  bot(host:ItemHost, index:number):boolean
  // Whether using it now would stop the shot coming at this seat: the
  // automatic pick brings it forward ahead of a guard.
  answers?(host:ItemHost, index:number):boolean
  // The LAN whitelist for this item's shots.
  validShot(shot:ItemShot):boolean
  // Each tick while it runs, after the seat's timers and its own clock
  // (run.left). Setting run.left to 0 ends it on this tick.
  tick?(host:ItemHost, index:number, dt:number, run:Running):void
  // When a seat draws this item, before its reveal.
  drawn?(host:ItemHost, index:number):void
  // While this kind runs on the struck seat: a strike on it. true means
  // handled here (soaked, reflected); the strike then does nothing more.
  block?(host:ItemHost, index:number, shot:ItemShot, reaction:ReactionClass):boolean
  // Metres over the road this item's shot flies at now, for shots meeting
  // in the air (a rocket's clash); a shot on or just over the road leaves it
  // out (shotHeight).
  height?(shot:ItemShot):number
  // A guest's display between two host frames; a and b are the same shot id.
  sample?(shot:ItemShot, a:ItemShot, b:ItemShot, mix:number, seconds:number):void
}

// The v2 kinds, for code that maps a kind to item-core tables.
export type { WeaponKind }
