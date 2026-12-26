import * as T from 'three'
import { bolts, drum, ladder, pipework, workSeat } from '../../machine-details'
import { cabGlass } from '../../machine-finish'
import { Machined, workWheel } from '../../machine-parts'
import type { Rig } from './rigs'
import { black, bright, brighten, cast, clamp, cream, dusty, hang, ink, Lenses, many, node, paint, Pattern, rubber, sides, smooth, stand, steel, Sway, type Worn } from './rigs-kit'
import { Screen } from './rigs-screen'
import { barrel, bead, drawn, hood, pane, plate, round, Shell, type Flat, type Spot } from './rigs-shell'
import type { Who } from './stage'

// The very large lorry: a snub round cab with a wide face, a deep ribbed bed and wheels as tall as Jói Afi's shoulder.
// It stands on long soft springs: they are half of what it has to say. When it stops it sighs and kneels, the red one
// flaps its mirrors and wipes once more than it needs to.

/** Inside of the bed. */
const hold = { wide: 2.7, long: 5.6, high: 1.3, floor: 1.75 } as const
const hinge = 4.3, wheel = .8, axles = [-3.0, 1.02, 2.76] as const, track = 1.19, tyre = .60
const body = paint[0]

/** The cab: broad in the belly, narrower at the roof, its nose pushed in. */
export const cab = new Shell([
  { y: .98, wide: 1.44, front: -4.42, back: -2.06, nose: .66, tail: .22 },
  { y: 1.45, wide: 1.50, front: -4.55, back: -2.04, nose: .74, tail: .24 },
  { y: 2.05, wide: 1.50, front: -4.56, back: -2.04, nose: .78, tail: .26 },
  { y: 2.50, wide: 1.46, front: -4.48, back: -2.05, nose: .76, tail: .28 },
  { y: 3.10, wide: 1.38, front: -4.32, back: -2.07, nose: .72, tail: .30 },
  { y: 3.62, wide: 1.28, front: -4.10, back: -2.11, nose: .68, tail: .34 },
  { y: 3.80, wide: 1.20, front: -3.98, back: -2.16, nose: .64, tail: .38 },
], .20)
const windscreen = { middle: [0, 3.05] as Flat, size: [2.66, .92] as Flat, round: .20 }
const window = { middle: [-3.04, 3.02] as Flat, size: [1.36, 1.00] as Flat, round: .19 }
const rear = { middle: [0, 3.05] as Flat, size: [1.7, .62] as Flat, round: .14 }
const arch = { y: .84, z: axles[0], r: .97 }

const inScreen = (x: number, y: number, z: number, s: number) => z > -3.3 ? 1 : pane(s, y, windscreen.middle, windscreen.size, windscreen.round)
const inSide = (x: number, y: number, z: number) => Math.abs(x) < .9 ? 1 : pane(z, y, window.middle, window.size, window.round)
const inRear = (x: number, y: number, z: number) => z < -2.4 ? 1 : pane(x, y, rear.middle, rear.size, rear.round)
const inArch = (x: number, y: number, z: number) => Math.abs(x) < .9 ? 1 : Math.hypot(y - arch.y, z - arch.z) - arch.r

const ahead = (points: readonly Flat[], lift = 0) => points.map(([s, y]) => cab.skin(y, s, lift))
const beside = (points: readonly Flat[], side: number, lift = 0) => points.map(([z, y]) => cab.side(y, z, side, lift))
const level = (y: number, from: number, to: number, n = 30, lift = 0): Spot[] => Array.from({ length: n + 1 }, (_, i) => cab.skin(y, from + (to - from) * i / n, lift))
const behind = (points: readonly Flat[]): Spot[] => points.map(([x, y]) => ({ at: new T.Vector3(x, y, cab.row(y).back), out: new T.Vector3(0, 0, 1) }))

/** Points along a closed line, near enough to each other to follow the belly of the cab. */
const close = (line: readonly Flat[]) => line.flatMap(([x, y], i): Flat[] => { const [u, v] = line[(i + 1) % line.length], n = Math.max(1, Math.ceil(Math.hypot(u - x, v - y) / .09)); return Array.from({ length: n }, (_, k) => [x + (u - x) * k / n, y + (v - y) * k / n]) })

