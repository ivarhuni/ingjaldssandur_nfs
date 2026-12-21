// Regenerate from the rendered terrain and current circuit cards with
// node --import tsx scripts/open-verges.ts > open-verge-data.tmp && mv open-verge-data.tmp src/open-verge-data.ts
import { airstrip, runwayFraction } from '../src/airstrip'
import type { CourseCard } from '../src/course-cards'
import { courseGenerations } from '../src/family-circuits'
import { parcels } from '../src/farm-parcels'
import { cardForks } from '../src/race-stunts'
import { terrainFor } from '../src/terrain-height'
import { circuit, tracks } from '../src/tracks'
import type { Track } from '../src/types'

// Artistic limits in extra metres. Broad in the valley and on the sprint,
// shorter on the steep runs and between the hairpins of Sæból 3.
const reach: Record<string, number> = {
  brekka: 32, astun: 42, saebol: 32, hraun: 24, vonarland: 36, 'saebol-1': 31,
  alfadalur: 28, 'saebol-3': 21, villingadalur: 26, hals: 23, airport: 42,
}
type Side = -1 | 1
type Range = { start: number, end: number, lateral: number, margin: number }

// Keep the fixed festival props on their original lines. A lateral limit
// still allows the inside portion of the field when a mast is well back.
function obstacles(card: CourseCard, length: number) {
  const zones: Range[] = []
  function reserve(start: number, end: number, lateral = 0, margin = 7) {
    zones.push({ start, end, lateral, margin })
  }
  reserve(0, 50)
  reserve(length - 50, length)
  for (const p of card.pieces) reserve(p.start - 34, p.start + p.span + 20)
  for (const f of cardForks(card, length)) reserve(f.start - 42, f.end + 18)
  for (const q of card.quiet) reserve(q.start - 17, q.end + 17, q.lateral, 9)
  const a = card.anchors
  const post = (s: number, x: number) => reserve(s - 17, s + 17, x)
  switch (card.id) {
    case 'astun':
      // Pinwheel garden masts, from race-festival-meadow.
      for (const [d, x] of [[55,29], [99,-30], [150,31], [177,-26]]) post(a['garden.peak'] + d, x)
      break
    case 'vonarland':
      reserve(a['lanterns.garden'] - 14, a['lanterns.garden'] + 14)
      break
    case 'saebol-1':
      // The first cod windsock reaches 18.5 m back towards the road.
      // Its trailing silk can dip below cab height above the rising bank.
      reserve(a.windsocks - 24, a.windsocks + 24, 10)
      break
    case 'alfadalur':
      for (const x of [-35, 35]) post(a['stars.mobile'], x)
      break
    case 'saebol-3':
      reserve(a['parade.meadow'] - 24, a['parade.meadow'] + 24, -25, 16)
      break
    case 'villingadalur':
      // The pennants and the windsock in tern-race-art stand on both banks.
      post(a['tern.start'], 10.8)
      post(a['tern.launch'], -21.7)
      for (const x of [-10.25, 10.25]) post(a['tern.finish'], x)
      post(a['tern.finish'] + 70, 14)
      break
    case 'hals':
      reserve(a['kite.end'] + 4, a['kite.end'] + 56, -24)
      for (const [d, x] of [[0,30], [35,-33], [113,43]]) post(a.balloons + d, x)
      break
    case 'airport':
      // Gate, windsock, site board and distance boards remain in place.
      // The first two pairs of air race pylons move with the runway lights.
      reserve(0, 80)
      reserve(0, 108, -15)
      reserve(345, airstrip.length - airstrip.start + 30)
      reserve(length - airstrip.start - 24, length)
      break
  }
  return zones
}

