import { airstrip } from './airstrip'
import { extraRoom } from './open-verges'
import { elevation } from './elevation'
import { isIcelandic, tr } from './i18n'
import { coastline, rivers } from './terrain-hydrography'
import { followsRoad, surveyRoads } from './tracks'
import type { Track } from './types'

type Context = CanvasRenderingContext2D
export type Point = [number, number]
type Line = readonly (readonly [number, number])[]
export type Rect = { x: number, y: number, w: number, h: number }
type Pin = { track: Track, anchor: Point, box: Rect, sign: number, index: number, checker: boolean }
export type View = { w: number, h: number, unit: number, scale: number, xy: (lon: number, lat: number) => Point }

const ink = '#040e1b'
const orange = '#ff4c25'
const ivory = '#f4fbff'
const turquoise = '#7ef5f1'
const condensed = '"Barlow Condensed", "Arial Narrow", sans-serif'
const body = 'Barlow, sans-serif'
const centre = -23.69
const north = 66.066
const span = 6880
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))

export function mapKilometres(metres: number) {
  const km = (metres / 1000).toFixed(2)
  return isIcelandic() ? km.replace('.', ',') : km
}

// A single reusable, north-up hillshade. Same local metre projection as tracks.ts.
// Contour intervals are 25 m with a stronger 100 m index. See docs/elevation.md.
export const circuitRelief = atlasRelief(centre, north, 1576, span / 8, 8)

// Each crop is lazy. Opening a map before preparation ends drains that same
// job synchronously, so even the first visible frame has the full terrain.
export function atlasRelief(centre: number, north: number, width: number, height: number, cell: number) {
  let work: Generator<void, HTMLCanvasElement> | undefined
  let ready: HTMLCanvasElement | undefined
  function prepare(budgetMs: number) {
    if (ready) return true
    if (!(budgetMs > 0)) return false
    const until = performance.now() + budgetMs
    work ??= paintRelief(centre, north, width, height, cell)
    do {
      const step = work.next()
      if (step.done) {
        ready = step.value
        work = undefined
        return true
      }
    } while (performance.now() < until)
    return false
  }
  return {
    prepare,
    cancel() { work = undefined },
    read() {
      if (!ready) prepare(Infinity)
      return ready!
    },
  }
}

function* paintRelief(centre: number, north: number, width: number, height: number, cell: number) {
  const map = document.createElement('canvas')
  map.width = width
  map.height = height
  const ctx = map.getContext('2d')!
  const image = ctx.createImageData(width, height)
  const z = new Float32Array(width * height)
  const sea = new Float32Array(z.length)
  const lon = new Float64Array(width)
  for (let x = 0; x < width; x++) lon[x] = centre + (x + 0.5 - width / 2) * cell / 45400
  let lastSea = -1
  for (let y = 0; y < height; y++) {
    if ((y & 7) === 0) yield
    const lat = north - (y + 0.5) * cell / 111500
    lastSea = sampleRow(z, sea, lon, lat, y * width, lastSea)
  }
  // Distance to shore gives the fjord a turquoise fringe. Stop at the last
  // water sample in the north-up grid. The source DEM has no bathymetry.
  const batch = width * 4
  for (const step of [1, -1]) {
    for (let k = 0; k <= lastSea; k += batch) {
      yield
      const start = step > 0 ? k : lastSea - k
      const count = Math.min(batch, lastSea + 1 - k)
      shoreDistance(sea, width, start, start + step * count, step)
    }
  }
  let noise = 624
  for (let start = 0; start < z.length; start += batch) {
    yield
    noise = shadeRows(z, sea, image.data, width, cell, start, Math.min(start + batch, z.length), noise)
  }
  yield
  ctx.putImageData(image, 0, 0)
  return map
}

function sampleRow(z: Float32Array, sea: Float32Array, lon: Float64Array, lat: number, start: number, lastSea: number) {
  for (let x = 0; x < lon.length; x++) {
    const i = start + x
    z[i] = elevation(lat, lon[x])
    if (!z[i]) {
      sea[i] = 1e4
      lastSea = i
    }
  }
  return lastSea
}

function shoreDistance(sea: Float32Array, width: number, start: number, end: number, step: number) {
  for (let i = start; i !== end; i += step) {
    if (!sea[i]) continue
    const prev = i - step * width
    sea[i] = Math.min(sea[i], (sea[i - step] ?? 1e4) + 1, (sea[prev] ?? 1e4) + 1,
      (sea[prev + 1] ?? 1e4) + 1.414, (sea[prev - 1] ?? 1e4) + 1.414)
  }
}

