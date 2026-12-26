// Draws the land of the shoreline menu, once: scripts/bake-shore.mjs opens this and keeps the picture.
// The coast is the real one of Sæbólsvík, turned so that it runs up the screen with the bay to its right.
import '@fontsource/barlow-condensed/latin-700-italic.css'
import '@fontsource/barlow-condensed/latin-ext-700-italic.css'
import road624 from '../src/data/road-624.json'
import { elevation } from '../src/elevation'
import { coastline, rivers } from '../src/terrain-hydrography'
import { surveyRoads } from '../src/tracks'
import { land } from '../src/shore/land'

type Point = readonly [number, number]
// Metres from Brekka: x to the east, y to the south.
const brekka = {lat:66.0346, lon:-23.6845}, perLon = 45400, perLat = 111500
const metres = ([lon, lat]:readonly [number, number]):Point => [(lon - brekka.lon) * perLon, (brekka.lat - lat) * perLat]

/** Fewer points, and no line further than eps from where it was. */
function thin(line:readonly Point[], eps:number):Point[] {
  if (line.length < 3) return [...line]
  const keep = new Set([0, line.length - 1]), todo = [[0, line.length - 1]]
  for (let part; (part = todo.pop());) {
    const [a, b] = part, [ax, ay] = line[a], dx = line[b][0] - ax, dy = line[b][1] - ay, long = Math.hypot(dx, dy)
    let most = 0, at = 0
    for (let k = a + 1; k < b; k++) {
      const px = line[k][0] - ax, py = line[k][1] - ay, off = long > 1e-9 ? Math.abs(dy * px - dx * py) / long : Math.hypot(px, py)
      if (off > most) { most = off;at = k }
    }
    if (most > eps) { keep.add(at);todo.push([a, at], [at, b]) }
  }
  return line.filter((_, i) => keep.has(i))
}
const n = (v:number) => String(Math.round(v * 10) / 10)
/** Soft corners: every point pulls the line, and the line goes through the middle between two of them. */
function silk(line:readonly Point[], closed = false) {
  const mid = (a:Point, b:Point):Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  if (closed) {
    const ring = line.slice(0, -1), start = mid(ring[ring.length - 1], ring[0])
    return 'M' + n(start[0]) + ' ' + n(start[1]) + ring.map((p, i) => { const m = mid(p, ring[(i + 1) % ring.length]);return 'Q' + n(p[0]) + ' ' + n(p[1]) + ' ' + n(m[0]) + ' ' + n(m[1]) }).join('') + 'Z'
  }
  const end = line[line.length - 1]
  return 'M' + n(line[0][0]) + ' ' + n(line[0][1]) + line.slice(1, -1).map((p, i) => { const m = mid(p, line[i + 2]);return 'Q' + n(p[0]) + ' ' + n(p[1]) + ' ' + n(m[0]) + ' ' + n(m[1]) }).join('') + 'L' + n(end[0]) + ' ' + n(end[1])
}

/** The heights of the valley on a net of 18 m, a little softened, and the lines of equal height through it. */
const west = -7000, east = 3400, north = -4600, south = 6400, net = 18, cols = Math.floor((east - west) / net) + 1, rows = Math.floor((south - north) / net) + 1
function heights() {
  let g = Array.from({length:rows}, (_, j) => Float64Array.from({length:cols}, (_, i) => elevation(brekka.lat - (north + j * net) / perLat, brekka.lon + (west + i * net) / perLon)))
  for (let n = 0; n < 3; n++) {
    const was = g
    g = was.map((row, j) => j === 0 || j === rows - 1 ? row : row.map((v, i) => i === 0 || i === cols - 1 || v <= .01 ? v
      : (v * 4 + (was[j - 1][i] + was[j + 1][i] + row[i - 1] + row[i + 1]) * 2 + was[j - 1][i - 1] + was[j - 1][i + 1] + was[j + 1][i - 1] + was[j + 1][i + 1]) / 16))
  }
  return g
}
function level(g:readonly Float64Array[], at:number) {
  const pieces:[Point, Point][] = []
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
    const corner = [g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]], low = Math.min(...corner)
    if (!(low < at && at <= Math.max(...corner))) continue
    const where:Point[] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], cuts:Point[] = []
    for (let k = 0; k < 4; k++) {
      const a = corner[k], b = corner[(k + 1) % 4], p = where[k], q = where[(k + 1) % 4], t = (at - a) / (b - a)
      if (a < at !== b < at) cuts.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
    }
    for (let k = 0; k + 1 < cuts.length; k += 2) pieces.push([cuts[k], cuts[k + 1]])
  }
  // The pieces, put end to end.
  const key = (p:Point) => Math.round(p[0] * 1000) + ',' + Math.round(p[1] * 1000), at2 = new Map<string, number[]>(), used = new Set<number>()
  pieces.forEach((piece, i) => { for (const p of piece) { const k = key(p);at2.set(k, [...at2.get(k) ?? [], i]) } })
  const lines:Point[][] = []
  for (let start = 0; start < pieces.length; start++) {
    if (used.has(start)) continue
    used.add(start)
    const line:Point[] = [...pieces[start]]
    for (const front of [false, true]) for (;;) {
      const tip = line[front ? 0 : line.length - 1], next = at2.get(key(tip))?.find(i => !used.has(i))
      if (next === undefined) break
      used.add(next)
      const [a, b] = pieces[next], on = key(a) === key(tip) ? b : a
      if (front) line.unshift(on); else line.push(on)
    }
    lines.push(line)
  }
  return lines.flatMap(line => {
    const p = thin(line, .8).map(([x, y]):Point => [Math.round(west + x * net), Math.round(north + y * net)])
    const long = p.slice(1).reduce((sum, q, i) => sum + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0)
    if (p.length < 3 || long < 260) return []
    return [silk(p, p.length > 3 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 1)]
  }).join('')
}

