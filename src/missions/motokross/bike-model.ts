import * as T from 'three'
import { bakeShade, look, Solid, type Look, type V } from './solid-kit'

// The "Töfri 450": a four-stroke motocross machine of the valley's own making,
// built out of its real parts. Forward is -z, y is up from the ground with the
// springs where a rider's weight leaves them. Six parts move against one another,
// each is one instanced draw for the whole field of riders.

export const wheelF = .352, wheelR = .342
export const axleFront: V = [0, wheelF, -.76], axleRear: V = [0, wheelR, .72]
/** The steering turns about the line from the head to this side of the axle. */
export const head: V = [0, .93, -.452]
export const swing: V = [0, .435, .115]
/** Where hands and boots go: left is -x. */
export const grips: V = [.335, 1.19, -.305], pegs: V = [.235, .405, .10], kidGrips: V = [.12, 1.175, -.385], kidPegs: V = [.185, .60, -.16]
const tau = 2 * Math.PI
/** How a bike stands at this moment. */
export interface BikeStance {
  x: number, y: number, z: number
  /** The whole machine, lying over and pitched. */
  turn: T.Quaternion
  /** Metres its forks are in. */
  front: number, rear: number
  /** Radians the bars are turned, to the left positive. */
  steer: number
  rollF: number, rollR: number
  /** 0 clean, 1 brown all over; and how wet that is. */
  dirt: number, wet: number
  gone?: boolean
}
export const steerAxis = new T.Vector3(0, head[1] - axleFront[1], head[2] - axleFront[2] + .035).normalize()

const plastic = (team: 0 | 1 | 2, colour = 0xffffff) => look(colour, .36, 0, team)
const white = look(0xe9ebea, .38), black = look(0x111214, .62), rubber = look(0x17181a, .86), satin = look(0x1b1c1f, .44, .35)
const alloy = look(0xb9bec4, .33, .92), cast = look(0x83888e, .52, .85), steel = look(0x9b9ea2, .28, .96), gold = look(0xb98a35, .30, .9), titan = look(0x9a8878, .30, .95), blued = look(0x6d6fa3, .28, .95), magnesium = look(0x5a4d3b, .46, .75)
const carbon = look(0x16181b, .35, .2), red = look(0xb3141c, .4, .3), spring = look(0xf3f1ea, .4, .1), brass = look(0xb8923e, .4, .9)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const lerp = (a: V, b: V, t: number): V => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
const mirrored = (s: number, p: V): V => [p[0] * s, p[1], p[2]]

/** A patch through a table of points, smooth both ways. */
function through(table: readonly (readonly V[])[]) {
  const curves = table.map(row => new T.CatmullRomCurve3(row.map(p => new T.Vector3(...p))))
  return (u: number, v: number): V => {
    const points = curves.map(c => c.getPoint(u))
    if (points.length === 2) return points[0].lerp(points[1], v).toArray()
    return new T.CatmullRomCurve3(points).getPoint(v).toArray()
  }
}
/** Panels have an outside: turned round where the mirror turned it in. */
const outside = (s: number, f: (u: number, v: number) => V) => (u: number, v: number): V => mirrored(s, f(s > 0 ? u : 1 - u, v))

