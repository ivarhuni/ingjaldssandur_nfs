import { elevation } from './elevation'
import { Uniform } from 'three'
import { airstrip, airstripFrame } from './airstrip'
import { approach as leadIn, bridge, descentWidth, isDescent, lowerHairpin, roadWidth, runout } from './descent'
import { gardenEast, gardenEnd } from './brekka-garden'
import { parcels } from './farm-parcels'
import { coastline, rivers, ain, merkislaekur } from './terrain-hydrography'
import { roundCourse, type Bend } from './water/course'
import { drawnSteps } from './water/drawn'
import { StreamLine, type Still } from './water/level'
import type { Track } from './types'
import type { Steps } from './steps'
import { roughGround } from './rough-ground'
import { carved, carvedBy, landReady } from './ground/valley-relief'

const terrainShoulder = 2
/** Gravel that the river lays so much higher than the ground goes through the doors of a car: nobody stands there. A lower bar only takes the wheels. */
const buried = .35

type Point = { x: number, y: number, z: number }
type Segment = Point & { dx: number, dy: number, dz: number, scale: number, width: number, brook: boolean, wider: number, turn: number, turning: number, usual: number }
/** width: half of it, here. usual: half of it on the whole of this stream. inside: 1 on the point of gravel inside a bend, 0 on a straight, -1 where the water digs. */
type Hit = { distance: number, y: number, width: number, brook: boolean, usual: number, inside: number }
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
function hash(x: number, z: number) {
  const h = Math.imul(x, 10941937) ^ Math.imul(z, 7033033)
  return Math.imul(h ^ (h >>> 13), 374761393) / 2147483648
}

// Geometry is sampled many times around each road cut and river bank. Only
// segments within the influence radius can change the height of a given tile.
function segments(radius: number, binSize = 32) {
  type Bin = { lines: Segment[], last?: Segment, side: number }
  const bins: Bin[][] = []
  const all: Segment[] = []
  const cell = (x: number) => Math.floor(x / binSize)
  // Interleave negative and positive bins in ordinary array slots.
  const slot = (i: number) => i < 0 ? -i * 2 - 1 : i * 2

  function add(points: readonly (Point & Partial<Bend>)[], halfWidth: number | ((i: number) => number), brook = false) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i-1], b = points[i]
      const usual = typeof halfWidth === 'number' ? halfWidth : halfWidth(i), width = a.width ?? usual, turn = a.turn ?? 0
      const dx = b.x - a.x, dz = b.z - a.z
      const line = { x: a.x, y: a.y, z: a.z, dx, dy: b.y - a.y, dz, scale: 1 / (dx * dx + dz * dz), width, brook, wider: (b.width ?? usual) - width, turn, turning: (b.turn ?? 0) - turn, usual }
      const previous = i > 1 ? all[all.length - 1] : undefined
      all.push(line)
      // The centre projection plus or minus reach contains the projections
      // of all four corners. Retain both segments near an endpoint tie.
      const reach = (Math.abs(dx) + Math.abs(dz)) * binSize * .5 + 1e-6
      const beyond = reach + dx * dx + dz * dz
      for (let x = cell(Math.min(a.x,b.x) - radius); x <= cell(Math.max(a.x,b.x) + radius); x++) {
        const column = bins[slot(x)] ??= []
        const across = ((x + .5) * binSize - a.x) * dx
        for (let z = cell(Math.min(a.z,b.z) - radius); z <= cell(Math.max(a.z,b.z) + radius); z++) {
          const bin: Bin = column[slot(z)] ??= { lines: [], side: 0 }
          const along = across + ((z + .5) * binSize - a.z) * dz
          const side = along < -reach ? -1 : along > beyond ? 1 : 0
          // If the entire bin projects before two consecutive segments,
          // the first is always closer. Beyond both ends the second wins.
          if (side && side === bin.side && bin.last === previous) {
            if (side > 0) bin.lines[bin.lines.length - 1] = line
          } else bin.lines.push(line)
          bin.side = side
          bin.last = line
        }
      }
    }
  }

  // Empty bins are common on the plateaus. The same miss is safe to
  // share because callers only read the result.
  const empty: Hit = { distance: Infinity, y: 0, width: 0, brook: false, usual: 0, inside: 0 }
  function nearest(x: number, z: number, exact = false): Hit {
    let lines = bins[slot(cell(x))]?.[slot(cell(z))]?.lines
    if (!lines) {
      if (!exact) return empty
      lines = all
    }
    let distance = Infinity, y = 0, width = 0, brook = false, usual = 0, inside = 0
    // Keep the candidate scan local to avoid a closure per terrain sample.
    // A hit beyond the bin radius may miss a closer segment in another bin.
    for (;;) {
      for (let i = 0; i < lines.length; i++) {
        const s = lines[i]
        const px = x - s.x, pz = z - s.z
        const t = clamp((px * s.dx + pz * s.dz) * s.scale)
        const d = (px - s.dx * t) ** 2 + (pz - s.dz * t) ** 2
        if (d >= distance) continue
        distance = d
        y = s.y + t * s.dy
        width = s.width + t * s.wider
        brook = s.brook
        usual = s.usual
        inside = s.turn || s.turning ? (s.turn + t * s.turning) * Math.sign(s.dx * pz - s.dz * px) : 0
      }
      if (!exact || distance <= radius * radius || lines === all) break
      lines = all
    }
    distance = Math.sqrt(distance)
    // Over the middle of the stream one side goes over into the other.
    return { distance, y, width, brook, usual, inside: inside * Math.min(1, distance / 3) }
  }
  return { add, nearest }
}

