// Run node_modules/.bin/tsx scripts/map-circuits.ts from the project root.
// All drawing data and fonts come from this checkout and its npm packages.
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { testBrowser } from './test-browser.mjs'
import { airstrip, airstripFrame } from '../src/airstrip'
import { parcels } from '../src/farm-parcels'
import { raceStunts } from '../src/race-stunts'
import { glyphMarks, type PieceGlyph } from '../src/set-piece-director'
import { coastline, rivers } from '../src/terrain-hydrography'
import { followsRoad, racingTracks, surveyRoads } from '../src/tracks'
import type { Track } from '../src/types'

const ink = '#0a1723', panel = '#102634', light = '#fff6dd', quiet = '#b2c6cf'
const cyan = '#86f4f1', orange = '#ff7046', blue = '#3597c4', grey = '#78909e', sand = '#e5c48b'
const width = 1800, height = 1578, bendRadius = 55
const decimal = (value: number) => String(value).replace('.', ',')
const km = (metres: number) => (metres / 1000).toFixed(2).replace('.', ',') + ' km'
const point = (x: number, y: number) => x.toFixed(2) + ',' + y.toFixed(2)
const text = (x: number, y: number, size: number, label: string, color = light, end = false, display = false) =>
  `<text x="${x}" y="${y}" fill="${color}" font-family="${display ? 'Display' : 'Body'}"
    font-size="${size}" text-anchor="${end ? 'end' : 'start'}">${label}</text>`
const line = (d: string, colour: string, weight: number) =>
  `<path d="${d}" stroke="${colour}" stroke-width="${weight}" fill="none" stroke-linejoin="round"/>`
const arrow = (x: number, y: number, degrees = 0) =>
  `<path d="M12,0L-10,-9L-5,0L-10,9Z" fill="${cyan}" stroke="${ink}" stroke-width="2"
    transform="translate(${point(x,y)}) rotate(${degrees})"/>`
const house = (x: number, y: number) =>
  `<rect x="${x-3.6}" y="${y-3.6}" width="7.2" height="7.2" fill="#ffb064" stroke="${ink}"/>`

// Align the festival markers with the elevation plot. A fork's bright arm
// points to the boost strip from the driver's perspective on approach.
const fork = (side: number) => `<g transform="scale(${side} 1)">
  ${line('M0,7 V2 L-6,-5', grey, 2.5)}
  ${line('M0,7 V2 L6,-5', cyan, 3)}
  <path d="M0,-7 H7 V0 Z" fill="${cyan}"/></g>`
const jump = '<path d="M-8,5 L7,-5 V5 Z" fill="#ffd068"/>'
const ford = line('M-7,-2 Q-3.5,-6 0,-2 T7,-2 M-7,3 Q-3.5,-1 0,3 T7,3', '#71ceff', 2.2)
const loop = line('M-8,6 H0 a6,6 0 1,1 .01,0 H8', light, 2.5)
// One glyph per set-piece, chosen by its kind and profile.
const glyphs: Readonly<Record<PieceGlyph, string>> = {
  jump, ford, loop,
  flight: line('M-8,4 Q0,-8 8,4', '#ffd068', 2.5),
  hops: line('M-8,5 Q-5.3,-3 -2.7,5 Q0,-2 2.7,5 Q5.3,-1 8,5', '#ffd068', 2.2),
  bank: line('M-8,6 H4 Q8,6 8,-6', sand, 2.6),
  ripple: line('M-8,3 Q-4,-3 0,3 T8,3', sand, 2.4),
  boost: line('M-6,-6 L0,0 L-6,6 M0,-6 L6,0 L0,6', cyan, 2.4),
}

function markers(track: Track) {
  const { forks } = raceStunts(track)
  const mark = (start: number, end: number, symbol: string) =>
    `<g transform="translate(${point(16 + 393 * (start + end) / (2 * track.length), 425)})">${symbol}</g>`
  return [
    ...forks.map(s => mark(s.start, s.end, fork(s.fastSide))),
    ...glyphMarks(track).map(({ spec, glyph }) => mark(spec.start, spec.start + spec.span, glyphs[glyph])),
  ].join('')
}

