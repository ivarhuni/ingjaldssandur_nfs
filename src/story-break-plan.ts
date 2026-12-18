// Placements for the Saga's breakables (decision X1 to X8). The Saga reuses
// Karmageddon's kit: each mission lists its taped sites in world metres with
// a yaw, and this module lays them out as a crate-town plan the arena's
// Breakables can run. Site i sits alone at plan x = i * planStride, axis
// aligned, so one touch in plan space can only ever meet one site and the
// arena's axis-aligned unit boxes keep their meaning in any heading.
// Pure: no three.js, no DOM and no clock.
import { siteExtent, type BreakableKind, type SitePlan, type TownPlan } from './arena-town-plan'
import { lintProps, type PropDeclaration } from './arena-signal'

/** The toy materials of Fable's rule 1: things made to be knocked down. */
export type ToyMaterial = 'snow' | 'hay' | 'cardboard' | 'paper' | 'sand' | 'wood' | 'ice'

/**
 * The allow-list: every arena kind the Saga may place and the toy it is
 * made of. Every arena kind is either here or in storyKindExclusions.
 */
export const storyKindMaterial: Readonly<Partial<Record<BreakableKind, ToyMaterial>>> = {
  crate: 'wood', fishCrate: 'wood', pallet: 'wood', parcel: 'cardboard', milkCarton: 'cardboard',
  snow: 'snow', hay: 'hay', paper: 'paper',
}
/** Arena kinds the Saga never places, each with its reason. */
export const storyKindExclusions: Readonly<Partial<Record<BreakableKind, string>>> = {
  hoop: 'a set-piece of the arena jump: a paper sheet hung over the ramps for cars in the air, '
    + 'and no Saga mission places one (story decision X4 lists what wears tape)',
}
export const allowedKind = (kind: string) => Object.prototype.hasOwnProperty.call(storyKindMaterial, kind)
export const kindMaterial = (kind: string): ToyMaterial => storyKindMaterial[kind as BreakableKind] ?? 'wood'

/** X8: no site within this many metres of a person or animal zone. */
export const zoneClearance = 12
/** X3: the break corridor round every site, where tape yellow is reserved. */
export const corridorRadius = 30
/** Sites stand at least this far apart (footprint to footprint), so a vehicle meets one at a time. */
export const siteSpacing = 4
/** Plan-space distance between sites; far beyond any footprint and reach. */
export const planStride = 256

/**
 * One taped site in the valley: a stack or row of identical units, its
 * centre in world metres and its yaw as three's rotation.y (local +x maps
 * to (cos, -sin), local +z to (sin, cos)). Local z is the site's depth.
 * Someone always invites it on the radio before the first one (X7).
 */
export type StorySite = {
  id: string, kind: BreakableKind, x: number, z: number, yaw: number,
  across: number, deep: number, levels: number, invitedBy: string,
}
/** A person or animal stands inside this circle; nothing breaks near it. */
export type StoryZone = { id: string, x: number, z: number, r: number }
export type StoryBreakPlan = { mission: string, sites: readonly StorySite[], zones: readonly StoryZone[] }
/** A solid that stands in the valley during the mission, for the X3 lint. */
export type ValleySolid = { id: string, x: number, z: number, colours: readonly (string | number)[] }

/** The yaw that lays a site's depth along a road whose heading is yaw (forward (sin, -cos)). */
export const acrossRoad = (heading: number) => Math.PI - heading

/** World point to a site's local frame. */
export function toLocal(site: Pick<StorySite, 'x' | 'z' | 'yaw'>, x: number, z: number) {
  const c = Math.cos(site.yaw), s = Math.sin(site.yaw), dx = x - site.x, dz = z - site.z
  return { x: dx * c - dz * s, z: dx * s + dz * c }
}
/** A local point of a site to world metres. */
export function toWorld(site: Pick<StorySite, 'x' | 'z' | 'yaw'>, lx: number, lz: number) {
  const c = Math.cos(site.yaw), s = Math.sin(site.yaw)
  return { x: site.x + lx * c + lz * s, z: site.z - lx * s + lz * c }
}
/** A local direction of a site to world, and back. */
export function dirToWorld(site: Pick<StorySite, 'yaw'>, dx: number, dz: number) {
  const c = Math.cos(site.yaw), s = Math.sin(site.yaw)
  return { x: dx * c + dz * s, z: -dx * s + dz * c }
}
export function dirToLocal(site: Pick<StorySite, 'yaw'>, dx: number, dz: number) {
  const c = Math.cos(site.yaw), s = Math.sin(site.yaw)
  return { x: dx * c - dz * s, z: dx * s + dz * c }
}

