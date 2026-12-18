// Kassaborgin, the crate town for Kassabíla Karmageddon. Pure layout data:
// no three.js, no graphics preset and no clock, so the simulation, the
// props and the checks all read one plan. Metres in deck-local x/z with
// north at -z, matching src/arena-sim.ts. A box yaw follows three's
// rotation.y, so a mesh can copy it unchanged.

/** Every prop declares one class (decision A5). Only breakables wear the tape. */
export type PropClass = 'breakable' | 'solid' | 'car' | 'prize'
export const propClasses: readonly PropClass[] = ['breakable', 'solid', 'car', 'prize']

export type District = 'harbour' | 'dairy' | 'post' | 'barn' | 'castle' | 'north'
/**
 * A hoop is a taped paper sheet hung across a jump: it bursts when a car
 * flies through. Snow (a packed block), hay (a small square bale) and paper
 * (a banner panel) are the Saga's kinds; the crate town places none of them.
 */
export type BreakableKind = 'crate' | 'fishCrate' | 'milkCarton' | 'parcel' | 'pallet' | 'hoop' | 'snow' | 'hay' | 'paper'
export type SolidKind = 'tyreWall' | 'bollard' | 'netRack' | 'milkTanker' | 'postTower' |
  'conveyor' | 'barnWall' | 'paintedWall' | 'loopFrame'
export type RestockSource = 'conveyor' | 'plane'

export type CircleShape = { kind: 'circle', x: number, z: number, r: number, height: number }
export type BoxShape = { kind: 'box', x: number, z: number, hx: number, hz: number, yaw: number, height: number }
export type SolidShape = CircleShape | BoxShape

export type SolidPlan = {
  id: string, class: 'solid', kind: SolidKind, district?: District, shape: SolidShape,
}
/**
 * A restock site: one stack or row of identical units, refilled as a whole.
 * Base lifts the bottom level off the deck: the keep on the castle mound,
 * a hoop hung over a jump.
 */
export type SitePlan = {
  id: string, class: 'breakable', kind: BreakableKind, district: District, source: RestockSource,
  x: number, z: number, across: number, deep: number, levels: number, base?: number,
}
/**
 * Ground a car can drive on, never yellow and never breaking (decision K11).
 * A mound is a round hill: level at rise[1] out to its top radius, then an
 * even slope down to the deck at shape.r, so a car can climb it anywhere
 * and nothing round it is a pocket. A ramp is a box whose height runs
 * linearly along its local z, from rise[0] at -hz to rise[1] at +hz; its
 * flanks and tall end are walls wherever they stand higher than a car
 * can climb. A ledge is a level box (rise[0] equals rise[1]). A turntable
 * is a low level disc that spins. A quarter-pipe fills a corner of the
 * tyre wall: the deck curves up towards the wall, steepest at the tyres,
 * and fades out round the corner.
 */
export type SurfaceKind = 'mound' | 'ramp' | 'ledge' | 'turntable' | 'pipe'
export type SurfacePlan = {
  id: string, class: 'solid', kind: SurfaceKind, setPiece: string,
  shape: SolidShape, rise: readonly [number, number],
  /** A mound's level top radius; its slope runs from there down to shape.r. */
  top?: number,
  /**
   * Most upward speed (m/s) a car carries off this surface at a crest. A
   * grass mound holds cars down to a hop; a steel ramp, unset, launches at
   * its full slope.
   */
  launch?: number,
  /** Bots drive across it rather than round it: the turntable and the quarter-pipes. */
  open?: boolean,
  /** A turntable's spin in rad/s, anticlockwise seen from above. */
  spin?: number,
  /** A quarter-pipe's rubber band: it rises over width metres to rise[1] at the wall, fading to the deck over fade metres at its rim. */
  pipe?: { width: number, fade: number, wall: number },
}
/**
 * A boost pad: a flat strip that sets a car heading along it to at least
 * speed (m/s). A spring pad (lift set) instead hops the car up at lift m/s
 * and sends it along at exactly speed.
 */