function cabParts(root: T.Group) {
  const g = new Machined(), add = (hex: number, geometry: T.BufferGeometry) => g.add(hex, geometry)
  // ---- the skin, and the same skin from inside in a warm pale colour, so that a face reads before it
  const metal = (x: number, y: number, z: number, s: number) => Math.min(inScreen(x, y, z, s), inSide(x, y, z), inRear(x, y, z), inArch(x, y, z))
  add(body, cab.mesh(metal, { rows: 38 }))
  const lining = new Machined(.2)
  lining.add(cream, cab.mesh(metal, { from: 1.92, rows: 24, lift: -.055, turned: true }))
  // Rubber round every window; a rolled edge round the wheels.
  add(rubber, drawn(ahead(round(windscreen.middle, windscreen.size, windscreen.round)), plate(-.07, .022, -.030, .034, .012), true))
  add(bright, drawn(ahead(round(windscreen.middle, [windscreen.size[0] + .075, windscreen.size[1] + .075], windscreen.round + .035), .008), bead(.012, .010, 6), true))
  add(rubber, drawn(behind(round(rear.middle, rear.size, rear.round)), plate(-.07, .02, -.03, .03, .012), true))
  for (const s of sides) {
    add(rubber, drawn(beside(round(window.middle, window.size, window.round), s), plate(-.075, .020, -.026, .034, .012), true))
    const lip = Array.from({ length: 25 }, (_, i): Flat => { const a = Math.PI * (-.04 + 1.08 * i / 24); return [arch.z - arch.r * Math.cos(a), arch.y + arch.r * Math.sin(a)] }).filter(([, y]) => y > .99)
    add(body, drawn(beside(lip, s), plate(-.05, .060, -.035, .050, .034)))
    add(black, barrel(arch.r + .012, s * .74, s * 1.47, arch.y, arch.z, 0, Math.PI, 20))
    // The door: a groove all round, a fat handle, two hinges; a step under it.
    add(ink, drawn(beside(close(round([-3.03, 2.70], [1.56, 1.84], .22, 8)).map(([z, y]): Flat => [z, Math.max(y, 1.88)]), s), plate(-.02, .010, -.009, .009, .003), true))
    g.bar(bright, .022, [s * 1.535, 2.33, -2.62], [s * 1.535, 2.33, -2.40], 10)
    for (const z of [-2.63, -2.39]) g.bar(bright, .018, [s * 1.47, 2.33, z], [s * 1.54, 2.33, z], 8)
    // The bar to climb in by.
    g.pipe(bright, .020, [[s * 1.44, 2.30, -2.12], [s * 1.53, 2.34, -2.12], [s * 1.47, 3.30, -2.14], [s * 1.36, 3.34, -2.14]], 18)
  }
  // ---- the face: a cream band that ends under the lamps, a broad mouth of bars, a bumper like a sofa
  add(cream, drawn(level(2.36, -2.16, 2.16, 52), plate(-.02, .020, -.095, .095, .014)))
  for (const e of sides) add(bright, drawn(level(2.36 + e * .108, -2.17, 2.17, 52), bead(.030, .013, 8)))
  const mouth = round([0, 1.70], [1.42, .62], .26, 8)
  add(black, cab.mesh((x, y, z, s) => z > -3.4 ? -1 : -pane(s, y, [0, 1.70], [1.42, .62], .26), { from: 1.3, to: 2.1, rows: 12, lift: .008, roof: false }))
  add(bright, drawn(ahead(mouth), bead(.040, .038, 10), true))
  for (let i = -3; i <= 3; i++) { const y = 1.70 + i * .078, far = .71 - (Math.abs(i) === 3 ? .13 : Math.abs(i) === 2 ? .045 : 0); add(steel, drawn(level(y, -far + .02, far - .02, 14, .012), plate(-.01, .042, -.017, .017, .012))) }
  add(cream, drawn(level(1.13, -1.72, 1.72, 40), plate(-.06, .27, -.165, .165, .11)))
  add(rubber, drawn(level(1.13, -1.70, 1.70, 40), plate(.20, .300, -.050, .050, .03)))
  for (const s of sides) {
    // Two round eyes, each in a bowl of its own under a painted brow.
    const eye = cab.skin(1.70, s * 1.17), look = eye.out.clone().setY(0).lerp(new T.Vector3(0, 0, -1), .55).normalize(), turn = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), look)
    const bowl = (hex: number, r0: number, r1: number, from: number, to: number, n = 34) => add(hex, new T.CylinderGeometry(r1, r0, to - from, n).applyQuaternion(turn).translate(...eye.at.clone().addScaledVector(look, (from + to) / 2).toArray()))
    bowl(body, .33, .305, -.20, .085); bowl(bright, .290, .275, .08, .125); bowl(black, .235, .235, .12, .127)
    add(body, hood(eye.at, look, .345, -.05, .30))
    g.bar(ink, .05, [s * .62, 1.03, -4.70], [s * .62, 1.03, -4.90], 14); g.bar(ink, .034, [s * .62, .90, -4.88], [s * .62, 1.16, -4.88], 12)
  }
  // The visor over the windscreen, with five small lamps on the brow above it.
  add(body, drawn(level(3.60, -1.34, 1.34, 44), plate(-.03, .30, -.028, .028, .026), false, .7, t => .12 + .88 * Math.sin(Math.PI * clamp(t, .001, .999)) ** .45))
  for (let i = -2; i <= 2; i++) { const p = cab.skin(3.80, i * .40); g.bar(ink, .055, p.at.toArray(), p.at.clone().add(new T.Vector3(0, .02, -.09)).toArray(), 14) }
  // Horns on the roof.
  for (const x of [.34, .50]) { g.bar(bright, .022, [x, 4.06, -2.7], [x, 4.06, -3.25 - (x - .34)], 12); g.bar(bright, .024, [x, 4.06, -3.25 - (x - .34)], [x, 4.06, -3.42 - (x - .34)], 16, .075); g.bar(ink, .02, [x, 3.95, -3.0], [x, 4.06, -3.0], 8) }

  // ---- inside: a floor, a deep dashboard with two dials, two seats
  lining.box(rubber, [2.76, .05, 2.1], [0, 1.94, -3.08], .01)
  lining.box(body, [2.40, .30, .46], [0, 2.44, -4.02], .10)
  lining.box(black, [2.30, .30, .40], [0, 2.28, -4.00], .06)
  for (const s of sides) {
    lining.bar(cast, .105, [s * .70, 2.545, -3.812], [s * .70, 2.556, -3.784], 24); lining.bar(cream, .090, [s * .70, 2.55, -3.80], [s * .70, 2.562, -3.774], 24)
    workSeat(lining, s * .70, 2.42, -2.72, .60); lining.box(ink, [.40, .36, .40], [s * .70, 2.13, -2.72], .04)
  }
  lining.box(cream, [2.2, .05, 1.36], [0, 3.79, -3.05], .02)
  lining.finish(root, 'Inside the cab')
  // The engine under it, and the frame.
  g.box(cast, [1.30, .82, 1.9], [0, 1.46, -3.15], .08)
  for (const s of sides) g.box(ink, [.18, .34, 8.4], [s * .52, 1.30, -.05], .03)
  for (const z of [-1.55, -.5, .4, 1.9, 3.4, 4.05]) g.box(cast, [1.0, .18, .16], [0, 1.30, z], .02)
  g.bar(ink, .075, [0, .98, -2.2], [0, .84, 1.0], 16)
  // Between the wheels: a tank on each side, a step, the pipe with its flap.
  for (const s of sides) {
    drum(g, s < 0 ? steel : body, [s * 1.12, 1.02, -.90], .37, 1.42)
    for (const z of [-1.35, -.45]) g.box(ink, [.12, .10, .10], [s * .72, 1.30, z], .02)
    ladder(g, s * 1.44, .62, 1.40, -1.86, .34, 3, s)
    // Over the wheels behind, and the flaps after them.
    g.box(ink, [.62, .05, .30], [s * track, 1.62, .02], .02)
    g.box(rubber, [.62, .74, .035], [s * track, 1.02, 3.80], .01); g.box(cream, [.30, .12, .045], [s * track, .82, 3.80], .02)
    g.box(ink, [.60, .16, .18], [s * 1.12, 1.24, 4.18], .04)
  }
  bolts(g, [-.95, 1.30, 4.27], [.95, 1.30, 4.27], 6, [0, 0, 1], .02)
  g.bar(ink, .13, [1.18, 1.45, -1.62], [1.18, 2.75, -1.62], 24); g.bar(bright, .150, [1.18, 1.75, -1.62], [1.18, 2.60, -1.62], 26)
  for (let i = 0; i < 5; i++) for (let k = 0; k < 9; k++) g.box(black, [.006, .10, .03], [1.18 + .150 * Math.cos(k / 9 * 2 * Math.PI), 1.87 + i * .15, -1.62 + .150 * Math.sin(k / 9 * 2 * Math.PI)], .001)
  g.bar(bright, .075, [1.18, 2.72, -1.62], [1.18, 4.14, -1.62], 20)
  pipework(g, [[-.62, 1.50, -1.9], [-.62, 1.62, -.8], [-.62, 1.55, .4], [-.56, 1.40, 1.6]], 3, .05, [1, 0, 0], [1, 2])
  g.finish(root, 'Cab and frame')
}

