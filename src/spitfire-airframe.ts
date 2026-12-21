// The Spitfire Mk IX "Lundi" as built for the game: a procedural loft of
// the spec numbers (spitfire-spec.ts) in the level frame, scaled about the
// main wheel contact by the lead ruling's airframe_scale. The graph is
//   root (sim pose) > Airframe (the one inner group the rig turns) > parts.
// Detail is chosen once from the graphics preset; there are no distance LODs.
import { fastNormals } from './fast-normals'
import * as T from 'three'
import { activeGraphics, type Tier } from './graphics'
import { spitfireSpec as S, airframeScale, deg, gearTransform, levelLift as L, type Side } from './spitfire-spec'
import {
  aroundChord, clamp, elevatorHinge, filletSize, finEdges, finPoint, finSpan, fuselageEnds, fuselageHalfWidth,
  fuselagePoint, geometryOf, grid, packAtlas, hoodBase, hoodPoint, hoodProfiles, hullPoint, lerp, mirrored, rootJoint, rudderHinge,
  section, smooth, tailplaneEdges, tailplanePoint, tinted, tubDepth, wingPoint, wingSkinY, wingStation, wingSurface,
  type P3, type Patch,
} from './spitfire-loft'
import { hoodGlass } from './spitfire-material'

const hex = (s: string) => parseInt(s.slice(1), 16)
export const palette = Object.fromEntries(Object.entries(S.palette).map(([k, v]) => [k, hex(v)])) as Record<keyof typeof S.palette, number>
const TAU = 2 * Math.PI

interface Detail {
  rings: number, around: number, wing: [number, number, number], wingAround: number, fillet: [number, number],
  tail: [number, number], fin: [number, number], hood: [number, number], spinner: [number, number],
  blade: [number, number], wheel: [number, number], pod: [number, number], duct: [number, number], small: number,
  /** Ailerons, elevator, rudder and flaps as their own hinged meshes. */
  hinged: {controls: boolean, flaps: boolean}, frames: boolean, atlas: number
}
export const detail: Record<Tier, Detail> = {
  high: {rings: 112, around: 72, wing: [16, 16, 16], wingAround: 64, fillet: [12, 40], tail: [16, 40], fin: [24, 36],
    hood: [22, 32], spinner: [16, 40], blade: [12, 16], wheel: [36, 14], pod: [32, 28], duct: [24, 12], small: 10,
    hinged: {controls: true, flaps: true}, frames: true, atlas: 2048},
  medium: {rings: 76, around: 52, wing: [10, 11, 11], wingAround: 44, fillet: [8, 28], tail: [10, 28], fin: [16, 26],
    hood: [14, 24], spinner: [10, 28], blade: [8, 10], wheel: [26, 10], pod: [22, 18], duct: [16, 8], small: 8,
    hinged: {controls: true, flaps: true}, frames: true, atlas: 1024},
  low: {rings: 44, around: 32, wing: [6, 6, 6], wingAround: 26, fillet: [5, 14], tail: [6, 18], fin: [10, 16],
    hood: [8, 16], spinner: [6, 18], blade: [5, 6], wheel: [18, 6], pod: [12, 12], duct: [10, 5], small: 6,
    hinged: {controls: false, flaps: false}, frames: false, atlas: 0},
}

// ---------- fuselage ----------
/** Rings along the fuselage: more where its outline bends, four more at each cockpit edge. */
export function ringStations(count: number) {
  const [z0, z1] = fuselageEnds
  const samples = 600, weight: number[] = []
  const shape = (z: number) => { const s = section(z); return [s.top, s.bottom, s.hw] }
  for (let i = 0; i <= samples; i++) {
    const z = lerp(z0, z1, i / samples), h = (z1 - z0) / samples
    const a = shape(z - h), b = shape(z), c = shape(z + h)
    let bend = 0
    for (let k = 0; k < 3; k++) bend += Math.abs(a[k] - 2 * b[k] + c[k]) / (h * h)
    weight.push(1 + 1.6 * Math.sqrt(bend))
  }
  const total = weight.reduce((s, w) => s + w, 0)
  const edges = [S.fuselage_notes.front_opening_z, S.fuselage_notes.rear_opening_z]
  const extra = edges.flatMap(([a, b]) => [a, a + .013, a + .027, a + .04, b - .04, b - .027, b - .013, b])
  const base = Math.max(8, count - extra.length)
  const list: number[] = []
  let acc = 0, next = 0
  for (let i = 0; i <= samples && list.length < base; i++) {
    if (acc >= next) { list.push(lerp(z0, z1, i / samples)); next = total * list.length / (base - 1) }
    acc += weight[i]
  }
  list[list.length - 1] = z1
  const all = [...list, ...extra].sort((a, b) => a - b)
  return all.filter((z, i) => i === 0 || z - all[i - 1] > .004)
}
function fuselage(d: Detail) {
  const zs = ringStations(d.rings)
  const end = zs[zs.length - 1], tip = section(end)
  const rows = zs.length
  return grid('fuselage', 0, d.around, rows, (u, v) => {
    const j = Math.round(v * rows)
    return j === rows ? [0, (tip.top + tip.bottom) / 2 + L, end + .012] : hullPoint(zs[j], TAU * u)
  }, {wrap: true, inside: (_u, v) => {
    const z = zs[Math.min(rows - 1, Math.round(v * rows))]
    return [0, section(z).y0 + L, z]
  }})
}

