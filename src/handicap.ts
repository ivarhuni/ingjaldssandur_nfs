import rules from '../desktop/lan-rules.json'
import type { DriverId } from './driver-roster'
import type { DriveSpec } from './driver-stats'
import { tr } from './i18n'

// Meðbyr, in English Tailwind: a helping wind a person gives a driver before
// a race. Each step lifts all five stats on the card by a true ten percent.
// It is its own multiplier: the driver sheets stay a hair apart, and a race
// without a tailwind keeps the very numbers it always had.
export type Handicap = 0 | 10 | 20 | 30 | 40 | 50
// The LAN host reads the same list, so both ends of a room agree.
export const handicapSteps = rules.handicap as readonly Handicap[]
export const fullHandicap = handicapSteps[handicapSteps.length - 1]
export const validHandicap = (value: unknown): value is Handicap => handicapSteps.includes(value as Handicap)
export const handicapName = () => tr('Tailwind', 'Meðbyr')
export const handicapLabel = (step: Handicap) => (step ? '+' : '') + step + '%'
export const handicapFactor = (step: Handicap) => 1 + step / 100

// Up one step and round to none after the last; down stops at none, so a
// child who keeps pressing left always ends with the plain car.
export function nextHandicap(step: Handicap, delta: number): Handicap {
  const i = handicapSteps.indexOf(step)
  return delta < 0 ? handicapSteps[Math.max(0, i - 1)] : handicapSteps[(i + 1) % handicapSteps.length]
}

// The sheet of one boosted seat. At 0 it is the very object it was given.
//
//   Hraði    top speed × m, gearing and nitro top with it.
//   Hröðun   engine force × m.
//   Grip     a corner holds v²/r, so ten percent more corner speed needs m².
//            One m makes the steering answer the faster car with the same
//            swing per metre of road; the other (wind) lightens the bend.
//   Nitró    a full bottle burns m times as long. Filling it takes as before.
//   Seigla   a knock costs 1/m of its speed and shove (wind, read by the
//            fence, the car contacts and the items).
export function handicapSpec<T extends DriveSpec>(base: T, step: Handicap): T | DriveSpec {
  if (!step) return base
  const m = handicapFactor(step)
  return {
    ...base,
    power: base.power * m, top: base.top * m, grip: base.grip * m, wind: m,
    boost: { ...base.boost, drain: base.boost.drain / m },
  }
}

// A boosted race sets no record, stage best or session ghost.
export const keepsRecords = (race: { readonly handicap: Handicap }) => race.handicap === 0

// One step per family member, in a key of its own: an older build neither
// reads it nor drops it from the profile or the driver card.
export const handicapKey = 'sandur.handicap.v1'
export type Handicaps = Partial<Record<DriverId, Handicap>>
type Store = Pick<Storage, 'getItem' | 'setItem'>

export function parseHandicaps(raw: string | null): Handicaps {
  let saved: unknown
  try { saved = JSON.parse(raw ?? 'null') } catch { return {} }
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {}
  return Object.fromEntries(Object.entries(saved).filter(([id, step]) =>
    /^[a-z]{1,20}$/.test(id) && validHandicap(step) && step > 0)) as Handicaps
}
export function readHandicaps(store: () => Store): Handicaps {
  try { return parseHandicaps(store().getItem(handicapKey)) } catch { return {} }
}
export function writeHandicaps(store: () => Store, handicaps: Handicaps): boolean {
  try { store().setItem(handicapKey, JSON.stringify(parseHandicaps(JSON.stringify(handicaps)))); return true } catch { return false }
}
export const handicapOf = (handicaps: Handicaps, id: string): Handicap =>
  Object.hasOwn(handicaps, id) ? handicaps[id as DriverId] ?? 0 : 0
export const withHandicap = (handicaps: Handicaps, id: DriverId, step: Handicap): Handicaps => {
  const { [id]: _, ...rest } = handicaps
  return step ? { ...rest, [id]: step } : rest
}
