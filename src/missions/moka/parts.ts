import type { FieldContext } from '../../field'
import { Drive } from './drive'
import { Field } from './field'
import { Fleet } from './fleet'
import type { Rhythm } from './hands'
import { House } from './house'
import { LastPicture } from './last'
import type { Ledger } from './litres'
import { Loaders } from './loaders'
import { LastLump } from './lump'
import type { Beat, FieldPort, FleetPort, HousePort } from './stage'
import { Shovels } from './shovels'
import { Spread } from './spread'
import { Tip } from './tip'

// What the mission is made of: the house, the lorries, the field and the seven beats. Nothing else names them.

type Rich = 0 | 1 | 2
export const makeHouse = (ctx: FieldContext, rich: Rich): HousePort =>
  new House(ctx, rich)

export const makeFleet = (ctx: FieldContext, rich: Rich, litres: Ledger): FleetPort =>
  new Fleet(ctx, rich, litres)

export const makeField = (ctx: FieldContext, rich: Rich): FieldPort =>
  new Field(ctx, rich)

export interface Part {
  make(): Beat
  /** How the game holds the key for whoever does not. */
  readonly rhythm: Rhythm
  /** Seconds for the lens to come over from where the beat before had it. */
  readonly glide: number
}
export const seven: readonly Part[] = [
  // 1 shovels.ts
  { make: () => new Shovels(), rhythm: { down: 1, up: 1.3 }, glide: 0 },

  // 2 loaders.ts
  { make: () => new Loaders(), rhythm: { down: 6, up: .9 }, glide: 1.6 },

  // 3 lump.ts
  { make: () => new LastLump(), rhythm: { down: 5, up: .5 }, glide: 1.6 },

  // 4 drive.ts
  { make: () => new Drive(), rhythm: { down: 1, up: 0 }, glide: 0 },

  // 5 tip.ts
  { make: () => new Tip(), rhythm: { down: 1, up: 0 }, glide: 0 },

  // 6 spread.ts
  { make: () => new Spread(), rhythm: { down: 5, up: .8 }, glide: 1.6 },

  // 7 last.ts
  { make: () => new LastPicture(), rhythm: { down: 1, up: 0 }, glide: 1.4 },
]
