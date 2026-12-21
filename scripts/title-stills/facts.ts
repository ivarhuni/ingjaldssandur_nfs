// Data facts for the Brekka title stills (spike t3/menu-brekka).
// tsx scripts/title-stills/facts.ts <ornefni_flakar.json> <poses.json> > out.json
// The first file is the IS 50V place-name polygons (gis.is WFS, CC BY 4.0) for
// bbox -23.80,65.98,-23.58,66.09. For the Brekka house and each pose it gives
// the skyline on every 2° from the DEM, whether open sea shows over the land
// on that bearing, and each named mountain's bearing and angle.
import { readFileSync } from 'node:fs'
import { elevation } from '../../src/elevation'
import { terrainFor } from '../../src/terrain-height'
import { road624 } from '../../src/road-624'
import { parcels } from '../../src/farm-parcels'
import { brekkaLane } from '../../src/descent-drives'

const LAT0 = 66.0346, LON0 = -23.6845
const toXZ = (lat: number, lon: number) => [(lon - LON0) * 45400, (LAT0 - lat) * 111500]
const toLL = (x: number, z: number) => [LAT0 - z / 111500, LON0 + x / 45400]
const dem = (x: number, z: number) => { const [la, lo] = toLL(x, z); return elevation(la, lo) }
const land = terrainFor(road624)
const deg = 180 / Math.PI
const bearing = (x0: number, z0: number, x: number, z: number) => (Math.atan2(x - x0, -(z - z0)) * deg + 360) % 360

type Ring = number[][]
type Named = { name: string, id: string, rings: Ring[] }
function inside([x, z]: number[], ring: Ring) {
  let c = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j]
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c
  }
  return c
}
const [polyFile, posesFile] = process.argv.slice(2)
const named: Named[] = []
for (const f of JSON.parse(readFileSync(polyFile, 'utf8')).features) {
  const g = f.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
  for (const p of polys) named.push({ name: f.properties.ornefni ?? f.properties.nafn, id: f.id, rings: p.map((r: Ring) => r.map(([lo, la]) => toXZ(la, lo))) })
}
// "Ingjaldssandur" names the whole valley, not a summit or a face.
const valleyNames = new Set(['Ingjaldssandur'])
const which = (x: number, z: number) => named.filter(n => inside([x, z], n.rings[0]) && !n.rings.slice(1).some(r => inside([x, z], r))).map(n => n.name)
const summits = named.map(n => {
  let best = { h: -1, x: 0, z: 0 }
  const xs = n.rings[0].map(p => p[0]), zs = n.rings[0].map(p => p[1])
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += 20) for (let z = Math.min(...zs); z <= Math.max(...zs); z += 20) {
    if (!inside([x, z], n.rings[0])) continue
    const e = dem(x, z)
    if (e > best.h) best = { h: e, x, z }
  }
  const [lat, lon] = toLL(best.x, best.z)
  return { name: n.name, id: n.id, x: Math.round(best.x), z: Math.round(best.z), lat: +lat.toFixed(5), lon: +lon.toFixed(5), h: Math.round(best.h) }
}).filter(s => s.h > 150 && !valleyNames.has(s.name))

