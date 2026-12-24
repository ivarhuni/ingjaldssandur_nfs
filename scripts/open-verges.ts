// Regenerate from the rendered terrain and current circuit cards with
// node --import tsx scripts/open-verges.ts > open-verge-data.tmp && mv open-verge-data.tmp src/open-verge-data.ts
import { airstrip, runwayFraction } from '../src/airstrip'
import type { CourseCard } from '../src/course-cards'
import { courseGenerations } from '../src/family-circuits'
import { parcels } from '../src/farm-parcels'
import { terrainFor } from '../src/terrain-height'
import { stuntWidth } from '../src/open-track'
import { roughPosts } from '../src/rough-posts'
import { circuit, tracks } from '../src/tracks'
import type { Track } from '../src/types'

// The heath reaches 45 m from the road wherever the land carries a car. What
// closes it is always something one can see: the river, a drop, a yard, the
// other leg of a hairpin, a mast.
const reach = 45
// Steepest ground a car is let onto, metres up for each metre. Gravity does the
// work of the wall there.
const steepest = 1 / 2.2
// Metres in front of a stunt where its two ways part (src/open-track.ts).
const run = 42
type Side = -1 | 1
type Range = { start: number, end: number, lateral: number, margin: number }

// Keep the fixed festival props on their original lines. A lateral limit
// still allows the inside portion of the field when a prop is well back. Single
// masts and tethers close nothing: a car is led round them (src/rough-posts.ts). The
// ground beside a ramp, a ford, a loop or a fork stays open: whoever misses the
// stunt drives round it (src/open-track.ts keeps the two ways apart).
function obstacles(card: CourseCard, length: number) {
  const zones: Range[] = []
  function reserve(start: number, end: number, lateral = 0, margin = 7) {
    zones.push({ start, end, lateral, margin })
  }
  reserve(0, 50)
  reserve(length - 50, length)
  const a = card.anchors
  // What flies over a quiet stretch flies higher than any car. Only its mast stands there.
  const masts = roughPosts(card)
  for (const q of card.quiet) if (!masts.some(p => p.s >= q.start - 1 && p.s <= q.end + 1)) reserve(q.start - 17, q.end + 17, q.lateral, 9)
  switch (card.id) {
    case 'saebol-1':
      // The first cod windsock reaches 18.5 m back towards the road.
      // Its trailing silk can dip below cab height above the rising bank.
      reserve(a.windsocks - 24, a.windsocks + 24, 10)
      break
    case 'saebol-3':
      reserve(a['parade.meadow'] - 24, a['parade.meadow'] + 24, -25, 16)
      break
    case 'hals':
      reserve(a['kite.end'] + 4, a['kite.end'] + 56, -24)
      break
    case 'airport':
      // The gate remains in place. The pylons and the lights move out to the
      // edge of the open ground, and beside the loop there is a whole way round.
      reserve(0, 80)
      reserve(0, 108, -15)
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
    // The airport circuit drives off the end of the runway: the grass there is one with the grass beside it.
    const leaving = card.id === 'airport' && s < airstrip.length - airstrip.start + 60
    const base = shoulder + (airstrip.width * .5 - shoulder) * runway
    let cap = reach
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
      const forbidden = y < .6 || land.nearbyRiver(x, z) < 9.5 || land.inYard(x, z, 4.5) || protectedPlot(x, z)
        || (!runway && !leaving && land.stripOffset(x, z) < 6) || land.nearbyRoad(x, z) < offset + 1.6 && land.nearbyRoad(x, z) < offset - .18
      // Grade on the same triangles the renderer draws, over a tyre's
      // approach from either direction. Stop before the first steep bank.
      const sx = Math.max(Math.abs(h(x - 1, z) - y), Math.abs(h(x + 1, z) - y))
      const sz = Math.max(Math.abs(h(x, z - 1) - y), Math.abs(h(x, z + 1) - y))
      if (forbidden || sx * sx + sz * sz > steepest ** 2) return Math.max(0, i - 3)
    }
    return cap
  }
}