// At this turn the two road cuts overlap. Following just the nearest
// segment would jump eight metres in height across the bisector.
function switchback(points: Point[], apex: number) {
  const lip = roadWidth / 2 + 2
  const upper = segments(lip + 28), lower = segments(lip + 28)
  const tip = points[apex]
  upper.add(points.slice(0, apex + 1), lip)
  lower.add(points.slice(apex), lip)
  return (x: number, z: number, ground: number, grade: number) => {
    // The turn opens west. Limit both searches to the inside hillside.
    const inward = tip.x - x
    if (inward < 4 || inward > 160 || Math.abs(z - tip.z) > 62) return grade
    const hi = upper.nearest(x, z), lo = lower.nearest(x, z)
    const a = hi.distance - lip, b = lo.distance - lip
    // Protect the 2 m apron and the diagonal of the last 2 m grid cell.
    // Between them, interpolate the two normal road cuts by distance
    // from these limits. Each cut loses its influence by the 28 m mark.
    if (Math.min(a, b) <= 5 || Math.max(a, b) >= 28) return grade
    const high = (b - 5) * smooth(28, 15, a)
    const low = (a - 5) * smooth(28, 15, b)
    const top = mix(hi.y - .23, ground, smooth(2, 28, a))
    const foot = mix(lo.y - .23, ground, smooth(2, 28, b))
    return mix(grade, mix(top, foot, low / (high + low)), smooth(4, 9, inward))
  }
}

// Local geographic frame shared with the road and buildings. All heights,
// including the surveyed river profile, are in metres above sea level.
// The carved hills belong to High: carved() asks for the graphics setting, here and nowhere else.