function bedParts(root: T.Group) {
  const { wide, long, high } = hold, w = wide / 2, top = 1.86
  const place = node(root, 'Bed', 0, hold.floor, hinge), g = new Machined()
  g.box(ink, [wide + .20, .12, long + .10], [0, -.075, -long / 2], .03)
  for (let i = 0; i < 9; i++) g.box(ink, [wide + .16, .15, .12], [0, -.18, -.22 - i * (long - .44) / 8], .03)
  for (const s of sides) g.box(cast, [.16, .22, long - .2], [s * .52, -.24, -long / 2], .03)
  // The head: higher than the sides, its shoulders round.
  g.front(body, .10, -long - .06, [...round([0, top / 2 - .06], [wide + .34, top + .12], .34, 8).filter(([, y]) => y > .4), [-w - .17, -.10], [w + .17, -.10]], .02)
  for (const x of [-1.02, -.34, .34, 1.02]) g.box(body, [.15, top - .22, .12], [x, top / 2 - .06, -long - .15], .05)
  for (const y of [.42, 1.32]) g.box(body, [wide + .1, .13, .10], [0, y, -long - .15], .04)
  for (const s of sides) {
    // The side falls in a sweep from the head to the rim.
    const swept: Flat[] = [[-long - .08, -.10], [-long - .08, top - .12]]
    for (let i = 0; i <= 8; i++) { const t = i / 8; swept.push([-long + .06 + .42 * t, high + (top - .10 - high) * (1 - smooth(t))]) }
    swept.push([.07, high], [.09, -.10])
    g.profile(body, .075, s * (w + .042), swept.map(([z, y]) => [z, y]), .012)
    // Fat ribs, broader above, and a rim as thick as an arm.
    for (let i = 0; i < 8; i++) { const z = -.16 - i * (long - .42) / 7; g.box(body, [.13, high - .04, .17], [s * (w + .125), high / 2 - .03, z], .055); g.box(ink, [.10, .10, .13], [s * (w + .11), -.10, z], .03) }
    g.bar(body, .095, [s * (w + .095), high + .015, .07], [s * (w + .095), high + .015, -long + .46], 18)
    g.box(body, [.10, .17, long - .1], [s * (w + .115), .12, -long / 2], .05)
    // Bare and pale inside, where everything slides.
    g.box(dusty, [.012, high * .97, long * .985], [s * (w - .002), high * .5, -long / 2])
    g.box(cream, [.012, .10, .34], [s * (w + .196), .12, -.52], .004); g.box(cream, [.012, .10, .34], [s * (w + .196), .12, -long + .52], .004)
    // The hinge of the bed.
    g.bar(ink, .13, [s * .36, -.06, .03], [s * .72, -.06, .03], 20); g.bar(steel, .06, [s * .30, -.06, .03], [s * .78, -.06, .03], 14)
    // Ears that carry the gate.
    g.profile(body, .06, s * (w + .10), [[-.16, high - .05], [-.12, high + .12], [.05, high + .17], [.16, high + .12], [.14, high - .05]], .012)
    g.bar(bright, .045, [s * (w + .04), high + .10, .09], [s * (w + .17), high + .10, .09], 14)
  }
  g.box(dusty, [wide * .99, .012, long * .99], [0, .002, -long / 2])
  g.box(dusty, [wide * .98, top * .80, .012], [0, top * .46, -long - .002])
  g.finish(place, 'Bed')
  const gate = node(place, 'Gate', 0, high + .10, .09)
  const h = high + .06
  g.box(body, [wide - .02, h, .07], [0, -h / 2 - .06, 0], .025)
  for (let i = -2; i <= 2; i++) g.box(body, [.17, h - .06, .13], [i * .60, -h / 2 - .06, .06], .05)
  g.box(body, [wide - .02, .13, .13], [0, -.10, .05], .05); g.box(body, [wide - .02, .15, .13], [0, -h + .02, .05], .05)
  for (const s of sides) { g.box(body, [.10, .30, .06], [s * (w - .12), .04, 0], .02); g.box(cream, [.42, .15, .02], [s * .90, -h + .02, .118], .006) }
  g.box(dusty, [wide * .97, h * .94, .012], [0, -h / 2 - .06, -.037])
  g.finish(gate, 'Gate')
}

