import { airstrip } from './airstrip'
import { atlasRelief, circuitRelief, mapKilometres as km } from './atlas'
import { bridge } from './descent'
import { tr } from './i18n'
import { road624 } from './road-624'
import { coastline, rivers } from './terrain-hydrography'
import { surveyRoads } from './tracks'

type Point = [number, number]
type Context = CanvasRenderingContext2D
type Line = readonly (readonly [number, number])[]
const ink = '#040e1b', ivory = '#f4fbff', orange = '#ff5026', cyan = '#78f5f0'
const face = '"Barlow Condensed", "Arial Narrow", sans-serif'
const body = 'Barlow, sans-serif'
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const { length, at } = road624
const first = at(0).position, last = at(length).position
const middle = first.clone().lerp(last, .5)
const startAngle = Math.atan2(last.z - first.z, last.x - first.x)
const span = Math.hypot(last.x - first.x, last.z - first.z)
// Survey chainages for the first reversal and the tight lower hairpin.
// See production/road-624.md for the 5 m samples and the bridge position.
const waypoints = [
  { d: 1649, name: tr('Switchbacks', 'Beygjuröð'), color: ivory },
  { d: 3867, name: tr('Hairpin', 'Hárnálarbeygja'), color: ivory },
  { d: bridge, name: tr('Bridge over Áin', 'Áin · brú'), color: cyan },
]
const intervals = Math.ceil(length / 6)
const samples = Array.from({ length: intervals + 1 }, (_, i) => at(i * length / intervals).position)
// Road 624 extends beyond the circuit atlas. Prepare this larger crop first.
const size = 1216, cell = 9, width = size * cell
const relief = atlasRelief(road624.lon + middle.x / 45400,
  road624.lat + (width / 2 - middle.z) / 111500, size, size, cell)

export function cancelMapPrep() {
  relief.cancel()
  circuitRelief.cancel()
}

let skipPrep = false
export function prepareMaps(budgetMs = 1): boolean {
  if (skipPrep) return true
  const start = performance.now()
  try {
    return relief.prepare(budgetMs) && circuitRelief.prepare(budgetMs - (performance.now() - start))
  } catch (error) {
    // A failed speculative allocation must not interrupt the menu frame.
    cancelMapPrep()
    skipPrep = true
    console.warn('Deferring map rendering until opened', error)
    return true
  }
}

function stroke(c: Context, path: Path2D, color: string, width: number) {
  c.lineWidth = width
  c.strokeStyle = color
  c.stroke(path)
}

function caption(c: Context, text: string, x: number, y: number, color: string, halo = 0) {
  if (halo > 0) {
    c.strokeStyle = '#061221c9'
    c.lineWidth = halo
    c.strokeText(text, x, y)
  }
  c.fillStyle = color
  c.fillText(text, x, y)
}

function dot(c: Context, x: number, y: number, radius: number, color: string, rim: string, line: number) {
  const disk = new Path2D()
  disk.arc(x, y, radius, 0, Math.PI * 2)
  c.fillStyle = color
  c.fill(disk)
  stroke(c, disk, rim, line)
}

// Rotate a rigid metric projection. Start to finish reads from left to right,
// in the same direction as the profile. The north arrow follows the survey.
function layout(w: number, height: number) {
  const u = clamp(Math.min(w / 800, height / 625), .79, 1.8)
  const h = height - Math.min(height * .28, 138 * u)
  const dx = .78 * w, dy = -.68 * h
  const scale = Math.hypot(dx, dy) / span
  const angle = Math.atan2(dy, dx) - startAngle
  const cos = Math.cos(angle) * scale, sin = Math.sin(angle) * scale
  const local = (x: number, z: number): Point => [
    w / 2 + (x - middle.x) * cos - (z - middle.z) * sin,
    h / 2 + (x - middle.x) * sin + (z - middle.z) * cos,
  ]
  const xy = (lon: number, lat: number) =>
    local((lon - road624.lon) * 45400, (road624.lat - lat) * 111500)
  const route = (d: number) => {
    const { x, z } = at(d).position
    return local(x, z)
  }
  const margin = 24 * u
  const profile = (d: number, y: number): Point => [
    margin + (w - 2 * margin) * d / length,
    height - 26 * u - (height - h - 65 * u) * y / first.y,
  ]
  return { w, h, height, u, scale, angle, xy, local, route, margin, profile }
}
type View = ReturnType<typeof layout>

