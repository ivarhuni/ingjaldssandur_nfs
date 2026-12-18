import { circuitCards, courseGeneration } from './family-circuits'
import type { PieceSpec } from './set-piece'
import { isRacingTrack } from './tracks'
import type { Track } from './types'

export { courseGeneration }

export type Plan = ReadonlyArray<readonly [east: number, south: number]>
export type RowLine = 'cogs' | 'centre' | 'left' | 'right' | 'split' | 'bank'
export type BadgeMotif = 'roof' | 'bunting' | 'shell' | 'lava' | 'flower' | 'churn' | 'lantern' | 'post' | 'turf' | 'kite' | 'plane'

// A set-piece on the base road, in lap metres. Badges, anchors and tests
// refer to it by id, never by its index in the lap.
export type CoursePiece = PieceSpec

// Item rows. The even form runs from `first` to `clear` metres before the
// line at one pitch; the placed form lists every row's station, in lap
// order. Left and right rows reserve the quick branch of a fork unless the
// card lists its forks.
export interface EvenRows {
  readonly first: number
  readonly clear: number
  readonly lines: readonly RowLine[]
}
export interface RowStation {
  readonly distance: number
  readonly line: RowLine
}
export interface PlacedRows {
  readonly stations: readonly RowStation[]
}
export type CourseRows = EvenRows | PlacedRows

// A fork island in lap metres. `fastSide` is -1 for the left branch.
export interface CourseFork {
  readonly start: number
  readonly end: number
  readonly fastSide: -1 | 1
}

// A person- or animal-shaped prop within 30 m of the road edge, in lap
// metres and metres right of the centreline. A moving prop covers a span.
export interface QuietZone {
  readonly name: string
  readonly start: number
  readonly end: number
  readonly lateral: number
}

// A labelled liberty that lifts one course rule on a stretch of one piece,
// such as a glider's airborne pass over a ruin. Only the buildings rule
// (decision 2.4, rule 15) takes exemptions; the road's own clearance
// still applies there.
export interface CourseExemption {
  readonly rule: 15
  readonly piece: string
  readonly start: number
  readonly end: number
  readonly reason: string
}

// One card per circuit and layout generation. Festival installations are
// fictional and temporary. Shallows are splash runs, not surveyed roads
// through Áin. Plans are local metres [east, south] from the landmark pin
// (docs/geography.md). Rate the tightest sustained turn over 20 m of
// driving (docs/tracks.md).
export interface CourseCard {
  readonly id: string
  readonly plan: Plan
  readonly width: number
  readonly grade?: number
  readonly difficulty: Track['difficulty']
  readonly description: string
  readonly pieces: readonly CoursePiece[]
  readonly rows: CourseRows
  // Explicit fork islands. Without them each left or right row opens one.
  readonly forks?: readonly CourseFork[]
  // Named stations that festival features read, such as 'bell.gate'.
  // courseFeatures below lists the names each feature needs.
  readonly anchors: Readonly<Record<string, number>>
  // Pieces a feature reads by role rather than by id, such as the ramp
  // the bell relay dips under: role → piece id.
  readonly links?: Readonly<Record<string, string>>
  // The badge string hangs over one ramp; the silk game uses another.
  readonly badge: { readonly piece: string, readonly motif: BadgeMotif, readonly offsets: readonly [number, number, number] }
  readonly silk: string
  readonly quiet: readonly QuietZone[]
  readonly exemptions?: readonly CourseExemption[]
  readonly notes?: readonly string[]
}

// The card of a racing circuit. Valley routes and other stages have none,
// even when they share the farm id.
export function courseCard(track: Pick<Track, 'id' | 'at'>): CourseCard | undefined {
  return isRacingTrack(track) ? circuitCards[track.id] : undefined
}

function card(id: string): CourseCard {
  const known = circuitCards[id]
  if (!known) throw new Error(`No course card for ${id}`)
  return known
}

// Strict lookups for tests and tools; they throw on a missing name. A
// feature reads through featureAnchor and featureLink instead.
export function courseAnchor(id: string, name: string): number {
  const station = card(id).anchors[name]
  if (station === undefined) throw new Error(`No anchor ${name} on ${id}`)
  return station
}

export function coursePiece(id: string, piece: string): CoursePiece {
  const found = card(id).pieces.find(p => p.id === piece)
  if (!found) throw new Error(`No piece ${piece} on ${id}`)
  return found
}

// Stations where a blast draws its quiet variant. Empty off the circuits.
export function courseQuietZones(track: Pick<Track, 'id' | 'at'>): readonly QuietZone[] {
  return courseCard(track)?.quiet ?? []
}