// Keep the pixel loop outside the generator. Preserve the grain sequence
// across slices so the result is independent of the frame budget.
function shadeRows(z: Float32Array, sea: Float32Array, d: Uint8ClampedArray, width: number, cell: number,
  start: number, end: number, noise: number) {
  for (let i = start; i < end; i++) {
    const offset = i * 4
    d[offset + 3] = 255
    noise = (Math.imul(noise, 1664525) + 1013904223) >>> 0
    const grain = (noise / 4294967296 - 0.5) * 7
    if (sea[i]) {
      const distance = sea[i]
      const fringe = Math.exp(-distance / 11)
      const ripple = distance < 48 && distance % 10 < 1 ? 10 : 0
      d[offset] = 4 + fringe * 7 + grain
      d[offset + 1] = 29 + fringe * 110 + grain + ripple
      d[offset + 2] = 52 + fringe * 109 + grain + ripple
      continue
    }
    const h = z[i]
    const dx = ((z[i + 1] ?? h) - (z[i - 1] ?? h)) / (2 * cell)
    const dy = ((z[i + width] ?? h) - (z[i - width] ?? h)) / (2 * cell)
    const slope = Math.sqrt(dx * dx + dy * dy)
    const light = (1.38 * dx + 1.1 * dy + 0.54) / Math.sqrt(1 + 3 * slope * slope)
    const edge = 4 * width
    const curvature = 4 * h - (z[i - edge] ?? h) - (z[i + edge] ?? h) - (z[i - 4] ?? h) - (z[i + 4] ?? h)
    const contour = Math.abs(h - Math.round(h / 25) * 25)
    const index = Math.round(h / 25) % 4 === 0
    const line = h < 12 ? 0 : Math.max(0, 1 - contour / (cell * slope + 0.1)) * (index ? 29 : 13)
    const shade = (light - 0.54) * 58 + clamp(curvature * 0.85, -24, 22) + grain - line
    const high = Math.min(1, h / 590)
    const meadow = Math.max(0, 1 - h / 165)
    d[offset] = 22 + 51 * high + shade * 0.88
    d[offset + 1] = 57 + 50 * high + 27 * meadow + shade
    d[offset + 2] = 80 + 53 * high + 15 * meadow + shade * 1.06
  }
  return noise
}

function lineString(v: View, line: Line) {
  const path = new Path2D()
  for (const [lon, lat] of line) path.lineTo(...v.xy(lon, lat))
  return path
}

export function stroke(c: Context, path: Path2D, color: string, width: number, dash: number[] = []) {
  c.strokeStyle = color
  c.lineWidth = width
  c.setLineDash(dash)
  c.stroke(path)
  c.setLineDash([])
}

export function label(c: Context, text: string, x: number, y: number, color: string, halo = 0) {
  if (halo) {
    c.lineWidth = halo
    c.strokeStyle = '#04101ecd'
    c.strokeText(text, x, y)
  }
  c.fillStyle = color
  c.fillText(text, x, y)
}