function background(c: Context, v: View) {
  const { w, h, scale, angle, u, xy } = v
  const extent = width * scale
  c.save()
  c.beginPath()
  c.rect(0, 0, w, h)
  c.clip()
  c.save()
  c.translate(w / 2, h / 2)
  c.rotate(angle)
  c.drawImage(relief.read(), -extent / 2, -extent / 2, extent, extent)
  const grid = new Path2D()
  for (let i = -5; i <= 5; i++) {
    const d = 1000 * scale * i
    grid.moveTo(d, -extent / 2)
    grid.lineTo(d, extent / 2)
    grid.moveTo(-extent / 2, d)
    grid.lineTo(extent / 2, d)
  }
  stroke(c, grid, '#c1fffa22', .8)
  c.restore()

  function line(points: Line) {
    const p = new Path2D()
    for (const [lon, lat] of points) p.lineTo(...xy(lon, lat))
    return p
  }
  stroke(c, line(coastline), '#8fe3ec', 1.4 * u)
  stroke(c, line(coastline.filter(([lon]) => lon > -23.7099 && lon < -23.6866)), '#fff1c3', 3 * u)
  rivers.forEach((river, i) => {
    const path = line(river)
    stroke(c, path, '#032b48', (i === 0 ? 3.4 : 2.1) * u)
    stroke(c, path, i === 0 ? '#6df9fc' : '#53d9ed', (i === 0 ? 1.8 : 1) * u)
  })
  for (const spur of surveyRoads.slice(1)) stroke(c, line(spur), '#d2e9d7b3', 1.2 * u)
  c.lineCap = 'butt'
  stroke(c, line([airstrip.south, airstrip.north]), '#dfd2a9', Math.max(2.4 * u, airstrip.width * scale))
  c.lineCap = 'round'
  const vignette = c.createRadialGradient(w / 2, h / 2, h * .16, w / 2, h / 2, Math.max(w, h) * .66)
  vignette.addColorStop(0, '#040e1b00')
  vignette.addColorStop(1, '#020c1eba')
  c.fillStyle = vignette
  c.fillRect(0, 0, w, h)
  c.restore()
}

