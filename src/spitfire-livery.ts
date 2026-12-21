// The two liveries as pure functions of surface position, and the painter
// that rasterises the airframe's triangles into its atlas once to find each
// texel's position and normal. Positions are the spec's D-frame metres
// (true size; the airframe scale is applied to the whole group later).
import { spitfireSpec as S, levelLift } from './spitfire-spec'
import { wingStation, type Patch, type Part } from './spitfire-loft'

export type Livery = 'dday' | 'puffin'
export type Tier = 'high' | 'medium' | 'low'
/** The lettering: alpha 0..1 at u (0 left, 1 right as read) and v (0 top, 1 bottom). */
export type Mask = (u: number, v: number) => number
/** The nickname's script: outline and fill alpha 0..1 at u and v, as Mask. */
export type Script = (u: number, v: number) => readonly [outline: number, fill: number]
export type RGB = [number, number, number]

const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
export const colours = Object.fromEntries(Object.entries(S.palette).map(([k, v]) => [k, hex(v)])) as Record<keyof typeof S.palette, RGB>
const PF = S.liveries.puffin
const puffin = {top: hex(PF.top), under: hex(PF.underside), bands: PF.spinner_bands_tip_to_base.map(hex), hubs: hex(PF.wheel_hubs)}

/** CIE L* of an sRGB colour, for the lightness rule. */
export function lightness([r, g, b]: RGB) {
  const lin = (c: number) => { c /= 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4 }
  const y = .2126 * lin(r) + .7152 * lin(g) + .0722 * lin(b)
  return y > 216 / 24389 ? 116 * Math.cbrt(y) - 16 : y * 24389 / 27
}

const M = S.markings
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const wingLike = new Set<Part>(['wing', 'aileron', 'flap', 'fillet', 'bay'])
const tailLike = new Set<Part>(['tailplane', 'elevator'])
const cos35 = Math.cos(35 * Math.PI / 180), sin35 = Math.sin(35 * Math.PI / 180)

/** dday camouflage: 1 where Dark Green, 0 where Ocean Grey, soft over .04 m. */
export function camouflage(x: number, z: number) {
  const s = z * cos35 + x * sin35
  const f = Math.sin(2 * Math.PI * s / 3.1 + .6) + .35 * Math.sin(2 * Math.PI * (.8 * x - .3 * z) / 1.7)
  return smooth(.1 - .08, .1 + .08, f)
}
/** Stripe index (0 white first) of a coordinate in [from, from + 5w), or -1. */
export function stripe(t: number, from: number, width: number) {
  const i = Math.floor((t - from) / width)
  return i >= 0 && i < 5 ? i : -1
}
/** Ring of a roundel at radius r: 0 red, 1 white, 2 blue, 3 yellow, -1 outside. */
export function ring(r: number, radii: readonly number[]) {
  for (let i = 0; i < radii.length; i++) if (r < radii[i]) return i
  return -1
}
/** Iceland: 0 blue, 1 white, 2 red. h runs from the hoist (0) to the fly (1), v from the top (0) to the bottom (1). */
export function iceland(h: number, v: number) {
  const x = h * 25, y = v * 18
  const dx = Math.abs(x - 9), dy = Math.abs(y - 9)
  if (dx < 1 || dy < 1) return 2
  if (dx < 2 || dy < 2) return 1
  return 0
}
/** The postal band round the mail pod: red, white, red. */
function postalBand(z: number): RGB | undefined {
  const [a, b] = S.mail_pod.band.z
  if (z < a || z > b) return undefined
  const i = Math.min(2, Math.floor((z - a) / ((b - a) / 3)))
  return i === 1 ? colours.stripe_white : colours.postal_red
}

const N = M.nickname
const puffinOrange: RGB = [242, 107, 29]
const inEllipse = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1
/** The little puffin at the nose end of the nickname box, facing the nose. dz runs aft from the box's nose end, dy up from its bottom, in metres. */
export function puffinEmblem(dz: number, dy: number): RGB | undefined {
  if (dz < 0 || dz > .2 || dy < 0 || dy > N.size_m[1]) return undefined
  let c: RGB | undefined
  if (inEllipse(dz, dy, .10, .015, .03, .012)) c = puffinOrange
  if (inEllipse(dz, dy, .11, .10, .065, .085)) c = colours.stripe_black
  if (inEllipse(dz, dy, .09, .085, .035, .06)) c = colours.roundel_white
  if (inEllipse(dz, dy, .10, .20, .055, .055)) c = colours.stripe_black
  if (inEllipse(dz, dy, .085, .20, .035, .033)) c = colours.roundel_white
  if (inEllipse(dz, dy, .08, .205, .009, .009)) c = colours.stripe_black
  // The beak: base on the face at dz .055, tip forward at dz .005.
  const t = (dz - .005) / .05
  if (t >= 0 && t <= 1 && Math.abs(dy - (.195 + .005 * t)) <= .025 * t) c = puffinOrange
  return c
}