// In addition to terrain.inYard (including Brekka's extended garden), reserve
// the ruins that have no level building pad, Sæból's hedge and fence and
// the church's enclosed lawn.
function footprints(track: Track) {
  const near: { x: number, z: number, radius: number }[] = []
  for (const [name, lat, lon, , width, depth, , dx = 0, dz = 0] of parcels) {
    if (!['church', 'saebol', 'cellar', 'walls', 'footing'].includes(name)) continue
    const radius = name === 'saebol' ? 36 : name === 'church' ? 24 : Math.hypot(width, depth) * .5 + Math.hypot(dx, dz) + 8
    near.push({ x: (lon - track.lon) * 45400, z: (track.lat - lat) * 111500, radius })
  }
  return (x: number, z: number) => near.some(p => (x - p.x) ** 2 + (z - p.z) ** 2 < p.radius ** 2)
}

function survey(track: Track, card: CourseCard) {
  const land = terrainFor(track)
  const protectedPlot = footprints(track)
  const mast = land.runway.at(airstrip.start + 63, 22)
  const zones = obstacles(card, track.length)
  const shoulder = track.width * .5 + 1.19
  // Mirror the spacing of road.ts bridge sections. Its longest deck extends
  // six chords on either side of a local water minimum. Leave three more.
  const count = Math.ceil(track.length / 4)
  for (let i = 0; i < count; i++) {
    const s = i * track.length / count
    const { x, z } = track.at(s).position
    if (land.nearbyRiver(x, z) <= 2.4) zones.push({start:s-38, end:s+38, lateral:0, margin:0})
  }
  return (s: number, side: Side) => {
    const runway = runwayFraction(track, s)
    const base = shoulder + (airstrip.width * .5 - shoulder) * runway
    let cap = reach[track.id]
    for (const p of zones) {
      if (s < p.start || s > p.end || side * p.lateral < 0) continue
      cap = Math.min(cap, side * p.lateral - base - p.margin)
      if (cap <= 0) return 0
    }
    const { position, right, curvature } = track.at(s)
    // Preserve at least 45% of the centreline's local radius. Lines on
    // adjacent hairpins must remain distinct in plan as well as height.
    cap = Math.min(cap, .54 / Math.abs(curvature) - base)
    if (cap <= 0) return 0
    const dx = right.x * side, dz = right.z * side
    // Roadside guardrails protect the banks even where a river merely
    // approaches the course. Do not open through their end sections.
    if (land.nearbyRiver(position.x + dx * (base + .54), position.z + dz * (base + .54)) < 16) return 0
    const h = land.height
    for (let i = 0; i <= cap + 4; i++) {
      const offset = base + i, x = position.x + dx * offset, z = position.z + dz * offset
      const y = h(x, z)
      const forbidden = y < .8 || land.nearbyRiver(x, z) < 11 || land.inYard(x, z, 6) || protectedPlot(x, z)
        || (!runway && land.stripOffset(x, z) < 6) || land.nearbyRoad(x, z) < offset - .18
        || (x - mast.x) ** 2 + (z - mast.z) ** 2 < 9 ** 2
      // Grade on the same triangles the renderer draws, over a tyre's
      // approach from either direction. Stop before the first steep bank.
      const sx = Math.max(Math.abs(h(x - 1, z) - y), Math.abs(h(x + 1, z) - y))
      const sz = Math.max(Math.abs(h(x, z - 1) - y), Math.abs(h(x, z + 1) - y))
      if (forbidden || sx * sx + sz * sz > .25 ** 2) return Math.max(0, i - 4)
    }
    return cap
  }
}

// Six metre knots in fifths of a metre. Each contributes across a 24 m
// interval. Bound every knot by the minimum measured over its entire support,
// including both ends. An eight-unit rise gives a maximum slope of 1 in 3.75.
function controls(length: number, available: (s: number) => number) {
  const samples = Array.from({ length: Math.ceil(length) }, (_, i) => available(i))
  const values: number[] = []
  for (let centre = 0; centre < length; centre += 6) {
    let limit = Infinity
    for (let d = centre - 12; d <= centre + 12; d++) limit = Math.min(limit, samples[d] ?? 0)
    values.push(Math.floor(5 * limit))
  }
  for (let i = 1; i < values.length; i++) values[i] = Math.min(values[i], values[i-1] + 8)
  for (let i = values.length - 2; i >= 0; i--) values[i] = Math.min(values[i], values[i+1] + 8)
  // Omit isolated slivers that are too short for a meaningful excursion.
  for (let i = 0; i < values.length;) {
    if (!values[i]) { i++; continue }
    const start = i
    let peak = 0
    while (values[i]) peak = Math.max(peak, values[i++])
    if (peak < 36 || i - start < 13) values.fill(0, start, i)
  }
  return values
}