export function geography(c: Context, v: View, detail = false) {
  const { w, h, scale, unit: u } = v
  const terrain = circuitRelief.read()
  const [cx, top] = v.xy(centre, north)
  const extent = terrain.width * span * scale / terrain.height
  c.fillStyle = ink
  c.fillRect(0, 0, w, h)
  c.drawImage(terrain, cx - extent / 2, top, extent, span * scale)
  // The faint kilometre grid uses the same local metric origin as the map.
  const grid = new Path2D()
  const spacing = scale * (detail ? 250 : 1000)
  for (let x = cx % spacing; x < w; x += spacing) {
    grid.moveTo(x, 0)
    grid.lineTo(x, h)
  }
  for (let y = top % spacing; y < h; y += spacing) {
    grid.moveTo(0, y)
    grid.lineTo(w, y)
  }
  stroke(c, grid, '#a3edff21', 0.8)
  const shore = lineString(v, coastline)
  stroke(c, shore, '#0076849c', 3 * u)
  stroke(c, shore, '#85e7e8', 0.95 * u)
  // The main sand pocket is Vistgerðir Fjörur polygon 4197, see docs/landmarks.md.
  const beach = lineString(v, coastline.filter(([lon]) => lon > -23.7099 && lon < -23.6866))
  stroke(c, beach, '#fff3cd', (detail ? 5 : 2.7) * u)
  rivers.forEach((river, i) => {
    const path = lineString(v, river)
    stroke(c, path, '#043052', (i === 0 ? 3.5 : 2.1) * u)
    stroke(c, path, i === 0 ? '#63f5fc' : '#4cd8e7', (i === 0 ? 1.9 : 1.05) * u)
  })
  // IS 50V Samgöngur, landing strip 7 and road 624 with the farm access roads.
  surveyRoads.forEach((road, i) => {
    const path = lineString(v, road)
    stroke(c, path, '#04111fe0', (i === 0 ? 5 : 3.1) * u)
    stroke(c, path, i === 0 ? ivory : '#d0dfdc', (i === 0 ? 2.4 : 1.25) * u)
  })
  // Show the gravel strip as a rectangular footprint beside Route 624. Give it
  // a minimum line weight at valley scale so the two remain distinguishable.
  const runway = lineString(v, [airstrip.south, airstrip.north])
  const stripWidth = Math.max(2.4 * u, airstrip.width * scale)
  c.lineCap = 'butt'
  stroke(c, runway, '#08182b', stripWidth + 1.4*u)
  stroke(c, runway, '#c4b695', stripWidth)
  c.lineCap = 'round'
  if (detail) return
  const [x, y] = v.xy(-23.6709, 66.0245)
  c.fillStyle = '#132941'
  c.strokeStyle = '#eef5ff'
  c.lineWidth = 1.3 * u
  c.beginPath()
  c.roundRect(x - 14*u, y - 8*u, 28*u, 16*u, 3*u)
  c.fill()
  c.stroke()
  c.font = `700 ${12*u}px ${body}`
  label(c, '624', x, y, ivory)

  const vignette = c.createRadialGradient(w/2, h/2, h*0.26, w/2, h/2, Math.max(w, h)*0.68)
  vignette.addColorStop(0, 'rgba(2,11,27,0)')
  vignette.addColorStop(1, '#010c1dbc')
  c.fillStyle = vignette
  c.fillRect(0, 0, w, h)

  // On ultrawide desktops, fade the border of the available survey instead of
  // stretching the terrain or repeating the DEM's last column.
  if (w > 0.83 * extent) {
    for (const sign of [-1, 1]) {
      const edge = (w + sign * extent)/2
      const fade = c.createLinearGradient(edge, 0, edge - sign * 0.12 * extent, 0)
      fade.addColorStop(0, ink)
      fade.addColorStop(1, '#040e1b00')
      c.fillStyle = fade
      c.fillRect(w/2, 0, sign * w/2, h)
    }
  }
}

// Both map scales must agree about the actual course and its fictional links.
export function routeSamples(track: Track) {
  const steps = Math.ceil(track.length / 6)
  return Array.from({length: steps + 1}, (_, i) => {
    const distance = i * track.length / steps
    const {position: {x, z}, right} = track.at(distance)
    const verge = track.openSides ? {
      x:right.x, z:right.z, left:extraRoom(track,distance,-1), right:extraRoom(track,distance,1)
    } : undefined
    return {x, z, verge, solid: i > 0 && followsRoad(track, distance - track.length / (2 * steps))}
  })
}

type Samples = ReturnType<typeof routeSamples>
function course(c: Context, v: View, track: Track, samples: Samples) {
  const [ox, oy] = v.xy(track.lon, track.lat)
  const u = v.unit
  const route = new Path2D()
  const measured = new Path2D()
  const closure = new Path2D()
  for (const [i, sample] of samples.entries()) {
    const x = ox + sample.x * v.scale
    const y = oy + sample.z * v.scale
    route.lineTo(x, y)
    if (sample.solid) measured.lineTo(x, y)
    else measured.moveTo(x, y)
    if (i && !sample.solid) closure.lineTo(x, y)
    else closure.moveTo(x, y)
  }
  c.save()
  c.shadowBlur = 10 * u
  c.shadowColor = '#fe4b24a0'
  stroke(c, route, '#030911', 7.8 * u)
  c.restore()
  c.lineCap = 'butt'
  stroke(c, closure, orange, 4.2 * u, [6 * u, 3 * u])
  stroke(c, measured, orange, 4.2 * u)
  c.lineCap = 'round'
}