function buildSurface(track: Track, cut: boolean) {
  const descent = isDescent(track) ? { deck: track.at(bridge), bends: segments(22) } : undefined
  const deck = descent?.deck
  const lon = (x: number) => track.lon + x / 45400
  const lat = (z: number) => track.lat - z / 111500
  const local = ([lo, la]: readonly [number, number]) => ({
    x: (lo - track.lon) * 45400, z: (track.lat - la) * 111500, y: elevation(la, lo),
  })
  const road = segments(descent ? 40 : 64)
  const corridor = segments(descent ? 1500 : 1800, 320)
  let bankGrade: ReturnType<typeof switchback> | undefined
  if (descent) {
    // Include the start approach and runout without joining the ends. Use
    // short chords on the inside of tight hairpins and on the bridge tapers.
    const points: Point[] = [], widths: number[] = []
    let first = 0, apex = 0, last = 0
    const end = track.length + runout
    for (let d = -leadIn; ; ) {
      const { position, curvature } = track.at(d)
      if (Math.abs(curvature) > .012 && points.length) {
        descent.bends.add([points[points.length - 1], position], 0)
      }
      if (d < lowerHairpin - 220) first = points.length
      if (d <= lowerHairpin) apex = points.length
      if (d < lowerHairpin + 220) last = points.length
      points.push(position)
      widths.push(descentWidth(d) / 2 + terrainShoulder)
      if (d === end) break
      d = Math.min(end, d + (Math.abs(curvature) > .018 || Math.abs(d-bridge) < 64 ? 1 : 4))
    }
    bankGrade = switchback(points.slice(first, last + 1), apex - first)
    road.add(points, i => (widths[i] + widths[i-1]) / 2)
  } else {
    const count = Math.ceil(track.length / 4)
    const points = Array.from({ length: count + 1 }, (_, i) => track.at(i * track.length / count).position)
    road.add(points, track.width / 2 + terrainShoulder)
    // Reuse every eighth road chord to carry the landscape detail rings
    // around the entire lap, even when the start is kilometres away.
    corridor.add(points.filter((_, i) => i % 8 === 0 || i === count), 0)
  }

  // Fit a smooth gravel grade along the surveyed 707 m axis, preserving
  // the gently raised middle of the strip. Its south apron flares on both
  // sides at the access track. Ordinary course grading wins at crossings.
  const frame = airstripFrame(track)
  const end = descent && track.at(track.length + runout).position
  const runway = { ...frame, continuation: end ? frame.project(end.x, end.z) : undefined }
  // Intersection of the simplified 624 and stream vectors south of the
  // airstrip. Carry the gravel over the cut on a short earth shoulder.
  const crossing = runway.at(-16.6, -29)
  const crownAt = (s: number) => {
    const p = runway.at(s,-29)
    return elevation(lat(p.z),lon(p.x)) + .16
  }
  const approach = crownAt(-35), departure = crownAt(2)
  const levels = Array.from({ length: 73 }, (_, i) => {
    const p = runway.at(i * 10)
    return elevation(lat(p.z), lon(p.x))
  })
  const profile = levels.map((y,i) => .25 * (levels[i-1] ?? y) + .5 * y + .25 * (levels[i+1] ?? y))
  // Surface grading reaches 24 m beyond the strip and its 6 m apron.
  // Include the rotated end corners in a conservative axis-aligned bound.
  const margin = Math.ceil(Math.hypot(24, airstrip.width / 2 + 6 + 24))
  const runwayX = (runway.south.x + runway.north.x) * .5
  const runwayZ = (runway.south.z + runway.north.z) * .5
  const extentX = Math.abs(runway.south.x - runway.north.x) * .5 + margin
  const extentZ = Math.abs(runway.south.z - runway.north.z) * .5 + margin
  function stripOffset(x: number, z: number) {
    const { along, lateral } = runway.project(x,z)
    const apron = 6 * (1 - smooth(lateral < 0 ? 30 : 20, 36, along))
    return Math.max(-along, along - airstrip.length, Math.abs(lateral) - airstrip.width / 2 - apron)
  }

  // The 10 m DEM averages the banks beneath narrow buildings. Grade each
  // surveyed footprint to its reference height, including compound wings.
  const pads = parcels.flatMap(([kind, la, lo, bearing, w, d, , dx = 0, dz = 0]) => {
    if (kind === 'cellar' || kind === 'walls' || kind === 'footing') return []
    const centre = local([lo, la])
    const angle = (180 - bearing) * Math.PI / 180
    const c = Math.cos(angle), s = Math.sin(angle)
    const x = centre.x + c * dx + s * dz, z = centre.z - s * dx + c * dz
    if (road.nearest(x, z, true).distance > 1030) return []
    const pad = { kind, x, z, y: centre.y, w, d, c, s }
    if (kind !== 'brekka') return [pad]
    // The small fenced lawn is part of the same level terrace. Keeping
    // it inside the collision mask keeps cars outside the garden.
    const reach = gardenEnd - d / 2
    const east = (gardenEast + w / 2) / 2
    return [
      pad,
      { ...pad, x:x+s*(gardenEnd-reach/2), z:z+c*(gardenEnd-reach/2), w:8.7, d:reach },
      // Carry the terrace along the parking side, up to the east fence.
      { ...pad, x:x+c*east+s*reach/2, z:z-s*east+c*reach/2, w:gardenEast-w/2, d:d+reach },
    ]
  })
  const house = pads.find(p=>p.kind==='brekka')
  const barn = pads.find(p=>p.kind==='garage')
  // Skip the entire footprint scan outside its existing 38 m margin.
  const minX = Math.min(...pads.map(p => p.x)) - 38
  const maxX = Math.max(...pads.map(p => p.x)) + 38
  const minZ = Math.min(...pads.map(p => p.z)) - 38
  const maxZ = Math.max(...pads.map(p => p.z)) + 38
  const vacant = { distance: Infinity, y: 0 }
  function yard(x: number, z: number) {
    if (x < minX || x > maxX || z < minZ || z > maxZ) return vacant
    let distance = Infinity, y = 0
    for (const p of pads) {
      const u = x - p.x, v = z - p.z
      if (Math.abs(u) > 38 || Math.abs(v) > 38) continue
      const dx = Math.abs(u * p.c - v * p.s) - p.w * .5
      const dz = Math.abs(u * p.s + v * p.c) - p.d * .5
      const offset = Math.max(dx, dz)
      if (offset < distance) {
        distance = offset
        y = p.y
      }
    }
    return { distance, y }
  }

  const shore = coastline.map(local)
  // Farther inland every beach, tide and river-mouth blend has saturated.
  const inland = Math.max(...shore.map(p => p.z)) + 42
  function coast(x: number, z: number) {
    let i = 0, j = shore.length - 1
    while (j - i > 1) {
      const m = (i + j) >> 1
      if (x >= shore[m].x) i = m
      else j = m
    }
    const a = shore[i], b = shore[j]
    return z - mix(a.z, b.z, clamp((x - a.x) / (b.x - a.x)))
  }
  const sandAt = (lo: number) => smooth(-23.711, -23.709, lo) * (1 - smooth(-23.688, -23.686, lo))
  const foreshore = (lo: number) => sandAt(lo) * (46 + 8 * Math.sin((lo + 23.704) * 460))
  const shoreline = (x: number) => -coast(x, 0) - foreshore(lon(x))

  const channel = segments(45)
  // Where a river keeps to the survey: by every road, by the strip, and at places of the stories (metres from the valley's own origin):
  // the ford of the round-up and the three stones the two of them fish from (shepherd-land.ts, fishing.ts).
  const kept = [[166.7, 682, 13, 13], [135.7, 574.8, 44, 26], [258.6, 817.6, 44, 26], [400.3, 1536.2, 44, 26]].map(([x, z, r, on]) => ({ x: x - (track.lon + 23.69) * 45400, z: z - (66.04 - track.lat) * 111500, r, on }))
  const free = (x: number, z: number) => {
    const route = road.nearest(x, z)
    let held = smooth(18, 34, route.distance - route.width) * smooth(20, 40, stripOffset(x, z)) * smooth(8, 24, yard(x, z).distance)
    for (const p of kept) held *= smooth(p.r, p.r + p.on, Math.hypot(x - p.x, z - p.z))
    return held
  }
  // The round-up wades through the first of them. Its water lies level from bank to bank, on every machine.
  const still: Still[] = [{ x: kept[0].x, z: kept[0].z, r: 15, on: 12 }]
  const surveyed: Point[] = [], rounded: Point[] = []
  const streams = rivers.map((path, stream) => {
    const width = path === ain ? 6 : 3.2
    let points: (Point & Partial<Bend>)[] = []
    const nodes = path.map(local)
    if (path === ain) {
      if (deck) {
        // The bridge register fixes the crossing more precisely than the
        // river vector. Turn Áin square to the deck at the abutments.
        const { position: p, right } = deck
        const i = nodes.findIndex(n => Math.hypot(n.x - p.x, n.z - p.z) < 10)
        const bend = (side: number) => {
          const n = nodes[i-side]
          const ax = p.x + right.x * side * 3, az = p.z + right.z * side * 3
          const bx = p.x + right.x * side * 10, bz = p.z + right.z * side * 10
          const t = 15 / Math.hypot(n.x - bx, n.z - bz)
          const cx = mix(bx, n.x, t), cz = mix(bz, n.z, t)
          return [0,.2,.4,.6,.8,1].map(u => ({
            x: mix(mix(ax,bx,u), mix(bx,cx,u), u),
            z: mix(mix(az,bz,u), mix(bz,cz,u), u), y: p.y,
          }))
        }
        if (i > 0 && i < nodes.length - 1) nodes.splice(i, 1, ...bend(1).reverse(), p, ...bend(-1))
      }
      // At low water the strand extends beyond the mapped high-water mouth.
      // Let the ribbon bend at the hook without cutting across the bank.
      const first = nodes[0]
      nodes.unshift({ x: first.x - 16, y: 0, z: first.z - 72 },
        { x: first.x - 21, y: 0, z: first.z - 22 })
    }
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i-1], b = nodes[i]
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 6)
      for (let k = 0; k < steps; k++) {
        const x = mix(a.x, b.x, k / steps), z = mix(a.z, b.z, k / steps)
        const route = road.nearest(x, z)
        const y = Math.min(elevation(lat(z), lon(x)) - 1.1, route.y - 2.25 + Math.max(0, route.distance - 20))
        points.push({ x, z, y: path === ain && i <= 2 ? 0 : Math.max(0, y) })
      }
    }
    points.push(nodes[nodes.length - 1])

    // Round the angular survey joins within the channel at the mouth. The
    // centreline stays within half a channel radius of the original path.
    if (path === ain) {
      const end = points.findIndex(p => coast(p.x, p.z) > 180)
      const original = points.slice(0, end)
      for (let i = 2; i < original.length - 2; i++) {
        const p = original[i]
        const offset = (axis: 'x'|'z') =>
          (original[i-2][axis] + 3 * original[i-1][axis] + 3 * original[i+1][axis] + original[i+2][axis] - 8 * p[axis]) / 11
        const dx = offset('x'), dz = offset('z')
        const blend = Math.min(1, .5 * width / Math.hypot(dx, dz))
        points[i] = { x: p.x + blend * dx, z: p.z + blend * dz, y: p.y }
      }
    }

    // Where a side stream comes in, the river it runs into may lie a few metres from the survey by now.
    const mouth = surveyed.findIndex(p => Math.hypot(p.x - points[0].x, p.z - points[0].z) < .5)
    const brook = path === merkislaekur
    if (!brook) {
      surveyed.push(...points)
      if (mouth >= 0) points[0] = { ...points[0], x: rounded[mouth].x, z: rounded[mouth].z }
      points = roundCourse(points, width, free)
      rounded.push(...points)
    } else if (mouth >= 0) points[0] = { ...points[0], x: rounded[mouth].x, z: rounded[mouth].z }

    // The surveyed lines run from mouth to source. Remove DEM jitter, and
    // tie each tributary to the parent stream at its actual confluence.
    const first = points[0]
    const parent = channel.nearest(first.x, first.z)
    const outlet = parent.distance < 1 ? parent.y : 0
    let level = Infinity
    for (let i = points.length - 1; i >= 0; i--) {
      level = Math.min(points[i].y, level)
      points[i].y = Math.max(outlet, level)
    }
    first.y = outlet
    const profile = points.map(p => p.y)
    for (let i = 1; i < points.length - 1; i++) {
      const weight = smooth(0, 9, i)
      points[i].y = mix(outlet, (profile[i-1] + profile[i] * 2 + profile[i+1]) / 4, weight)
    }
    channel.add(points, width, brook)
    return { points, width, brook, line: new StreamLine(points, width, stream, still) }
  })

  const heath = roughGround(track)
  function sample(x: number, z: number) {
    const la = lat(z), lo = lon(x)
    const strand = z <= inland ? coast(x, z) : Infinity
    const beach = strand < 40 ? sandAt(lo) : 0
    const river = channel.nearest(x, z)
    const route = road.nearest(x, z)
    // A 6 m channel, 42% wider in a pool and 22% on top of that, cannot
    // reach a bank under 10 m from a point at least 22 m from its centreline.
    const widthVariation = river.distance < 22
      ? .13 * Math.sin(lo * 1650 + la * 3100) + .09 * Math.cos(la * 7400)
      : 0
    const nearDeck = deck && Math.abs(x - deck.position.x) < 24 && Math.abs(z - deck.position.z) < 24
    let bank = river.distance - river.width * (1 + widthVariation)
    if (nearDeck) {
      const range = Math.hypot(x - deck.position.x, z - deck.position.z)
      bank = mix(river.distance - 2.75, bank, smooth(4, 20, range))
    }
    let verge = route.distance - route.width
    const ground = elevation(la, lo)
    let y = ground
    // Residual relief below the DEM cell size. Preserve the measured skyline.
    // At the pass the camera is metres from the snow. The distant mountain
    // treatment would produce three-metre spikes on the fine roadside grid.
    y += hash(Math.round(lo * 22700), Math.round(la * 55750)) * (.12 + smooth(75, 380, y) * (descent ? .08 : 2.9))
    if (strand < 40) {
      const tide = strand + foreshore(lo)
      const slope = mix(.16, .046, beach)
      y = mix(Math.max(-8, tide * slope), y, smooth(0, 40, strand))
    }
    const edge = Math.abs(x - runwayX) < extentX && Math.abs(z - runwayZ) < extentZ
      ? stripOffset(x,z) : Infinity
    if (edge < 12) {
      const { along, lateral } = runway.project(x,z)
      const u = clamp(along / airstrip.length) * airstrip.length / 10
      const i = Math.floor(u)
      const crown = mix(profile[i], profile[i+1], u - i) + .09 - .009 * Math.abs(lateral)
      y = mix(crown, y, smooth(.8, 12, edge))
    }
    if (track.id === 'airport' && edge < 24) {
      const { along } = runway.project(x,z)
      const blend = smooth(-12,0,Math.min(along, airstrip.length - along))
      verge = route.distance - mix(route.width, airstrip.width / 2 + .75, blend)
    }
    if (verge < 28) {
      // First 2 m outside the skirt are still level. Never lift the ground
      // through either shoulder, including on the tight side of a banked cut.
      const apron = track.id === 'airport' ? 1 : smooth(-6, 10, edge)
      const grade = mix(route.y - .23, y, smooth(2, mix(8, 28, apron), verge))
      y = bankGrade && verge > 5 ? bankGrade(x, z, y, grade) : grade
    }
    const plot = yard(x,z)
    if (plot.distance < 12) {
      const grade = (1 - smooth(2.2, 12, plot.distance)) * smooth(2, 6, verge)
      y = mix(y, plot.y, grade)
      // The two terraces differ by about two metres. Easing the open
      // parking apron between them avoids a step at the nearest-pad seam.
      if (house && barn && Math.abs(x-house.x)<32 && Math.abs(z-house.z)<25) {
        const east = (x-house.x)*house.c-(z-house.z)*house.s
        const south = (x-house.x)*house.s+(z-house.z)*house.c
        const toBarn = (barn.x-x)*barn.c-(barn.z-z)*barn.s-barn.w/2
        if (east>gardenEast && toBarn>0) {
          const blend = smooth(-house.d/2-9,-house.d/2,south) *
            (1-smooth(gardenEnd,gardenEnd+9,south)) * smooth(2,6,verge)
          const apron = mix(house.y,barn.y,smooth(gardenEast+.7,east+toBarn-.7,east))
          y = mix(y,apron,blend)
        }
      }
    }
    if (bank < 10) {
      // Above the 624 fill, let the stream cut into the field north of
      // Ástún without piling two artificial embankments across the grass.
      // The map gives only the centreline. Keep a wider clearance for props
      // and let the bed deepen into the dark groove on the steeper wall.
      const brook = river.brook ? smooth(18, 20.5, river.y) : 0
      const field = brook * (1 - smooth(53, 74, river.y))
      bank += field * (river.width - 1.55) * (1 + widthVariation)
      const grade = y
      // On the inside of a bend the water lays its gravel down: a flat point, where the other side is a cut bank.
      const laid = Math.max(0, river.inside)
      const bed = river.y + Math.max(-1.8 + 1.3 * field, bank * (.85 - .37 * field - .58 * laid) - .15 + .1 * field)
      // Keep upland banks above the river, but cut into the tidal flat
      // without extending a pair of raised banks out into the fjord.
      const shoulder = mix(Math.min(y, bed), bed, smooth(7, 42, strand) * (1 - brook))
      y = mix(shoulder, y, smooth(0, 10, bank))
      if (verge < 1) y = Math.min(y, route.y - .23)
      if (descent && verge < 5) {
        // Carry the minor streams through the fill. Leave the eight-metre
        // opening at Áin, with both banks meeting the concrete abutments.
        const span = nearDeck ? Math.abs((x - deck.position.x) * deck.forward.x
          + (z - deck.position.z) * deck.forward.z) : Infinity
        y = mix(y, grade, smooth(2.85, 4.15, span) * (1 - smooth(1, 5, verge)))
      }
      // Bring turf and dark rock closer to the wet edge. The pale gravel
      // band along Áin is wider than the entire cut here.
      bank += 5.9 * brook - 3 * field
      // The point is gravel from the water to the turf, which only shows in what it is made of.
      if (laid && bank > 1.5) bank = 1.5 + (bank - 1.5) * (1 - .62 * laid)
    }
    if (!descent && Math.abs(x - crossing.x) < 16 && Math.abs(z - crossing.z) < 23 && verge > 1) {
      const { along, lateral } = runway.project(x,z)
      const crown = mix(approach,departure,clamp((along + 35) / 37))
      const fill = (1 - smooth(3.4,8.2,Math.abs(lateral + 29)))
                 * (1 - smooth(10,18,Math.abs(along + 16.6)))
      y = mix(y, crown, fill * smooth(1,6,verge))
    }
    // Mounds, ditches, ramps and the turf bank of the heath beside a race.
    if (heath && verge > .3) y += heath.lift(x, z) * smooth(.3, 2.6, verge)
    // The hills are cut into stacked flows, away from every road and stream.
    if (cut && ground > 40) y += carvedBy(x + (track.lon + 23.69) * 45400, z + (66.04 - track.lat) * 111500) * smooth(16, 60, verge) * smooth(10, 40, river.distance)
    const sand = beach * (1 - smooth(3, 28, strand))
    // Darken the sheltered recesses of the cliffs. Two scales distinguish
    // broad gullies from local ledges without flattening the exposed ridges.
    function concavity(scale: number) {
      const u = scale / 45400, v = scale / 111500
      return (elevation(la+v,lo) + elevation(la-v,lo) + elevation(la,lo+u) + elevation(la,lo-u) - 4 * ground) / scale
    }
    const shelter = ground > 60 ? clamp(.49 + .6 * concavity(19) + .41 * concavity(74)) : .49
    // On the pass the rock can rise vertically beside the bridge. Measure
    // the splash band above the water surface, then blend back to horizontal
    // gravel distance on the shoulders. This affects material coverage only.
    if (descent && river.y > 0 && bank < 4) {
      bank = mix(Math.max(bank - .55, y - river.y - .04), bank, smooth(.7, 4, bank))
    }
    return { y, sand, verge: Math.min(14, verge), bank: Math.min(45, bank), shelter }
  }

  return { sample, coast, shoreline, channel, road, corridor, descent, streams, pads, yard, stripOffset, runway, crossing, heath }
}

