// Kassaborgin, the crate town for Kassabíla Karmageddon. Pure layout data:
// no three.js, no graphics preset and no clock, so the simulation, the
// props and the checks all read one plan. Metres in deck-local x/z with
// north at -z, matching src/arena-sim.ts. A box yaw follows three's
// rotation.y, so a mesh can copy it unchanged.

/** Every prop declares one class (decision A5). Only breakables wear the tape. */
export type PropClass = 'breakable' | 'solid' | 'car' | 'prize'
export const propClasses: readonly PropClass[] = ['breakable', 'solid', 'car', 'prize']

export type District = 'harbour' | 'dairy' | 'post' | 'barn' | 'castle' | 'north'
export type BreakableKind = 'crate' | 'fishCrate' | 'milkCarton' | 'parcel' | 'pallet'
export type SolidKind = 'tyreWall' | 'bollard' | 'netRack' | 'milkTanker' | 'postTower' |
  'conveyor' | 'barnWall' | 'paintedWall'
export type RestockSource = 'conveyor' | 'plane'

export type CircleShape = { kind: 'circle', x: number, z: number, r: number, height: number }
export type BoxShape = { kind: 'box', x: number, z: number, hx: number, hz: number, yaw: number, height: number }
export type SolidShape = CircleShape | BoxShape

export type SolidPlan = {
  id: string, class: 'solid', kind: SolidKind, district?: District, shape: SolidShape,
}
/** A restock site: one stack or row of identical units, refilled as a whole. */
export type SitePlan = {
  id: string, class: 'breakable', kind: BreakableKind, district: District, source: RestockSource,
  x: number, z: number, across: number, deep: number, levels: number,
}
/** A mode-placed pickup spot for the shared item system (decision section 4). */
export type PrizePlan = { id: string, class: 'prize', x: number, z: number }
export type StartPlan = { slot: number, x: number, z: number, yaw: number }
export type UnitPlan = {
  site: number, level: number, column: number, x: number, z: number, y: number,
  w: number, h: number, d: number,
}
export type ConveyorPlan = { id: string, from: { x: number, z: number }, to: { x: number, z: number }, width: number }
export type PlanePlan = { id: string, altitude: number, speed: number }

export type TownPlan = {
  /** Wall inner face distance from the centre: half the width across the flats. */
  apothem: number
  wallThickness: number
  wallHeight: number
  solids: readonly SolidPlan[]
  sites: readonly SitePlan[]
  prizes: readonly PrizePlan[]
  starts: readonly StartPlan[]
  conveyor: ConveyorPlan
  plane: PlanePlan
}

export const unitSize: Readonly<Record<BreakableKind, { w: number, h: number, d: number }>> = {
  crate: { w: 1, h: 1, d: 1 },
  fishCrate: { w: 1.2, h: .6, d: .8 },
  milkCarton: { w: 1, h: 1.6, d: 1 },
  parcel: { w: .9, h: .7, d: .7 },
  pallet: { w: 1.2, h: .3, d: 1 },
}
/** Gap between neighbouring units in a site, so their faces never z-fight. */
export const unitGap = .04
export const maxUnits = 320

const tau = Math.PI * 2
const apothem = 40
const wallThickness = 1.2

/** Footprint half extents of a site, from its unit kind and grid. */
export function siteExtent(site: SitePlan) {
  const size = unitSize[site.kind]
  return {
    hx: (site.across * size.w + (site.across - 1) * unitGap) / 2,
    hz: (site.deep * size.d + (site.deep - 1) * unitGap) / 2,
    height: site.levels * size.h,
  }
}

/** Unit boxes of a site, bottom level first, so index order is support order. */
export function siteUnits(site: SitePlan, index: number): UnitPlan[] {
  const size = unitSize[site.kind], units: UnitPlan[] = []
  for (let level = 0; level < site.levels; level++) {
    for (let i = 0; i < site.across; i++) for (let j = 0; j < site.deep; j++) {
      units.push({
        site: index, level, column: i * site.deep + j,
        x: site.x + (i - (site.across - 1) / 2) * (size.w + unitGap),
        z: site.z + (j - (site.deep - 1) / 2) * (size.d + unitGap),
        y: level * size.h, w: size.w, h: size.h, d: size.d,
      })
    }
  }
  return units
}