function insetWidth(view: View) {
  const w = Math.min(216 * view.unit, view.w * 0.24)
  return w < 165 * view.unit || view.w < view.h * 1.12 ? 0 : w
}

function arrow(c: Context, v: View, track: Track, distance: number) {
  const [ox, oy] = v.xy(track.lon, track.lat)
  const {position, forward} = track.at(distance)
  c.save()
  c.translate(ox + position.x*v.scale, oy + position.z*v.scale)
  c.rotate(Math.atan2(forward.z, forward.x))
  c.scale(v.unit, v.unit)
  const shape = new Path2D('M8,0 L-6,7 L-2,0 L-6,-7 Z')
  stroke(c, shape, ink, 2.5)
  c.fillStyle = ivory
  c.fill(shape)
  c.restore()
}

function checker(c: Context, x: number, y: number, scale: number) {
  c.save()
  c.translate(x, y)
  c.scale(scale, scale)
  c.fillStyle = ink
  c.fillRect(-9, -7, 18, 14)
  c.fillStyle = ivory
  for (let i = 0; i < 12; i++) {
    const row = Math.floor(i/4)
    if ((i + row) % 2 === 0) c.fillRect(i%4*4 - 8, row*4 - 6, 4, 4)
  }
  c.restore()
}

// Find a relatively straight section clear of the farm tags, pins and place names.
// This is important around Sæból where three pins share a short stretch of coast.
function clearHeading(v: View, track: Track, pins: Pin[], occupied: Rect[]) {
  const [ox, oy] = v.xy(track.lon, track.lat)
  let score = -Infinity, best = 0
  for (let i = 0; i < 96; i++) {
    const distance = i * track.length / 96
    const {position, curvature} = track.at(distance)
    const x = ox + position.x*v.scale, y = oy + position.z*v.scale
    let space = 20 * v.unit
    for (const r of occupied) {
      space = Math.min(space, Math.hypot(Math.max(0, r.x - x, x - r.x - r.w),
                                        Math.max(0, r.y - y, y - r.y - r.h)))
    }
    for (const {anchor: [px, py], box, sign} of pins) {
      space = Math.min(space, Math.hypot(x - px, y - py) - 7*v.unit)
      if (sign*(x - px) > 0 && sign*(x - (box.x + box.w/2)) < 0) {
        space = Math.min(space, Math.abs(y - box.y - box.h/2))
      }
    }
    const rank = space / v.unit - Math.min(7, Math.abs(curvature) * 380)
    if (rank > score) { score = rank; best = distance }
  }
  return best
}

// The valley overview is too small to distinguish the two shoulders. In the
// lap detail, exaggerate their widths just enough to clear the orange line.
// Use the actual drivable side and let the colour taper back into the road.
function fieldLines(c: Context, v: View, samples: Samples, ox: number, oy: number) {
  const paths = new Path2D(), ends = new Path2D()
  for (const side of [-1,1]) {
    let drawing = false, returning = false
    for (const {x,z,verge} of samples) {
      if (!verge) continue
      const room = side<0 ? verge.left : verge.right
      if (room<1) { drawing=false; returning=false; continue }
      const offset = side * Math.min(1,room/6) * (4.6*v.unit + .85*room*v.scale)
      const px=ox+x*v.scale+verge.x*offset, py=oy+z*v.scale+verge.z*offset
      if (drawing) paths.lineTo(px,py)
      else paths.moveTo(px,py)
      // A short amber tip on the way back matches the return boards.
      if (room>9) returning=true
      if (returning && room<=9) ends.lineTo(px,py)
      else ends.moveTo(px,py)
      drawing=true
    }
  }
  stroke(c,paths,'#061624',4.8*v.unit)
  stroke(c,paths,'#41f5ff',2.5*v.unit)
  stroke(c,ends,'#ffac24',2.5*v.unit)
}