const span = 3584
const south = 6208 // Include Þorsteinshorn even from the far shore at Sæból.

// Samples range from 1 m at the narrow bridge to 64 m in the fog.
// Adjacent blocks share their boundary vertices.
function* buildTerrain(track: Track) {
  const cut = carved(), rich = landReady()
  const { sample, coast, shoreline, channel, road, corridor, descent, streams, pads, yard, stripOffset, runway, crossing, heath } = buildSurface(track, cut)
  yield
  // A long open stage needs its medium-detail terrain along the entire
  // corridor, not just around the local origin at Brekka. A sparse line
  // handles distant blocks, reserving the dense grade for the road itself.
  if (descent) {
    const length = track.length + leadIn + runout
    const count = Math.ceil(length / 32)
    corridor.add(Array.from({ length: count + 1 }, (_, i) => track.at(i * length / count - leadIn).position), 0)
  }
  const block = 64, cell = 16
  const side = span * 2 / cell
  // On the north leg of Háls the old grid ended just 142 m from the road,
  // leaving open sky before the sea. Carry the land past the whole strand
  // and bury its last two coarse rows beneath the water.
  const shoreLimit = Math.max(...coastline.map(([, lat]) => (lat - track.lat) * 111500))
  const north = descent ? span : Math.max(span, (Math.ceil(shoreLimit / block) + 2) * block)
  // Floor before shifting the origin. The rotated corners of the Álfadalur
  // cellar can land just south or north of zero by a fraction of a micron.
  // Adding span first would round a small negative value into the next tile.
  const cellIndex = (x: number, z: number) => (Math.floor(x / cell) + span / cell) + (Math.floor(z / cell) + north / cell) * side
  const steps = new Float32Array(side * ((north + south) / cell))
  const sizes = new Uint8Array(steps.length)
  const offsets = new Uint32Array(steps.length)
  const regions = new Map<number, { i: number, size: number }[]>()
  const sector = descent ? 640 : 512
  const hornX = (-23.66696 - track.lon) * 45400
  const hornZ = (track.lat - 66.00836) * 111500
  let capacity = 0, triangles = 0
  // Cliffs of ten to twenty metres need a grid that can show them.
  const carvedHill = (x: number, z: number) => {
    let low = 0, high = 0
    for (const u of [-24,0,24]) for (const v of [-24,0,24]) {
      const d = carvedBy(x + u + (track.lon + 23.69) * 45400, z + v + (66.04 - track.lat) * 111500)
      low = Math.min(low, d); high = Math.max(high, d)
    }
    return high - low > 2.2
  }
  function tile(x: number, z: number, size: number, step: number) {
    const i = cellIndex(x, z)
    for (let row = 0; row < size / cell; row++) {
      const start = i + row * side
      steps.fill(step, start, start + size / cell)
    }
    const region = step < 16 ? Math.floor(x / sector) * 128 + Math.floor(z / sector) : Infinity
    if (!regions.has(region)) regions.set(region, [])
    regions.get(region)!.push({ i, size })
    capacity += (1 + size / step) ** 2
    triangles += 2 * (size / step) ** 2
  }
  for (let z = -north; z < south; z += block) {
    if ((z / block) % 4 === 0) yield
    for (let x = -span; x < span; x += block) {
      const cx = x + block / 2, cz = z + block / 2
      const radius = corridor.nearest(cx, cz).distance
      const river = channel.nearest(cx, cz)
      if (descent) {
        const deck = descent.deck.position
        // Split only where the road, building pads or waterways need it.
        // A 16 m ring around every split keeps coarse edges stitchable.
        const detail = radius < 180 || (radius < 735 && (river.distance < 68 || stripOffset(cx,cz) < 66 ||
          pads.some(p => Math.abs(p.x - cx) < 56 && Math.abs(p.z - cz) < 56)))
        if (!detail) {
          tile(x, z, block, cut && radius < 2400 && carvedHill(cx, cz) ? (radius < 1500 ? 8 : 16) : radius < 830 || Math.hypot(cx - hornX, cz - hornZ) < 380 ? 16 : radius < 1500 ? 32 : 64)
          continue
        }
        for (let v = z; v < z + block; v += cell) {
          for (let u = x; u < x + block; u += cell) {
            const px = u + cell / 2, pz = v + cell / 2
            const verge = road.nearest(px,pz).distance
            const stream = channel.nearest(px,pz)
            const water = stream.distance
            // A four-metre grid supports the straight runs. Reserve finer
            // triangles for the bridge, stream crossings and inside bends.
            const step = Math.hypot(px - deck.x, pz - deck.z) < 24 ? 1
              : (stream.brook && water < 13 && stream.y < 77) ||
                (verge < 44 && (water < 18 || descent.bends.nearest(px,pz).distance < 22)) ? 2
              : verge < 44 || water < 18 || stripOffset(px,pz) < 18 || yard(px,pz).distance < 19 ? 4
              : radius < 148 || water < 32 ? 8 : 16
            tile(u, v, cell, step)
          }
        }
        continue
      }
      const origin = Math.hypot(cx, cz)
      const local = Math.min(origin, radius)
      // The narrow hooked mouth doubles back across a few coarse cells.
      // Resolve it even when it falls just outside the usual near field.
      const mouth = local < 1100 && river.distance < 46 && Math.abs(coast(cx, cz)) < 130
      const access = local < 1600 && Math.abs(cx-crossing.x) < 46 && Math.abs(cz-crossing.z) < 52
      // A uniform grid across the four tiles at the farm pin keeps even
      // rotated foundations free of interpolation seams in close-ups.
      const step = origin < 46 || mouth || access || (river.distance < 45 && local < 870 && river.y > 83) ? 2
        : (river.distance < 52 && local < 870) || (local < 1650 && stripOffset(cx,cz) < 48) ||
          pads.some(p => Math.abs(p.x - cx) < 55 && Math.abs(p.z - cz) < 55) ? 4
        : local < 320 || (river.distance < 60 && local < 1500) || (local < 1100 && Math.abs(coast(cx, cz)) < 100) ? 8
        : cut && local < 2600 && carvedHill(cx, cz) ? (local < 1900 ? 8 : 16)
        : local < 1050 || Math.hypot(cx - hornX, cz - hornZ) < 380 ? 16 : local < 1800 ? 32 : 64
      // A 64 m block can just graze the racing line. Split only its
      // near-road cells to 2 m, keeping the full cut and both shoulders.
      // Preserve the same fine grid at narrow streams and yard entrances.
      const brook = river.brook && river.distance < 58 && river.y < 90 && river.y > 14
      // The mounds and ditches of the heath want half a metre to two.
      if ((step > 2 || heath) && (radius < 124 || brook)) {
        for (let v = z; v < z + block; v += cell) {
          for (let u = x; u < x + block; u += cell) {
            const px = u + cell / 2, pz = v + cell / 2
            const verge = road.nearest(px, pz).distance
            const stream = brook && channel.nearest(px, pz)
            const fine = verge < 26 || (stream && stream.distance < 21 && stream.y > 16 && stream.y < 80)
            const plain = step <= 2 ? step : fine ? 2 : verge < 64 ? Math.min(step, 4) : Math.min(step, cell)
            tile(u, v, cell, heath ? Math.min(plain, heath.grid(px, pz)) : plain)
          }
        }
      } else tile(x, z, block, step)
    }
  }

  // A power of two strictly above the unshared vertex count guarantees
  // an empty slot. The positions buffer already holds the integer keys.
  const shift = Math.clz32(capacity)
  const mask = 2 ** (32 - shift) - 1
  let vertices = new Uint32Array(mask + 1)
  const positions = new Float32Array(capacity * 3)
  const terrain = new Float32Array(capacity * 4)
  const indices = new Uint32Array(triangles * 3)
  let cursor = 0, checkpoint = 0

  // Only vertices on cell boundaries can belong to more than one tile.
  // Interior vertices are emitted once and reused via the index buffer.
  let count = 0
  function vertex(x: number, z: number) {
    if (x % cell === 0 || z % cell === 0) {
      // Use the high bits of a multiplicative hash for the aligned grid.
      // Index plus one reserves zero for an unused slot.
      let slot = Math.imul(x * 16384 + z, 0x9e3779b1) >>> shift
      while (vertices[slot]) {
        const i = vertices[slot] - 1
        if (positions[i * 3] === x && positions[i * 3 + 2] === z) return i
        slot = (slot + 1) & mask
      }
      vertices[slot] = count + 1
    }
    const index = count++
    const { y, sand, verge, bank, shelter } = sample(x, z)
    positions[index * 3] = x
    positions[index * 3 + 1] = y
    positions[index * 3 + 2] = z
    terrain[index * 4] = sand
    terrain[index * 4 + 1] = verge
    terrain[index * 4 + 2] = bank
    terrain[index * 4 + 3] = shelter
    return index
  }

  // Stitch each fine edge onto the straight edges of its coarser neighbour.
  // Keep the intermediate vertex so placement can query the same triangles.
  function stitch(a: number, b: number, c: number, t: number) {
    positions[a * 3 + 1] = mix(positions[b * 3 + 1], positions[c * 3 + 1], t)
    for (let k = 0; k < 4; k++) terrain[a * 4 + k] = mix(terrain[b * 4 + k], terrain[c * 4 + k], t)
  }
  // Keep each near-field region contiguous in the index buffer. Three can
  // then skip ground behind the player while all regions share normals.
  const sections = []
  for (const region of regions.values()) {
    const start = cursor
    for (const { i, size } of region) {
      if (cursor >= checkpoint) {
        yield
        checkpoint = cursor + 3072
      }
      // A coarse tile can cover sixteen small cells.
      for (let row = 0; row < size / cell; row++) {
        const start = i + row * side
        offsets.fill(cursor, start, start + size / cell)
        sizes.fill(size, start, start + size / cell)
      }
      const x = (i % side) * cell - span, z = Math.floor(i / side) * cell - north
      const step = steps[i]
      // After the first row, the upper corners a,c are exactly b,d from
      // the previous row, at offsets 1 and 4 in its six-index quad.
      const stride = 6 * (size / step)
      for (let v = z; v < z + size; v += step) {
        let a = v === z ? vertex(x, v) : indices[cursor - stride + 1]
        let b = vertex(x, v + step)
        for (let u = x; u < x + size; u += step) {
          const c = v === z ? vertex(u + step, v) : indices[cursor - stride + 4]
          const d = vertex(u + step, v + step)
          indices[cursor++] = a
          indices[cursor++] = b
          indices[cursor++] = c
          indices[cursor++] = b
          indices[cursor++] = d
          indices[cursor++] = c
          a = c
          b = d
        }
      }
      for (const offset of [-1, 1, -side, side]) {
        if ((offset === -1 && x === -span) || (offset === 1 && x + size === span)) continue
        const vertical = Math.abs(offset) === 1
        const neighbour = i + (offset > 0 ? offset * (size / cell) : offset)
        if (size === cell && steps[neighbour] <= step) continue
        const edge = (n: number) => vertical
          ? vertex(x + (offset > 0 ? size : 0), z + n)
          : vertex(x + n, z + (offset > 0 ? size : 0))
        // The next 64 m block may contain four differently spaced tiles
        // along this edge. Check each neighbour and align to its grid.
        for (let t = 0; t < size; t += step) {
          const spacing = steps[neighbour + Math.floor(t / cell) * (vertical ? side : 1)]
          if (!spacing || spacing <= step) continue
          const at = (vertical ? z : x) + t, rem = at - Math.floor(at / spacing) * spacing
          if (rem) stitch(edge(t), edge(t - rem), edge(t - rem + spacing), rem / spacing)
        }
      }
    }
    sections.push(indices.subarray(start, cursor))
  }

  // The two triangles in a grid square are [a,b,c] and [b,d,c].
  // Read the very same stitched elevations the GPU sees. Keeping one
  // index offset per cell lets us release the edge table after setup.
  vertices = new Uint32Array(0)
  const read = (offset: number) => positions[indices[offset] * 3 + 1]
  function height(x: number, z: number) {
    if (Math.abs(x) >= span || z <= -north || z >= south) return sample(x, z).y
    const i = cellIndex(x, z), step = steps[i], size = sizes[i]
    const x0 = Math.floor(x / step) * step, z0 = Math.floor(z / step) * step
    const u = (x - x0) / step, v = (z - z0) / step
    const col = (x0 - Math.floor(x0 / size) * size) / step, row = (z0 - Math.floor(z0 / size) * size) / step
    const start = offsets[i] + 6 * (row * (size / step) + col)
    const b = read(start + 1), c = read(start + 2)
    if (u + v <= 1) return (1 - u - v) * read(start) + b * v + c * u
    return (u + v - 1) * read(start + 4) + b * (1 - u) + c * (1 - v)
  }

  /** Which corner of the ground stands at this place of its own grid. */
  function corner(x: number, z: number) {
    const right = x >= span, below = z >= south, u = right ? x - 1 : x, v = below ? z - 1 : z
    const i = cellIndex(u, v), step = steps[i], size = sizes[i]
    const col = Math.floor((u - Math.floor(u / size) * size) / step), row = Math.floor((v - Math.floor(v / size) * size) / step)
    return indices[offsets[i] + 6 * (row * (size / step) + col) + (right ? below ? 4 : 2 : below ? 1 : 0)]
  }

  for (const { line, brook } of streams) line.measure(height, brook)

  // Water is where a sheet of it is drawn and stands over the ground (water/drawn.ts). In the valley that is the whole rule: a deck, a stone's back or a
  // source under the turf is dry because one sees that it is. On a race course, where nobody drives freely and the road is laid over the river,
  // the bed under a sheet counts too, whatever lies in it: nothing is planted there.
  const flooded = (x: number, z: number, y: number, top: number) => {
    if (top > y + .02) return true
    if (descent) return false
    const river = channel.nearest(x, z)
    return river.distance <= river.width + .5
  }

  const land = {
    corner, extent: { west: -span, east: span, north: -north, south },
    track, cut,
    /** Seen with the rivers of High (water/streams.ts), or with the plain ones: for good, whatever another valley is built for meanwhile. */
    rich,
    height, streams, shoreline, water: 0, runway, stripOffset, time: new Uniform(0),
    // The pale-strand weight the terrain material paints (0 to 1).
    sand: (x: number, z: number) => sample(x, z).sand,
    inYard: (x: number, z: number, reach = 0) => yard(x,z).distance < 1.8 + reach,
    distance: (x: number, z: number) => road.nearest(x, z, true).distance,
    riverDistance: (x: number, z: number) => channel.nearest(x, z, true).distance,
    // Use for threshold checks only. Beyond the search radius (45 m
    // for water and at least 40 m for roads), the distance can be Infinity.
    // Subtract the terrain shoulder to follow the road through the bridge tapers.
    roadEdge(x: number, z: number) {
      const hit = road.nearest(x,z)
      return hit.distance - (hit.width - terrainShoulder)
    },
    nearbyRiver: (x: number, z: number) => channel.nearest(x, z).distance,
    /** For what grows by the water: metres to the edge of the nearest stream, below 0 in its bed. A pool is wider than the reach above it (water/course.ts).
     *  A side stream counts as wide as Áin. Threshold checks only, as above. */
    nearbyBank(x: number, z: number) { const hit = channel.nearest(x, z); return hit.distance - streams[0].width - (hit.width - hit.usual) },
    /** The nearest stream: how far its middle is, how high its water stands there and half its width. */
    river: (x: number, z: number) => channel.nearest(x, z),
    nearbyRoad: (x: number, z: number) => road.nearest(x, z).distance,
    /** The road's own surface: how far its middle is, how high it lies there and half its width with the two metres of shoulder. */
    road: (x: number, z: number) => road.nearest(x, z),
    /** How high the water of a stream stands over this place, undefined where there is none. */
    waterAt(x: number, z: number, knownHeight?: number) {
      const top = drawn.at(x, z)
      return top > -Infinity && flooded(x, z, knownHeight ?? height(x, z), top) ? top : undefined
    },
    wet(x: number, z: number, knownHeight?: number) {
      const top = drawn.at(x, z), y = knownHeight ?? height(x, z)
      return y <= .05 || top > -Infinity && flooded(x, z, y, top) || drawn.sheet > y + buried
    },
    /** A sheet, water or gravel, that would stand in the doors of a car. */
    deep(x: number, z: number) { drawn.at(x, z); return drawn.sheet > height(x, z) + buried },
    positions: positions.subarray(0, count * 3),
    terrain: terrain.subarray(0, count * 4),
    indices, sections,
  }
  const drawn = yield* drawnSteps(land, rich)
  return land
}