function course(c: Context, v: View) {
  const { w, h, u, local, route, xy } = v
  const trace = new Path2D()
  for (const { x, z } of samples) trace.lineTo(...local(x, z))
  c.save()
  c.shadowColor = '#ff482564'
  c.shadowBlur = 12 * u
  stroke(c, trace, ink, 8.5 * u)
  c.restore()
  stroke(c, trace, orange, 4.7 * u)

  // Keep the direction legible on either side of the river crossing.
  for (const d of [2380, 7025]) {
    const [x, y] = route(d)
    const { forward } = at(d)
    c.save()
    c.translate(x, y)
    c.rotate(v.angle + Math.atan2(forward.z, forward.x))
    c.scale(u, u)
    const shape = new Path2D('M-5,-6 L6,0 L-5,6 L-2,0 Z')
    stroke(c, shape, ink, 2.5)
    c.fillStyle = ivory
    c.fill(shape)
    c.restore()
  }

  // Key bends share their markers with the profile below.
  for (const { d, name, color } of waypoints) {
    const [x, y] = route(d)
    const sign = d === bridge ? -1 : 1
    const ax = x + sign * 26 * u, ay = y + sign * (d === 1649 ? 26 : 38) * u
    const lead = new Path2D()
    lead.moveTo(x, y)
    lead.lineTo(ax, ay)
    lead.lineTo(ax + sign * 10 * u, ay)
    stroke(c, lead, ink, 3 * u)
    stroke(c, lead, color, 1.4 * u)
    dot(c, x, y, 4.4 * u, ink, color, 2.1 * u)
    c.textAlign = sign > 0 ? 'left' : 'right'
    c.font = `700 ${18 * u}px ${face}`
    caption(c, name, ax + sign * 16 * u, ay - 1 * u, color, 3 * u)
    if (h >= 440 * u && w >= 630 * u) {
      c.font = `600 ${14 * u}px ${body}`
      caption(c, km(d) + ' km', ax + sign * 16 * u, ay + 20 * u, '#d6e8ef', 3 * u)
    }
  }
  // Þorsteinshorn's northern lip and the Brekka house, see docs/landmarks.md and docs/geography.json.
  c.font = `600 ${15 * u}px ${body}`
  c.textAlign = 'right'
  const [tx, ty] = xy(-23.66696, 66.00836)
  const mountain = 'Þorsteinshornið'
  if (tx > c.measureText(mountain).width + 28 * u && h >= 300 * u) {
    caption(c, mountain, tx - 11 * u, ty, '#d3e7ef', 3 * u)
    const peak = new Path2D()
    peak.moveTo(tx - 5 * u, ty + 4 * u)
    peak.lineTo(tx, ty - 5 * u)
    peak.lineTo(tx + 5 * u, ty + 4 * u)
    peak.closePath()
    stroke(c, peak, ink, 4 * u)
    stroke(c, peak, ivory, 1.7 * u)
  }
  const [bx, by] = xy(-23.6846637, 66.0347646)
  c.textAlign = 'left'
  c.fillStyle = ink
  c.fillRect(bx - 5 * u, by - 5 * u, 10 * u, 10 * u)
  c.fillStyle = ivory
  c.fillRect(bx - 3 * u, by - 3 * u, 6 * u, 6 * u)
  caption(c, 'Brekka', bx + 10 * u, by, '#e1f2f7', 3 * u)

  for (const [d, name, finish] of [[0, 'Sandsheiði', false], [length, 'Sæból', true]] as const) {
    const [x, y] = route(d)
    const shift = finish ? -1 : 1
    const paint = finish ? ivory : orange
    c.save()
    c.translate(x, y)
    c.scale(u, u)
    dot(c, 0, 0, 15, ink, ink, 4)
    dot(c, 0, 0, 15, ink, paint, 2.5)
    c.fillStyle = paint
    if (finish) {
      for (let j = 0; j < 12; j++) {
        const row = Math.floor(j / 4)
        if ((row + j) % 2 === 0) c.fillRect((j % 4) * 4.5 - 9, row * 4.5 - 6.75, 4.5, 4.5)
      }
    } else {
      c.fill(new Path2D('M-4,-8 L8,0 L-4,8 Z'))
    }
    c.textAlign = 'left'
    c.font = `800 19px ${face}`
    const x0 = finish ? -105 : 10
    const title = finish ? tr('FINISH', 'MARK') : tr('START', 'RÁS')
    caption(c, title, x0, shift * 30, paint, 4)
    const offset = c.measureText(title).width + 8
    c.font = `600 17px ${body}`
    caption(c, name, x0 + offset, shift * 30, ivory, 4)
    c.restore()
  }

  c.save()
  c.translate(37 * u, 38 * u)
  c.scale(u, u)
  c.textAlign = 'center'
  c.font = `700 14px ${body}`
  caption(c, 'N', Math.sin(v.angle) * 23, -Math.cos(v.angle) * 23, ivory, 3)
  c.rotate(v.angle)
  const north = new Path2D('M0,-14 L9,13 L0,8 L-9,13 Z')
  stroke(c, north, ink, 3)
  c.fillStyle = ivory
  c.fill(north)
  c.fillStyle = '#6b99b5'
  c.fill(new Path2D('M0,-14 L9,13 L0,8 Z'))
  c.restore()
  const bar = 1000 * v.scale
  c.fillStyle = ivory
  c.fillRect(85 * u, 42 * u, bar, 2 * u)
  for (const t of [0, .5, 1]) c.fillRect(85 * u + bar * t, 38 * u, 1.5 * u, 6 * u)
  c.textAlign = 'center'
  c.font = `600 ${14 * u}px ${body}`
  caption(c, '1 km', 85 * u + bar / 2, 29 * u, ivory, 3 * u)

  c.textAlign = 'right'
  c.font = `600 ${Math.max(10, 11 * u)}px ${body}`
  caption(c, 'ÍslandsDEM  /  IS 50V   ·   Náttúrufræðistofnun   ·   CC BY 4.0', w - 16 * u, h - (w < 450 ? 9 : 16) * u, '#cbdfeb', 3)
}

function profile(c: Context, v: View) {
  const { w, h, u, margin, height } = v
  c.fillStyle = '#071525'
  c.fillRect(0, h, w, height - h)
  c.fillStyle = '#77b9ca66'
  c.fillRect(0, h, w, 1)
  const base = height - 26 * u
  c.font = `700 ${17 * u}px ${face}`
  c.textAlign = 'left'
  caption(c, tr('ELEVATION', 'HÆÐ'), margin, h + 18 * u, ivory)
  c.textAlign = 'right'
  c.font = `600 ${14 * u}px ${body}`
  caption(c, Math.round(first.y) + ' m   →   ' + Math.round(last.y) + ' m', w - margin, h + 18 * u, cyan)
  const trace = new Path2D()
  for (let i = 0; i < samples.length; i++) trace.lineTo(...v.profile(i * length / intervals, samples[i].y))
  const area = new Path2D(trace)
  area.lineTo(w - margin, base)
  area.lineTo(margin, base)
  area.closePath()
  const fill = c.createLinearGradient(0, h + 32 * u, 0, base)
  fill.addColorStop(0, '#ff5425a8')
  fill.addColorStop(1, '#ff542518')
  c.fillStyle = fill
  c.fill(area)
  stroke(c, trace, orange, 2.5 * u)
  c.font = `600 ${14 * u}px ${body}`
  for (const d of [0, 2000, 4000, 6000, length]) {
    const [x] = v.profile(d, 0)
    c.fillStyle = '#a5c8d449'
    c.fillRect(x, h + 34 * u, 1, base - h - 28 * u)
    c.textAlign = d === 0 ? 'left' : d === length ? 'right' : 'center'
    caption(c, (d === length ? km(d) : d / 1000) + ' km', x, base + 14 * u, '#b1c8d7')
  }
  c.fillStyle = '#a5c8d449'
  c.fillRect(margin, base, w - 2 * margin, 1)
  for (const { d, color } of waypoints) {
    const [x, y] = v.profile(d, at(d).position.y)
    dot(c, x, y, 4 * u, ink, color, 2 * u)
  }
}