function inset(c: Context, view: View, track: Track, samples: Samples) {
  const u = view.unit
  const w = insetWidth(view), h = w*0.86
  const xs = samples.map(p => p.x), zs = samples.map(p => p.z)
  const left = Math.min(...xs), right = Math.max(...xs)
  const top = Math.min(...zs), bottom = Math.max(...zs)
  const scale = Math.min((w - 34*u)/(right - left), (h - 34*u)/(bottom - top))
  const ox = (w - (left + right)*scale)/2, oy = (h - (top + bottom)*scale)/2
  const v: View = {w, h, scale, unit: u, xy: (lon, lat) =>
    [ox + (lon - track.lon)*45400*scale, oy + (track.lat - lat)*111500*scale] }

  c.save()
  c.translate(18*u, view.h - 51*u - h)
  const frame = new Path2D()
  frame.rect(0, -26*u, w, h + 26*u)
  c.fillStyle = '#041222ed'
  c.fill(frame)
  c.save()
  c.beginPath()
  c.rect(0, 0, w, h)
  c.clip()
  geography(c, v, true)
  c.fillStyle = '#03132564'
  c.fillRect(0, 0, w, h)
  if (track.openSides) fieldLines(c, v, samples, ox, oy)
  course(c, v, track, samples)

  // Checker at the actual timing line and a heading chevron further along the lap.
  const start = samples[0]
  arrow(c, v, track, track.length * 0.14)
  checker(c, ox + start.x*scale, oy + start.z*scale, u)
  c.restore()

  stroke(c, frame, '#bddcea70', 1)
  c.fillStyle = orange
  c.fillRect(0, -26*u, 4*u, 26*u)
  c.textAlign = 'right'
  c.font = `600 ${12*u}px ${body}`
  const distance = mapKilometres(track.length) + tr(' km / lap', ' km / hring')
  const distanceWidth = c.measureText(distance).width
  label(c, distance, w - 9*u, -13*u, turquoise)
  c.textAlign = 'left'
  c.font = `700 ${15*u}px ${condensed}`
  c.fillStyle = ivory
  c.fillText(track.title.toUpperCase(), 10*u, -13*u, w - 26*u - distanceWidth)
  c.restore()
}

// Each tag stays connected to its actual pin. Stagger the coastal cluster and
// spread the west-bank labels in sorted order to separate neighbouring sites.
function tagFont(v: View) {
  return `700 ${Math.max(16, 18 * v.unit)}px ${condensed}`
}

function pinsFor(c: Context, v: View, tracks: Track[], selected: Track): Pin[] {
  const { unit: u } = v
  const compact = !insetWidth(v)
  // A saved cup leaves less height for the portrait map. Share the labels
  // between banks and reserve space for both the key and the attribution.
  const short = v.h < 330 * u
  c.font = tagFont(v)
  const pins = tracks.map((track, i) => {
    const anchor = v.xy(track.lon, track.lat)
    const sign = ['saebol', 'villingadalur', 'brekka', 'hals'].includes(track.id) || (short && track.id === 'hraun') ? 1 : -1
    const checker = compact && track.id === selected.id
    const width = c.measureText(track.name.toUpperCase()).width + (checker ? 60 : 40) * u
    const lead = Math.min(v.w * 0.11, (compact ? 54 : 62) * u)
    const x = anchor[0] + sign * lead - (sign < 0 ? width : 0)
    const offset = track.id === 'saebol-1' ? -11 : track.id === 'saebol-3' ? 13 : track.id === 'saebol' ? -10 : 0
    return { track, anchor, checker, index: i + 1, sign, box: {
      x: clamp(x, 5, v.w - width - 5), y: anchor[1] + offset * u - 14 * u, w: width, h: 28 * u,
    } }
  })
  for (const sign of [-1, 1]) {
    const side = pins.filter(p => p.sign === sign).sort((a, b) => a.box.y - b.box.y)
    if (short) {
      const top = sign < 0 ? 52*u : 0
      const bottom = v.h - 38*u
      const pitch = Math.min(34*u, (bottom - top) / side.length)
      let next = top
      for (const [i, {box}] of side.entries()) {
        box.h = Math.min(box.h, pitch - 2)
        box.y = clamp(box.y, next, bottom - (side.length - i)*pitch)
        next = box.y + pitch
      }
      continue
    }
    // On short maps the first Sæból tag can sit under the route key.
    if (sign < 0 && side.length && side[0].box.x < 153 * u) {
      side[0].box.y = Math.max(side[0].box.y, 52 * u)
    }
    for (let i = 1; i < side.length; i++) {
      side[i].box.y = Math.max(side[i].box.y, side[i - 1].box.y + 34 * u)
    }
  }
  return pins
}

