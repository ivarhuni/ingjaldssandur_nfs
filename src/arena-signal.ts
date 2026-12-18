// "Gult brotnar. Allt annað skoppar." The signalling rule as data and
// checks: the reserved tape yellow, the colour lint that keeps it for
// breakables only (decision A5), the tape face layout (A1), the unlit
// floor that holds its hue in every light (A2), the rubble fade (A3) and
// the steady forward-cone highlight (A4). Pure: no three.js and no DOM, so
// the props, the debris and the capture check all share one definition.
import { propClasses, type PropClass } from './arena-town-plan'

/** The reserved tape yellow, "brotgulur". */
export const tapeYellow = '#FFC61A'
/** Tape stripes and the crack mark. */
export const tapeInk = '#1B1B1B'
/** Raw pale wood and plain cardboard under the tape. */
export const rawWood = '#d9bd8c'
export const rawWoodGrain = '#a9875a'
export const cardboard = '#c99b63'
export const cardboardFlute = '#a87b47'
/** Packed snow and its blue shade lines. */
export const snowWhite = '#f2f6fa'
export const snowShade = '#c4d4e3'
/** A pale straw bale and its stalks. */
export const hayStraw = '#d4bc7c'
export const hayStalk = '#a88d4c'
/** Plain paper and its printed rules. */
export const paperWhite = '#efe8da'
export const paperPrint = '#8fa3b8'

/**
 * What a breakable is made of, under the tape. Every base keeps more than
 * tapeZone from the tape yellow, so the tape stays the one yellow on a face.
 */
export type TapeBase = 'wood' | 'cardboard' | 'snow' | 'hay' | 'paper'
export const tapeBases: readonly TapeBase[] = ['wood', 'cardboard', 'snow', 'hay', 'paper']
/** Face colour of each base and the line colour of its margin pattern. */
export const baseTone: Readonly<Record<TapeBase, { face: string, line: string }>> = {
  wood: { face: rawWood, line: rawWoodGrain },
  cardboard: { face: cardboard, line: cardboardFlute },
  snow: { face: snowWhite, line: snowShade },
  hay: { face: hayStraw, line: hayStalk },
  paper: { face: paperWhite, line: paperPrint },
}
/** Colours within this CIE76 distance of the tape are reserved (A5). */
export const tapeZone = 20

/**
 * A1: the tape band covers this share of every face, lid included, with
 * raw wood left at the two edges. Within the band yellow and black stripes
 * run 3:1. The crack mark sits on the band in black.
 */
export const tapeLayout = {
  band: .74,
  yellowPerStripe: 3,
  inkPerStripe: 1,
  /** Stripe period as a share of the face width. */
  period: .16,
}
/** Share of a face that shows tape yellow and black, before the crack mark. */
export function tapeCoverage(layout = tapeLayout) {
  const yellow = layout.band * layout.yellowPerStripe / (layout.yellowPerStripe + layout.inkPerStripe)
  return { tape: layout.band, yellow, ink: layout.band - yellow, wood: 1 - layout.band }
}

/**
 * A2: emissive floor of the tape, as a share of its albedo. The prop
 * shader also relights tape texels in their own hue (luminance kept), so a
 * warm sunset or a green aurora cannot pull the yellow towards orange.
 */
export const tapeFloor = .35
/** A3: a piece keeps bright tape only while it flies, then fades to wood. */
export const flyingTapeSeconds = 2
export const rubbleFadeSeconds = .5
export const settledCap = 400
/** A4: the highlight rims this many breakables in the forward cone. */
export const highlightCount = 6
export const highlightRange = 14
export const highlightCone = Math.cos(28 * Math.PI / 180)
/** A solid hit flashes white for this long. */
export const flashSeconds = .25

type Rgb = readonly [number, number, number]

export function hexRgb(hex: string | number): Rgb {
  const v = typeof hex === 'number' ? hex : parseInt(hex.replace('#', ''), 16)
  return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255]
}

/** sRGB (0..1) to CIE L*a*b* under D65. */
export function lab([r, g, b]: Rgb) {
  const lin = (c: number) => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4
  const R = lin(r), G = lin(g), B = lin(b)
  const x = (R * .4124564 + G * .3575761 + B * .1804375) / .95047
  const y = R * .2126729 + G * .7151522 + B * .072175
  const z = (R * .0193339 + G * .119192 + B * .9503041) / 1.08883
  const f = (t: number) => t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116
  const fx = f(x), fy = f(y), fz = f(z)
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)] as const
}

/** CIE76 colour difference. */
export function deltaE(a: string | number, b: string | number) {
  const p = lab(hexRgb(a)), q = lab(hexRgb(b))
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
}

export const nearTape = (colour: string | number) => deltaE(colour, tapeYellow) < tapeZone

/** What a prop puts on screen, for the A5 lint. */
export type PropDeclaration = {
  id: string
  class?: PropClass
  /** Every flat colour the prop draws, including texture and instance colours. */
  colours: readonly (string | number)[]
  /** Wears the tape texture. */
  tape?: boolean
  /** Carries the crack mark on each face. */
  glyph?: boolean
}

/**
 * A5: every prop declares a class; only breakables may wear the tape or any
 * colour within the reserved zone; every breakable wears tape and glyph.
 */