function wheel(front: boolean) {
  const g = new Solid(), R = front ? wheelF : wheelR, half = front ? .042 : .058, rim = front ? .268 : .243, hubR = front ? .032 : .046
  // The carcass, and knobs that stand on it.
  g.grid(rubber, 60, 12, (u, v) => {
    const b = (v - .5) * 3.5, r = R - .017 - (1 - Math.cos(b)) * (R - rim) * .56, x = half * Math.sin(b) * (Math.abs(b) > 1.57 ? .86 + .14 * Math.sin(Math.abs(b)) : 1)
    return [x, r * Math.cos(u * tau), r * Math.sin(u * tau)]
  }, { closed: true })
  const knobs = front ? 34 : 30
  const knob = (a: number, x: number, r: number, w: number, h: number, d: number, tilt: number) => {
    const m = new T.Matrix4().makeRotationX(a).multiply(new T.Matrix4().makeTranslation(x, r, 0)).multiply(new T.Matrix4().makeRotationZ(tilt))
    g.at(m, () => {
      const t = .86, W = w / 2, D = d / 2
      const up: V[] = [[-W * t, h, -D * t], [W * t, h, -D * t], [W * t, h, D * t], [-W * t, h, D * t]], low: V[] = [[-W, -.006, -D], [W, -.006, -D], [W, -.006, D], [-W, -.006, D]]
      g.grid(rubber, 1, 1, (u, v) => up[v ? (u ? 1 : 0) : (u ? 2 : 3)])
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; g.grid(rubber, 1, 1, (u, v) => (v ? up : low)[u ? i : j]) }
    })
  }
  for (let i = 0; i < knobs; i++) {
    const a = i / knobs * tau, b = a + tau / knobs / 2
    if (front) { knob(a, -.011, R - .020, .017, .020, .026, 0); knob(a, .011, R - .020, .017, .020, .026, 0) } else { knob(a, -.020, R - .021, .020, .021, .022, .05); knob(a, 0, R - .020, .013, .020, .022, 0); knob(a, .020, R - .021, .020, .021, .022, -.05) }
    for (const s of [-1, 1]) {
      knob(b, s * half * .66, R - .031, .018, .021, .030, -s * .62)
      knob(a, s * half * .93, R - .056, .014, .018, .034, -s * 1.02)
    }
  }
  g.turned(look(0xffffff, .30, .55, 2), [0, 0, 0], [[-half * .62, rim + .007], [-half * .66, rim - .010], [-half * .3, rim - .016], [0, rim - .024], [half * .3, rim - .016], [half * .66, rim - .010], [half * .62, rim + .007]], { sides: 60, soft: true })
  // Thirty-six spokes, laced across, with their nipples.
  for (let i = 0; i < 36; i++) {
    const s = i % 2 ? 1 : -1, a = i / 36 * tau, off = (i % 4 < 2 ? 1 : -1) * .62, h: V = [s * .028, hubR * Math.cos(a + off), hubR * Math.sin(a + off)], r: V = [s * .004, (rim - .02) * Math.cos(a), (rim - .02) * Math.sin(a)]
    g.tube(steel, [h, r], .0019, { sides: 4, caps: false })
    g.tube(brass, [lerp(h, r, .93), r], .0034, { sides: 5, caps: false })
  }
  g.turned(magnesium, [0, 0, 0], [[-.056, .012], [-.056, .028], [-.036, .034], [-.032, hubR + .006], [-.024, hubR + .006], [-.020, .023], [.020, .023], [.024, hubR + .006], [.032, hubR + .006], [.036, .034], [.056, .028], [.056, .012]], { sides: 28 })
  // A disc cut in waves, on the left; behind also the sprocket, on the right.
  const disc = (x: number, r: number, inner: number, waves: number, l: Look, teeth = false) => {
    const edge = (u: number) => teeth ? r + .006 * Math.max(-.6, Math.cos(u * tau * waves)) : r + .0055 * Math.cos(u * tau * waves), n = waves * (teeth ? 4 : 8)
    g.grid(l, n, 1, (u, v) => { const q = mix(inner, edge(u), v), a = u * tau; return [x - .002, q * Math.cos(a), q * Math.sin(a)] })
    g.grid(l, n, 1, (u, v) => { const q = mix(edge(u), inner, v), a = u * tau; return [x + .002, q * Math.cos(a), q * Math.sin(a)] })
    g.grid(l, n, 1, (u, v) => { const q = edge(u), a = u * tau; return [x - .002 + .004 * v, q * Math.cos(a), q * Math.sin(a)] })
    for (let i = 0; i < 6; i++) { const a = i / 6 * tau; g.tube(l, [[x, .03 * Math.cos(a), .03 * Math.sin(a)], [x, (inner + .004) * Math.cos(a + .35), (inner + .004) * Math.sin(a + .35)]], .0052, { sides: 5, caps: false }) }
  }
  disc(-.058, front ? .134 : .120, front ? .100 : .092, 12, steel)
  if (!front) disc(.060, .117, .088, 48, look(0xffffff, .34, .7, 2), true)
  g.turned(steel, [0, 0, 0], [[-.088, 0], [-.088, .013], [.088, .013], [.088, 0]], { sides: 12 })
  return g
}

/** Two machines: the one that flies, and the one that climbs mountains with a cake on its back. */
export type BikeKind = 'cross' | 'trail'
/** Where the tray lies on the rack of the one that climbs. */
export const trayAt: V = [0, 1.035, .905], trayHalf = .31
/** Its headlamp. */
export const lampAt: V = [0, 1.085, -.545]