const pattern = new Pattern(root => {
  cabParts(root)
  bedParts(root)
  const at = node(root, 'Wheel at rest', track, wheel, axles[1]), g = new Machined(.8)
  workWheel(g, wheel, tyre, cream, 17)
  g.finish(at, 'Wheel')
  // Axles, and the leaf springs over them.
  const u = new Machined()
  for (const z of axles) {
    u.bar(cast, .10, [-track, wheel, z], [track, wheel, z], 20); u.oval(cast, [.27, .27, .26], [0, wheel, z])
    for (const s of sides) { u.bar(cast, .20, [s * (track - .34), wheel, z], [s * (track - .16), wheel, z], 22); for (let i = 0; i < 4; i++) u.box(ink, [.11, .03, 1.1 - i * .24], [s * .52, wheel + .13 + i * .033, z], .008); u.box(steel, [.15, .16, .06], [s * .52, wheel + .14, z - .09], .01); u.box(steel, [.15, .16, .06], [s * .52, wheel + .14, z + .09], .01) }
  }
  u.finish(root, 'Axles')
  // A mirror, hung from the corner of the cab: a big ear.
  const ear = new Machined(.5)
  ear.pipe(ink, .024, [[0, .30, 0], [.20, .34, -.03], [.34, .26, -.05]], 10); ear.pipe(ink, .024, [[0, -.34, 0], [.20, -.36, -.03], [.34, -.28, -.05]], 10); ear.bar(ink, .03, [0, -.40, 0], [0, .36, 0], 12)
  ear.add(body, new T.CapsuleGeometry(.150, .36, 6, 22).scale(1, 1, .46).translate(.36, 0, -.05))
  ear.add(bright, new T.CapsuleGeometry(.118, .36, 3, 22).scale(1, 1, .10).translate(.36, 0, .022))
  ear.finish(root, 'Ear')
  const helm = new Machined(.4)
  helm.add(black, new T.TorusGeometry(.27, .024, 10, 40)); helm.bar(black, .075, [0, 0, -.03], [0, 0, .035], 20)
  for (let i = 0; i < 3; i++) { const a = Math.PI / 2 + i / 3 * 2 * Math.PI; helm.bar(bright, .015, [0, 0, 0], [.26 * Math.cos(a), .26 * Math.sin(a), 0], 8) }
  helm.finish(root, 'Helm')
  // One stage of the ram, a metre long.
  const stage = new Machined(.6)
  stage.bar(bright, 1, [0, 0, 0], [0, 1, 0], 24)
  stage.finish(root, 'Ram')
}, ['Wheel', 'Ear', 'Helm', 'Ram'], parts => { brighten(parts.get('Inside the cab'), .55); brighten(parts.get('Bed'), .22); brighten(parts.get('Gate'), .22); parts.get('Ear')!.attributes.above.array.fill(3) }, 1.75)