/** Where the lettering is read on each side: u left to right as seen from that side. */
export function letteringUV(x: number, y: number, z: number) {
  const [w, h] = M.lettering.fit_box_m
  const u = x > 0 ? (M.lettering.centre_z + w / 2 - z) / w : (z - (M.lettering.centre_z - w / 2)) / w
  const v = (M.lettering.centre_y + h / 2 - y) / h
  return [u, v] as const
}

export interface Texel {
  part: Part, x: number, y: number, z: number, nx: number, ny: number, nz: number
  /** The wing station under the point, when the painter already knows it. */
  station?: {eta: number, le: number, chord: number}
}
const FR = M.fuselage_roundel, UR = M.upper_wing_roundel, LR = M.lower_wing_roundel
const fuselageRings = {dday: FR.radii_red_white_blue_yellow, puffin: FR.radii_red_white_blue_yellow.slice(0, 3)}
const upperRings = {dday: UR.radii_red_white_blue_yellow, puffin: UR.radii_red_white_blue_yellow.slice(0, 3)}
const ringColours = [colours.roundel_red, colours.roundel_white, colours.roundel_blue, colours.id_yellow]
const flagColours = [colours.roundel_blue, colours.roundel_white, colours.roundel_red]
const set = (out: RGB, c: RGB) => { out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; return out }

/** The paint at a surface point, sRGB bytes into out. y is the D-frame. */
export function paintAt(livery: Livery, t: Texel, mask: Mask | undefined, out: RGB, script?: Script): RGB {
  const {part, x, y, z, nx, ny} = t
  const ax = Math.abs(x)
  const C = colours
  const dday = livery === 'dday'
  if (part === 'spinner') {
    if (dday) return set(out, C.sky)
    const along = (z - S.prop.hub_z) / -S.prop.spinner_length
    return set(out, puffin.bands[along > .66 ? 0 : along > .4 ? 1 : 2])
  }
  const wing = wingLike.has(part), tail = tailLike.has(part)
  let lower = false
  if (wing || tail) lower = ny < -.05
  else if (part === 'pod' || part === 'duct' || part === 'intake') lower = true
  else if (part === 'fuselage') lower = dday ? y < -.42 : y < PF.split_y
  // Base coat.
  if (dday) {
    if (lower) set(out, C.medium_sea_grey)
    else {
      const g = camouflage(x, z)
      for (let i = 0; i < 3; i++) out[i] = C.ocean_grey[i] + (C.dark_green[i] - C.ocean_grey[i]) * g
    }
    if (part === 'fuselage' && Math.abs(y + .42) < .02 && !lower) {
      // A soft edge where the camouflage meets the underside.
      const k = smooth(-.44, -.40, y)
      for (let i = 0; i < 3; i++) out[i] = C.medium_sea_grey[i] + (out[i] - C.medium_sea_grey[i]) * k
    }
  } else set(out, lower ? puffin.under : puffin.top)
  // The postal band round the mail pod.
  if (part === 'pod') { const band = postalBand(z); if (band) set(out, band) }
  // Sky band and fuselage stripes.
  if (part === 'fuselage' && dday) {
    if (z >= M.sky_band.z[0] && z <= M.sky_band.z[1]) set(out, C.sky)
    const i = stripe(z, M.fuselage_stripes.z[0], M.fuselage_stripes.width_m)
    if (i >= 0) set(out, i % 2 ? C.stripe_black : C.stripe_white)
  }
  // Wing stripes, upper and lower, across flaps and ducts.
  if (dday && (wing || part === 'duct')) {
    const i = stripe(ax, M.wing_stripes.abs_x[0], M.wing_stripes.width_m)
    if (i >= 0) set(out, i % 2 ? C.stripe_black : C.stripe_white)
  }
  // Yellow leading-edge strip, outboard.
  if (part === 'wing') {
    const st = t.station ?? wingStation(ax / S.wing.half_span)
    if (st.eta >= M.leading_edge_strip.eta[0] && st.eta <= M.leading_edge_strip.eta[1] && z - st.le < M.leading_edge_strip.width_each_surface_m) set(out, C.id_yellow)
  }
  // Roundels.
  if (part === 'fuselage' && Math.abs(nx) > .3) {
    const n = ring(Math.hypot(z - FR.centre_z, y - FR.centre_y), fuselageRings[livery])
    if (n >= 0) set(out, ringColours[n])
  }
  if ((part === 'wing' || part === 'aileron') && ny > .2) {
    const n = ring(Math.hypot(ax - UR.abs_x, z - UR.z), upperRings[livery])
    if (n >= 0) set(out, ringColours[n])
  }
  if ((part === 'wing' || part === 'aileron') && ny < -.2) {
    const n = ring(Math.hypot(ax - LR.abs_x, z - LR.z), LR.radii_red_white_blue)
    if (n >= 0) set(out, ringColours[n])
  }
  // The flag of Iceland on the fixed fin, hoist forward on both sides.
  if (part === 'fin' && Math.abs(nx) > .3) {
    const F = M.fin_flag, [w, h] = F.size_m
    const hu = (z - (F.centre_z - w / 2)) / w, hv = (F.centre_y + h / 2 - y) / h
    if (hu >= 0 && hu <= 1 && hv >= 0 && hv <= 1) set(out, flagColours[iceland(hu, hv)])
  }
  // The plate text in capitals under the cockpits.
  if (mask && part === 'fuselage' && Math.abs(nx) > .3) {
    const [u, v] = letteringUV(x, y, z)
    if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
      const a = mask(u, v)
      if (a > 0) { const c = dday ? C.sky : puffin.under; for (let i = 0; i < 3; i++) out[i] += (c[i] - out[i]) * a }
    }
  }
  // The nickname on the port cowl: the puffin, then "Lundi" in yellow script.
  if (part === 'fuselage' && x < 0 && nx < -.3) {
    const [w, h] = N.size_m, dz = z - (N.centre[2] - w / 2), dy = y - (N.centre[1] - h / 2)
    const bird = puffinEmblem(dz, dy)
    if (bird) set(out, bird)
    else if (script && dz >= 0 && dz <= w && dy >= 0 && dy <= h) {
      const [edge, fill] = script(dz / w, 1 - dy / h)
      for (let i = 0; i < 3; i++) {
        out[i] += (colours.stripe_black[i] - out[i]) * edge
        out[i] += (colours.id_yellow[i] - out[i]) * fill
      }
    }
  }
  return out
}