/** Everything the bars turn: clamps, bars, plate, mudguard and the outer tubes. */
function steering(kind: BikeKind) {
  const g = new Solid(), up: V = [0, 1.108, -.371], low: V = [0, .60, -.624]
  for (const s of [-1, 1]) {
    const x = .098 * s
    g.tube(satin, [[x, up[1], up[2]], [x, low[1], low[2]]], .0285, { sides: 16 })
    g.tube(gold, [lerp([x, up[1], up[2]], [x, low[1], low[2]], .985), lerp([x, up[1], up[2]], [x, low[1], low[2]], 1.03)], .030, { sides: 16 })
    g.tube(red, [[x, up[1] + .004, up[2] + .002], [x, up[1] + .014, up[2] + .007]], .017, { sides: 10 })
    for (const t of [.075, .40]) g.tube(alloy, [lerp([x, up[1], up[2]], [x, low[1], low[2]], t - .028), lerp([x, up[1], up[2]], [x, low[1], low[2]], t + .028)], .0375, { sides: 14 })
    // Grip, flange, lever and the guard round the hand.
    g.tube(rubber, [[s * .278, 1.186, -.322], [s * .402, 1.198, -.283]], t => { const r = .0165 + .0012 * Math.sin(t * 60); return [r, r] }, { sides: 12, steps: 12 })
    g.tube(rubber, [[s * .274, 1.186, -.323], [s * .281, 1.187, -.321]], .025, { sides: 12 })
    g.tube(alloy, [[s * .235, 1.180, -.338], [s * .262, 1.184, -.372], [s * .335, 1.187, -.374], [s * .405, 1.191, -.350]], .0052, { sides: 6, steps: 8 })
    g.block(black, [s * .232, 1.182, -.340], [.030, .030, .042])
    const guard = through([[[.20, 1.262, -.390], [.30, 1.262, -.430], [.405, 1.245, -.385]], [[.185, 1.200, -.405], [.30, 1.190, -.452], [.425, 1.190, -.385]], [[.205, 1.135, -.395], [.30, 1.128, -.430], [.398, 1.140, -.385]]])
    g.sheet(plastic(1), 9, 6, outside(-s, guard), .0035, black)
    g.tube(black, [[s * .225, 1.182, -.352], [s * .262, 1.190, -.420]], .007, { sides: 6 })
  }
  for (const t of [.075, .40]) { const p = lerp(up, low, t); g.block(alloy, [0, p[1], p[2]], [.22, .034, .062], .4) }
  g.block(cast, [0, 1.128, -.345], [.10, .035, .040], .3)
  g.tube(alloy, [[-.40, 1.197, -.284], [-.235, 1.181, -.336], [-.135, 1.146, -.350], [0, 1.142, -.351], [.135, 1.146, -.350], [.235, 1.181, -.336], [.40, 1.197, -.284]], .0118, { sides: 10, steps: 36 })
  g.tube(look(0xffffff, .7, 0, 1), [[-.105, 1.162, -.352], [.105, 1.162, -.352]], () => [.026, .024], { sides: 8, square: .55 })
  for (const s of [-1, 1]) g.tube(black, [[s * .225, 1.176, -.352], [s * .15, 1.10, -.47], [s * .10, .98, -.485], [s * .112, .74, -.60]], .0048, { sides: 6 })
  if (kind === 'trail') lamp(g)
  // Number plate: a bent board with the number on it.
  const low_ = kind === 'trail' ? -.20 : 0
  const plate = through([[[-.088, 1.172, -.436], [0, 1.180, -.456], [.088, 1.172, -.436]], [[-.112, 1.075, -.480], [0, 1.080, -.510], [.112, 1.075, -.480]], [[-.066, .955, -.530], [0, .950, -.556], [.066, .955, -.530]]])
  if (kind === 'trail') g.at(new T.Matrix4().makeTranslation(0, low_ + .055, .012).multiply(new T.Matrix4().makeScale(.80, .62, 1).setPosition(0, .40, 0)), () => g.sheet(white, 12, 10, (u, v) => plate(u, v), .004, black, (u, v) => [1 - u, 1 - v]))
  else g.sheet(white, 12, 10, (u, v) => plate(u, v), .004, black, (u, v) => [1 - u, 1 - v])
  // The front mudguard: long, thin and turned down at its edges.
  const guard = (u: number, v: number): V => {
    const z = mix(-.40, -1.17, v), w = mix(.070, .058, v) * (1 - .62 * Math.max(0, (v - .78) / .22) ** 2), k = 2 * u - 1
    return [k * w, .892 + .068 * Math.sin(Math.min(1, v * 1.35) * Math.PI * .62) - .040 * v * v - .034 * Math.abs(k) ** 2.4, z]
  }
  g.sheet(plastic(1), 12, 26, guard, .0032, look(0x24262a, .6))
  g.sheet(plastic(2), 4, 22, (u, v) => { const p = guard(.38 + .24 * u, .06 + .9 * v); return [p[0], p[1] + .0016, p[2]] }, .001)
  return g
}
/** What the front wheel carries up and down with it. */
function sliders() {
  const g = new Solid(), low: V = [0, .60, -.624], foot: V = [0, wheelF + .018, axleFront[2] + .030]
  for (const s of [-1, 1]) {
    const x = .098 * s, a: V = [x, .74, -.554], b: V = [x, foot[1], foot[2]]
    g.tube(steel, [a, lerp(a, b, .86)], .0235, { sides: 14 })
    g.tube(cast, [lerp(a, b, .84), b, [x, wheelF - .032, axleFront[2] + .012]], t => [.028 + .004 * t, .027 + .006 * t], { sides: 10, steps: 6 })
    // A guard that keeps the stones off the leg.
    g.sheet(plastic(s > 0 ? 1 : 1), 8, 10, (u, v) => {
      const p = lerp([x, low[1] + .015, low[2] - .008], [x, wheelF - .02, axleFront[2] - .004], v), q = (u - .5) * 3.3 + s * .35, r = .038 + .008 * v
      return [p[0] - Math.sin(q) * r * -1, p[1], p[2] - Math.cos(q) * r]
    }, .003, black)
  }
  g.tube(steel, [[-.125, wheelF, axleFront[2]], [.125, wheelF, axleFront[2]]], .012, { sides: 10 })
  g.tube(alloy, [[.118, wheelF, axleFront[2]], [.130, wheelF, axleFront[2]]], .021, { sides: 6 })
  g.block(cast, [-.072, wheelF + .086, axleFront[2] + .108], [.052, .070, .048], .3)
  g.block(black, [-.072, wheelF + .086, axleFront[2] + .108], [.018, .074, .060])
  g.tube(rubber, [[-.092, wheelF + .115, axleFront[2] + .115], [-.128, .52, -.62], [-.125, .70, -.55]], .0055, { sides: 6 })
  return g
}
function arm() {
  const g = new Solid()
  for (const s of [-1, 1]) {
    g.tube(alloy, [[s * .082, swing[1], swing[2]], [s * .090, swing[1] - .012, .30], [s * .094, wheelR + .015, .56], [s * .092, wheelR, .775]], t => [.017 + .006 * Math.sin(t * 3), .036 - .012 * t], { sides: 10, steps: 14, square: .6 })
    g.block(alloy, [s * .094, wheelR, .745], [.024, .056, .100], .25)
    g.tube(look(0xffffff, .34, .6, 2), [[s * .104, wheelR, .720], [s * .114, wheelR, .720]], .019, { sides: 6 })
  }
  g.block(cast, [0, swing[1] - .004, .245], [.17, .055, .060], .4)
  // The chain, link by link, its slider and its guide.
  const sprocket: V = [.060, swing[1] + .004, swing[2] - .055], gear = .028, big = .117
  const run = (t: number): V => {
    const c1: [number, number] = [sprocket[1], sprocket[2]], c2: [number, number] = [wheelR, .72], d = Math.hypot(c2[0] - c1[0], c2[1] - c1[1]), top = d, back = Math.PI * big, all = 2 * top + back + Math.PI * gear
    let q = t * all
    if (q < top) { const f = q / top; return [.060, mix(c1[0] + gear, c2[0] + big, f) - .012 * Math.sin(f * Math.PI), mix(c1[1], c2[1], f)] }
    q -= top
    if (q < back) { const f = q / big; return [.060, c2[0] + big * Math.cos(f), c2[1] + big * Math.sin(f)] }
    q -= back
    if (q < top) { const f = q / top; return [.060, mix(c2[0] - big, c1[0] - gear, f) + .016 * Math.sin(f * Math.PI), mix(c2[1], c1[1], f)] }
    q -= top
    const f = q / gear
    return [.060, c1[0] - gear * Math.cos(f), c1[1] - gear * Math.sin(f)]
  }
  for (let i = 0; i < 104; i++) { const p = run(i / 104), q = run((i + .78) / 104); g.tube(i % 2 ? steel : gold, [p, q], () => [.0062, .0050], { sides: 4, caps: false }) }
  g.tube(black, [[.066, swing[1] + .034, swing[2] + .02], [.070, swing[1] + .028, .34]], () => [.010, .006], { sides: 6 })
  g.block(plastic(1), [.066, wheelR - .118, .56], [.026, .044, .085], .3)
  // The rear brake.
  g.block(cast, [-.074, wheelR + .070, .635], [.048, .056, .060], .3)
  g.sheet(black, 6, 6, (u, v) => { const a = 1.9 + 1.5 * u, r = .050 + .078 * v; return [-.088, wheelR + r * Math.cos(a), .72 - r * Math.sin(a)] }, .003)
  return g
}