// The anchors and linked pieces each festival feature reads. A card that
// lacks one of them races without that feature (featureReady), and
// courseProblems names the gap so tests fail before the card ships.
export const courseFeatures = {
  'brekka.kites': {track: 'brekka', anchors: ['sheep.kites']},
  'brekka.bell': {track: 'brekka', anchors: ['bell.call', 'bell.gate'], links: ['bell.ramp']},
  'astun.garden': {track: 'astun', anchors: ['garden.open', 'garden.choose', 'garden.peak', 'garden.close']},
  'saebol.whales': {track: 'saebol', anchors: ['whale.surface', 'whale.balloons']},
  'saebol.shell': {track: 'saebol', anchors: ['shell.kite']},
  'hraun.mitten': {track: 'hraun', anchors: ['mitten.farmer', 'mitten.catch', 'mitten.drop']},
  'vonarland.lanterns': {track: 'vonarland', anchors: ['lanterns.wake', 'lanterns.row', 'lanterns.garden', 'lanterns.end']},
  'saebol-1.gulls': {track: 'saebol-1', anchors: ['gulls.line']},
  'saebol-1.windsocks': {track: 'saebol-1', anchors: ['windsocks']},
  'alfadalur.mobile': {track: 'alfadalur', anchors: ['stars.mobile']},
  'alfadalur.lift': {track: 'alfadalur', anchors: ['star.pickup', 'star.deliver']},
  'saebol-3.parade': {track: 'saebol-3', anchors: ['parade.meadow', 'parade.view', 'parade.wagon'], links: ['parade.ford']},
  'villingadalur.mobiles': {track: 'villingadalur', anchors: ['terns.mobiles']},
  'villingadalur.tern': {track: 'villingadalur', anchors: ['tern.start', 'tern.launch', 'tern.finish']},
  'hals.balloons': {track: 'hals', anchors: ['balloons']},
  'hals.kite': {track: 'hals', anchors: ['kite.start', 'kite.end']},
  'airport.formation': {track: 'airport', anchors: ['formation.feathers', 'formation.start', 'formation.end']},
  'airport.airshow': {track: 'airport', anchors: ['airshow.mast', 'airshow.leave', 'formation.start', 'formation.end']},
} as const satisfies Readonly<Record<string, {
  readonly track: string, readonly anchors: readonly string[], readonly links?: readonly string[]
}>>

type Features = typeof courseFeatures
export type CourseFeature = keyof Features
export type FeatureAnchor<F extends CourseFeature> = Features[F]['anchors'][number]
export type FeatureLink<F extends CourseFeature> = Features[F] extends { readonly links: readonly (infer L extends string)[] } ? L : never

const needs = (feature: CourseFeature): { anchors: readonly string[], links: readonly string[] } => {
  const need: { anchors: readonly string[], links?: readonly string[] } = courseFeatures[feature]
  return {anchors: need.anchors, links: need.links ?? []}
}
const linked = (card: CourseCard, role: string) => {
  const id = card.links?.[role]
  return id === undefined ? undefined : card.pieces.find(p => p.id === id)
}

// Whether a card holds everything a feature reads.
export function cardHasFeature(card: CourseCard, feature: CourseFeature): boolean {
  const {anchors, links} = needs(feature)
  return card.id === courseFeatures[feature].track && anchors.every(name => Number.isFinite(card.anchors[name])) &&
    links.every(role => linked(card, role) !== undefined)
}

// Whether the raced card holds everything a feature reads. A race, stage or
// festival builds the feature only when this holds.
export function featureReady(feature: CourseFeature): boolean {
  const raced = circuitCards[courseFeatures[feature].track]
  return !!raced && cardHasFeature(raced, feature)
}

// A station a feature reads on the raced card; NaN when the card lacks it,
// so a module can read it at load and the feature stays unbuilt.
export function featureAnchor<F extends CourseFeature>(feature: F, name: FeatureAnchor<F>): number {
  return circuitCards[courseFeatures[feature].track]?.anchors[name] ?? NaN
}

// A piece a feature reads by role on the raced card, if the card has it.
export function featureLink<F extends CourseFeature>(feature: F, role: FeatureLink<F>): CoursePiece | undefined {
  const raced = circuitCards[courseFeatures[feature].track]
  return raced && linked(raced, role)
}

// Everything on a card that a feature, the badge or the rows would miss,
// each naming the card and the anchor, link or piece. Empty for a sound
// card. Lap geometry is for the course rules.
export function courseProblems(card: CourseCard): string[] {
  const problems: string[] = []
  const fail = (text: string) => problems.push(card.id + ': ' + text)
  const read = new Set<string>()
  for (const feature of Object.keys(courseFeatures) as CourseFeature[]) {
    if (courseFeatures[feature].track !== card.id) continue
    const {anchors, links} = needs(feature)
    for (const name of anchors) {
      read.add(name)
      if (!Number.isFinite(card.anchors[name])) fail(`${feature} needs anchor ${name}`)
    }
    for (const role of links) {
      const id = card.links?.[role]
      if (id === undefined) fail(`${feature} needs link ${role}`)
      else if (!linked(card, role)) fail(`link ${role} names ${id}, which is not a piece on the card`)
    }
  }
  for (const name of Object.keys(card.anchors)) if (!read.has(name)) fail(`anchor ${name} is read by no feature`)
  for (const [what, id] of [['badge', card.badge.piece], ['silk', card.silk]] as const) {
    const piece = card.pieces.find(p => p.id === id)
    if (!piece) fail(`${what} names ${id}, which is not a piece on the card`)
    else if (piece.kind !== 'air') fail(`${what} names ${id}, which is not a jump`)
  }
  const ids = card.pieces.map(p => p.id)
  for (const id of ids.filter((id, i) => ids.indexOf(id) !== i)) fail(`piece ${id} appears twice`)
  const rows = card.rows
  if ('stations' in rows) {
    if (!rows.stations.length) fail('no item rows')
    rows.stations.forEach(({distance}, i) => {
      if (!Number.isFinite(distance) || (i && !(distance > rows.stations[i - 1].distance)))
        fail(`row ${i + 1} at ${distance} m is out of lap order`)
    })
  } else if (rows.lines.length < 2) fail('an even row grid needs two rows')
  card.forks?.forEach(({start, end, fastSide}, i) => {
    if (!(start < end) || (i && !(start >= card.forks![i - 1].end)) || Math.abs(fastSide) !== 1)
      fail(`fork ${start}-${end} m is out of order or has no fast side`)
  })
  return problems
}