// ---------- panel lines ----------
const fuselageFrames = [-1.75, -1.05, -.35, .45, 3.15, 3.65, 4.15, 4.65, 5.15, 5.6]
const ribs = [.9, 1.6, 2.3, 3.0, 3.7, 4.4]
/** Distance in metres to the nearest panel line at a surface point. */
export function panelDistance(part: Part, x: number, y: number, z: number, station?: Texel['station']) {
  let d = Infinity
  if (part === 'fuselage') {
    for (const f of fuselageFrames) d = Math.min(d, Math.abs(z - f))
    if (z < -.35 && z > -2.2) d = Math.min(d, Math.abs(y - .05))
  } else if (part === 'wing') {
    const ax = Math.abs(x)
    for (const r of ribs) d = Math.min(d, Math.abs(ax - r))
    const st = station ?? wingStation(ax / S.wing.half_span)
    for (const f of [.2, .62]) d = Math.min(d, Math.abs(z - (st.le + f * st.chord)))
  } else if (part === 'tailplane' || part === 'fin') {
    d = Math.min(d, Math.abs(z - 5.55))
  }
  return d
}

// ---------- painter ----------
export interface Painted { size: number, albedo: Uint8Array, normal: Uint8Array, ms: number }
const cache = new Map<string, Painted>()
export const cacheKey = (livery: Livery, plate: string, tier: Tier) => livery + '|' + plate + '|' + tier