// Skyline and sea per bearing for an eye at (x, z), h metres above the survey ground.
function view(cx: number, cz: number, eye: number, from = 0, to = 360, step = 2) {
  const e0 = dem(cx, cz) + eye, rows = []
  for (let b = from; b < to; b += step) {
    const s = Math.sin(b / deg), c = -Math.cos(b / deg)
    let max = -90, at = 0, sea = 0
    for (let d = 10; d < 16000; d += d < 500 ? 5 : d < 3000 ? 10 : 25) {
      const x = cx + s * d, z = cz + c * d
      const [la, lo] = toLL(x, z)
      if (la < 65.97 || la > 66.11 || lo < -23.83 || lo > -23.55) break
      const g = dem(x, z), a = Math.atan2(g - e0, d) * deg
      if (g <= .2 && !sea && a > max - .02) sea = d
      if (a > max) { max = a; at = d }
    }
    rows.push({ b: (b + 360) % 360, skyline: +max.toFixed(2), dist: Math.round(at), crest: Math.round(dem(cx + s * at, cz + c * at)), names: which(cx + s * at, cz + c * at).join('/'), sea })
  }
  return rows
}
function peaks(cx: number, cz: number, eye: number) {
  const e0 = dem(cx, cz) + eye
  return summits.map(s => ({ ...s, bearing: +bearing(cx, cz, s.x, s.z).toFixed(1), dist: Math.round(Math.hypot(s.x - cx, s.z - cz)),
    angle: +(Math.atan2(s.h - e0, Math.hypot(s.x - cx, s.z - cz)) * deg).toFixed(2) })).sort((a, b) => a.bearing - b.bearing)
}
// Line of sight from an eye h metres above the DEM at (cx, cz) to a ground
// point (x, z, lifted by lift metres): the margin in degrees by which the
// point clears the highest terrain in front of it (positive: in view).
// Earth curvature with refraction k = 0.13, as the data lenses used.
function sight(cx: number, cz: number, eye: number, x: number, z: number, lift = 0) {
  const e0 = dem(cx, cz) + eye, total = Math.hypot(x - cx, z - cz)
  const drop = (d: number) => d * d * (1 - .13) / (2 * 6371000)
  const target = Math.atan2(dem(x, z) + lift - drop(total) - e0, total) * deg
  let block = -90
  for (let d = 4; d < total - 3; d += d < 300 ? 2 : 5) {
    const u = d / total, g = dem(cx + (x - cx) * u, cz + (z - cz) * u) - drop(d)
    block = Math.max(block, Math.atan2(g - e0, d) * deg)
  }
  return +(target - block).toFixed(2)
}
// Corners of a farm parcel (src/farm-parcels.ts), with its offset, as in src/brekka-yard.ts.
function corners(kind: string) {
  const [, la, lo, b, w, d, , dx = 0, dz = 0] = parcels.find(([k]) => k === kind)!
  const t = (180 - b) * Math.PI / 180, c = Math.cos(t), s = Math.sin(t)
  const [x0c, z0c] = toXZ(la, lo)
  const x0 = x0c + c * dx + s * dz, z0 = z0c - s * dx + c * dz
  return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([u, v]) => [+(x0 + c * u + s * v).toFixed(2), +(z0 - s * u + c * v).toFixed(2)])
}
// Nearest point of Áin's channel as the game models it: distance and bearing.
function river(x: number, z: number) {
  for (let r = 5; r <= 600; r += 5) for (let b = 0; b < 360; b += 2) {
    const px = x + Math.sin(b / deg) * r, pz = z - Math.cos(b / deg) * r
    if (land.nearbyRiver(px, pz) < 2) return { dist: r, bearing: b }
  }
  return null
}
const out: Record<string, unknown> = { house: { x: -7.43, z: -18.35, ground: +dem(-7.43, -18.35).toFixed(1), skyline: view(-7.43, -18.35, 1.5), peaks: peaks(-7.43, -18.35, 1.5) } }
if (posesFile) {
  // poses.json, or a render plan (shots.json) before poses.json exists.
  const parsed = JSON.parse(readFileSync(posesFile, 'utf8'))
  type Shot = { id: string, width: number, height: number, layers: string[], frame: { eye: number[], look: number[], fov: number } }
  const poses = Array.isArray(parsed) ? (parsed as Shot[]).filter(s => s.layers.includes('plate')).map(s => ({ id: s.id, camera: { frame: s.frame.eye, look: s.frame.look,
    hfov: 2 * Math.atan(Math.tan(s.frame.fov * Math.PI / 360) * s.width / s.height) * deg } })) : parsed.stills
  for (const p of poses) {
    const [x, z, h] = p.camera.frame, [look] = p.camera.look, half = p.camera.hfov / 2
    const from = Math.floor(look - half), to = Math.ceil(look + half)
    const within = (b: number) => Math.abs(((b - look + 540) % 360) - 180) <= half
    // A summit shows only if it is the skyline on its own bearing.
    const inFrame = peaks(x, z, h).filter(s => within(s.bearing))
      .map(s => { const r = view(x, z, h, s.bearing, s.bearing + .5, 1)[0]; return { ...s, skyline: r.skyline, visible: s.angle >= r.skyline - .1 } })
    const sky = view(x, z, h, from, to + 1, 1)
    // Road 624 and the farm lane: every 10 m (lane: 2 m) inside the frame, with the line-of-sight margin.
    const roadRows: { d: number, b: number, dist: number, margin: number }[] = []
    for (let d = 0; d <= road624.length; d += 10) {
      const q = road624.at(d).position, b = bearing(x, z, q.x, q.z), dist = Math.hypot(q.x - x, q.z - z)
      if (within(b) && dist < 6000) roadRows.push({ d, b: +b.toFixed(1), dist: Math.round(dist), margin: sight(x, z, h, q.x, q.z, .1) })
    }
    const seen = roadRows.filter(r => r.margin > 0)
    const laneRows: { b: number, dist: number, margin: number }[] = []
    const pts = brekkaLane.points
    for (let i = 1; i < pts.length; i++) {
      const span = Math.hypot(pts[i][0] - pts[i-1][0], pts[i][1] - pts[i-1][1])
      for (let s = 0; s < span; s += 2) {
        const qx = pts[i-1][0] + (pts[i][0] - pts[i-1][0]) * s / span, qz = pts[i-1][1] + (pts[i][1] - pts[i-1][1]) * s / span
        const b = bearing(x, z, qx, qz)
        if (within(b)) laneRows.push({ b: +b.toFixed(1), dist: Math.round(Math.hypot(qx - x, qz - z)), margin: sight(x, z, h, qx, qz, .05) })
      }
    }
    const buildings = Object.fromEntries(['brekka', 'garage', 'sheepFront', 'sheepBack'].map(k => [k, corners(k).map(([cx, cz]) => ({ frame: [cx, cz], bearing: +bearing(x, z, cx, cz).toFixed(1), dist: +Math.hypot(cx - x, cz - z).toFixed(1), inFrame: within(bearing(x, z, cx, cz)) }))]))
    out[p.id] = { ground: +land.height(x, z).toFixed(2), demGround: +dem(x, z).toFixed(2), frame: [from, to], seaInFrame: sky.filter(r => r.sea).map(r => r.b),
      peaksInFrame: inFrame, skyline: sky.filter(r => r.b % 4 === 0), river: river(x, z),
      road624: { inFrame: roadRows.length, seen: seen.length, bearings: seen.length ? [Math.min(...seen.map(r => r.b)), Math.max(...seen.map(r => r.b))] : null,
        dist: seen.length ? [Math.min(...seen.map(r => r.dist)), Math.max(...seen.map(r => r.dist))] : null, stations: seen.length ? [seen[0].d, seen.at(-1)!.d] : null },
      lane: { inFrame: laneRows.length, seen: laneRows.filter(r => r.margin > 0).length, rows: laneRows.filter((_, i) => i % 5 === 0) }, buildings }
  }
}
console.log(JSON.stringify(out, null, 1))