/** A round lamp with a chrome ring and a guard of wire: it has to find the way home. */
function lamp(g: Solid) {
  const [, y, z] = lampAt, chrome = look(0xdfe3e6, .12, 1), glass = look(0xfff6da, .10, 0)
  const ring = (r: number, d: number, u: number): V => [r * Math.cos(u * tau), y + r * Math.sin(u * tau), z + d]
  g.grid(plastic(1), 28, 8, (u, v) => { const q = v * Math.PI / 2; return ring(.088 * Math.cos(q) ** .7, .012 + .105 * Math.sin(q), u) }, { closed: true })
  g.grid(chrome, 28, 6, (u, v) => { const q = v * tau; return ring(.089 + .010 * Math.cos(q), .010 * Math.sin(q), 1 - u) }, { closed: true })
  g.grid(glass, 28, 5, (u, v) => ring(.084 * (1 - v), -.004 - .016 * Math.sin(v * Math.PI / 2), 1 - u), { closed: true })
  for (const s of [-1, 1]) g.tube(black, [[s * .10, y + .02, z + .11], [s * .092, y, z + .02]], .010, { sides: 8 })
  for (const k of [-.034, 0, .034]) g.tube(chrome, [[-Math.sqrt(.0074 - k * k) - .004, y + k, z - .006], [0, y + k, z - .034], [Math.sqrt(.0074 - k * k) + .004, y + k, z - .006]], .0028, { sides: 5, steps: 8 })
}
/** What the one that climbs has instead of a seat: a thin tank, a pad to lean on, and a rack for the most important thing in the valley. */
function saddle(g: Solid) {
  // A tank no wider than a loaf, swept from the head down to the pegs.
  const skin = through([
    [[.034, .955, -.395], [.072, .985, -.27], [.078, .950, -.10], [.060, .880, .10], [.046, .845, .30]],
    [[.105, .885, -.430], [.128, .890, -.28], [.118, .850, -.10], [.092, .795, .10], [.070, .785, .31]],
    [[.126, .770, -.400], [.138, .770, -.29], [.128, .735, -.11], [.104, .700, .08], [.080, .720, .32]],
  ])
  for (const s of [-1, 1]) {
    g.sheet(plastic(1), 20, 12, outside(s, skin), .0035, black)
    g.sheet(plastic(2), 16, 4, outside(s, (u, v) => { const p = skin(.06 + .84 * u, .52 + .30 * v * (1 - .3 * u)); return [p[0] + .0022, p[1], p[2]] }), .001, undefined, (u, v) => [1 - u, 1 - v, 1])
  }
  const spine = (u: number, v: number): V => { const p = skin(v, 0), k = 2 * u - 1; return [k * (p[0] + .002), p[1] + .020 * (1 - k * k), p[2]] }
  g.sheet(plastic(1), 10, 20, (u, v) => spine(1 - u, v), .003, black)
  g.sheet(look(0x15161a, .92), 8, 10, (u, v) => { const p = spine(.85 - .7 * u, .46 + .46 * v); return [p[0], p[1] + .010, p[2]] }, .008)
  g.tube(satin, [[0, 1.0, -.30], [0, 1.022, -.298]], .024, { sides: 14 })
  // The mudguard behind, short and high.
  const tail = (u: number, v: number): V => { const z = mix(.30, .98, v), k = 2 * u - 1; return [k * mix(.075, .070, v), .800 + .085 * v ** 1.1 - .024 * Math.abs(k) ** 2.2, z] }
  g.sheet(plastic(1), 12, 16, (u, v) => tail(1 - u, v), .0035, look(0x24262a, .6))

  // The rack: steel tube bent by the blacksmith, two stays, and slats of driftwood.
  const [, y, z] = trayAt, h = trayHalf, frame = look(0x23272c, .42, .7), wood = look(0xb98a58, .72), dark = look(0x8f6238, .78)
  const loop: V[] = [[-.085, .880, .40], [-.20, .955, .52], [-h + .035, y - .040, z - h + .06], [-h + .02, y - .040, z + h - .06], [-h + .09, y - .040, z + h - .01], [0, y - .040, z + h], [h - .09, y - .040, z + h - .01], [h - .02, y - .040, z + h - .06], [h - .035, y - .040, z - h + .06], [.20, .955, .52], [.085, .880, .40]]
  g.tube(frame, loop, .0125, { sides: 9, steps: 70 })
  for (const s of [-1, 1]) {
    g.tube(frame, [[s * .098, .52, .16], [s * .175, .66, .52], [s * (h - .055), y - .045, z + .10]], .0105, { sides: 8, steps: 16 })
    g.tube(frame, [[s * .075, .80, .42], [s * (h - .03), y - .045, z - .10]], .009, { sides: 8 })
  }
  for (let i = 0; i < 6; i++) { const at = z - h + .055 + i * .100; g.block(i % 2 ? wood : dark, [0, y - .022, at], [2 * h - .05, .014, .082], .12) }
  // A crate with low walls, so that a cake that slides has somewhere to stop.
  for (const s of [-1, 1]) {
    g.block(wood, [s * (h - .010), y + .022, z], [.016, .075, 2 * h - .01], .12)
    g.block(dark, [0, y + .022, z + s * (h - .010)], [2 * h - .036, .075, .016], .12)
    for (const q of [-1, 1]) g.block(frame, [s * (h - .010), y + .022, z + q * (h - .010)], [.026, .084, .026], .3)
    g.tube(look(0xd9c9a4, .9), [[s * (h + .002), y + .050, z - .20], [s * (h + .012), y - .02, z - .19], [s * (h - .01), y - .05, z - .20]], .006, { sides: 6 })
  }
  // A cloth with red squares: it is a birthday.
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const k = (i % 2) + (j % 2), w = 2 * (h - .022) / 8, X = -h + .022 + i * w, Z = z - h + .022 + j * w
    g.grid(look(k === 2 ? 0xd8262c : k === 1 ? 0xee9a94 : 0xfdf7ee, .86), 1, 1, (u, v) => [X + u * w, y + .0015 + .0012 * Math.sin((i + u) * 2.1 + (j + v) * 1.4), Z + (1 - v) * w])
  }
  // Tail lamp, and a horn for sheep.
  g.block(black, [0, y - .062, z + h - .010], [.075, .034, .022], .4)
  g.block(look(0xff2a1c, .25), [0, y - .062, z + h + .003], [.062, .024, .012], .5)
  g.turned(look(0xe2b04a, .22, .95), [.150, .965, -.395], [[-.020, .010], [.012, .012], [.030, .020], [.040, .036], [.043, .036], [.030, .016], [.028, 0]], { sides: 18 })
}