// ---------- wing ----------
const A = S.wing.aileron, Fl = S.wing.flap
const gap = .006
const chordMid = (side: number, eta: number, x: number): P3 => {
  const a = wingSurface(side, eta, x, true), b = wingSurface(side, eta, x, false)
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
}
/** s around the section to chord fraction: the parameter where aroundChord(s) = x on the upper side. */
const sAt = (x: number) => Math.acos(2 * x - 1) / TAU
function wing(d: Detail): {skin: Patch[], ailerons: Patch[], flaps: Patch[]} {
  const [na, nb, nc] = d.wing, m = d.wingAround
  const inside = (eta: (v: number) => number, s: (u: number) => number) =>
    (u: number, v: number) => chordMid(1, eta(v), aroundChord(s(u)))
  const id = (u: number) => u
  const etaA = (v: number) => lerp(0, A.eta[0], v)
  const etaB = (v: number) => lerp(A.eta[0], A.eta[1], v)
  const etaC = (v: number) => A.eta[1] + (1 - A.eta[1]) * Math.sin(v * Math.PI / 2)
  const sh = sAt(A.hinge_chord_fraction)
  const sB = (u: number) => lerp(sh, 1 - sh, u)
  const skin = [
    grid('wing', 1, m, na, (u, v) => wingPoint(1, etaA(v), u), {inside: inside(etaA, id)}),
    grid('wing', 1, Math.round(m * .75), nb, (u, v) => wingPoint(1, etaB(v), sB(u)), {inside: inside(etaB, sB)}),
    grid('wing', 1, m, nc, (u, v) => wingPoint(1, etaC(v), u), {inside: inside(etaC, id)}),
    // The aileron bay: the hinge face and the two end walls, dark inside.
    grid('bay', 1, 1, nb, (u, v) => wingSurface(1, etaB(v), A.hinge_chord_fraction, u < .5),
      {inside: (_u, v) => { const p = chordMid(1, etaB(v), A.hinge_chord_fraction); return [p[0], p[1], p[2] - .1] }}),
    ...[A.eta[0], A.eta[1]].map((eta, k) => grid('bay', 1, 6, 1,
      (u, v) => wingSurface(1, eta, lerp(A.hinge_chord_fraction, 1, u), v < .5),
      {inside: () => { const p = chordMid(1, eta, .85); return [p[0] + (k ? .1 : -.1), p[1], p[2]] }})),
  ]
  // The aileron: the aft 27 % of the chord, closed by a round nose at the hinge.
  const hingeAt = (eta: number) => chordMid(1, eta, A.hinge_chord_fraction)
  const etaAil = (v: number) => lerp(A.eta[0] + gap / S.wing.half_span, A.eta[1] - gap / S.wing.half_span, v)
  const aileronPoint = (u: number, eta: number): P3 => {
    const h = A.hinge_chord_fraction + .004
    if (u < .4) return wingSurface(1, eta, lerp(1, h, u / .4), true)
    if (u > .6) return wingSurface(1, eta, lerp(h, 1, (u - .6) / .4), false)
    const up = wingSurface(1, eta, h, true), down = wingSurface(1, eta, h, false)
    const c: P3 = [(up[0] + down[0]) / 2, (up[1] + down[1]) / 2, (up[2] + down[2]) / 2]
    const r = [up[0] - c[0], up[1] - c[1], up[2] - c[2]], radius = Math.hypot(r[0], r[1], r[2])
    const psi = (u - .4) / .2 * Math.PI
    return [c[0] + r[0] * Math.cos(psi), c[1] + r[1] * Math.cos(psi), c[2] + r[2] * Math.cos(psi) - .9 * radius * Math.sin(psi)]
  }
  const ailerons = [
    grid('aileron', 1, Math.round(m * .45), nb, (u, v) => aileronPoint(u, etaAil(v)),
      {inside: (_u, v) => chordMid(1, etaAil(v), .86)}),
    ...[0, 1].map(k => grid('aileron', 1, Math.round(m * .45), 1, (u, v) => {
      const eta = etaAil(k), p = aileronPoint(u, eta), q = aileronPoint(1 - u, eta)
      return v ? q : p
    }, {inside: () => { const p = chordMid(1, etaAil(k), .86); return [p[0] + (k ? -.1 : .1), p[1], p[2]] }})),
  ]
  // The split flap: a plate under the lower skin aft of 64 % chord.
  const etaFlap = (v: number) => lerp(Fl.eta[0], Fl.eta[1], v)
  const plate = (u: number, eta: number): P3 => {
    const along = (x: number, drop: number): P3 => { const p = wingSurface(1, eta, x, false); return [p[0], p[1] - drop, p[2]] }
    const h = Fl.hinge_chord_fraction
    if (u < .45) return along(lerp(h, 1, u / .45), .012)
    if (u < .5) return along(1, lerp(.012, .002, (u - .45) / .05))
    if (u < .95) return along(lerp(1, h, (u - .5) / .45), .002)
    return along(h, lerp(.002, .012, (u - .95) / .05))
  }
  const flaps = [
    grid('flap', 1, 22, Math.max(3, Math.round(na * .75)), (u, v) => plate(u, etaFlap(v)),
      {inside: (_u, v) => { const p = wingSurface(1, etaFlap(v), .82, false); return [p[0], p[1] - .007, p[2]] }}),
    ...[0, 1].map(k => grid('flap', 1, 11, 1, (u, v) => plate(v ? 1 - u * .5 : u * .45, etaFlap(k)),
      {inside: () => { const p = wingSurface(1, etaFlap(k), .82, false); return [p[0] + (k ? -.1 : .1), p[1] - .007, p[2]] }})),
  ]
  return {skin, ailerons, flaps}
}
/** Hinge lines in the level frame: a point and a unit axis (starboard; mirror x for port). */
export function hinges() {
  const mid = (eta: number, x: number) => chordMid(1, eta, x)
  const line = (a: P3, b: P3) => {
    const axis = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
    return {pivot: new T.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), axis}
  }
  const flapAt = (eta: number) => { const p = wingSurface(1, eta, Fl.hinge_chord_fraction, false); return [p[0], p[1] - .007, p[2]] as P3 }
  const [r0, r1] = S.rudder_hinge
  return {
    aileron: line(mid(A.eta[0], A.hinge_chord_fraction), mid(A.eta[1], A.hinge_chord_fraction)),
    flap: line(flapAt(Fl.eta[0]), flapAt(Fl.eta[1])),
    elevator: {pivot: new T.Vector3(0, S.tailplane.y + L, elevatorHinge), axis: new T.Vector3(1, 0, 0)},
    rudder: line([0, r1[1] + L, r1[0]], [0, r0[1] + L, r0[0]]),
  }
}