/** The arena plan of a mission: site i at (i * planStride, 0), no solids, nothing restocked. */
export function storyTownPlan(plan: StoryBreakPlan): TownPlan {
  const sites: SitePlan[] = plan.sites.map((s, i) => ({
    id: s.id, class: 'breakable', kind: s.kind, district: 'north', source: 'plane',
    x: i * planStride, z: 0, across: s.across, deep: s.deep, levels: s.levels,
  }))
  return {
    apothem: 0, wallThickness: 0, wallHeight: 0, solids: [], sites, prizes: [], starts: [],
    conveyor: { id: 'none', from: { x: 0, z: 0 }, to: { x: 0, z: 0 }, width: 0 },
    plane: { id: 'none', altitude: 0, speed: 0 },
    // Story sites are breakables only: no height set-pieces, so the world stays flat.
    surfaces: [], pads: [], setPieces: [],
    loop: { id: 'none', class: 'solid', setPiece: 'none', x: 0, z: 0, yaw: 0, r: 0, length: 0, shift: 0 },
  }
}

/** Half extents of a site's footprint in its local frame. */
export function storySiteExtent(site: Pick<StorySite, 'kind' | 'across' | 'deep' | 'levels'>) {
  return siteExtent({ id: '', class: 'breakable', district: 'north', source: 'plane', x: 0, z: 0, ...site })
}

/** Distance from a world point to a site's footprint (0 inside). */
export function footprintDistance(site: StorySite, x: number, z: number) {
  const l = toLocal(site, x, z), e = storySiteExtent(site)
  return Math.hypot(Math.max(0, Math.abs(l.x) - e.hx), Math.max(0, Math.abs(l.z) - e.hz))
}

/** Plan problems: kinds, zones (X8), spacing, invitations (X7) and numbers. */
export function lintStoryPlan(plan: StoryBreakPlan) {
  const problems: string[] = []
  const ids = new Set<string>()
  plan.sites.forEach((s, i) => {
    if (ids.has(s.id)) problems.push(s.id + ': duplicate id')
    ids.add(s.id)
    if (!allowedKind(s.kind)) problems.push(s.id + ': kind ' + s.kind + ' is not on the allow-list')
    if (![s.x, s.z, s.yaw].every(Number.isFinite)) problems.push(s.id + ': position is not finite')
    if (![s.across, s.deep, s.levels].every(n => Number.isInteger(n) && n >= 1)) problems.push(s.id + ': bad grid')
    if (!s.invitedBy.trim()) problems.push(s.id + ': nobody invited it')
    // Zones and spacing need the footprint: only an allowed kind has a known unit.
    if (!allowedKind(s.kind)) return
    for (const z of plan.zones) {
      const gap = footprintDistance(s, z.x, z.z) - z.r
      if (gap < zoneClearance) problems.push(s.id + ': ' + gap.toFixed(1) + ' m from zone ' + z.id)
    }
    for (const o of plan.sites.slice(i + 1)) {
      if (!allowedKind(o.kind)) continue
      const gap = siteGap(s, o)
      if (gap < siteSpacing) problems.push(s.id + ': ' + gap.toFixed(1) + ' m from ' + o.id)
    }
  })
  return problems
}

/** Footprint-to-footprint distance of two sites, measured from their corners. */
function siteGap(a: StorySite, b: StorySite) {
  const corners = (s: StorySite) => {
    const e = storySiteExtent(s)
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => toWorld(s, i * e.hx, j * e.hz))
  }
  let gap = Infinity
  for (const p of corners(a)) gap = Math.min(gap, footprintDistance(b, p.x, p.z))
  for (const p of corners(b)) gap = Math.min(gap, footprintDistance(a, p.x, p.z))
  return gap
}

/**
 * X3: inside a break corridor no solid may come within the tape's reserved
 * colour zone. Solids farther than corridorRadius from every site are out
 * of scope. Breakable declarations pass through the arena lint unchanged.
 */
export function corridorLint(plan: StoryBreakPlan, solids: readonly ValleySolid[], props: readonly PropDeclaration[] = []) {
  const near = solids.filter(s => plan.sites.some(site => allowedKind(site.kind) && footprintDistance(site, s.x, s.z) <= corridorRadius))
  return lintProps([...props, ...near.map(s => ({ id: s.id, class: 'solid' as const, colours: s.colours }))])
}