export function lintProps(props: readonly PropDeclaration[]) {
  const problems: string[] = []
  for (const p of props) {
    if (!p.class || !propClasses.includes(p.class)) { problems.push(p.id + ': no declared class'); continue }
    if (p.class === 'breakable') {
      if (!p.tape) problems.push(p.id + ': breakable without tape')
      if (!p.glyph) problems.push(p.id + ': breakable without crack mark')
      continue
    }
    if (p.tape) problems.push(p.id + ': ' + p.class + ' wears the tape')
    for (const c of p.colours) {
      if (nearTape(c)) problems.push(p.id + ': ' + p.class + ' uses ' + show(c) + ', ΔE ' + deltaE(c, tapeYellow).toFixed(1) + ' from the tape')
    }
  }
  return problems
}
const show = (c: string | number) => typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c

/** Pixel classes used by the capture check (decision section 1 HSV measure). */
export function pixelClass(r: number, g: number, b: number): 'tape' | 'wood' | 'ink' | 'other' {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), v = max / 255, s = max ? (max - min) / max : 0
  let h = 0
  if (max !== min) {
    const d = max - min
    h = max === r ? 60 * (((g - b) / d) % 6) : max === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4)
    if (h < 0) h += 360
  }
  if (h >= 40 && h <= 56 && s >= .62 && v >= .6) return 'tape'
  if (v < .22) return 'ink'
  if (h >= 18 && h <= 48 && s >= .15 && s < .62 && v >= .3) return 'wood'
  return 'other'
}

export type Highlightable = { x: number, z: number }
/**
 * A4: the nearest breakables ahead of a car, at most highlightCount, in a
 * forward cone. Steady: no pulse, and nothing outside the cone.
 */
export function highlighted(units: readonly Highlightable[], standing: (i: number) => boolean,
  x: number, z: number, yaw: number, count = highlightCount) {
  const fx = Math.sin(yaw), fz = -Math.cos(yaw)
  const near: { i: number, d: number }[] = []
  units.forEach((u, i) => {
    if (!standing(i)) return
    const dx = u.x - x, dz = u.z - z, d = Math.hypot(dx, dz)
    if (d > highlightRange || d < .01 || (dx * fx + dz * fz) / d < highlightCone) return
    near.push({ i, d })
  })
  return near.sort((a, b) => a.d - b.d || a.i - b.i).slice(0, count).map(n => n.i)
}

/** Draw one tape face onto a 2D canvas of the given size. */
export function paintTapeFace(g: CanvasRenderingContext2D, size: number, base: TapeBase) {
  const tone = baseTone[base]
  g.fillStyle = tone.face
  g.fillRect(0, 0, size, size)
  // The base's own lines, visible in the margins: plank seams, cardboard
  // flutes and printed rules run straight; snow lies in wavy drift layers;
  // hay shows short slanted stalks.
  g.strokeStyle = tone.line
  g.lineWidth = size / 96
  if (base === 'snow') {
    for (let i = 1; i < 4; i++) {
      const y = i * size / 4
      g.beginPath(); g.moveTo(0, y)
      g.bezierCurveTo(size * .3, y - size / 24, size * .6, y + size / 24, size, y)
      g.stroke()
    }
  } else if (base === 'hay') {
    for (let i = 0; i < 24; i++) {
      const x = (i * 37 % 24) * size / 24, y = (i * 11 % 24) * size / 24, lean = i % 2 ? 1 : -1
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + lean * size / 14, y + size / 10); g.stroke()
    }
  } else {
    for (let i = 1; i < 4; i++) {
      const y = i * size / 4
      g.beginPath(); g.moveTo(0, y); g.lineTo(size, y); g.stroke()
    }
  }
  const top = size * (1 - tapeLayout.band) / 2, h = size * tapeLayout.band
  paintBand(g, size, top, h)
  crack(g, size, top, h)
}

/** Emissive mask: the tape yellow alone, everything else black (A2). */
export function paintTapeFloor(g: CanvasRenderingContext2D, size: number) {
  g.fillStyle = '#000'
  g.fillRect(0, 0, size, size)
  const top = size * (1 - tapeLayout.band) / 2, h = size * tapeLayout.band
  paintBand(g, size, top, h, '#000')
  crack(g, size, top, h)
}

function paintBand(g: CanvasRenderingContext2D, size: number, top: number, h: number, ink = tapeInk) {
  g.fillStyle = tapeYellow
  g.fillRect(0, top, size, h)
  g.save()
  g.beginPath(); g.rect(0, top, size, h); g.clip()
  g.fillStyle = ink
  const period = size * tapeLayout.period
  const width = period * tapeLayout.inkPerStripe / (tapeLayout.yellowPerStripe + tapeLayout.inkPerStripe)
  for (let x = -h; x < size + h; x += period) {
    g.beginPath()
    g.moveTo(x, top + h); g.lineTo(x + width, top + h); g.lineTo(x + width + h, top); g.lineTo(x + h, top)
    g.closePath(); g.fill()
  }
  g.restore()
}

function crack(g: CanvasRenderingContext2D, size: number, top: number, h: number) {
  // A jagged crack across the band, with a yellow keyline so it reads on
  // the stripes as well as in greyscale.
  const pts = [[.18, 0], [.36, .3], [.27, .48], [.5, .7], [.44, 1]].map(([x, y]) => [x * size, top + y * h])
  g.lineJoin = 'round'; g.lineCap = 'round'
  for (const [colour, width] of [[tapeYellow, size / 14], [tapeInk, size / 26]] as const) {
    g.strokeStyle = colour; g.lineWidth = width
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1])
    for (const [x, y] of pts.slice(1)) g.lineTo(x, y)
    g.stroke()
  }
}