// The wing-root fillet: a Hermite strip from the wing skin to the fuselage side.
function fillet(d: Detail) {
  const [cols, rows] = d.fillet
  const root = wingStation(0)
  const z0 = root.le + .05, z1 = S.wing_fillet.ends_at_z
  return grid('fillet', 1, cols, rows, (u, v) => {
    const z = lerp(z0, z1, v)
    const zw = Math.min(z, root.te - .004)
    const joint = rootJoint(z)
    const {offset, radius} = filletSize(z)
    const xa = joint.x + offset
    const ya = wingSkinY(xa, zw, true)
    const slope = (wingSkinY(xa + .01, zw, true) - wingSkinY(xa - .01, zw, true)) / .02
    const yb = joint.y + radius
    const xb = fuselageHalfWidth(z, yb - L)
    const rise = (fuselageHalfWidth(z, yb - L + .01) - fuselageHalfWidth(z, yb - L - .01)) / .02
    const ta = new T.Vector3(-1, -slope, 0).normalize(), tb = new T.Vector3(rise, 1, 0).normalize()
    const k0 = 1.6 * Math.hypot(xa - joint.x, ya - joint.y), k1 = 1.6 * Math.hypot(xb - joint.x, yb - joint.y)
    const t = u, t2 = t * t, t3 = t2 * t
    const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2
    return [h00 * xa + h10 * k0 * ta.x + h01 * xb + h11 * k1 * tb.x,
      h00 * ya + h10 * k0 * ta.y + h01 * yb + h11 * k1 * tb.y, z]
  }, {inside: (_u, v) => { const z = lerp(z0, z1, v); return [0, rootJoint(z).y - .1, z] }})
}

// ---------- tail ----------
function tail(d: Detail) {
  const [span, around] = d.tail
  const half = S.tailplane.half_span
  let fixedTip = 0
  while (fixedTip < half && tailplaneEdges(fixedTip + .01)[0] < elevatorHinge - .03) fixedTip += .01
  const lens = (u: number) => { const upper = u < .5, t = upper ? 1 - 2 * u : 2 * u - 1; return {upper, t: 1 - Math.cos(t * Math.PI / 2)} }
  const fixedZ = (x: number, t: number) => { const [le, te] = tailplaneEdges(x); return lerp(le, Math.min(te, elevatorHinge - gap), t) }
  const elevZ = (x: number, t: number) => { const [le, te] = tailplaneEdges(x); return lerp(Math.max(le, elevatorHinge + gap), te, t) }
  const tailInside = (zOf: (x: number, t: number) => number) => (_u: number, v: number, x = v): P3 => [x, S.tailplane.y + L, zOf(x, .5)]
  const xf = (v: number) => fixedTip * v, xe = (v: number) => half * v
  const fixed = [
    grid('tailplane', 1, around, span, (u, v) => { const {upper, t} = lens(u); return tailplanePoint(xf(v), fixedZ(xf(v), 1 - t), upper) },
      {inside: (u, v) => tailInside(fixedZ)(u, v, xf(v))}),
    grid('bay', 1, 1, span, (u, v) => tailplanePoint(xf(v), fixedZ(xf(v), 1), u < .5),
      {inside: (_u, v) => [xf(v), S.tailplane.y + L, elevatorHinge - .1]}),
  ]
  const elevator = [
    grid('elevator', 1, around, span + 4, (u, v) => { const {upper, t} = lens(u); return tailplanePoint(xe(v), elevZ(xe(v), t), upper) },
      {inside: (u, v) => tailInside(elevZ)(u, v, xe(v))}),
    grid('elevator', 1, 1, span + 4, (u, v) => tailplanePoint(xe(v), elevZ(xe(v), 0), u < .5),
      {inside: (_u, v) => [xe(v), S.tailplane.y + L, elevatorHinge + .1]}),
  ]
  const [cols, rows] = d.fin
  const yFin0 = .25, top = finSpan[1]
  const finY = (v: number) => lerp(yFin0, top, v), rudY = (v: number) => lerp(finSpan[0], top, v)
  const finZ = (y: number, t: number) => { const [f, b] = finEdges(y); return lerp(f, Math.min(b, rudderHinge(y) - gap), t) }
  const rudZ = (y: number, t: number) => { const [f, b] = finEdges(y); return lerp(Math.max(f, rudderHinge(y) + gap), b, t) }
  const sides = (u: number) => { const side = u < .5 ? 1 : -1, t = u < .5 ? 1 - 2 * u : 2 * u - 1; return {side, t: 1 - Math.cos(t * Math.PI / 2)} }
  const finFixed = [
    grid('fin', 0, cols, rows, (u, v) => { const {side, t} = sides(u); return finPoint(finY(v), finZ(finY(v), 1 - t), side) },
      {inside: (_u, v) => [0, finY(v) + L, finZ(finY(v), .5)]}),
    grid('bay', 0, 1, rows, (u, v) => finPoint(finY(v), finZ(finY(v), 1), u < .5 ? 1 : -1),
      {inside: (_u, v) => [0, finY(v) + L, rudderHinge(finY(v)) - .1]}),
  ]
  const rudder = [
    grid('rudder', 0, cols, rows + 4, (u, v) => { const {side, t} = sides(u); return finPoint(rudY(v), rudZ(rudY(v), t), side) },
      {inside: (_u, v) => [0, rudY(v) + L, rudZ(rudY(v), .5)]}),
    grid('rudder', 0, 1, rows + 4, (u, v) => finPoint(rudY(v), rudZ(rudY(v), 0), u < .5 ? 1 : -1),
      {inside: (_u, v) => [0, rudY(v) + L, rudderHinge(rudY(v)) + .1]}),
  ]
  return {fixed, elevator, finFixed, rudder}
}