const ram = { from: new T.Vector3(0, 1.16, -1.68), to: new T.Vector3(0, 1.30, -5.98), count: 4 }

export class BigLorry implements Rig {
  readonly root = new T.Group()
  /** What rides on the springs. */
  readonly body: T.Group
  /** Where he sits: Aron on the left of his cab, Jói on the right of his, so that both lean out of the outer window. */
  readonly seat = new T.Object3D()
  /** The middle of the steering wheel; +z of it looks at the driver. */
  readonly helm: T.Group
  /** Everything that tips and that the load lies in. Its origin is the hinge. */
  readonly bed: T.Group
  /** Inside of the bed: from the hinge forward (-z), metres. The rim is at high above the bed's floor. */
  readonly hold = hold
  /** The middle of the windscreen, outside. */
  readonly glass: T.Object3D
  /** The mouth of the exhaust pipe. */
  readonly smoke: T.Object3D
  /** Which window its driver leans out of: -1 the left one, 1 the right one. */
  readonly side: -1 | 1
  /** It has just come to a stand and lets off its brakes: for the sound. */
  onSigh?: () => void
  /** The gate has fallen shut or open: for the sound. */
  onGate?: () => void

  private readonly worn: Worn
  private readonly gate: T.Object3D
  private readonly ears: T.Group[] = []
  private readonly wheels: T.InstancedMesh
  private readonly stages: T.InstancedMesh
  private readonly lamps: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>
  private readonly pane: Screen
  private readonly glazing: T.Material
  private readonly windows: T.Mesh
  private readonly sink = new Sway(0, 12.5, .20, -.38, .30)
  private readonly nod = new Sway(0, 11, .20, -.10, .10)
  private readonly lean = new Sway(0, 9.5, .22, -.09, .09)
  private readonly flat = new Sway(0, 26, .30, -.35, 1)
  private readonly swing = new Sway(0, 7, .16, -1.7, .02)
  private readonly flap = [new Sway(0, 15, .17), new Sway(0, 15, .17)] as const
  private weight = 0
  private raised = 0
  private let = false
  private folded = 0
  private gone = 0
  private speed = 0
  private was = 0
  private time = 0
  private quiet = 9
  private rolled = false
  private hanging = 0
  private wiping = -1
  private strokes = 0
  private readonly m = new T.Matrix4()
  private readonly q = new T.Quaternion()
  private readonly p = new T.Vector3()
  private readonly s = new T.Vector3()
  private readonly to = new T.Vector3()