export type PadPlan = {
  id: string, class: 'solid', setPiece: string, x: number, z: number, hx: number, hz: number, yaw: number, speed: number,
  lift?: number,
}
/**
 * A vertical loop ridden on rails. A car enters at x/z heading along yaw,
 * goes once round a circle of radius r while the circle moves length
 * metres forward and shift metres sideways (along three's local +x for
 * yaw, the driver's left), and leaves on the deck.
 */
export type LoopPlan = {
  id: string, class: 'solid', setPiece: string, x: number, z: number, yaw: number, r: number, length: number, shift: number,
}
/** The named set-pieces of the town (opus.md section 3, eight in all). None wears the tape. */
export type SetPiecePlan = { id: string, class: 'solid', name: readonly [english: string, icelandic: string] }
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
  surfaces: readonly SurfacePlan[]
  pads: readonly PadPlan[]
  loop: LoopPlan
  setPieces: readonly SetPiecePlan[]
}

export const unitSize: Readonly<Record<BreakableKind, { w: number, h: number, d: number }>> = {
  crate: { w: 1, h: 1, d: 1 },
  fishCrate: { w: 1.2, h: .6, d: .8 },
  milkCarton: { w: 1, h: 1.6, d: 1 },
  parcel: { w: .9, h: .7, d: .7 },
  pallet: { w: 1.2, h: .3, d: 1 },
  hoop: { w: 3.2, h: 2.8, d: .2 },
  snow: { w: 1.2, h: .8, d: 1 },
  hay: { w: 1.1, h: .55, d: .65 },
  paper: { w: 1.4, h: 1.2, d: .2 },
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
        y: (site.base ?? 0) + level * size.h, w: size.w, h: size.h, d: size.d,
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

// Kassakastalinn: eight three-high towers on a ring round the castle
// mound, with the keep on top. The ring sits half a step off the compass
// points, so the north-south jump runs through two tower gaps, and each
// start slot still has a tower straight ahead (guard G3).
const castleRing = 8.25
/** The castle mound: a round hill with the keep on its level top, sloping down to the tower ring. */
export const mound = { top: 2.6, r: 6.6, height: 3 }
const castle: SitePlan[] = [
  { ...site('castle-keep', 'crate', 'castle', 0, 0, 2, 2, 3), base: mound.height },
  ...Array.from({ length: 8 }, (_, i) => {
    const a = (i + .5) * tau / 8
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
  site('post-7', 'parcel', 'post', 19.5, 27.5, 2, 1, 2),
]
// Hlaðan: pallet stacks in front of the barn wall on the south-west flat.
const barn: SitePlan[] = [
  site('barn-0', 'pallet', 'barn', -14, 25, 1, 1, 5),
  site('barn-1', 'pallet', 'barn', -19, 22, 1, 1, 5),
  site('barn-2', 'pallet', 'barn', -24, 18, 1, 1, 5),
  site('barn-3', 'pallet', 'barn', -12, 31, 1, 1, 5),
  site('barn-4', 'pallet', 'barn', -18, 30, 1, 1, 5),
  site('barn-5', 'pallet', 'barn', -29, 13, 1, 1, 5),
  site('barn-7', 'pallet', 'barn', -17, 36, 1, 1, 5),
  site('barn-8', 'pallet', 'barn', -6, 35, 1, 1, 5),
]
// A loose line of crates leads drivers across the north flat; the loop
// runs along its wall.
const north: SitePlan[] = [
  site('north-0', 'crate', 'north', -16, -27, 2),
  site('north-1', 'crate', 'north', -6, -30, 2),
  site('north-2', 'crate', 'north', 6, -30, 2),
  site('north-3', 'crate', 'north', 16, -27, 2),
  site('north-4', 'crate', 'north', -22, -20),
  site('north-5', 'crate', 'north', 22, -20),
  // Where the loop sets a car down and rolls it out.
  site('north-6', 'crate', 'north', -14, -36.5, 3),
]
const south: SitePlan[] = [
  // Where the northbound jump lands and rolls out.
  site('barn-9', 'pallet', 'barn', 0, 34, 1, 1, 5),
]

// Stökkpallurinn: the big jump runs north-south over the castle. A boost
// pad at the foot of each steel ramp sends a car up it at jump speed; it
// flies through a taped paper hoop, over the keep on the mound, through
// the second hoop and down the far ramp. Ramps, mound and pads are solid
// and untaped; only the hoops and the keep break.
// Each ramp runs from its foot up onto the mound's level top.
const rampFoot = 14, rampTop = mound.top, rampHalf = 1.8, rampRise = mound.height
/** Hoops hang over the top of each ramp, just above a car driving up it. */
export const hoopAt = 4, hoopBase = 2.7
const hoops: SitePlan[] = [
  { ...site('castle-hoop-north', 'hoop', 'castle', 0, -hoopAt), base: hoopBase },
  { ...site('castle-hoop-south', 'hoop', 'castle', 0, hoopAt), base: hoopBase },
]
function ramp(id: string, setPiece: string, foot: { x: number, z: number }, top: { x: number, z: number },
  half: number, rise: readonly [number, number]): SurfacePlan {
  const dx = top.x - foot.x, dz = top.z - foot.z, length = Math.hypot(dx, dz)
  // Local +z runs from the foot up to the top: three's rotation.y maps it to (sin, cos).
  return { id, class: 'solid', kind: 'ramp', setPiece, rise,
    shape: { kind: 'box', x: (foot.x + top.x) / 2, z: (foot.z + top.z) / 2, hx: half, hz: length / 2,
      yaw: Math.atan2(dx, dz), height: Math.max(...rise) } }
}
const surfaces: SurfacePlan[] = [
  { id: 'castle-mound', class: 'solid', kind: 'mound', setPiece: 'castle', rise: [0, mound.height], top: mound.top, launch: 3,
    shape: { kind: 'circle', x: 0, z: 0, r: mound.r, height: mound.height } },
  ramp('jump-ramp-north', 'big-jump', { x: 0, z: -rampFoot }, { x: 0, z: -rampTop }, rampHalf, [0, rampRise]),
  ramp('jump-ramp-south', 'big-jump', { x: 0, z: rampFoot }, { x: 0, z: rampTop }, rampHalf, [0, rampRise]),
]
/** Speed a boost pad gives: enough to clear the whole jump from a standstill on the pad. */
export const padSpeed = 21
const pads: PadPlan[] = [
  // Each pad points up its ramp, towards the castle.
  { id: 'jump-pad-north', class: 'solid', setPiece: 'big-jump', x: 0, z: -(rampFoot + 1.25), hx: rampHalf, hz: 1.75, yaw: 0, speed: padSpeed },
  { id: 'jump-pad-south', class: 'solid', setPiece: 'big-jump', x: 0, z: rampFoot + 1.25, hx: rampHalf, hz: 1.75, yaw: Math.PI, speed: padSpeed },
]
// Lykkjan: a steel loop along the north wall. Its boost pad tops any car
// up to loop speed; the ride runs on rails, so it always goes round. It
// enters heading west on the open side and leaves one lane nearer the
// wall, straight into the north crates.
export const loop: LoopPlan = { id: 'loop', class: 'solid', setPiece: 'loop', x: 7.5, z: -35.2, yaw: -Math.PI / 2, r: 4.5, length: 12, shift: -2.2 }
/** Half the width of the loop's running surface. */
export const loopLane = 1.5
const loopPad: PadPlan = { id: 'loop-pad', class: 'solid', setPiece: 'loop', x: loop.x + 1.75, z: loop.z, hx: loopLane, hz: 1.75, yaw: loop.yaw, speed: padSpeed }
// Hringekjan: a bright blue disc beside the dairy, low enough to drive onto
// from anywhere, that turns whoever is on it and slings them outward.
// It leaves a full car's width to the castle towers and the dairy rows,
// so whoever it slings off always drives free.
const turntable: SurfacePlan = { id: 'turntable', class: 'solid', kind: 'turntable', setPiece: 'turntable', rise: [.2, .2], open: true, spin: .9,
  shape: { kind: 'circle', x: 16.5, z: -1, r: 5.5, height: .2 } }
// Gormapallar: a hay loft along the barn's south-west wall. Two spring pads
// in front of it hop a car facing the wall up onto the loft, where taped
// pallets wait; it leaves by driving off the edge. Units up there are out
// of reach from the deck.
const sw = { t: { x: Math.SQRT1_2, z: Math.SQRT1_2 }, n: { x: -Math.SQRT1_2, z: Math.SQRT1_2 } }
const onSouthWest = (t: number, n: number) => ({ x: round(sw.t.x * t + sw.n.x * n), z: round(sw.t.z * t + sw.n.z * n) })
export const loftHeight = 1.6
const loftFace = 34.5, loftAt = onSouthWest(-7.2, (loftFace + apothem) / 2)
const loft: SurfacePlan = { id: 'barn-loft', class: 'solid', kind: 'ledge', setPiece: 'springs', rise: [loftHeight, loftHeight],
  shape: { kind: 'box', x: loftAt.x, z: loftAt.z, hx: 5, hz: (apothem - loftFace) / 2, yaw: -Math.PI / 4, height: loftHeight } }
const loftSites: SitePlan[] = [-9.7, -4.7].map((t, i) => {
  const at = onSouthWest(t, 36.6)
  return { ...site('barn-loft-' + i, 'pallet', 'barn', at.x, at.z, 1, 1, 5), base: loftHeight }
})
const springs: PadPlan[] = [-9.7, -4.7].map((t, i) => {
  const at = onSouthWest(t, loftFace - 2.8)
  return { id: 'spring-' + i, class: 'solid', setPiece: 'springs', x: at.x, z: at.z, hx: 1.2, hz: 1.2, yaw: -Math.PI / 4, speed: 6.5, lift: 11 }
})
// Hálfpípurnar: rubber quarter-pipes in four corners of the tyre wall.
// The deck curves up towards the tyres, so a car rides up the wall, leans
// right over and rolls back down into the town.
const corner = (k: number) => {
  const a = Math.PI / 8 + k * tau / 8, r = apothem / Math.cos(Math.PI / 8)
  return { x: round(r * Math.cos(a)), z: round(r * Math.sin(a)) }
}
export const pipeRise = 2.8
const pipes: SurfacePlan[] = [0, 1, 4, 7].map(k => ({
  id: 'pipe-' + k, class: 'solid' as const, kind: 'pipe' as const, setPiece: 'pipes', rise: [0, pipeRise] as const, open: true,
  pipe: { width: 5, fade: 2.5, wall: apothem }, shape: { kind: 'circle' as const, ...corner(k), r: 6.5, height: pipeRise },
}))
const setPieces: SetPiecePlan[] = [
  { id: 'castle', class: 'solid', name: ['Crate Castle', 'Kassakastalinn'] },
  { id: 'big-jump', class: 'solid', name: ['Big Jump', 'Stökkpallurinn'] },
  { id: 'conveyor', class: 'solid', name: ['Conveyor', 'Færibandið'] },
  { id: 'plane', class: 'solid', name: ['The Plane', 'Flugvélin'] },
  { id: 'loop', class: 'solid', name: ['The Loop', 'Lykkjan'] },
  { id: 'turntable', class: 'solid', name: ['Turntable', 'Hringekjan'] },
  { id: 'springs', class: 'solid', name: ['Spring Pads', 'Gormapallar'] },
  { id: 'pipes', class: 'solid', name: ['Banked Corners', 'Hálfpípurnar'] },
]

const solids: SolidPlan[] = [
  ...walls,
  pillar('harbour-bollard-0', 'bollard', 'harbour', -29.5, -15.5, .4, 1),
  pillar('harbour-bollard-1', 'bollard', 'harbour', -29.5, 10, .4, 1),
  // Solids near the wall stand flush against it: a gap a car fits into but
  // cannot turn in is a trap.
  box('harbour-nets', 'netRack', 'harbour', -39.1, 8, .4, 2.6, 2.2),
  box('harbour-wall', 'paintedWall', 'harbour', -20, -17, 3, .5, 1.6),
  box('dairy-tanker', 'milkTanker', 'dairy', 38.4, -8, 1.3, 3.4, 2.8),
  box('dairy-wall', 'paintedWall', 'dairy', 20, 12.5, 3, .5, 1.6),
  box('post-tower', 'postTower', 'post', 10, 24.5, 1, 1, 4.5),
  // The belt reaches 4.2 m into the town from the south-east flat, so a car
  // sliding along that wall meets a full obstacle rather than a small step.
  box('post-conveyor', 'conveyor', 'post', 27.86, 27.86, 1.1, 3.6, 1.1, Math.PI / 4),
  box('barn-wall', 'barnWall', 'barn', -32.8, 22.6, 5, .5, 3.2, -Math.PI / 4),
  box('barn-red-wall', 'paintedWall', 'barn', -7.5, 27, .5, 3, 1.6),
  // Off the jump's run-out and out of every start slot's view.
  box('north-wall', 'paintedWall', 'north', 13, -23.5, 2.5, .5, 1.6),
  // The loop's frame: everything between its mouth and its exit, out to
  // the tyres, so nothing drives under the track.
  loopFrame(),
]
function loopFrame(): SolidPlan {
  // Along the loop from just past its mouth to just short of its exit;
  // across it from the open edge of the entry lane out to the north tyres.
  const from = 1.2, to = loop.length - 1.2, near = loopLane + .1, far = -(apothem + loop.z)
  const along = (from + to) / 2, side = (near + far) / 2, ux = Math.sin(loop.yaw), uz = Math.cos(loop.yaw)
  const sx = Math.cos(loop.yaw), sz = -Math.sin(loop.yaw)
  return box('loop-frame', 'loopFrame', 'north', round(loop.x + ux * along + sx * side), round(loop.z + uz * along + sz * side),
    (near - far) / 2, (to - from) / 2, 2 * loop.r + .5, loop.yaw)
}

const prizes: PrizePlan[] = [0, 1, 2, 3].map(i => {
  const a = Math.PI / 4 + i * tau / 4
  return { id: 'prize-' + i, class: 'prize' as const, x: round(19 * Math.sin(a)), z: round(-19 * Math.cos(a)) }
})

// Each slot faces the centre with a castle tower straight ahead.
const starts: StartPlan[] = Array.from({ length: 8 }, (_, slot) => {
  const a = (slot + .5) * tau / 8, r = 21
  return { slot, x: round(r * Math.sin(a)), z: round(-r * Math.cos(a)), yaw: wrap(a + Math.PI) }
})
function wrap(r: number) { return r - tau * Math.floor((r + Math.PI) / tau) }

export const townPlan: TownPlan = {
  apothem, wallThickness, wallHeight: 1.2,
  solids, sites: [...castle, ...harbour, ...dairy, ...post, ...barn, ...loftSites, ...north, ...south, ...hoops], prizes, starts,
  conveyor: { id: 'post-conveyor', from: { x: 27.58, z: 27.58 }, to: { x: 25.46, z: 25.46 }, width: 1.6 },
  plane: { id: 'plane', altitude: 22, speed: 30 },
  surfaces: [...surfaces, turntable, loft, ...pipes], pads: [...pads, loopPad, ...springs], loop, setPieces,
}

/** Every unit box in plan order: sites in order, each bottom level first. */
export function townUnits(plan: TownPlan = townPlan) {
  return plan.sites.flatMap((s, i) => siteUnits(s, i))
}