// ---------- hoods ----------
const C = S.canopy
type Shell = {from: number, to: number, peak: (z: number) => number, base?: (z: number) => number, width?: (z: number) => number}
export const shells: Record<'windscreen' | 'front' | 'middle' | 'rear', Shell> = {
  windscreen: {from: C.windscreen_fixed[0][0], to: C.windscreen_fixed.at(-1)![0], peak: hoodProfiles.windscreen},
  front: {from: C.front_hood_sliding[0][0], to: C.front_hood_sliding.at(-1)![0], peak: hoodProfiles.front},
  middle: {from: C.mid_section_fixed.profile[0][0], to: C.mid_section_fixed.profile.at(-1)![0], peak: hoodProfiles.middle,
    width: () => C.mid_section_fixed.half_width_at_sill},
  rear: {from: C.rear_hood_sliding[0][0], to: C.rear_hood_sliding.at(-1)![0], peak: hoodProfiles.rear, base: hoodBase,
    width: (z: number) => lerp(C.hood_half_width_at_sill, Math.min(C.hood_half_width_at_sill, fuselageHalfWidth(z, hoodBase(z))), smooth(z, 2.6, 3.05))},
}
export function shellPoint(shell: Shell, z: number, phi: number, out = 0): P3 {
  const base = shell.base?.(z) ?? C.sill_y, width = shell.width?.(z) ?? C.hood_half_width_at_sill
  const p = hoodPoint(z, phi, shell.peak(z) + out, base, width + out)
  return p
}
function glass(shell: Shell, d: Detail) {
  const [len, around] = d.hood
  return grid('fuselage', 0, around, len, (u, v) => shellPoint(shell, lerp(shell.from, shell.to, v), Math.PI * u),
    {inside: (_u, v) => [0, C.sill_y + L, lerp(shell.from, shell.to, v)]})
}
/** Frames .025 wide: arches across the shell and rails along its sills. */
function frames(shell: Shell, arches: number[], d: Detail): Patch[] {
  const w = C.frame_width, around = d.hood[1]
  const out: Patch[] = arches.map(z0 => grid('fuselage', 0, around, 2, (u, v) => {
    const z = clamp(z0 + (v - .5) * w, shell.from, shell.to)
    return shellPoint(shell, z, Math.PI * u, .003 + .003 * Math.sin(v * Math.PI))
  }, {inside: [0, C.sill_y + L, z0]}))
  for (const phi of [0, Math.PI]) out.push(grid('fuselage', 0, d.hood[0], 2, (u, v) => {
    const z = lerp(shell.from, shell.to, u)
    const base = shell.base?.(z) ?? C.sill_y, peak = shell.peak(z)
    // Up the side from the sill by the frame width, along the shell.
    const t = clamp(w * v / Math.max(.01, peak - base)) * .5
    const p = shellPoint(shell, z, phi === 0 ? Math.asin(t ** (2.6 / 2)) : Math.PI - Math.asin(t ** (2.6 / 2)), .003 + .003 * Math.sin(v * Math.PI))
    return p
  }, {inside: [0, C.sill_y + L, (shell.from + shell.to) / 2]}))
  return out.map(p => tinted(p, palette.dark_green))
}