function site(id: string, kind: BreakableKind, district: District, x: number, z: number,
  across = 1, deep = 1, levels = 1): SitePlan {
  return { id, class: 'breakable', kind, district, source: district === 'post' ? 'conveyor' : 'plane',
    x, z, across, deep, levels }
}
function box(id: string, kind: SolidKind, district: District | undefined, x: number, z: number,
  hx: number, hz: number, height: number, yaw = 0): SolidPlan {
  return { id, class: 'solid', kind, district, shape: { kind: 'box', x, z, hx, hz, yaw, height } }
}
function pillar(id: string, kind: SolidKind, district: District, x: number, z: number, r: number, height: number): SolidPlan {
  return { id, class: 'solid', kind, district, shape: { kind: 'circle', x, z, r, height } }
}

// The octagon has flats facing the four compass points and the diagonals.
// Wall n has its outward normal at angle n*45 degrees: (cos, sin) in x/z.
export function wallNormal(n: number) {
  const a = n * tau / 8
  return { x: Math.cos(a), z: Math.sin(a) }
}
const edge = 2 * apothem * Math.tan(Math.PI / 8)
const walls: SolidPlan[] = Array.from({ length: 8 }, (_, n) => {
  const { x, z } = wallNormal(n), r = apothem + wallThickness / 2
  // Local +x runs along the flat; three's rotation.y maps it to (cos, -sin).
  return box('wall-' + n, 'tyreWall', undefined, x * r, z * r, edge / 2 + wallThickness / 2,
    wallThickness / 2, 1.2, Math.atan2(x, z))
})

// Kassakastalinn: eight three-high towers on a ring around the keep.
// The ring also gives each start slot a tower straight ahead (guard G3).
const castleRing = 8.2
const castle: SitePlan[] = [
  site('castle-keep', 'crate', 'castle', 0, 0, 2, 2, 3),
  ...Array.from({ length: 8 }, (_, i) => {
    const a = i * tau / 8
    return site('castle-' + i, 'crate', 'castle', round(castleRing * Math.sin(a)), round(-castleRing * Math.cos(a)), 2, 2, 3)
  }),
]
function round(v: number) { return Math.round(v * 100) / 100 }

// Höfnin: fish-crate stacks between net racks and bollards on the west flat.
const harbour: SitePlan[] = [
  site('harbour-0', 'fishCrate', 'harbour', -33, -9, 2, 1, 3),
  site('harbour-1', 'fishCrate', 'harbour', -33, -1, 2, 1, 3),
  site('harbour-2', 'fishCrate', 'harbour', -33, 7, 2, 1, 3),
  site('harbour-3', 'fishCrate', 'harbour', -26, -12, 2, 1, 3),
  site('harbour-4', 'fishCrate', 'harbour', -26, -4, 2, 1, 3),
  site('harbour-5', 'fishCrate', 'harbour', -26, 4, 2, 1, 3),
  site('harbour-6', 'fishCrate', 'harbour', -30, -19, 2, 1, 3),
]
// Mjólkurbúið: rows and blocks of giant milk cartons beside the tanker.
const dairy: SitePlan[] = [
  site('dairy-0', 'milkCarton', 'dairy', 26, -11, 3),
  site('dairy-1', 'milkCarton', 'dairy', 26, -5, 3),
  site('dairy-2', 'milkCarton', 'dairy', 26, 1, 3),
  site('dairy-3', 'milkCarton', 'dairy', 26, 7, 3),
  site('dairy-4', 'milkCarton', 'dairy', 33, -6, 2, 2, 2),
  site('dairy-5', 'milkCarton', 'dairy', 33, 2, 2, 2, 2),
  site('dairy-6', 'milkCarton', 'dairy', 27, -17, 3),
  site('dairy-7', 'milkCarton', 'dairy', 34, 9, 2, 2, 2),
]
// Pósthúsið: parcel stacks fed by the conveyor from the south-east flat.
const post: SitePlan[] = [
  site('post-0', 'parcel', 'post', 14, 25, 2, 1, 2),
  site('post-1', 'parcel', 'post', 19, 22, 2, 1, 2),
  site('post-2', 'parcel', 'post', 24, 18, 2, 1, 2),
  site('post-3', 'parcel', 'post', 12, 31, 2, 1, 2),
  site('post-4', 'parcel', 'post', 17, 33, 2, 1, 2),
  site('post-5', 'parcel', 'post', 29, 13, 2, 1, 2),
  site('post-6', 'parcel', 'post', 31, 18, 2, 1, 2),
  site('post-7', 'parcel', 'post', 22, 29, 2, 1, 2),
]
// Hlaðan: pallet stacks in front of the barn wall on the south-west flat.
const barn: SitePlan[] = [
  site('barn-0', 'pallet', 'barn', -14, 25, 1, 1, 5),
  site('barn-1', 'pallet', 'barn', -19, 22, 1, 1, 5),
  site('barn-2', 'pallet', 'barn', -24, 18, 1, 1, 5),
  site('barn-3', 'pallet', 'barn', -12, 31, 1, 1, 5),
  site('barn-4', 'pallet', 'barn', -18, 30, 1, 1, 5),
  site('barn-5', 'pallet', 'barn', -29, 13, 1, 1, 5),
  site('barn-6', 'pallet', 'barn', -26, 24, 2, 1, 2),
  site('barn-7', 'pallet', 'barn', -17, 36, 1, 1, 5),
  site('barn-8', 'pallet', 'barn', -6, 35, 1, 1, 5),
]
// The north flat stays open for a later loop. A loose line of crates
// leads drivers across it.
const north: SitePlan[] = [
  site('north-0', 'crate', 'north', -16, -27, 2),
  site('north-1', 'crate', 'north', -6, -30, 2),
  site('north-2', 'crate', 'north', 6, -30, 2),
  site('north-3', 'crate', 'north', 16, -27, 2),
  site('north-4', 'crate', 'north', -22, -20),
  site('north-5', 'crate', 'north', 22, -20),
]