function paintPin(c: Context, v: View, pin: Pin, active: boolean, hover: boolean) {
  const { track, index, anchor: [px, py], sign, box: { x, y, w, h } } = pin
  const u = v.unit, middle = y + h / 2
  const edge = sign === 1 ? x : x + w
  const color = active ? orange : hover ? turquoise : ivory
  const line = new Path2D()
  line.moveTo(px, py)
  line.lineTo(px + sign * Math.min(Math.abs(middle - py), 20 * u), middle)
  line.lineTo(edge + sign * 8 * u, middle)
  stroke(c, line, '#071629c4', 3 * u)
  stroke(c, line, active ? orange : hover ? turquoise : '#c4e8edc8', (active ? 2 : 1) * u)

  c.fillStyle = color
  c.strokeStyle = ink
  c.lineWidth = 2 * u
  c.beginPath()
  const radius = insetWidth(v) ? (active ? 5.5 : 3.6) : (active ? 4.2 : 3.1)
  c.arc(px, py, radius * u, 0, 2 * Math.PI)
  c.fill()
  c.stroke()
  if (active) {
    c.strokeStyle = ivory
    c.lineWidth = 1.4 * u
    c.beginPath()
    c.arc(px, py, (radius + 3) * u, 0, 2 * Math.PI)
    c.stroke()
  }

  c.save()
  c.translate(x + w/2, middle)
  c.transform(1, 0, -0.15, 1, 0, 0)
  c.fillStyle = active || hover ? color : '#041227d9'
  c.fillRect(-w/2, -h/2, w, h)
  c.fillStyle = active || hover ? ink : '#e7f5ff'
  c.fillRect(-sign * (w/2 - 13*u) - 11*u, -11*u, 22*u, 22*u)
  c.restore()
  c.font = `700 ${Math.max(12, 14 * u)}px ${condensed}`
  label(c, String(index).padStart(2, '0'), edge + sign * 13*u, middle, active || hover ? ivory : ink)
  c.font = tagFont(v)
  label(c, track.name.toUpperCase(), x + w/2 + sign * (pin.checker ? 2 : 12)*u, middle, hover && !active ? ink : ivory)
  if (pin.checker) checker(c, edge + sign * (w - 14*u), middle, 0.92*u)
}

export function lettering(c: Context, v: View, pins: { box: Rect }[], event = false) {
  const { unit: u } = v
  // IS 50V Örnefni polygons and ÍslandsDEM spot heights. These are map
  // references for the ridges, not surveyed summit elevations.
  const [roadX, roadY] = v.xy(-23.6709, 66.0245)
  const occupied = [
    ...pins.map(p => p.box),
    { x: roadX - 14*u, y: roadY - 8*u, w: 28*u, h: 16*u },
    { x: 0, y: 0, w: 153 * u, h: 66 * u },
    { x: v.w - 58 * u, y: 0, w: 58 * u, h: 71 * u },
  ]
  function room(x: number, y: number, w: number, h: number) {
    const a = {x: x - w/2, y: y - h/2, w, h}
    if (a.x < 6 || a.x + w > v.w - 6 || a.y < 4 || a.y + h > v.h - 32 * u ||
      occupied.some(b => a.x < b.x + b.w && a.x+w > b.x && a.y < b.y+b.h && a.y+h > b.y)) return false
    occupied.push(a)
    return true
  }
  for (const [name, lon, lat] of [
    ['Hrafnaskálarnúpur', -23.65679, 66.05023],
    ['Álfadalsfjall', -23.72497, 66.04134],
    ['Hraunshorn', -23.7187, 66.02421],
    ['Þorsteinshornið', -23.66696, 66.00836],
    ['Barði', -23.77022, 66.04929],
  ] as const) {
    const [x, y] = v.xy(lon, lat)
    c.font = `600 ${12 * u}px ${body}`
    const width = c.measureText(name).width + 12 * u
    if (y > v.h) continue
    const dir = lon > centre ? 1 : -1
    const ty = Math.min(y, v.h - 54*u)
    // The longer Samkomuhúsið tag can cover the usual Álfadalsfjall label.
    for (const shift of [0, 44, 90, 130, 160]) {
      const tx = x + dir * shift * u
      if (!room(tx, ty, width, 34 * u)) continue
      if (shift || ty !== y) {
        const path = new Path2D()
        path.moveTo(x, y)
        path.lineTo(tx, ty)
        stroke(c, path, '#b7e5f174', 0.9)
      }
      label(c, name, tx, ty - 7 * u, '#d2e6ee', 3 * u)
      c.font = `700 ${11 * u}px ${body}`
      label(c, `△  ${Math.round(elevation(lat, lon))} m`, tx, ty + 7 * u, '#aed1dc', 3 * u)
      break
    }
  }
  // IS 50V church 9512 and Gálgafoss. The runway has its own race marker.
  for (const [name, lon, lat, offsetX, offsetY] of [
    ['Sæbólskirkja', -23.7037, 66.0574, 100, 21],
    ['Gálgafoss', -23.7038, 66.017, -55, 7],
  ] as const) {
    const [x, y] = v.xy(lon, lat)
    const tx = x + offsetX*u, ty = y + offsetY*u
    c.font = `600 ${11.5 * u}px ${body}`
    const width = c.measureText(name).width
    if (!room(tx, ty, width + 6*u, 15*u)) continue
    const line = new Path2D()
    line.moveTo(x, y)
    line.lineTo(tx - Math.sign(offsetX) * (width/2 + 4*u), ty)
    stroke(c, line, '#cde9e5a8', 0.9)
    label(c, name, tx, ty, '#cde9e5', 2.8*u)
  }
  for (const [name, lon, lat, angle] of [
    ['S Æ B Ó L S V Í K', -23.699, 66.0626, 0],
    ['Ö N U N D A R F J Ö R Ð U R', -23.644, 66.0616, 0.29],
    ['Skáladalsá', -23.731, 66.055, -0.32],
    ['Áin', -23.684, event ? 66.053 : 66.0497, -1.14],
    ['Þverá', -23.6653, 66.0172, 0.5],
    ['Selá', -23.6941, 66.0146, -0.02],
  ] as const) {
    const [x, y] = v.xy(lon, lat)
    c.font = `600 ${12 * u}px ${body}`
    const width = c.measureText(name).width
    if (!room(x, y, width * Math.cos(angle) + 12*u, Math.abs(width * Math.sin(angle)) + 14*u)) continue
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    label(c, name, 0, 0, '#89dbe8', 2.5 * u)
    c.restore()
  }
  return occupied
}