type Terrain = ReturnType<typeof buildTerrain> extends Generator<unknown, infer T> ? T : never
// The last courses driven, the current one first. A round of a cup and a
// timed lap carry their own copy of the track, so compare what shapes the
// land instead of the object. Laps do not.
const kept: Terrain[] = []
const room = 3
export function sameCourse(a: Track, b: Track) {
  if (a === b) return true
  const keys = Object.keys(a) as (keyof Track)[]
  return keys.length === Object.keys(b).length && keys.every(key => key === 'laps' || Object.is(a[key],b[key]))
}
// Another graphics setting may need another land.
const find = (track: Track) => { const cut = carved(), rich = landReady(); return kept.find(land => land.cut === cut && land.rich === rich && sameCourse(land.track,track)) }
function use(land: Terrain) {
  if (kept[0] === land) return land
  const at = kept.indexOf(land)
  if (at >= 0) kept.splice(at,1)
  kept.unshift(land)
  kept.length = Math.min(kept.length,room)
  return land
}

// Draw from the menu's idle frame time. A player can launch at any point:
// the normal synchronous load finishes the same iterator without restarting.
// An unfinished draft cannot affect the elevation field in the current view.
export class TerrainDraft {
  private work: ReturnType<typeof buildTerrain>
  private result?: Terrain
  constructor(readonly track: Track) {
    this.work = buildTerrain(track)
    this.result = find(track)
  }