/** Rasterises every painted patch into the atlas: albedo RGBA and a tangent-space normal map of panel lines. */
export function paintAtlas(patches: readonly Patch[], size: number, livery: Livery, mask?: Mask, script?: Script): Painted {
  const start = performance.now()
  const albedo = new Uint8Array(size * size * 4), height = new Float32Array(size * size)
  const covered = new Uint8Array(size * size)
  const texel: Texel = {part: 'fuselage', x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0}
  const rgb: RGB = [0, 0, 0]
  const groove = .0075
  for (const p of patches) {
    const uv = p.uv
    if (!uv) continue
    texel.part = p.part
    const {pos, nrm, tris} = p
    for (let t = 0; t < tris.length; t += 3) {
      const a = tris[t], b = tris[t + 1], c = tris[t + 2]
      const ax = uv[a * 2] * size - .5, ay = uv[a * 2 + 1] * size - .5
      const bx = uv[b * 2] * size - .5, by = uv[b * 2 + 1] * size - .5
      const cx = uv[c * 2] * size - .5, cy = uv[c * 2 + 1] * size - .5
      const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
      if (Math.abs(area) < 1e-12) continue
      texel.station = p.part === 'wing' ? wingStation(Math.abs(pos[a * 3] + pos[b * 3] + pos[c * 3]) / 3 / S.wing.half_span) : undefined
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(size - 1, Math.ceil(Math.max(ax, bx, cx)))
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(size - 1, Math.ceil(Math.max(ay, by, cy)))
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
        const w1 = ((i - ax) * (cy - ay) - (cx - ax) * (j - ay)) / area
        const w2 = ((bx - ax) * (j - ay) - (i - ax) * (by - ay)) / area
        const w0 = 1 - w1 - w2
        if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue
        const k = j * size + i
        if (covered[k]) continue
        covered[k] = 1
        texel.x = w0 * pos[a * 3] + w1 * pos[b * 3] + w2 * pos[c * 3]
        texel.y = w0 * pos[a * 3 + 1] + w1 * pos[b * 3 + 1] + w2 * pos[c * 3 + 1] - levelLift
        texel.z = w0 * pos[a * 3 + 2] + w1 * pos[b * 3 + 2] + w2 * pos[c * 3 + 2]
        texel.nx = w0 * nrm[a * 3] + w1 * nrm[b * 3] + w2 * nrm[c * 3]
        texel.ny = w0 * nrm[a * 3 + 1] + w1 * nrm[b * 3 + 1] + w2 * nrm[c * 3 + 1]
        texel.nz = w0 * nrm[a * 3 + 2] + w1 * nrm[b * 3 + 2] + w2 * nrm[c * 3 + 2]
        paintAt(livery, texel, mask, rgb, script)
        const line = Math.max(0, 1 - panelDistance(p.part, texel.x, texel.y, texel.z, texel.station) / groove)
        const dark = 1 - S.textures.panel_lines.albedo_darken * line
        albedo[k * 4] = rgb[0] * dark; albedo[k * 4 + 1] = rgb[1] * dark; albedo[k * 4 + 2] = rgb[2] * dark; albedo[k * 4 + 3] = 255
        height[k] = -line
      }
    }
  }
  // Bleed the edges outward so filtering never reaches an empty texel.
  for (let pass = 0; pass < 2; pass++) {
    const next = covered.slice()
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const k = j * size + i
      if (covered[k]) continue
      const n = i > 0 && covered[k - 1] ? k - 1 : i < size - 1 && covered[k + 1] ? k + 1 : j > 0 && covered[k - size] ? k - size : j < size - 1 && covered[k + size] ? k + size : -1
      if (n < 0) continue
      albedo[k * 4] = albedo[n * 4]; albedo[k * 4 + 1] = albedo[n * 4 + 1]; albedo[k * 4 + 2] = albedo[n * 4 + 2]; albedo[k * 4 + 3] = 255
      height[k] = height[n]
      next[k] = 1
    }
    covered.set(next)
  }
  // V grooves: the normal follows the height's slope across the line.
  const normal = new Uint8Array(size * size * 4)
  const slope = .9
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const k = j * size + i
    const dx = (height[j * size + Math.min(size - 1, i + 1)] - height[j * size + Math.max(0, i - 1)]) * slope
    const dy = (height[Math.min(size - 1, j + 1) * size + i] - height[Math.max(0, j - 1) * size + i]) * slope
    if (dx === 0 && dy === 0) { normal[k * 4] = normal[k * 4 + 1] = 128; normal[k * 4 + 2] = normal[k * 4 + 3] = 255; continue }
    const l = Math.sqrt(dx * dx + dy * dy + 1)
    normal[k * 4] = (-dx / l * .5 + .5) * 255; normal[k * 4 + 1] = (-dy / l * .5 + .5) * 255; normal[k * 4 + 2] = (1 / l * .5 + .5) * 255; normal[k * 4 + 3] = 255
  }
  return {size, albedo, normal, ms: performance.now() - start}
}