function chassis(kind: BikeKind) {
  const g = new Solid(), cross = kind === 'cross'
  for (const s of [-1, 1]) {
    // Aluminium beams from the head to the pivot, and the cradle.
    g.tube(alloy, [[s * .028, .905, -.430], [s * .078, .872, -.300], [s * .106, .770, -.105], [s * .112, .600, .060], [s * .106, .440, .118], [s * .090, .345, .110]], t => [.0165 + .004 * Math.sin(t * 3), .046 - .010 * t], { sides: 12, steps: 26, square: .55 })
    g.tube(alloy, [[0, .800, -.445], [s * .012, .640, -.402], [s * .058, .420, -.330], [s * .078, .268, -.215], [s * .080, .238, .02], [s * .088, .330, .112]], () => [.013, .015], { sides: 9, steps: 24, square: .7 })
    g.tube(alloy, [[s * .070, .820, -.02], [s * .078, .868, .26], [s * .066, .905, .585]], .0098, { sides: 7, steps: 12 })
    g.tube(alloy, [[s * .098, .500, .125], [s * .088, .700, .34], [s * .068, .885, .55]], .0092, { sides: 7, steps: 10 })
    // Pegs with teeth.
    g.tube(cast, [[s * .100, .385, .118], [s * .150, .390, .104]], .015, { sides: 8 })
    g.block(steel, [s * .205, .392, .100], [.112, .012, .046], .2)
    for (let i = 0; i < 6; i++) for (const z of [-.018, .018]) g.tube(steel, [[s * (.158 + i * .019), .396, .100 + z], [s * (.158 + i * .019), .409, .100 + z]], t => [.0055 * (1 - .75 * t), .0055 * (1 - .75 * t)], { sides: 4, steps: 1 })
    // Smaller ones further up, for smaller boots.
    g.tube(satin, [[s * .108, .592, -.055], [s * .150, .590, -.150]], .009, { sides: 7 })
    g.block(steel, [s * .180, .587, -.158], [.074, .010, .032], .2)
    if (!cross) { g.block(alloy, [s * .105, .755, -.405], [.060, .180, .030], .2); for (let i = 0; i < 9; i++) g.block(black, [s * .105, .680 + i * .0185, -.422], [.050, .0085, .006]); continue }
    // The shroud: swept from the radiator to a point under the seat.
    const shroud = through([
      [[.125, .940, -.445], [.150, .948, -.30], [.150, .925, -.12], [.138, .885, .055]],
      [[.196, .860, -.500], [.204, .850, -.33], [.176, .835, -.13], [.144, .835, .070]],
      [[.206, .735, -.478], [.206, .735, -.34], [.172, .752, -.14], [.143, .790, .075]],
      [[.172, .612, -.420], [.178, .640, -.33], [.158, .690, -.15], [.138, .755, .070]],
    ])
    g.sheet(plastic(1), 18, 12, outside(s, shroud), .0035, look(0x202226, .6))
    // A blade of the second colour, with the maker's name on it.
    g.sheet(plastic(2), 16, 4, outside(s, (u, v) => { const p = shroud(.10 + .80 * u, .34 + .34 * v * (1 - .45 * u)); return [p[0] + .0022, p[1], p[2]] }), .001, undefined, (u, v) => [1 - u, 1 - v, 1])
    g.sheet(black, 12, 2, outside(s, (u, v) => { const p = shroud(.04 + .90 * u, .735 + .05 * v); return [p[0] + .0020, p[1], p[2]] }), .001)
    // Radiator with its core, behind the shroud.
    g.block(alloy, [s * .135, .755, -.405], [.092, .235, .034], .2)
    for (let i = 0; i < 13; i++) g.block(black, [s * .135, .655 + i * .0165, -.424], [.078, .0075, .006])
    // Side plate with the number.
    const side = through([
      [[.120, .870, .120], [.128, .892, .30], [.112, .905, .535]],
      [[.150, .770, .125], [.156, .775, .30], [.128, .800, .520]],
      [[.140, .625, .185], [.142, .640, .30], [.118, .705, .465]],
    ])
    g.sheet(white, 12, 10, outside(s, side), .0035, look(0x202226, .6), (u, v) => [1 - u, 1 - v])
  }
  g.tube(satin, [[0, .985, -.425], [0, .775, -.533]], .031, { sides: 14 })
  g.block(alloy, [0, .815, -.02], [.150, .030, .050], .4)
  if (!cross) saddle(g)
  // Tank and seat are one long line from the bars to the tail.
  const top: [number, number, number, number][] = [[-.345, .905, .070, .10], [-.30, .970, .086, .14], [-.18, .985, .102, .17], [-.05, .958, .098, .15], [.08, .942, .092, .12], [.26, .948, .096, .105], [.44, .962, .090, .085], [.585, .972, .062, .055]]
  const along = (v: number) => { const c = new T.CatmullRomCurve3(top.map(t => new T.Vector3(t[0], t[1], t[2]))).getPoint(v), d = new T.CatmullRomCurve3(top.map(t => new T.Vector3(t[3], 0, 0))).getPoint(v); return [c.x, c.y, c.z, d.x] as const }
  const body = (l: Look, a: number, b: number, rows: number, grow: number) => g.grid(l, 26, rows, (u, v) => {
    const [z, y, w, h] = along(mix(a, b, v)), q = u * tau, x = Math.sin(q), up = Math.cos(q)
    return [Math.sign(x) * Math.abs(x) ** .72 * (w + grow), y - h / 2 + Math.sign(up) * Math.abs(up) ** .62 * (h / 2 + grow) + .006 * up * (1 - x * x), z]
  }, { closed: true, flip: true })
  if (cross) {
  body(plastic(1), 0, .30, 14, 0)
  body(look(0x15161a, .92), .27, 1, 34, .003)
  // Ribs that hold a rider under power.
  for (let i = 0; i < 9; i++) { const v = .42 + i * .055; g.grid(look(0xffffff, .8, 0, 2), 16, 1, (u, w) => { const [z, y, wide, h] = along(v + w * .009), q = (u - .5) * 3.0, x = Math.sin(q), up = Math.cos(q); return [Math.sign(x) * Math.abs(x) ** .72 * (wide + .0055), y - h / 2 + Math.sign(up) * Math.abs(up) ** .62 * (h / 2 + .0055) + .006 * up * (1 - x * x), z] }, { flip: true }) }
  g.grid(look(0x15161a, .92), 26, 1, (u, v) => { const [z, y, w, h] = along(1), q = u * tau, x = Math.sin(q), up = Math.cos(q), k = 1 - v; return [Math.sign(x) * Math.abs(x) ** .72 * w * k, y - h / 2 + Math.sign(up) * Math.abs(up) ** .62 * h / 2 * k, z] }, { closed: true, flip: true })
  g.tube(satin, [[0, .985, -.225], [0, 1.006, -.222]], .026, { sides: 14 })
  g.tube(rubber, [[0, 1.004, -.222], [0, 1.045, -.27], [0, 1.03, -.345]], .0045, { sides: 6 })
  // The tail: a long mudguard that never touches the wheel.
  const tail = (u: number, v: number): V => { const z = mix(.42, 1.065, v), k = 2 * u - 1, w = mix(.100, .066, v) * (1 - .5 * Math.max(0, (v - .85) / .15) ** 2); return [k * w, .925 + .105 * v ** 1.25 - .030 * Math.abs(k) ** 2.2, z] }
  g.sheet(plastic(1), 14, 20, (u, v) => tail(1 - u, v), .0035, look(0x24262a, .6))
  g.sheet(plastic(2), 4, 14, (u, v) => { const p = tail(.62 - .24 * u, .26 + .70 * v); return [p[0], p[1] + .0016, p[2]] }, .001)
  }
  g.sheet(look(0x202226, .7), 10, 12, (u, v) => { const k = 2 * u - 1; return [k * .072, mix(.88, .47, v), mix(.44, .235, v ** .8) - .03 * (1 - k * k)] }, .003)

  // Engine: cases, barrel with fins, head, clutch, gears and pipes.
  g.grid(cast, 22, 12, (u, v) => {
    const q = u * tau, p = (v - .5) * Math.PI, w = Math.sign(Math.sin(p)) * Math.abs(Math.sin(p)) ** .55, r = Math.abs(Math.cos(p)) ** .42
    return [.118 * w, .375 + .125 * r * Math.cos(q) * (1 - .16 * Math.sin(q)), -.075 + .195 * r * Math.sin(q)]
  }, { closed: true })
  g.turned(magnesium, [.092, .385, -.020], [[0, .092], [.030, .088], [.038, .076], [.038, 0]], { sides: 26 })
  for (let i = 0; i < 6; i++) { const q = i / 6 * tau; g.tube(steel, [[.120, .385 + .080 * Math.cos(q), -.020 + .080 * Math.sin(q)], [.128, .385 + .080 * Math.cos(q), -.020 + .080 * Math.sin(q)]], .006, { sides: 6 }) }
  g.turned(magnesium, [-.128, .400, -.140], [[0, 0], [0, .060], [.010, .070], [.040, .070]], { sides: 22 })
  g.turned(cast, [.098, .318, -.175], [[0, .046], [.022, .044], [.026, .030], [.026, 0]], { sides: 18 })
  const lift = new T.Matrix4().makeTranslation(0, .485, -.135).multiply(new T.Matrix4().makeRotationX(-.12))
  g.at(lift, () => {
    g.block(cast, [0, .060, 0], [.128, .150, .140], .35)
    for (let i = 0; i < 6; i++) g.block(cast, [0, .010 + i * .021, 0], [.168, .0055, .178], .5)
    g.block(alloy, [0, .165, 0], [.150, .070, .158], .3)
    g.block(look(0x9a1f1b, .5, .3), [0, .213, 0], [.112, .032, .150], .5)
    for (const s of [-1, 1]) for (const z of [-.052, .052]) g.tube(steel, [[s * .046, .226, z], [s * .046, .236, z]], .0065, { sides: 6 })
    g.tube(rubber, [[-.02, .20, -.03], [-.03, .27, -.05], [.03, .33, .05]], .005, { sides: 6 })
  })
  // Header: blue where it is hottest, round in front of the engine and out to the right.
  const pipe: V[] = [[.034, .640, -.235], [.040, .600, -.325], [.078, .465, -.338], [.142, .395, -.225], [.168, .455, -.06], [.158, .590, .07], [.146, .690, .20], [.150, .745, .300]]
  g.tube(blued, pipe.slice(0, 4), .0205, { sides: 12, steps: 18 })
  g.tube(titan, pipe.slice(3), t => [.0205 + .005 * t, .0205 + .005 * t], { sides: 12, steps: 24 })
  const can: V[] = [[.150, .742, .290], [.154, .790, .43], [.150, .852, .66]]
  g.tube(titan, can, t => { const r = t < .06 ? .55 + 7.5 * t : 1; return [.046 * r, .056 * r] }, { sides: 18, steps: 18 })
  g.tube(carbon, [lerp(can[2], can[1], .10), can[2], [.149, .862, .700]], t => [.048 - .010 * t, .058 - .016 * t], { sides: 18, steps: 8 })
  g.tube(look(0x050505, 1), [[.149, .861, .698], [.149, .863, .703]], .026, { sides: 12 })
  g.sheet(look(0xffffff, .5, .3, 2), 6, 6, (u, v) => { const p = lerp(can[0], can[1], .55 + v * .5), q = 1.2 - 1.9 * u; return [p[0] + .0475 * Math.sin(q + .5), p[1] + .0575 * Math.cos(q + .5), p[2]] }, .001)
  // Skid plate, levers, starter, carburettor and air box.
  g.sheet(black, 8, 12, (u, v) => { const k = 1 - 2 * u; return [k * mix(.060, .100, v), mix(.36, .222, Math.min(1, v * 2.2) ** .7) + .02 * k * k, mix(-.325, .09, v)] }, .004)
  g.tube(alloy, [[-.128, .345, .05], [-.140, .350, -.04], [-.150, .372, -.118]], .0065, { sides: 6, steps: 8 })
  g.tube(rubber, [[-.140, .374, -.120], [-.185, .374, -.120]], .009, { sides: 8 })
  g.tube(alloy, [[.138, .360, .10], [.150, .330, .00], [.158, .345, -.075]], .0065, { sides: 6, steps: 8 })
  g.block(steel, [.172, .352, -.085], [.052, .010, .030])
  g.tube(alloy, [[.110, .43, .06], [.130, .55, .10], [.128, .66, .06]], .008, { sides: 6, steps: 8 })
  g.block(black, [0, .625, .055], [.070, .085, .100], .3)
  g.block(look(0x1d1f23, .75), [0, .745, .20], [.150, .175, .180], .3)
  for (const s of [-1, 1]) g.tube(rubber, [[s * .10, .665, -.385], [s * .085, .585, -.33], [s * .05, .555, -.20]], .011, { sides: 8 })
  return g
}
/** The shock and its spring, drawn between its two eyes. */
function shock() {
  const g = new Solid(), n = 7.5
  g.tube(alloy, [[0, 0, 0], [0, .16, 0]], .021, { sides: 12 })
  g.tube(steel, [[0, .14, 0], [0, .30, 0]], .009, { sides: 8 })
  g.tube(gold, [[.045, .015, .010], [.045, .120, .010]], .019, { sides: 10 })
  g.tube(spring, Array.from({ length: 76 }, (_, i): V => [.037 * Math.cos(i / 75 * n * tau), .045 + .215 * i / 75, .037 * Math.sin(i / 75 * n * tau)]), .0072, { sides: 6, steps: 150 })
  for (const y of [.036, .268]) g.tube(look(0xffffff, .4, .5, 2), [[0, y - .006, 0], [0, y + .006, 0]], .045, { sides: 16 })
  return g
}