// Into the picture: 5 m to a unit, turned by 14 degrees, with the coast's furthest point 760 units out.
const scale = .2, turn = -14 * Math.PI / 180, c = Math.cos(turn), s = Math.sin(turn), down = 856, {top, wide, tall} = land, bottom = top + tall
const turned = thin(coastline.map(metres), 3).map(([x, y]):Point => [-scale * (x * s + y * c), scale * (x * c - y * s) + down])
function furthest(line:readonly Point[], y:number) {
  let x = -Infinity
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, ay] = line[i], [bx, by] = line[i + 1]
    if ((ay - y) * (by - y) <= 0 && ay !== by) x = Math.max(x, ax + (bx - ax) * (y - ay) / (by - ay))
  }
  return x
}
let far = -Infinity
for (let y = 0; y <= 1080; y += 2) far = Math.max(far, furthest(turned, y))
const shift = 760 - far, coastPoints = turned.map(([x, y]):Point => [x + shift, y])
// Where the survey stops short of the picture it goes on the way it was going.
const first = coastPoints[0], last = coastPoints[coastPoints.length - 1]
if (first[1] > top - 60) coastPoints.unshift([first[0] - 20, top - 60])
if (last[1] < bottom + 60) coastPoints.push([last[0] - 30, bottom + 60])

function draw() {
  const coast = silk(coastPoints), ground = coast + 'L-400 ' + (bottom + 60) + 'L-400 ' + (top - 60) + 'Z', sea = coast + 'L1400 ' + (bottom + 60) + 'L1400 ' + (top - 60) + 'Z'
  const g = heights(), all = 'x="-500" y="-600" width="2000" height="2600"'
  const line = (d:string, stroke:string, opacity:number, width:number) => '<path d="' + d + '" stroke="' + stroke + '" stroke-opacity="' + opacity + '" stroke-width="' + width + '" fill="none" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>'
  const contours = [2, ...Array.from({length:25}, (_, i) => 25 * (i + 1))].map(h => line(level(g, h), '#9cc8e6', h % 100 ? .17 : .34, h % 100 ? .9 : 1.3)).join('')
  const roads = surveyRoads.map(r => silk(thin(r.map(metres), 6))).join(''), road = silk(thin((road624 as number[][]).map(([, x, y]):Point => [x, y]), 3))
  // Lines along the shore, as on a sea chart.
  const waves = [[9, .46], [21, .25], [37, .12]].map(([d, opacity], i) => '<mask id="w' + i + '" maskUnits="userSpaceOnUse" ' + all + '><rect ' + all + ' fill="#fff"/><path d="' + coast + '" fill="none" stroke="#000" stroke-width="' + (d * 2 - 1.3) + '" stroke-linejoin="round"/></mask>'
    + '<g clip-path="url(#sea)"><path mask="url(#w' + i + ')" d="' + coast + '" fill="none" stroke="#bfeff4" stroke-opacity="' + opacity + '" stroke-width="' + (d * 2 + 1.3) + '" stroke-linejoin="round"/></g>').join('')
  const tone = (id:string, stops:string) => '<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="760" y2="0">' + stops + '</linearGradient>'
  document.body.innerHTML = '<svg width="' + wide + '" height="' + tall + '" viewBox="0 ' + top + ' ' + wide + ' ' + tall + '"><defs>'
    + '<clipPath id="land"><path d="' + ground + '"/></clipPath><clipPath id="sea"><path d="' + sea + '"/></clipPath>'
    + tone('ground', '<stop offset="0" stop-color="#05142a"/><stop offset=".75" stop-color="#07182e"/><stop offset="1" stop-color="#0a2038"/>')
    // Under the words the land is nearly one tone; what is on it comes up toward the shore.
    + tone('calm', '<stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset=".74" stop-color="#fff" stop-opacity=".22"/><stop offset=".92" stop-color="#fff"/>')
    + '<mask id="quiet" maskUnits="userSpaceOnUse" ' + all + '><rect ' + all + ' fill="url(#calm)"/></mask>'
    + '<filter id="shade" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="14"/></filter><filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="4"/></filter></defs>'
    + '<g clip-path="url(#sea)"><path d="' + coast + '" fill="none" stroke="#020a16" stroke-opacity=".6" stroke-width="44" filter="url(#shade)"/></g>'
    + '<path d="' + ground + '" fill="url(#ground)"/><g clip-path="url(#land)"><g mask="url(#quiet)"><g transform="matrix(' + [-scale * s, scale * c, -scale * c, -scale * s, shift, down].join(' ') + ')">'
    + contours + line(rivers.map(r => silk(thin(r.map(metres), 8))).join(''), '#5fb4d8', .5, 1.6) + line(roads, '#b9d3e4', .32, 1.4) + line(road, '#ff4c25', .7, 3) + '</g></g></g>' + waves
    + '<g clip-path="url(#sea)"><path d="' + coast + '" fill="none" stroke="#7ef2ee" stroke-opacity=".55" stroke-width="7" filter="url(#glow)"/></g><path d="' + coast + '" fill="none" stroke="#c6fbf9" stroke-width="2.2" stroke-linejoin="round"/>'
    + '<text transform="translate(' + n(furthest(coastPoints, 910) - 26) + ' 910) rotate(-76)" text-anchor="middle" font-family="Barlow Condensed" font-style="italic" font-weight="700" font-size="28" letter-spacing="7" fill="#8cacc1">SÆBÓLSVÍK</text></svg>'
  const at = []
  for (let y = top; y <= bottom; y += land.step) at.push(Math.round(furthest(coastPoints, y)))
  return at
}
Object.assign(window, {coast:draw()})