// ---------- nose, propeller ----------
const prop = S.prop
function spinner(d: Detail) {
  const [rows, around] = d.spinner
  const z0 = prop.hub_z, len = prop.spinner_length, r0 = prop.spinner_base_radius
  return grid('spinner', 0, around, rows, (u, v) => {
    const r = r0 * Math.sqrt(Math.max(0, 1 - v ** 2.2))
    return [r * Math.cos(TAU * u), L + r * Math.sin(TAU * u), z0 - len * v]
  }, {wrap: true, inside: [0, L, z0 - len / 3]})
}
/** Blade plane, a little ahead of the hub so the roots come out of the spinner. */
export const bladeZ = -.14
function blades(d: Detail) {
  const [around, span] = d.blade
  const R = prop.diameter / 2, out: Patch[] = []
  const chord = (f: number) => f < .2 ? .17 : f < .55 ? lerp(.17, .3, smooth(f, .2, .55)) : f < .7 ? .3 : lerp(.3, .21, smooth(f, .7, 1))
  for (let i = 0; i < prop.blades; i++) {
    const a = Math.PI / 4 + i * TAU / prop.blades
    const er = [Math.cos(a), Math.sin(a), 0], et = [-Math.sin(a), Math.cos(a), 0]
    const blade = (r0: number, r1: number) => grid('spinner', 0, around, span, (u, v) => {
      const rho = lerp(r0, r1, v), f = rho / R
      const beta = deg(lerp(30, 12, smooth(f, .15, 1)))
      const round = f > .94 ? Math.sqrt(clamp(1 - ((f - .94) / .06) ** 2)) : 1
      const c = chord(f) * Math.max(.06, round), th = c * lerp(.16, .05, f) * Math.max(.2, round)
      const phi = TAU * u, xi = c / 2 * Math.cos(phi), eta = th / 2 * Math.sin(phi)
      const d1 = [Math.cos(beta) * et[0], Math.cos(beta) * et[1], -Math.sin(beta)]
      const n1 = [-Math.sin(beta) * et[0], -Math.sin(beta) * et[1], -Math.cos(beta)]
      return [rho * er[0] + xi * d1[0] + eta * n1[0], rho * er[1] + xi * d1[1] + eta * n1[1], bladeZ + xi * d1[2] + eta * n1[2]]
    }, {wrap: true, inside: (_u, v) => { const rho = lerp(r0, r1, v); return [rho * er[0], rho * er[1], bladeZ] }})
    const tip = R - S.markings.prop_tips.length_m
    out.push(tinted(blade(.18, tip), palette.prop_blades), tinted(blade(tip, R * .9995), palette.id_yellow))
  }
  return out
}
function disc() {
  const R = prop.diameter / 2, around = 64, rings = [.32, .9, 1.42, 1.55, 1.64]
  const alpha = [.06, .2, .26, .4, .1]
  const pos: number[] = [], color: number[] = [], index: number[] = []
  const tint = new T.Color(), yellow = new T.Color(palette.id_yellow), grey = new T.Color(0x9aa4ad)
  rings.forEach((r, j) => {
    tint.copy(grey).lerp(yellow, j >= 3 ? .8 : 0)
    for (let i = 0; i <= around; i++) {
      const a = TAU * i / around
      pos.push(r * Math.cos(a), r * Math.sin(a), bladeZ)
      color.push(tint.r, tint.g, tint.b, alpha[j])
      if (j && i < around) { const p = (j - 1) * (around + 1) + i, q = p + around + 1; index.push(p, p + 1, q, q, p + 1, q + 1) }
    }
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(color, 4))
  g.setIndex(index)
  fastNormals(g)
  void R
  return g
}

// ---------- undercarriage ----------
const G = S.gear
/** A tyre and hub turned about the x axis, centred on the origin. */
function wheelPatches(radius: number, width: number, rim: number, around: number, rows: number, hub: number): Patch[] {
  const mid = (radius + rim) / 2, depth = (radius - rim) / 2
  const tyre = grid('fuselage', 0, around, rows, (u, v) => {
    const t = TAU * v, a = width / 2 * Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** .6
    const r = mid + depth * Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** .6
    return [a, r * Math.cos(TAU * u), r * Math.sin(TAU * u)]
  }, {inside: (u) => [0, mid * Math.cos(TAU * u), mid * Math.sin(TAU * u)]})
  const faces = [1, -1].map(s => grid('fuselage', 0, around, 4, (u, v) => {
    const r = rim * 1.02 * v, th = TAU * u
    const dish = .32 * width * (1 - v * v) + .012 * Math.max(0, Math.cos(4 * th)) ** 6 * (1 - v) * (v > .2 ? 1 : 0)
    return [s * (width * .36 + dish * .35), r * Math.cos(th), r * Math.sin(th)]
  }, {inside: [0, 0, 0]}))
  return [tinted(tyre, palette.tyres), ...faces.map(f => tinted(f, hub))]
}
function tube(from: P3, to: P3, r0: number, r1: number, around: number): Patch {
  const a = new T.Vector3(...from), b = new T.Vector3(...to), axis = b.clone().sub(a)
  const helper = Math.abs(axis.clone().normalize().y) > .9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0)
  const e1 = new T.Vector3().crossVectors(axis, helper).normalize(), e2 = new T.Vector3().crossVectors(axis, e1).normalize()
  return grid('fuselage', 0, around, 3, (u, v) => {
    const r = v === 0 || v === 1 ? 0 : lerp(r0, r1, (v - 1 / 3) * 3)
    const t = clamp((v - 1 / 3) * 3), c = a.clone().lerp(b, t)
    const p = c.addScaledVector(e1, r * Math.cos(TAU * u)).addScaledVector(e2, r * Math.sin(TAU * u))
    return p.toArray() as P3
  }, {wrap: true, inside: (_u, v) => a.clone().lerp(b, clamp(v)).toArray() as P3})
}
/** The starboard leg in pivot-relative level coordinates (the port leg mirrors it). */
function leg(d: Detail) {
  const pivot = G.pivot, axle = G.axle
  const rel = (p: readonly number[]): P3 => [p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]]
  const along = (t: number): P3 => rel([lerp(pivot[0], axle[0], t), lerp(pivot[1], axle[1], t), lerp(pivot[2], axle[2], t)])
  const r = d.small
  const parts = [
    tinted(tube(along(-.04), along(.55), .056, .052, r), palette.exhaust_metal),
    tinted(tube(along(.5), along(.93), .042, .04, r), 0xc8d0d4),
    tinted(tube(along(.93), [axle[0] - pivot[0] - .03, axle[1] - pivot[1], axle[2] - pivot[2]], .035, .03, r), 0xc8d0d4),
  ]
  // The fairing plate rides the leg outboard of the oleo, flush with the wing when up.
  const dir = new T.Vector3(axle[0] - pivot[0], axle[1] - pivot[1], axle[2] - pivot[2]).normalize()
  const side = new T.Vector3().crossVectors(dir, new T.Vector3(0, 0, 1)).normalize()
  const plate = grid('fuselage', 0, 12, 2, (u, v) => {
    const t = lerp(.02, .7, v), base = new T.Vector3(...along(t))
    const w = lerp(-.13, .13, u), bulge = .03 * Math.cos(u * Math.PI - Math.PI / 2)
    return base.addScaledVector(new T.Vector3(0, 0, 1), -w).addScaledVector(side, -.07 - bulge).toArray() as P3
  }, {inside: along(.35), flip: false})
  const back = grid('fuselage', 0, 12, 2, (u, v) => {
    const t = lerp(.02, .7, v), base = new T.Vector3(...along(t))
    const w = lerp(-.13, .13, u)
    return base.addScaledVector(new T.Vector3(0, 0, 1), -w).addScaledVector(side, -.062).toArray() as P3
  }, {inside: (u, v) => { const t = lerp(.02, .7, v), base = new T.Vector3(...along(t)); return base.addScaledVector(side, -.1).addScaledVector(new T.Vector3(0, 0, 1), -lerp(-.13, .13, u)).toArray() as P3 }})
  return [...parts, tinted(plate, palette.medium_sea_grey), tinted(back, palette.medium_sea_grey)]
}

