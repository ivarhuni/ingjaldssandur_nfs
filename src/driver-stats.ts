import { drivers, type DriverId } from './driver-roster'

// Every driver has a stat sheet. Aron Máni drives today's physics exactly;
// everyone else is a hair below him in every stat. The steps are tiny on
// purpose: the whole S-to-C edge is far smaller than one boost strip, one
// clean line or one item, so any driver can beat Aron by driving well.
export type StatKey = 'speed' | 'acceleration' | 'grip' | 'nitro' | 'toughness'
export type Tier = 'S' | 'A' | 'B' | 'C'
export type Pips = 2 | 3 | 4 | 5 | 6
export type DriverSheet = { readonly tier: Tier, readonly stats: Readonly<Record<StatKey, Pips>> }
export type DriveSpec = {
  readonly power: number, readonly top: number, readonly grip: number, readonly gravel: number,
  readonly boost: Readonly<Record<'thrust' | 'drain' | 'refill' | 'slide' | 'top', number>>
  // Only a boosted seat (src/handicap.ts) has one: 1.1 to 1.5.
  readonly wind?: number
}

// Display order: Hraði, Hröðun, Grip, Nitró, Seigla.
export const statKeys: readonly StatKey[] = ['speed', 'acceleration', 'grip', 'nitro', 'toughness']
// One dial for later tuning. Any change re-runs the margin measurements.
export const statScale = 1
// Fraction lost per pip below Aron's 6 (toughness: fraction of the fence loss added).
export const statSteps = { speed: .00004, acceleration: .0002, grip: .0001, nitro: .0004, toughness: .0025 } as const
export const tierSeed = 624

const sheet = (tier: Tier, speed: Pips, acceleration: Pips, grip: Pips, nitro: Pips, toughness: Pips): DriverSheet =>
  ({ tier, stats: { speed, acceleration, grip, nitro, toughness } })

// S is fixed. A, B and C are the seeded draw of drawTiers(tierSeed), pinned
// here so a roster reorder can never reshuffle anyone. Inside a tier each
// driver's two strong stats follow their roster tag.
export const driverSheets: Readonly<Record<DriverId, DriverSheet>> = {
  aron: sheet('S', 6, 6, 6, 6, 6),
  joi: sheet('S', 5, 5, 5, 5, 5),
  mundi: sheet('A', 5, 5, 4, 4, 4),
  eyrun: sheet('A', 4, 4, 5, 4, 5),
  logi: sheet('A', 5, 4, 4, 5, 4),
  brodir: sheet('A', 4, 5, 4, 5, 4),
  gummi: sheet('B', 3, 4, 4, 3, 3),
  oskar: sheet('B', 3, 3, 3, 4, 4),
  halla: sheet('B', 4, 3, 4, 3, 3),
  betty: sheet('B', 3, 4, 3, 4, 3),
  gudni: sheet('B', 3, 4, 3, 3, 4),
  sigurvins: sheet('C', 3, 2, 2, 3, 2),
  siggi: sheet('C', 2, 3, 3, 2, 2),
  kristjan: sheet('C', 3, 2, 2, 2, 3),
  halli: sheet('C', 2, 2, 3, 2, 3),
}

// Fisher–Yates over the roster order with the grid's LCG (expandGrid in race.ts).
export function drawTiers(seed = tierSeed): { A: DriverId[], B: DriverId[], C: DriverId[] } {
  const pool = drivers.map(d => d.id).filter(id => id !== 'aron' && id !== 'joi')
  for (let i = pool.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const j = Math.floor(seed / 4294967296 * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return { A: pool.slice(0, 4), B: pool.slice(4, 9), C: pool.slice(9) }
}

const known = (id?: string): id is DriverId => !!id && Object.hasOwn(driverSheets, id)

// A missing, retired or unknown id drives as Aron, like driverById.
export function sheetOf(id?: string): DriverSheet {
  return known(id) ? driverSheets[id] : driverSheets.aron
}

const below = (step: number, pip: Pips) => step * statScale * (6 - pip)

export function driverPace(id?: string) {
  const { stats } = sheetOf(id)
  return {
    top: 1 - below(statSteps.speed, stats.speed),
    power: 1 - below(statSteps.acceleration, stats.acceleration),
    grip: 1 - below(statSteps.grip, stats.grip),
    nitro: 1 - below(statSteps.nitro, stats.nitro),
    grit: 1 + below(statSteps.toughness, stats.toughness),
  }
}

// Aron (and no driver) keep the very object performance() returned, so
// their races stay bit-identical. Others get a copy with a new bottle; the
// shared bottle constants are never written.
export function driverSpec<T extends DriveSpec>(base: T, id?: string): T | DriveSpec {
  if (sheetOf(id) === driverSheets.aron) return base
  const m = driverPace(id)
  return {
    ...base,
    power: base.power * m.power,
    top: base.top * m.top,
    grip: base.grip * m.grip,
    boost: { ...base.boost, refill: base.boost.refill * m.nitro, slide: base.boost.slide * m.nitro },
  }
}