const solids: SolidPlan[] = [
  ...walls,
  pillar('harbour-bollard-0', 'bollard', 'harbour', -29.5, -15.5, .4, 1),
  pillar('harbour-bollard-1', 'bollard', 'harbour', -29.5, 10, .4, 1),
  box('harbour-nets', 'netRack', 'harbour', -37.4, 13, .4, 2.6, 2.2),
  box('harbour-wall', 'paintedWall', 'harbour', -20, -17, 3, .5, 1.6),
  box('dairy-tanker', 'milkTanker', 'dairy', 35.5, -15, 1.3, 3.4, 2.8),
  box('dairy-wall', 'paintedWall', 'dairy', 20, 12.5, 3, .5, 1.6),
  box('post-tower', 'postTower', 'post', 9, 20, 1, 1, 4.5),
  // The belt reaches 4.2 m into the town from the south-east flat, so a car
  // sliding along that wall meets a full obstacle rather than a small step.
  box('post-conveyor', 'conveyor', 'post', 27.86, 27.86, 1.1, 3.6, 1.1, Math.PI / 4),
  box('barn-wall', 'barnWall', 'barn', -32.8, 22.6, 5, .5, 3.2, -Math.PI / 4),
  box('barn-red-wall', 'paintedWall', 'barn', -7.5, 27, .5, 3, 1.6),
  box('north-wall', 'paintedWall', 'north', 0, -25.5, 3, .5, 1.6),
]

const prizes: PrizePlan[] = [0, 1, 2, 3].map(i => {
  const a = Math.PI / 8 + i * tau / 4
  return { id: 'prize-' + i, class: 'prize' as const, x: round(19 * Math.sin(a)), z: round(-19 * Math.cos(a)) }
})

// Each slot faces the centre with a castle tower straight ahead.
const starts: StartPlan[] = Array.from({ length: 8 }, (_, slot) => {
  const a = slot * tau / 8, r = 21
  return { slot, x: round(r * Math.sin(a)), z: round(-r * Math.cos(a)), yaw: wrap(a + Math.PI) }
})
function wrap(r: number) { return r - tau * Math.floor((r + Math.PI) / tau) }

export const townPlan: TownPlan = {
  apothem, wallThickness, wallHeight: 1.2,
  solids, sites: [...castle, ...harbour, ...dairy, ...post, ...barn, ...north], prizes, starts,
  conveyor: { id: 'post-conveyor', from: { x: 27.58, z: 27.58 }, to: { x: 25.46, z: 25.46 }, width: 1.6 },
  plane: { id: 'plane', altitude: 22, speed: 30 },
}

/** Every unit box in plan order: sites in order, each bottom level first. */
export function townUnits(plan: TownPlan = townPlan) {
  return plan.sites.flatMap((s, i) => siteUnits(s, i))
}