  constructor(readonly who: Who) {
    const { root } = this, worn = this.worn = pattern.take(who), { coat } = worn
    root.name = who ? 'Moka · red lorry' : 'Moka · blue lorry'
    this.side = who ? 1 : -1
    const sprung = this.body = node(root, 'On the springs')
    hang(root, 'Axles', worn.wear('Axles'), coat)
    hang(sprung, 'Cab and frame', worn.wear('Cab and frame'), coat)
    hang(sprung, 'Inside the cab', worn.wear('Inside the cab'), coat)
    // Faces come first: half of the sky in it, and hardly any green.
    const glazing = cabGlass(), compile = glazing.onBeforeCompile
    glazing.opacity = .13; glazing.customProgramCacheKey = () => 'moka-glass'
    glazing.onBeforeCompile = (shader, renderer) => { compile.call(glazing, shader, renderer); shader.fragmentShader = shader.fragmentShader.replace('float shine = max(', 'totalSpecular *= .45;\n    float shine = max(') }
    this.glazing = glazing
    const panes = this.windows = new T.Mesh(cab.mesh((x, y, z, s) => -Math.min(inScreen(x, y, z, s), inRear(x, y, z)), { from: 2.5, to: 3.6, rows: 16, lift: -.02, roof: false }), this.glazing)
    panes.geometry.deleteAttribute('wear'); panes.name = 'Windows'; panes.renderOrder = 2
    sprung.add(panes)
    this.pane = new Screen(cab, windscreen, this.side)
    sprung.add(this.pane.root)
    for (const [i, s] of sides.entries()) {
      const at = cab.side(3.02, -4.02, s).at, ear = node(sprung, 'Mirror', at.x, at.y, at.z), m = hang(ear, 'Mirror', worn.wear('Ear'), coat)
      // The other one is the same ear turned about: its arms are alike above and below.
      if (s < 0) m.scale.x = -1
      this.ears[i] = ear
    }
    this.seat.name = 'Seat'; this.seat.position.set(this.side * .70, 2.475, -2.72); sprung.add(this.seat)
    const helm = this.helm = node(sprung, 'Steering wheel', this.side * .70, 2.70, -3.42)
    helm.rotation.set(-.62, 0, 0, 'YXZ')
    hang(helm, 'Rim', worn.wear('Helm'), coat)
    const front = cab.skin(3.05, 0, .02).at
    this.glass = node(sprung, 'Glass', front.x, front.y, front.z)
    this.smoke = node(sprung, 'Exhaust', 1.18, 4.2, -1.62)
    const bed = this.bed = node(sprung, 'Bed', 0, hold.floor, hinge)
    hang(bed, 'Bed', worn.wear('Bed'), coat)
    this.gate = node(bed, 'Gate', 0, hold.high + .10, .09)
    hang(this.gate, 'Gate', worn.wear('Gate'), coat)
    this.wheels = many(root, 'Wheels', worn.wear('Wheel'), coat, 6, 5)
    this.stages = many(sprung, 'Ram', worn.wear('Ram'), coat, ram.count, 9)
    const lenses = new Lenses()
    for (const s of sides) {
      const eye = cab.skin(1.70, s * 1.17), look = eye.out.clone().setY(0).lerp(new T.Vector3(0, 0, -1), .55).normalize()
      lenses.add(eye.at.clone().addScaledVector(look, .125), look, .235, 0xfff3d2, 0xe2b766, .28)
      for (const [x, hex, rim] of [[1.30, 0xff3a22, 0x8a0d08], [1.08, 0xffa01e, 0xa04a06]] as const) lenses.add(new T.Vector3(s * x, 1.24, 4.275), new T.Vector3(0, 0, 1), .07, hex, rim)
    }
    for (let i = -2; i <= 2; i++) lenses.add(cab.skin(3.80, i * .40).at.add(new T.Vector3(0, .02, -.092)), new T.Vector3(0, 0, -1), .046, 0xffb545, 0xc06a10, .5)
    this.lamps = lenses.finish(sprung, 'Lamps')
    this.update(0, 0, 0)
  }