// A regular half-metre survey prints the source for the course guide.
function measure(t: Track) {
  const n = Math.ceil(t.length * 2)
  let tight = 0, overlap = 0, radius = Infinity, low = Infinity, high = -Infinity
  for (let i = 0; i < n; ++i) {
    const s = t.length * i / n
    const { curvature, position } = t.at(s)
    const r = 1 / Math.abs(curvature)
    radius = Math.min(radius, r)
    low = Math.min(low, position.y)
    high = Math.max(high, position.y)
    if (r < 100) ++tight
    if (followsRoad(t, s)) ++overlap
  }
  return { name: t.name, difficulty: ['Easy', 'Medium', 'Hard'][t.difficulty-1],
    lap: Math.round(t.length), width: t.width, radius: radius.toFixed(1),
    tight: (100 * tight / n).toFixed(1) + '%', survey: (100 * overlap / n).toFixed(1) + '%',
    elevation: Math.round(low) + '–' + Math.round(high) + ' m' }
}

function draw(t: Track, index: number) {
  const n = 600
  const lap = Array.from({ length: n + 1 }, (_, i) => t.at(i * t.length / n))
  const xs = lap.map(p => p.position.x), zs = lap.map(p => p.position.z), ys = lap.map(p => p.position.y)
  const west = Math.min(...xs), east = Math.max(...xs), south = Math.max(...zs)
  // Leave the pale strand in frame on all three Sæból views.
  const north = Math.min(...zs) - (t.id.startsWith('saebol') ? 110 : 0)
  const scale = Math.min(367 / (east - west), 231 / (south - north))
  const px = (x: number) => 212.5 + (x - (east + west) / 2) * scale
  const py = (z: number) => 200 + (z - (north + south) / 2) * scale
  const project = ({ x, z }: { x: number, z: number }) => point(px(x), py(z))
  const path = (coords: ReadonlyArray<readonly [number, number]>) =>
    'M' + coords.map(([lon, lat]) => project({ x: (lon-t.lon)*45400, z: (t.lat-lat)*111500 })).join(' L')
  const strip = airstripFrame(t)
  const route = 'M' + lap.map(p => project(p.position)).join(' L') + 'Z'
  const turns = lap.slice(0, -1).map(({ curvature, position }, i) =>
    Math.abs(curvature) > 1 / bendRadius ? 'M'+project(position)+' L'+project(lap[i+1].position) : '').join('')
  const start = lap[0]
  const heading = Math.atan2(start.forward.z, start.forward.x) * 180 / Math.PI
  const low = Math.min(...ys), high = Math.max(...ys)
  const profile = 'M' + ys.map((y, i) => point(16 + i * 393 / n, 404 - 37 * (y-low) / (high-low))).join(' L')
  const difficulty = ['Létt', 'Miðlungs', 'Erfið'][t.difficulty-1]
  const surface = t.id === 'airport' ? 'Malbik' : 'Möl'
  const bar = 200 * scale
  return `<g transform="translate(${28 + index%4 * 440} ${108 + Math.floor(index/4) * 466})">
    <rect width="425" height="450" fill="${panel}"/>
    ${text(16, 33, 20, String(index+1).padStart(2,'0'), cyan)}
    ${text(52, 34, 31, t.name, light, false, true)}
    ${text(409, 34, 27, km(t.length), cyan, true, true)}
    ${text(17, 57, 17, difficulty + '  ·  ' + surface, quiet)}
    ${text(409, 57, 17, decimal(t.width) + ' m á breidd', quiet, true)}
    <clipPath id="map-${index}"><rect y="69" width="425" height="262"/></clipPath>
    <g clip-path="url(#map-${index})">
      <path d="${path(coastline)} L8000,-8000 H-8000 Z" fill="#114362"/>
      ${line(path(coastline), sand, 4)}
      ${line('M'+project(strip.south)+' L'+project(strip.north), grey, airstrip.width * scale)}
      ${rivers.map((river,i) => line(path(river), blue, i === 0 ? 4 : 2)).join('')}
      ${surveyRoads.map(road => line(path(road), grey, 2)).join('')}
      ${parcels.map(([,lat,lon]) => {
        const x = px((lon-t.lon)*45400), y = py((t.lat-lat)*111500)
        return x > 4 && x < 421 && y > 73 && y < 327 ? house(x,y) : ''
      }).join('')}
      ${line(route, ink, 10)}
      ${line(route, light, 5.7)}
      ${turns && line(turns, orange, 6)}
      ${arrow(px(start.position.x), py(start.position.z), heading)}
    </g>
    ${line('M16,342 v7 h'+bar+' v-7 M'+(16+bar/2)+',345 v4', quiet, 1.7)}
    ${text(24+bar, 352, 16, '200 m', quiet)}
    ${text(409, 352, 17, metrics[index].elevation, quiet, true)}
    <path d="${profile} L409,404 H16 Z" fill="#20616b"/>
    ${line(profile, '#72d9cc', 1.8)}
    ${line('M16,420 v10 M409,420 v10', grey, 2)}
    ${markers(t)}
  </g>`
}