// ---------- pod, ducts, intake ----------
const pod = S.mail_pod
function mailPod(d: Detail) {
  const [around, rows] = d.pod
  const [z0, z1] = pod.z
  const top = (z: number) => wingSkinY(0, clamp(z, wingStation(0).le + .02, wingStation(0).te - .02), false) - L + .04
  return grid('pod', 0, around, rows, (u, v) => {
    const t = v, z = lerp(z0, z1, t)
    const w = pod.half_width * Math.sin(Math.PI * Math.min(1, t ** .8 * 1.08)) ** .55
    const yTop = top(z)
    const depth = (yTop - pod.bottom_y) * Math.sin(Math.PI * Math.min(1, t ** .78 * 1.05)) ** .5
    const a = Math.PI * u, x = w * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** (2 / 2.4)
    const y = yTop - depth * Math.abs(Math.sin(a)) ** (2 / 2.4)
    return [x, y + L, z]
  }, {inside: (_u, v) => [0, top(lerp(z0, z1, v)) - .05 + L, lerp(z0, z1, v)]})
}
const rad = S.radiators
function duct(d: Detail, x0: number, x1: number, z0: number, z1: number, mouth: number, exit: number, part: 'duct' | 'intake',
  skin: (x: number, z: number) => number) {
  const [around, rows] = d.duct
  const rake = Math.tan(deg(rad.lip_rake_deg))
  const depth = (z: number) => lerp(mouth, exit, smooth(z, z0, z1))
  const cx = (x0 + x1) / 2, hw = (x1 - x0) / 2
  // The section: a soft U under the skin, its top edges 2 cm inside the skin.
  const sectionPoint = (z: number, u: number): P3 => {
    const a = Math.PI * u, x = cx + hw * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** .4
    const s = skin(x, z), y = s + .02 - (depth(z) + .02) * Math.abs(Math.sin(a)) ** .45
    return [x, y, z]
  }
  const zAt = (u: number, v: number) => {
    const lip = rake * depth(z0) * Math.abs(Math.sin(Math.PI * u)) ** .45
    return lerp(z0 - lip, z1, v)
  }
  const outer = grid(part, Math.sign(cx), around, rows, (u, v) => sectionPoint(zAt(u, v), u),
    {inside: (_u, v) => { const z = zAt(.5, v); return [cx, skin(cx, z) - .3 * depth(z), z] }})
  const inner = grid(part, Math.sign(cx), around, 2, (u, v) => {
    const z = lerp(zAt(u, 0), z0 + .1, v), p = sectionPoint(z, u)
    return [lerp(p[0], cx, .06), lerp(p[1], skin(cx, z) - depth(z) / 2, .06), z]
  }, {inside: (u) => { const p = sectionPoint(z0, u); return [p[0] + (p[0] - cx) * 2, p[1] + (p[1] - (skin(cx, z0) - depth(z0) / 2)) * 2, z0] }})
  const face = grid(part, Math.sign(cx), around, 2, (u, v) => {
    const z = z0 + .1, p = sectionPoint(z, u), c: P3 = [cx, skin(cx, z) - depth(z) / 2, z]
    return [lerp(p[0], c[0], v), lerp(p[1], c[1], v), z]
  }, {inside: [cx, skin(cx, z0) - depth(z0) / 2, z0 + .3]})
  return {outer, inner: [tinted(inner, 0x1b1f24), tinted(face, 0x2a2f33)]}
}
function ducts(d: Detail) {
  const wingSkin = (x: number, z: number) => wingSkinY(x, z, false)
  const [x0, x1] = rad.abs_x, [z0, z1] = rad.z
  const r = duct(d, x0, x1, z0, z1, rad.depth_below_wing_m.mouth, rad.depth_below_wing_m.exit, 'duct', wingSkin)
  const ci = S.carburettor_intake
  const i = duct(d, -ci.width / 2, ci.width / 2, ci.z[0], ci.z[1], bellyY(0, ci.z[0]) - L - ci.bottom_y, .01, 'intake', bellyY)
  return {radiator: r, intake: i}
}
/** The underside of the fuselage at x and z, level frame. */
function bellyY(x: number, z: number) {
  const s = section(z), t = clamp(Math.abs(x) / s.hw, 0, .999)
  return s.y0 - s.down * (1 - t ** s.n) ** (1 / s.n) + L
}

// ---------- small fittings ----------
function stacks(d: Detail): Patch[] {
  const e = S.exhaust, out: Patch[] = []
  for (let i = 0; i < e.stacks_per_side; i++) {
    const z = lerp(e.z_first, e.z_last, i / (e.stacks_per_side - 1))
    const x = fuselageHalfWidth(z, e.y)
    const base: P3 = [x - .03, e.y + L, z], end: P3 = [x + .055, e.y + L - .01, z + .07]
    const p = grid('fuselage', 0, d.small, 4, (u, v) => {
      const t = v, c = [lerp(base[0], end[0], t), lerp(base[1], end[1], t), lerp(base[2], end[2], t)]
      const w = lerp(.03, .045, t), h = lerp(.022, .016, t), a = TAU * u
      const r = v === 1 ? .2 : 1
      return [c[0], c[1] + h * Math.sin(a) * r, c[2] + w * Math.cos(a) * r]
    }, {wrap: true, inside: (_u, v) => [lerp(base[0], end[0], v) - .5, base[1], lerp(base[2], end[2], v)]})
    out.push(tinted(p, palette.exhaust_metal))
  }
  return [...out, ...out.map(mirrored)]
}
function mast(): Patch {
  const m = S.aerial_mast, rake = Math.tan(deg(m.rake_aft_deg))
  return tinted(grid('fuselage', 0, 8, 3, (u, v) => {
    const h = m.height * v, c = lerp(.13, .04, v), t = lerp(.018, .008, v), a = TAU * u
    return [t * Math.sin(a), m.base[1] - .05 + h + L, m.base[2] + h * rake + c / 2 * Math.cos(a)]
  }, {wrap: true, inside: (_u, v) => [0, m.base[1] + m.height * v + L, m.base[2] + m.height * v * rake]}), palette.dark_green)
}
function wells(d: Detail): Patch[] {
  const w = S.gear_retraction.wheel_well
  const cup = grid('bay', 1, d.small * 3, 3, (u, v) => {
    const a = TAU * u, r = v < 1 ? w.radius : w.radius * .2
    const x = w.centre_abs_x + r * Math.cos(a), z = w.centre_z + r * Math.sin(a)
    const low = wingSkinY(x, z, false) + .004, high = wingSkinY(x, z, true) - .012
    return [x, v === 0 ? low - .002 : v < 1 ? lerp(low, high, v * 1.5) : high, z]
  }, {wrap: true, inside: [w.centre_abs_x + 1, wingSkinY(w.centre_abs_x, w.centre_z, false) - .2, w.centre_z], flip: false})
  return [tinted(cup, 0x1e252b)]
}
function tailwheel(d: Detail): {strut: Patch[], wheel: Patch[]} {
  const [cz, cy] = S.key_dims.tailwheel_contact, r = S.key_dims.tailwheel_diameter_m / 2
  const axle: P3 = [0, cy + r + L, cz]
  const top: P3 = [0, -.16 + L, cz - .18]
  return {
    strut: [tinted(tube(top, [0, axle[1] + .04, cz - .03], .03, .025, d.small), palette.medium_sea_grey),
      ...[1, -1].map(s => tinted(tube([s * .045, axle[1] + .06, cz - .05], [s * .045, axle[1], cz], .012, .012, 6), 0x8a949b))],
    wheel: wheelPatches(r, .065, .055, Math.round(d.wheel[0] * .7), Math.max(5, d.wheel[1] - 4), 0x8a949b),
  }
}