export type BikePart = 'chassis' | 'steering' | 'sliders' | 'front' | 'rear' | 'arm' | 'shock'
const made: Partial<Record<BikeKind, Record<BikePart, T.BufferGeometry>>> = {}
const shockLow: V = [0, .395, .235], shockTop: V = [0, .755, .150]
/** Shapes with their shade, built once. Wheels, arm and steering are about their own joints. */
export function bikeGeometry(kind: BikeKind = 'cross') {
  const ready = made[kind]
  if (ready) return ready
  const names: BikePart[] = ['chassis', 'steering', 'sliders', 'front', 'rear', 'arm', 'shock'], solids = [chassis(kind), steering(kind), sliders(), wheel(true), wheel(false), arm(), shock()]
  const at: V[] = [[0, 0, 0], [0, 0, 0], [0, 0, 0], axleFront, axleRear, [0, 0, 0], shockLow]
  const shades = bakeShade(solids, .024, .42, at)
  const out = {} as Record<BikePart, T.BufferGeometry>
  const joint: Partial<Record<BikePart, V>> = { steering: head, sliders: head, arm: swing }
  names.forEach((name, i) => {
    const g = solids[i].geometry(shades[i]), j = joint[name]
    if (j) g.translate(-j[0], -j[1], -j[2])
    g.name = 'Motocross · ' + name
    out[name] = g
  })
  return made[kind] = out
}
export const shockEnds = { low: shockLow, top: shockTop }