function legend() {
  const rows = [
    [arrow(15, 0), 'Rásmark og akstursstefna'],
    [line('M0,0 H32', light, 5.7), 'Keppnisbraut'],
    [line('M0,0 H32', orange, 6), 'Beygja með radíus undir ' + bendRadius + ' m'],
    [line('M0,0 H32', blue, 4), 'Ár og lækir'],
    [line('M0,0 H32', grey, 3), 'Vegir og flugbraut'],
    [line('M0,0 H32', sand, 4), 'Strönd'],
    [house(16, 0), 'Hús og tóftir'],
    [line('M0,4 L10,-4 L19,1 L32,-3', '#72d9cc', 2), 'Hæð yfir sjó á einum hring'],
    [`<g transform="translate(6 0)">${fork(-1)}</g><g transform="translate(26 0)">${fork(1)}</g>`, 'Hraðari leið til vinstri eða hægri'],
    [`<g transform="translate(16 0)">${jump}</g>`, 'Stökkpallur'],
    [`<g transform="translate(16 0)">${ford}</g>`, 'Vað'],
    [`<g transform="translate(16 0)">${loop}</g>`, 'Lykkja'],
  ]
  return `<g transform="translate(1384 1080)">
    ${text(0, 0, 34, 'Skýringar', light, false, true)}
    ${rows.map(([icon, label],i) => `<g transform="translate(0 ${37 + i*33})">${icon}${text(52, 7, 20, label)}</g>`).join('')}
  </g>`
}

function font(name: string, file: string) {
  const data = readFileSync('node_modules/@fontsource/'+file).toString('base64')
  return `@font-face{font-family:${name};src:url(data:font/woff2;base64,${data}) format("woff2")}`
}

const metrics = racingTracks.map(measure)
console.table(metrics)
const total = racingTracks.reduce((sum,t) => sum + t.length * t.laps, 0)
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${2*width}" height="${2*height}" viewBox="0 0 ${width} ${height}">
  <style>
    ${font('Body', 'barlow/files/barlow-latin-600-normal.woff2')}
    ${font('Display', 'barlow-condensed/files/barlow-condensed-latin-700-italic.woff2')}
  </style>
  <rect width="100%" height="100%" fill="${ink}"/>
  ${text(28, 72, 63, 'Ingjaldssandur', light, false, true)}
  ${text(399, 68, 27, racingTracks.length + ' brautir  ·  ' + racingTracks[0].laps + ' hringir á hverri braut  ·  ' + km(total) + ' alls', cyan)}
  ${text(1735, 65, 21, 'Norður', quiet, true)}
  ${arrow(1758, 57, -90)}
  ${racingTracks.map(draw).join('')}
  ${legend()}
  ${text(28, 1546, 18, 'Skáldaðar keppnisbrautir  ·  IS 50V og ÍslandsDEM, Náttúrufræðistofnun  ·  CC BY 4.0  ·  © OpenStreetMap contributors', quiet)}
</svg>`

// Use the same offline renderer on Windows and macOS. The browser is only
// needed when rebuilding the guide, never when launching the game.
const browser = await chromium.launch(testBrowser(['--disable-gpu']))
try {
  const page = await browser.newPage()
  await page.context().setOffline(true)
  const webp = await page.evaluate(async source => {
    const image = new Image()
    image.src = source
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    canvas.getContext('2d')!.drawImage(image, 0, 0)
    return canvas.toDataURL('image/webp', .97)
  }, 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64'))
  if (!webp.startsWith('data:image/webp;base64,')) throw new Error('Missing WebP encoder')
  writeFileSync('docs/images/circuit-atlas.webp', Buffer.from(webp.split(',')[1], 'base64'))
} finally {
  await browser.close()
}
