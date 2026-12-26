import type * as T from 'three'
import type { FieldContext } from '../../field'
import type { MissionKit } from '../../mission-kit'
import type { OwnHeap } from '../../party/heap'
import type { Balance, Ledger } from './litres'
import type { MokaSound } from './sound'

/** 0 is Aron Máni: blue, on the left of every picture, key W. 1 is Jói Afi: red, on the right, arrow up. Never the other way round. */
export type Who = 0 | 1
export const both = [0, 1] as const
export const blue = '#2f66c4', red = '#c8321f'
export const colours = [blue, red] as const

export interface View { eye: T.Vector3, aim: T.Vector3, fov: number }

/** One player's one key, and the arrows that only nudge. */
export interface Hand {
  readonly held: boolean
  /** True in one tick only. */
  readonly pressed: boolean
  readonly released: boolean
  /** -1 left to 1 right. Never needed. */
  readonly steer: number
  /** Nobody is there, or nobody pressed for a while: the game holds the key for him. */
  readonly assisted: boolean
  /** He is at it: he holds the key, or he taps it now and then, as small children do. For whatever only has to go on. */
  readonly works: boolean
}
export type Hands = readonly [Hand, Hand]

/** What a tap can do besides, or what a moment waits for: Beat.sign. */
export type Sign = 'dance' | 'toss' | 'kick' | 'leap' | 'throw' | 'bloom' | 'water'

/** One of the seven steps. play.ts alone calls these: enter once, step 120 times a second while the kit plays, lens and draw once a frame, leave once. */
export interface Beat {
  /** Once, behind the loading card, whichever beat they begin with: make everything it will ever draw and add it, unseen, so that its programs link. Nothing is made later. */
  ready?(visit: Visit): void
  /** The scene stands as litresIn says: also when nothing before it was played. */
  enter(visit: Visit, litresIn: Balance): void
  step(dt: number, hands: Hands): 'playing' | 'complete'
  /** Once a frame, also while a film or the end holds the players: what only shows. */
  draw(dt: number): void
  /** Where the lens stands now. The beat glides by itself, never cuts. */
  lens(out: View): void
  /**
   * What a tap does just now, on the sign beside the key.
   * dance, toss, kick, leap: they may, besides the work: shown for ten seconds or three taps in a beat, no longer.
   * throw, bloom, water: this moment waits for a press: shown every time, for as long as it is returned (stop returning it when the press has come, or when the game has done it for them).
   * none: no key does anything now, so none is shown. who: only the one whose key it is, when two are playing.
   */
  sign?(): Sign | 'none' | { readonly sign: Sign, readonly who?: Who, /** Only this moment counts: shown also to whoever has done it three times. */ readonly now?: boolean } | undefined
  /** All in the air has landed. Takes down what was only this beat's, and says what is where. */
  leave(): Balance
  /** The whole mission is left: give back what ready made. */
  dispose?(): void
  /** Settle everything to the way this beat ends. */
  skip(): Balance
}

/** The sheep house. Points come in and go out in metres of the house (layout.ts); at() turns them into the world's. */
export interface HousePort {
  readonly root: T.Group
  at(x: number, y: number, z: number, out: T.Vector3): T.Vector3
  home(world: T.Vector3, out: T.Vector3): T.Vector3
  /** How a thing that looks along +z of the house stands in the world. */
  readonly yaw: number
  /** 0 shut, 1 both leaves of the big door open. */
  open(amount: number): void
  /** The floor as it is after beat 3: pale boards, straw on them. */
  tidy(): void
  /** Indoors light and near walls on, or only the house as one sees it from outside. */
  inside(yes: boolean): void
  /** Two sheep look in at the window, from 0 to 1. */
  faces(amount: number): void
  /** The threshold in the world, for the sheep that come out in beat 7. */
  door(out: T.Vector3): T.Vector3
  update(dt: number): void
  dispose(): void
}
/** The two lorries. They exist in every beat, and beats 1 to 3 throw into them. */
export interface FleetPort {
  /** Beats 1 to 3: 0 in its bay behind the hatch, 1 below the door's ramp. */
  toHouse(house: HousePort): void
  /** The middle of the bed's opening in the world, where a slab lands. */
  rim(who: Who, out: T.Vector3): T.Vector3
  /** Something landed: 1 is a whole shovelful, 2.5 the giant of both. Springs, mirrors and load answer. */
  impact(who: Who, strength: number): void
  /** Aboard, or beside it. */
  crew(who: Who, aboard: boolean): void
  /** Everything stands still: engines off, nothing moves within ten metres of a sheep. */
  stop(): void
  /** The load is drawn from what the ledger says stands in 'bed0' and 'bed1'. */
  update(dt: number): void
  dispose(): void
}
/** The home field with the red Massey and the spreader. */
export interface FieldPort {
  /** Where this lorry stands to tip, tail to the wagon. */
  dock(who: Who): { readonly x: number, readonly z: number, readonly yaw: number }
  /** The middle of the wagon's opening in the world. */
  inlet(out: T.Vector3): T.Vector3
  impact(strength: number): void
  /** The good heap beside the gate. It is there from beat 5 on and takes the place of the celebration's own. */
  readonly heap: { readonly x: number, readonly z: number }
  hideHeap(): void
  /** That heap itself, its origin in the middle of its foot: the two fall into this one at the very end. */
  readonly heapBody?: T.Object3D
  /** And as the celebration takes it over (src/party/heap.ts). */
  readonly ownHeap?: OwnHeap
  /** 0 as the winter left it, 1 all green: for whoever begins later. */
  grown(all: boolean): void
  update(dt: number): void
  dispose(): void
}
export interface Visit {
  readonly ctx: FieldContext
  readonly kit: MissionKit
  readonly litres: Ledger
  readonly sound: MokaSound
  readonly house: HousePort
  readonly fleet: FleetPort
  readonly field: FieldPort
  /** One plays: Jói Afi is the game's. */
  readonly alone: boolean
  /** How many times the mission has been won before: mk-5 is said every second time. */
  readonly turn: number
  /** High, Medium or Low, as the settings have it. */
  readonly rich: 0 | 1 | 2
}