export const atlasStyle = { ink, orange, ivory, turquoise, body, condensed }

export function cartouche(c: Context, v: View, circuit = true) {
  const { w, h, unit: u } = v
  const bottom = c.createLinearGradient(0, h - 70*u, 0, h)
  bottom.addColorStop(0, '#02101f00')
  bottom.addColorStop(1, '#010817ed')
  c.fillStyle = bottom
  c.fillRect(0, h - 70*u, w, 70*u)

  c.save()
  c.scale(u, u)
  if (h < 510) c.translate(0, -5)
  c.textAlign = 'left'
  c.font = `700 13px ${body}`
  c.lineCap = 'butt'
  if (circuit) for (const [name, y, dash] of [
    [tr('Mapped route', 'Kortlögð leið'), 23, []],
    [tr('Fictional link', 'Skálduð leið'), 43, [6, 3]],
  ] as const) {
    const symbol = new Path2D()
    symbol.moveTo(18, y)
    symbol.lineTo(51, y)
    stroke(c, symbol, '#030911', 7)
    stroke(c, symbol, orange, 3.8, [...dash])
    label(c, name, 58, y, ivory, 3)
  }
  c.restore()

  c.save()
  c.translate(w - 33*u, 39*u)
  c.scale(u, u)
  c.font = `700 14px ${body}`
  label(c, 'N', 0, -17, ivory, 3)
  const arrow = new Path2D('M0,-5 L9,22 L0,16 L-9,22 Z')
  stroke(c, arrow, ink, 3)
  c.fillStyle = ivory
  c.fill(arrow)
  c.fillStyle = '#7098b3'
  c.fill(new Path2D('M0,-5 L9,22 L0,16 Z'))
  c.restore()

  c.font = `600 ${circuit ? 11*u : Math.max(10, 11*u)}px ${body}`
  c.textAlign = 'left'
  const left = 18*u, baseline = h - 18*u, width = 1000*v.scale
  c.fillStyle = ivory
  c.fillRect(left, baseline, width, 3*u)
  for (let i = 0; i <= 2; i++) c.fillRect(left + width * i/2, baseline - 3*u, 1.5*u, 6*u)
  label(c, '1 km', left, baseline - 11*u, ivory)
  c.textAlign = 'right'
  c.fillStyle = '#bcd1de'
  c.fillText('ÍslandsDEM  /  IS 50V   ·   Náttúrufræðistofnun   ·   CC BY 4.0', w - left, baseline, Math.max(1,w - 3*left - width))
  c.textAlign = 'center'
}