// A linear ramp is exactly recoverable from its ends. Keep only stations
// where the slope changes. Both ends of each lap are implicitly zero.
function corners(values: number[]) {
  const out: number[] = []
  for (let i = 1; i < values.length - 1; i++) {
    if (values[i-1] + values[i+1] !== 2 * values[i]) out.push(i, values[i])
  }
  return out
}

// The gaps after the second Samkomuhúsið bridge and first Flugvöllur
// jump fit a round trip but not 13 six-metre controls plus their supports.
// Expand from those two landmarks in quarter metres. Require 12 m clear
// across the whole strip, enough for the untapered triangle even at 90 m.
// Bank 0 means that both sides must clear the same survey.
function shortField(card: CourseCard, available: (s: number, side: Side) => number, sides: number[][]) {
  const site = card === courseGenerations.vonarland.v4 ? [928, 1] as const
    : card === courseGenerations.airport.v4 ? [1560, 0] as const : undefined
  if (!site) return
  const [station, bank] = site
  const clear = (s: number) => available(s, 1) >= 12 && (bank === 1 || available(s, -1) >= 12)
  let start = station, end = station
  while (clear(start - .25)) start -= .25
  while (clear(end + .25)) end += .25
  if (!clear(station) || end - start <= 67 || end - start > 90)
    throw new Error(card.id + ' short field needs a new survey')
  for (const line of bank === 1 ? [sides[1]] : sides) {
    if (line.slice(Math.floor(start / 6) - 1, Math.floor(end / 6) + 3).some(v => v))
      throw new Error(card.id + ' short field overlaps a regular opening')
  }
  return [start, end, bank] as const
}

function profile(site: Track, card: CourseCard) {
  const { plan, width, grade, difficulty, description } = card
  const track = circuit({ ...site, width, difficulty, description }, plan, grade)
  const available = survey(track, card)
  const sides = ([-1, 1] as const).map(side => controls(track.length, d => available(d, side)))
  console.error(card.id, Math.round(track.length), sides.map(v => [Math.max(...v) / 5, v.filter(x => x >= 40).length * 6]))
  return [Math.round(track.length * 1000), corners(sides[0]), corners(sides[1]), shortField(card, available, sides)] as const
}

console.log('// Generated by scripts/open-verges.ts. Lap millimetres followed by left and right.\n// Each side lists changes of slope as pairs of six-metre knot index and width in fifths of a metre.')
console.log('// Optional short field in lap metres. Bank 0 opens both sides, 1 only the right.')
console.log('export type ShortField = [start: number, end: number, bank: 0 | 1]')
console.log('export const vergeData: Record<string, [number, number[], number[], ShortField?]> = {')
for (const site of tracks) {
  const editions = courseGenerations[site.id]
  for (const card of [editions.v4, editions.v5]) {
    if (!card) continue
    const [length, left, right, field] = profile(site, card)
    console.log("  '" + site.id + (card === editions.v4 ? '4' : '5') + "': [" + length + ',')
    for (const side of [left, right]) {
      console.log('    [')
      for (let k = 0; k < side.length; k += 30) console.log('      ' + side.slice(k, k + 30) + ',')
      const detail = field ? ', [' + field.join(', ') + ']' : ''
      console.log(side === right ? '    ]' + detail + '],' : '    ],')
    }
  }
}
console.log('}')