// Six metre knots in fifths of a metre. Each contributes across a 24 m
// interval. Bound every knot by the minimum measured over its entire support,
// including both ends. The heath narrows by at most 1 in 3.75, which is a slope
// a car is led along, and it opens twice as fast: nobody feels that.
function controls(length: number, available: (s: number) => number, stunts: readonly (readonly [number, number, number])[]) {
  const samples = Array.from({ length: Math.ceil(length) }, (_, i) => available(i))
  const values: number[] = []
  for (let centre = 0; centre < length; centre += 6) {
    let limit = Infinity
    for (let d = centre - 12; d <= centre + 12; d++) limit = Math.min(limit, samples[d] ?? 0)
    values.push(Math.floor(5 * limit))
  }
  // Beside a ramp or a loop there is a whole way round it, or none.
  for (let again = true; again;) {
    for (let i = 1; i < values.length; i++) values[i] = Math.min(values[i], values[i-1] + 16)
    for (let i = values.length - 2; i >= 0; i--) values[i] = Math.min(values[i], values[i+1] + 8)
    again = false
    for (const [start, end, wide] of stunts) {
      const a = Math.max(0, Math.floor((start - run) / 6) - 1), b = Math.min(values.length - 1, Math.ceil((end + run / 2) / 6) + 1)
      // What holds the stunt up, and room for the widest car beside it. In front
      // of a ramp the heath may begin as long as that is still narrow.
      const needs = (i: number) => {
        const u = Math.max(0, Math.min(1, (6 * i + 6 - start + run) / run))
        return 6 * i < start && wide * u * u * (3 - 2 * u) < .8 ? 0 : 5 * (wide * (6 * i > start ? 1 : u * u * (3 - 2 * u)) + 4)
      }
      const part = values.slice(a, b + 1)
      if (part.every(v => !v) || part.every((v, i) => v >= needs(a + i))) continue
      values.fill(0, a, b + 1)
      again = true
    }
  }
  // Omit isolated slivers that are too short for a meaningful excursion.
  for (let i = 0; i < values.length;) {
    if (!values[i]) { i++; continue }
    const start = i
    let peak = 0
    while (values[i]) peak = Math.max(peak, values[i++])
    if (peak < 25 || i - start < 9) values.fill(0, start, i)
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

// How the ground leans beside the road, metres up for each metre outwards, in
// twentieths, one number for each four knots: the plan of the heath puts a
// football field on level grass and frost mounds on a hillside.
function lean(track: Track, side: Side, line: number[]) {
  const land = terrainFor(track), out: number[] = []
  for (let k = 0; k < line.length; k += 4) {
    const s = (k + 1.5) * 6, wide = Math.max(8, line[Math.min(line.length - 1, k + 2)] / 5), base = track.width * .5 + 2
    const { position: p, right: r } = track.at(s)
    const h = (o: number) => land.height(p.x + r.x * side * o, p.z + r.z * side * o)
    out.push(Math.round(20 * (h(base + wide) - h(base + 2)) / (wide - 2)))
  }
  return out
}

function profile(site: Track, card: CourseCard) {
  const { plan, width, grade, difficulty, description } = card
  const track = circuit({ ...site, width, difficulty, description }, plan, grade)
  const available = survey(track, card)
  const sides = ([-1, 1] as const).map(side => controls(track.length, d => available(d, side),
    card.pieces.filter(p => p.kind in stuntWidth).map(p => [p.start, p.start + p.span, stuntWidth[p.kind as keyof typeof stuntWidth]] as const)))
  console.error(card.id, Math.round(track.length), sides.map(v => [Math.max(...v) / 5, Math.round(600 * v.filter(x => x >= 50).length / track.length) + '% over 10 m', Math.round(600 * v.filter(x => x >= 100).length / track.length) + '% over 20 m']),
    'either side', Math.round(600 * sides[0].filter((x, i) => Math.max(x, sides[1][i]) >= 50).length / track.length) + '% over 10 m', Math.round(600 * sides[0].filter((x, i) => Math.max(x, sides[1][i]) >= 100).length / track.length) + '% over 20 m')
  return [Math.round(track.length * 1000), corners(sides[0]), corners(sides[1]), lean(track, -1, sides[0]), lean(track, 1, sides[1])] as const
}

console.log('// Generated by scripts/open-verges.ts. Lap millimetres followed by left and right.\n// Each side lists changes of slope as pairs of six-metre knot index and width in fifths of a metre.')
console.log('// Then how the ground leans on the left and on the right, twentieths of a metre up for each metre out, one number for each 24 m.')
console.log('export const vergeData: Record<string, [number, number[], number[], number[], number[]]> = {')
for (const site of tracks) {
  const editions = courseGenerations[site.id]
  for (const card of [editions.v4, editions.v5]) {
    if (!card) continue
    const [length, left, right, leanLeft, leanRight] = profile(site, card)
    console.log("  '" + site.id + (card === editions.v4 ? '4' : '5') + "': [" + length + ',')
    for (const side of [left, right, leanLeft, leanRight]) {
      console.log('    [')
      for (let k = 0; k < side.length; k += 30) console.log('      ' + side.slice(k, k + 30) + ',')
      console.log(side === leanRight ? '    ]],' : '    ],')
    }
  }
}
console.log('}')