export function drawDescent(canvas: HTMLCanvasElement): () => void {
  const c = canvas.getContext('2d')!
  // Bake the base once per size, then only composite the hover position.
  const underlay = document.createElement('canvas')
  const original = canvas.style.cursor
  let view: View | undefined
  let disposed = false
  let hover: number | undefined
  let stations: Point[] = []

  function draw() {
    const v = view
    if (!v || disposed) return
    c.drawImage(underlay, 0, 0, v.w, v.height)
    if (hover === undefined) return
    const { position, forward: grade } = at(hover)
    const [x, y] = v.local(position.x, position.z)
    const [px, py] = v.profile(hover, position.y)
    const { u, h, w } = v
    dot(c, x, y, 12 * u, '#7ef5f13a', cyan, 2 * u)
    dot(c, x, y, 5 * u, ivory, ink, 2 * u)
    c.fillStyle = cyan
    c.fillRect(px, h + 34 * u, 1.5 * u, v.height - h - 56 * u)
    dot(c, px, py, 4.5 * u, cyan, ink, 2 * u)
    c.textAlign = 'center'
    c.font = `700 ${15 * u}px ${body}`
    const slope = Math.round(grade.y * 100 / Math.hypot(grade.x, grade.z))
    const suffix = w > 600 * u ? '   /   ' + (slope > 0 ? '+' : '') + slope + '%' : ''
    caption(c, km(hover) + ' km   /   ' + Math.round(position.y) + ' m' + suffix, w / 2, h + 18 * u, cyan)
  }

  function resize(force = false) {
    const w = canvas.clientWidth, height = canvas.clientHeight
    if (disposed || !w || !height) return
    const ratio = Math.min(devicePixelRatio, 2)
    const pw = Math.round(w * ratio), ph = Math.round(height * ratio)
    if (!force && view?.w === w && view.height === height && canvas.width === pw && canvas.height === ph) return
    const v = layout(w, height)
    view = v
    stations = samples.map(p => v.local(p.x, p.z))
    hover = undefined
    canvas.style.cursor = original
    canvas.width = underlay.width = pw
    canvas.height = underlay.height = ph
    const base = underlay.getContext('2d')!
    for (const ctx of [c, base]) {
      ctx.setTransform(pw / w, 0, 0, ph / height, 0, 0)
      ctx.lineCap = ctx.lineJoin = 'round'
      ctx.textBaseline = 'middle'
    }
    background(base, view)
    profile(base, view)
    course(base, view)
    draw()
  }

  function point(e: PointerEvent) {
    const v = view
    if (!v) return
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const y = (e.clientY - rect.top) * v.height / rect.height
    const x = (e.clientX - rect.left) * v.w / rect.width
    let d: number | undefined
    if (e.type !== 'pointerleave') {
      if (y >= v.h) d = clamp(Math.round((x - v.margin) * length / (v.w - 2 * v.margin)), 0, length)
      else {
        let limit = (15 * v.u) ** 2
        for (let i = 0; i < stations.length; i++) {
          const [px, py] = stations[i]
          const distance = (x - px) ** 2 + (y - py) ** 2
          if (distance < limit) {
            limit = distance
            d = Math.round(i * length / intervals)
          }
        }
      }
    }
    if (d === hover) return
    hover = d
    canvas.style.cursor = d === undefined ? original : 'crosshair'
    draw()
  }
  const observer = new ResizeObserver(() => resize())
  observer.observe(canvas)
  canvas.addEventListener('pointerdown', point)
  canvas.addEventListener('pointermove', point)
  canvas.addEventListener('pointerleave', point)
  resize()
  if (document.fonts.status !== 'loaded') void document.fonts.ready.then(() => resize(true))
  return () => {
    disposed = true
    observer.disconnect()
    canvas.removeEventListener('pointerdown', point)
    canvas.removeEventListener('pointermove', point)
    canvas.removeEventListener('pointerleave', point)
    canvas.style.cursor = original
  }
}