/** Bind the responsive race map. Dispose before replacing the selection screen. */
export function drawAtlas(canvas: HTMLCanvasElement, tracks: Track[], selected: Track,
  onPick: (track: Track) => void): () => void {
  const samples = routeSamples(selected)
  return bindAtlas<Pin>(canvas, span, (c,v) => pinsFor(c,v,tracks,selected), (c, view, pins, hover) => {
    const occupied = lettering(c, view, pins)
    course(c, view, selected, samples)
    for (const pin of pins) paintPin(c, view, pin, pin.track.id === selected.id, pin === hover)
    cartouche(c, view)
    if (insetWidth(view)) inset(c, view, selected, samples)
    else arrow(c, view, selected, clearHeading(view, selected, pins, occupied))
  }, pin => onPick(pin.track))
}

// Maps share the survey projection, font loading and scaled pointer coordinates.
// Without a picker the canvas is a static illustration, even over a marker.
export function bindAtlas<T extends { anchor: Point, box: Rect }>(
  canvas: HTMLCanvasElement, heightMetres: number, layout: (c: Context, v: View) => T[],
  paint: (c: Context, v: View, pins: T[], hover?: T) => void, onPick?: (pin: T) => void
): () => void {
  const c = canvas.getContext('2d')!
  let pins: T[] = []
  let hover: T | undefined
  let view: View | undefined
  let disposed = false
  const originalCursor = canvas.style.cursor

  function draw() {
    if (!view || disposed) return
    c.lineCap = c.lineJoin = 'round'
    c.textBaseline = 'middle'
    c.textAlign = 'center'
    geography(c, view)
    paint(c, view, pins, hover)
  }

  function resize(force = false) {
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h || disposed) return
    const ratio = Math.min(devicePixelRatio, 2)
    const width = Math.round(w * ratio), height = Math.round(h * ratio)
    if (!force && view?.w === w && view.h === h && canvas.width === width && canvas.height === height) return
    const unit = clamp(Math.min(h / 640, w / 690), 0.82, 1.7)
    const scale = h / heightMetres
    canvas.width = width
    canvas.height = height
    c.setTransform(canvas.width/w, 0, 0, canvas.height/h, 0, 0)
    view = { w, h, unit, scale, xy: (lon, lat) => [w/2 + (lon - centre)*45400*scale, (north - lat)*111500*scale] }
    pins = layout(c, view)
    hover = undefined
    canvas.style.cursor = originalCursor
    draw()
  }

  function hit(event: MouseEvent) {
    const rect = canvas.getBoundingClientRect()
    if (!view || !rect.width || !rect.height) return
    const x = (event.clientX - rect.left) * view.w / rect.width
    const y = (event.clientY - rect.top) * view.h / rect.height
    let closest: T | undefined
    let range = 13 * view.unit
    for (const pin of pins) {
      const b = pin.box
      if (x >= b.x - 3 && x <= b.x + b.w + 3 && y >= b.y - 2 && y <= b.y + b.h + 2) return pin
      const d = Math.hypot(pin.anchor[0] - x, pin.anchor[1] - y)
      if (d < range) { closest = pin; range = d }
    }
    return closest
  }
  function point(event: PointerEvent) {
    const target = event.type === 'pointerleave' ? undefined : hit(event)
    if (target === hover) return
    hover = target
    canvas.style.cursor = target ? 'pointer' : originalCursor
    draw()
  }
  function pick(event: MouseEvent) {
    const target = hit(event)
    if (target) onPick?.(target)
  }

  const observer = new ResizeObserver(() => resize())
  observer.observe(canvas)
  if (onPick) {
    canvas.addEventListener('pointermove', point)
    canvas.addEventListener('pointerleave', point)
    canvas.addEventListener('click', pick)
  }
  resize()
  if (document.fonts.status !== 'loaded') void document.fonts.ready.then(() => resize(true))
  return () => {
    disposed = true
    observer.disconnect()
    canvas.removeEventListener('pointermove', point)
    canvas.removeEventListener('pointerleave', point)
    canvas.removeEventListener('click', pick)
    canvas.style.cursor = originalCursor
  }
}