/** The painted atlas for a livery, plate and tier: pixel data only, shared between aeroplanes. */
export function paintedAtlas(patches: readonly Patch[], size: number, livery: Livery, plate: string, tier: Tier, mask?: Mask, script?: Script) {
  const key = cacheKey(livery, plate, tier)
  let hit = cache.get(key)
  if (!hit) { hit = paintAtlas(patches, size, livery, mask, script); cache.set(key, hit) }
  return hit
}
export const paintCache = {get size() { return cache.size }, clear: () => cache.clear(), has: (k: string) => cache.has(k)}

/** Low preset: the livery as vertex colours, sRGB to linear for the colour attribute. */
export function vertexPaint(patches: readonly Patch[], livery: Livery, mask?: Mask, script?: Script) {
  const out: Float32Array[] = []
  const texel: Texel = {part: 'fuselage', x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0}
  const rgb: RGB = [0, 0, 0]
  const lin = (c: number) => { c /= 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4 }
  for (const p of patches) {
    const col = new Float32Array(p.pos.length)
    texel.part = p.part
    for (let v = 0; v < p.pos.length; v += 3) {
      texel.x = p.pos[v]; texel.y = p.pos[v + 1] - levelLift; texel.z = p.pos[v + 2]
      texel.nx = p.nrm[v]; texel.ny = p.nrm[v + 1]; texel.nz = p.nrm[v + 2]
      paintAt(livery, texel, mask, rgb, script)
      col[v] = lin(rgb[0]); col[v + 1] = lin(rgb[1]); col[v + 2] = lin(rgb[2])
    }
    out.push(col)
  }
  return out
}

/** The lettering mask from a canvas, or undefined where no canvas exists (node tests). */
export function letteringMask(text: string): Mask | undefined {
  if (typeof document === 'undefined' || !text.trim()) return undefined
  const [w, h] = M.lettering.fit_box_m, ppm = 400
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * ppm); canvas.height = Math.round(h * ppm)
  const g = canvas.getContext('2d')
  if (!g) return undefined
  const label = text.toUpperCase()
  let px = canvas.height * .92
  g.font = '800 ' + px + 'px system-ui, sans-serif'
  const width = g.measureText(label).width
  if (width > canvas.width * .98) { px *= canvas.width * .98 / width; g.font = '800 ' + px + 'px system-ui, sans-serif' }
  g.fillStyle = '#fff'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(label, canvas.width / 2, canvas.height / 2)
  const data = g.getImageData(0, 0, canvas.width, canvas.height).data
  const cw = canvas.width, ch = canvas.height
  return (u, v) => {
    const i = Math.min(cw - 1, Math.max(0, Math.floor(u * cw))), j = Math.min(ch - 1, Math.max(0, Math.floor(v * ch)))
    return data[(j * cw + i) * 4 + 3] / 255
  }
}

/** "Lundi" in script for the port cowl, right of the puffin: outline in red, fill in green. Undefined without a canvas. */
export function nicknameScript(text: string = N.text): Script | undefined {
  if (typeof document === 'undefined' || !text.trim()) return undefined
  const [w, h] = N.size_m, ppm = 500
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * ppm); canvas.height = Math.round(h * ppm)
  const g = canvas.getContext('2d', {willReadFrequently: true})
  if (!g) return undefined
  // The text box starts right of the puffin, .22 m from the nose end.
  const left = .22 * ppm, room = canvas.width - left - .02 * ppm
  let px = canvas.height * .72
  const font = (size: number) => 'italic 700 ' + size + 'px "Snell Roundhand", "Brush Script MT", "Segoe Script", cursive'
  g.font = font(px)
  const width = g.measureText(text).width
  if (width > room) { px *= room / width; g.font = font(px) }
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  g.lineJoin = 'round'
  g.lineWidth = Math.max(3, px * .14)
  g.strokeStyle = 'rgb(255,0,0)'
  g.strokeText(text, left, canvas.height * .55)
  g.fillStyle = 'rgb(0,255,0)'
  g.fillText(text, left, canvas.height * .55)
  const data = g.getImageData(0, 0, canvas.width, canvas.height).data
  const cw = canvas.width, ch = canvas.height
  return (u, v) => {
    const i = Math.min(cw - 1, Math.max(0, Math.floor(u * cw))), j = Math.min(ch - 1, Math.max(0, Math.floor(v * ch)))
    const k = (j * cw + i) * 4, a = data[k + 3] / 255
    return [data[k] / 255 * a, data[k + 1] / 255 * a] as const
  }
}