  /** 0 down to 1 at 50 degrees; the tail gate opens only when let is true. */
  tip(amount: number, let_: boolean) { this.raised = clamp(amount); if (let_ !== this.let) { this.let = let_; this.swing.v -= let_ ? 5 : -3 } }
  /** Springs: a push downwards, metres a second: 2.4 sinks 14 cm, 6 goes down to the stops. Negative throws it up. ahead: 1 lands on the front wheels, -1 on the rear ones. */
  bump(down: number, ahead = -.4) {
    this.sink.v -= down; this.nod.v -= down * ahead * .16
    if (down > 1) { this.flat.v += down * 3.2; for (const f of this.flap) f.v += down * 1.1; this.swing.v -= Math.min(2, down * .35) }
  }
  /** How far the springs are down now, metres. */
  get sag() { return -this.sink.x }
  /** What it carries, 0 empty to 1 full: the springs stand by it. */
  carry(share: number) { this.weight = clamp(share) }
  /** 0 out, 1 folded back against the cab. */
  fold(mirrors: number) { this.folded = clamp(mirrors) }
  /** All wheels off the ground, 0 to 1: they hang down on their springs. */
  float(amount: number) { this.hanging = clamp(amount) }
  /** The windscreen: a dollop on it (0 to 1), and one sweep of the wipers, 0 to 1. */
  screen(dirt: number, sweep: number) { this.wiping = -1; this.pane.draw(dirt, sweep) }
  /** The whole joke by itself: it lands, .4 s of nothing, the wipers cut two fans, the rest lets go. 2.6 s, the red one a polite sweep more. */
  flapped() { this.wiping = 0; this.strokes = this.who ? 3 : 2 }
  /** True while that runs. */
  get wipes() { return this.wiping >= 0 }