  prepare(budgetMs = 2) {
    if (this.result) return true
    const until = performance.now() + budgetMs
    do {
      const step = this.work.next()
      if (step.done) {
        this.result = step.value
        return true
      }
    } while (performance.now() < until)
    return false
  }

  activate() {
    this.prepare(Infinity)
    return use(this.result!)
  }
}

export function terrainFor(track: Track) {
  const land = find(track)
  return land ? use(land) : new TerrainDraft(track).activate()
}

/** The same terrain, a slice at a time. */
export function* terrainSteps(track: Track): Steps<Terrain> {
  return use(find(track) ?? (yield* buildTerrain(track)))
}

// The land that already stands at this course, whichever copy of its track asks:
// a race and the field around it hold one each. Building it takes a quarter of a
// second, so code that runs in every frame asks here.
export function landAt(track: Track) {
  // A field and its race may use two copies with different lap counts.
  // Prefer the visible land. A background request must not reorder the cache.
  // The graphics in force are those of the picture, also while a valley for another setting is built between two frames.
  const cut = carved(), rich = landReady()
  let other: Terrain | undefined
  for (const land of kept) if (land.track === track || (land.track.id === track.id && sameCourse(land.track,track))) {
    if (land.cut === cut && land.rich === rich) return land
    other ??= land
  }
  return other ?? terrainFor(track)
}