/** The painted patches by role, for the geometry tests. */
export function airframePatches(tier: Tier) {
  const d = detail[tier], w = wing(d)
  return {fuselage: fuselage(d), wing: w, fillet: fillet(d), tail: tail(d), spinner: spinner(d), pod: mailPod(d),
    ducts: ducts(d), leg: leg(d), wheel: wheelPatches(G.wheel_diameter / 2, G.wheel_width, G.rim_diameter / 2, d.wheel[0], d.wheel[1], 0)}
}

// ---------- the scene graph ----------
export interface SpitfireParts {
  tier: Tier
  airframe: T.Group
  paint: T.MeshStandardMaterial
  painted: Patch[]
  ailerons: T.Group[]
  flaps: T.Group[]
  elevator?: T.Group
  rudder?: T.Group
  hingeAxes: Map<T.Object3D, T.Vector3>
  gear: {group: T.Group, side: Side}[]
  wheels: {group: T.Group, radius: number}[]
  propeller: T.Group
  blades: T.Mesh
  disc: T.Mesh
  hoods: {front: T.Group, rear: T.Group}
  hooks: Record<keyof typeof S.hooks, T.Object3D>
  dispose(): void
}

export function spitfireAirframe(root: T.Group, tier: Tier = activeGraphics().model): SpitfireParts {
  const d = detail[tier]
  const airframe = new T.Group()
  airframe.name = 'Airframe'
  airframe.scale.setScalar(airframeScale)
  root.add(airframe)
  const paint = new T.MeshStandardMaterial({name: 'Coach enamel', color: 0xa3abb0, roughness: .5, metalness: .05})
  const fittingsMaterial = () => new T.MeshStandardMaterial({name: 'Polished alloy', vertexColors: true, roughness: .42, metalness: .45})
  const fittings = fittingsMaterial()
  fittings.userData.castShadow = false
  const running = fittingsMaterial()
  const rubber = new T.MeshStandardMaterial({name: 'Tyre rubber', vertexColors: true, roughness: .78, metalness: .08})
  const mesh = (name: string, geometry: T.BufferGeometry, material: T.Material, parent: T.Object3D = airframe) => {
    const m = new T.Mesh(geometry, material)
    m.name = name
    parent.add(m)
    return m
  }
  const group = (name: string, at: T.Vector3 | readonly number[], parent: T.Object3D = airframe) => {
    const g = new T.Group()
    g.name = name
    if (at instanceof T.Vector3) g.position.copy(at)
    else g.position.set(at[0], at[1], at[2])
    parent.add(g)
    return g
  }

  const w = wing(d), t = tail(d)
  const both = (list: Patch[]) => [...list, ...list.map(mirrored)]
  const {radiator, intake} = ducts(d)
  const staticSkin: Patch[] = [fuselage(d), ...both(w.skin), ...both([fillet(d)]), ...both(t.fixed), ...t.finFixed,
    spinner(d), mailPod(d), radiator.outer, mirrored(radiator.outer), intake.outer]
  const h = hinges()
  const hingeAxes = new Map<T.Object3D, T.Vector3>()
  const painted: Patch[] = [...staticSkin]
  const hinged: {name: string, patches: Patch[], pivot: T.Vector3, axis: T.Vector3}[] = []
  const mirrorV = (v: T.Vector3) => new T.Vector3(-v.x, v.y, v.z)
  if (d.hinged.controls) {
    hinged.push({name: 'Aileron starboard', patches: w.ailerons, pivot: h.aileron.pivot, axis: h.aileron.axis},
      {name: 'Aileron port', patches: w.ailerons.map(mirrored), pivot: mirrorV(h.aileron.pivot), axis: mirrorV(h.aileron.axis)},
      {name: 'Elevator', patches: both(t.elevator), pivot: h.elevator.pivot, axis: h.elevator.axis},
      {name: 'Rudder', patches: t.rudder, pivot: h.rudder.pivot, axis: h.rudder.axis})
  } else staticSkin.push(...both(w.ailerons), ...both(t.elevator), ...t.rudder)
  if (d.hinged.flaps) {
    hinged.push({name: 'Flap starboard', patches: w.flaps, pivot: h.flap.pivot, axis: h.flap.axis},
      {name: 'Flap port', patches: w.flaps.map(mirrored), pivot: mirrorV(h.flap.pivot), axis: mirrorV(h.flap.axis)})
  } else staticSkin.push(...both(w.flaps))
  if (!d.hinged.controls || !d.hinged.flaps) painted.splice(0, painted.length, ...staticSkin)
  for (const x of hinged) painted.push(...x.patches)
  // Every painted patch gets its own atlas rectangle: the livery is not mirrored.
  if (d.atlas) packAtlas(painted, d.atlas)
  mesh('Airframe skin', geometryOf(staticSkin), paint)
  const pivots = new Map<string, T.Group>()
  for (const x of hinged) {
    const g = group(x.name, x.pivot)
    mesh(x.name + ' skin', geometryOf(x.patches, x.pivot.toArray()), paint, g)
    hingeAxes.set(g, x.axis)
    pivots.set(x.name, g)
  }

  // Hoods: fixed windscreen and mid glazing, two sliding hoods.
  const frontHood = group('Hood front', [0, 0, 0]), rearHood = group('Hood rear', [0, 0, 0])
  const glassMaterial = hoodGlass()
  const fixedFrames = d.frames ? [...frames(shells.windscreen, [.72, .97 - .013], d), ...frames(shells.middle, [1.6 + .013, 2.15 - .013], d)] : []
  if (d.frames) {
    mesh('Hood front frames', geometryOf(frames(shells.front, [.97 + .013, 1.3, 1.6 - .013], d)), running, frontHood)
    mesh('Hood rear frames', geometryOf(frames(shells.rear, [2.15 + .013, 2.75, 3.3], d)), running, rearHood)
  }
  const front = mesh('Hood front glass', geometryOf([glass(shells.front, d)]), glassMaterial, frontHood)
  const rear = mesh('Hood rear glass', geometryOf([glass(shells.rear, d)]), glassMaterial, rearHood)
  const fixed = mesh('Windscreen and mid glazing', geometryOf([glass(shells.windscreen, d), glass(shells.middle, d)]), glassMaterial)
  front.renderOrder = 3
  rear.renderOrder = 2
  fixed.renderOrder = 3

  // Propeller: drawn blades turn in their group; the disc beside them does not.
  const hub = [0, L, prop.hub_z]
  const propeller = group('Propeller', hub)
  const bladeMaterial = new T.MeshStandardMaterial({name: 'Propeller blades', vertexColors: true, roughness: .55, metalness: .1, alphaHash: true})
  const bladeMesh = mesh('Propeller blades', geometryOf(blades(d)), bladeMaterial, propeller)
  const discMesh = mesh('Propeller disc', disc(), new T.MeshBasicMaterial({name: 'Propeller disc', vertexColors: true, transparent: true,
    depthWrite: false, side: T.DoubleSide, opacity: .38, toneMapped: false}), group('Propeller hub', hub))
  discMesh.renderOrder = 1
  discMesh.visible = false

  // Undercarriage: each leg turns as one piece about its own axis.
  const gear: SpitfireParts['gear'] = [], wheels: SpitfireParts['wheels'] = []
  const legPatches = leg(d)
  const axleRel = G.axle.map((v, i) => v - G.pivot[i])
  const hubColour = palette.medium_sea_grey
  for (const side of [-1, 1] as Side[]) {
    const {pivot} = gearTransform(side, 0)
    const g = group(side > 0 ? 'Gear starboard' : 'Gear port', [pivot.x, pivot.y + L, pivot.z])
    mesh('Undercarriage leg', geometryOf(side > 0 ? legPatches : legPatches.map(mirrored)), running, g)
    const wheel = group('Wheel', [side * axleRel[0], axleRel[1], axleRel[2]], g)
    const parts = wheelPatches(G.wheel_diameter / 2, G.wheel_width, G.rim_diameter / 2, d.wheel[0], d.wheel[1], hubColour)
    mesh('Main wheel', geometryOf(side > 0 ? parts : parts.map(mirrored)), rubber, wheel)
    gear.push({group: g, side})
    wheels.push({group: wheel, radius: G.wheel_diameter / 2})
  }
  const tw = tailwheel(d)
  const [tz, ty] = S.key_dims.tailwheel_contact
  const twGroup = group('Wheel', [0, ty + S.key_dims.tailwheel_diameter_m / 2 + L, tz])
  mesh('Tailwheel', geometryOf(tw.wheel), rubber, twGroup)
  wheels.push({group: twGroup, radius: S.key_dims.tailwheel_diameter_m / 2})

  // Fittings: stacks, duct mouths, the mast, wells, strut, fixed frames.
  mesh('Fittings', geometryOf([...stacks(d), ...radiator.inner, ...radiator.inner.map(mirrored), ...intake.inner, mast(),
    ...wells(d), ...wells(d).map(mirrored), ...tw.strut, ...fixedFrames]), fittings)

  const hooks = {} as SpitfireParts['hooks']
  for (const [name, hook] of Object.entries(S.hooks) as [keyof typeof S.hooks, typeof S.hooks[keyof typeof S.hooks]][]) {
    const o = new T.Object3D()
    o.name = 'hook:' + name
    const [x, y, z] = hook.level_frame
    o.position.set(x, y, z)
    airframe.add(o)
    hooks[name] = o
  }
  return {
    tier, airframe, paint, painted, hingeAxes,
    ailerons: ['Aileron starboard', 'Aileron port'].flatMap(n => pivots.get(n) ?? []),
    flaps: ['Flap starboard', 'Flap port'].flatMap(n => pivots.get(n) ?? []),
    elevator: pivots.get('Elevator'), rudder: pivots.get('Rudder'),
    gear, wheels, propeller, blades: bladeMesh, disc: discMesh, hoods: {front: frontHood, rear: rearHood}, hooks,
    dispose() {
      airframe.traverse(o => {
        if (!(o instanceof T.Mesh)) return
        o.geometry.dispose()
        for (const m of [o.material].flat()) {
          for (const v of Object.values(m)) if (v instanceof T.Texture) v.dispose()
          m.dispose()
        }
      })
      airframe.removeFromParent()
    },
  }
}
void tubDepth