  /** metres: how far it rolled in this step, backwards negative. steer: -1 left to 1 right. */
  update(dt: number, metres: number, steer: number) {
    const { sink, nod, lean, flat } = this
    this.time += dt; this.gone += metres
    if (dt > 0) {
      const now = metres / dt
      this.speed += (now - this.speed) * (1 - Math.exp(-dt * 12))
      const push = clamp((this.speed - this.was) / dt, -9, 9); this.was = this.speed
      // It comes to a stand: a sigh, and it kneels on its front springs.
      if (Math.abs(this.speed) > 1.2) this.rolled = true
      this.quiet += dt
      if (this.rolled && Math.abs(this.speed) < .12) { this.rolled = false; this.quiet = 0; this.onSigh?.() }
      const kneel = smooth(this.quiet, .05, .30) * (1 - smooth(this.quiet, .85, 1.75)), idle = .0016 * Math.sin(this.time * 57) + .0011 * Math.sin(this.time * 43)
      sink.step(-.12 * this.weight - .07 * kneel + .24 * this.hanging, dt)
      nod.step(.010 * this.weight + .0075 * push - .052 * kneel, dt)
      lean.step(clamp(steer * this.speed * .007, -.06, .06), dt)
      flat.step(.12 * this.weight * (1 - this.hanging) + .04 * kneel, dt)
      const open = this.raised * .87
      const shut = this.let ? -(open + .42 * smooth(this.raised, .1, .5)) : 0, before = this.swing.x
      this.swing.step(shut, dt)
      if (!this.let && this.swing.x > 0) this.swing.x = 0
      if (!this.let && before < -.01 && this.swing.x > -.01) this.onGate?.()
      for (const [i, f] of this.flap.entries()) f.step(1.12 * this.folded + (this.who ? .10 : .03) * kneel * Math.sin(this.time * 17 + i), dt)
      if (this.who && this.quiet < 1.6 && this.quiet > .5) for (const f of this.flap) f.v += Math.sin((this.quiet - .5) * 2 * Math.PI * 3) * 26 * dt
      if (this.wiping >= 0) this.wipe(dt)
      this.body.position.y = sink.x + idle * (1 - Math.min(1, Math.abs(this.speed)))
    }
    this.body.rotation.set(nod.x, 0, -lean.x)
    this.bed.rotation.x = this.raised * .87
    this.gate.rotation.x = this.swing.x
    this.ears[0].rotation.y = this.flap[0].x; this.ears[1].rotation.y = -this.flap[1].x
    this.helm.rotation.z = -steer * 1.5
    for (let i = 0; i < 6; i++) stand(this.wheels, i, (i & 1 ? 1 : -1) * track, axles[i >> 1], wheel, this.gone, i < 2 ? -steer * .42 : 0, this.flat.x)
    // The ram: as many pieces as it needs, each thinner than the one it comes out of.
    const { to, p } = this, turn = this.bed.rotation.x, c = Math.cos(turn), n = Math.sin(turn)
    to.set(0, hold.floor + ram.to.y * c - ram.to.z * n, hinge + ram.to.y * n + ram.to.z * c).sub(ram.from)
    const long = to.length(); to.divideScalar(long)
    this.q.setFromUnitVectors(p.set(0, 1, 0), to)
    const each = Math.max(1.86, long / ram.count + .06)
    for (let i = 0; i < ram.count; i++) {
      const start = (long - each) * i / (ram.count - 1), r = .150 - i * .026
      this.stages.setMatrixAt(i, this.m.compose(p.copy(ram.from).addScaledVector(to, start), this.q, this.s.set(r, each, r)))
    }
    this.stages.instanceMatrix.needsUpdate = true
  }
  private wipe(dt: number) {
    const t = this.wiping += dt, land = smooth(t, 0, .09), begin = .46, each = .62, n = this.strokes
    const k = (t - begin) / each, i = Math.floor(k), polite = this.who && i === n - 1
    const part = k < 0 || i >= n ? 0 : polite ? .5 - Math.abs(k - i - .5) * .62 : k - i
    // What the blades did not reach lets go as soon as they are on their way down.
    const rest = 1 - smooth(t, begin + .55 * each, begin + 1.55 * each)
    // Past its size and back, as everything that lands.
    const wobble = t < .5 ? .10 * Math.exp(-t * 9) * Math.sin(t * 34) : 0
    this.pane.draw(clamp(land * rest + wobble * rest), polite && part > 0 && part < .19 ? 0 : clamp(part))
    if (t > begin + n * each && rest <= 0) { this.wiping = -1; this.pane.draw(0, 0) }
  }
  /** Gives back what is its own. Whoever hung a load or a driver on it takes that away himself. */
  dispose() {
    this.pane.dispose(); this.worn.give(); this.windows.geometry.dispose(); this.glazing.dispose()
    this.lamps.geometry.dispose(); this.lamps.material.dispose(); this.wheels.dispose(); this.stages.dispose()
    this.root.removeFromParent()
  }
}
