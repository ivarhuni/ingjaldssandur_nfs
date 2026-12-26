import { aheadSteps } from './ahead'
import { lundiBody } from './lundi'
import { coachOf } from './coachwork'
import { modelledBody } from './coachwork-body'
import { toggiBody } from './toggi'
import { vehicleDetail } from './vehicle-detail'
import { cx30Hood, cx30Shoulder, fitCX30 } from './cx30'
import * as THREE from 'three'
import type { Car, Tune, Vehicle, VehicleModel } from './types'
import { roverBody } from './land-rover'
import { drain, type Steps } from './steps'
import { tractorSteps } from './tractor'
import { motorbikeSteps } from './motorbike'
import { makeWheel, setWheelSpeed } from './wheel'
import { forgeSteps, forgeWheel } from './forged-wheel'
import { SprungBody, springsFor, springsOf, type BodyLoad } from './sprung-body'
import { Rearing } from './rearing'
import { Suspension } from './suspension'
import { addGround } from './body-ground'
import type { Cabin } from './cabin-glass'
import { finishPanels, type Wing } from './vehicle-finish'
import { lampGlow } from './body-glow'
import { makeRearWiper } from './rear-wiper'
import { roadExhaust } from './road-exhaust'
import { rearSignature } from './road-signatures'
import { brakeDuct, valance } from './road-valance'
import { fitBlade, fitSpoiler } from './road-spoilers'
import { lampSteps, roadLamps, lens, lensUV } from './road-lamps'
import { lampKind } from './vehicle-light'
import { makeExhaust } from './exhaust'
import { BodyMesh, clamp, mix, smooth, type P } from './body-mesh'
import { atlas, brandUV, makeLivery, sideUV, topUV } from './body-livery'

// Silhouette stations in metres. Glass endpoints follow the outer A and C/D
// pillars, independently of axle positions and the width at the gutters.
const bodies = {
  //           long, wide, high, belt, axle1, axle2, tyre, cowl, roof1, roof2, deck, gutter, no.
  cx30:     [4.405, 1.89, 1.46, .958, -1.30, 1.36, .353, -.825,-.106, 1.37, 1.998,.713, '30'],
  cx3:      [4.274, 1.82, 1.42, .935, -1.23, 1.34, .334, -.889,-.148, 1.40, 1.916,.676, '03'],
  volvo:    [4.785, 1.82, 1.43, .876, -1.41, 1.24, .312, -.930,-.412, 1.98, 2.195,.735, '24'],
  lancer:   [4.294, 1.78, 1.31, .833, -1.27, 1.23, .303, -.903,-.228, .702, 1.45, .655, '95'],
  legacy01: [4.714, 1.82, 1.41, .897, -1.36, 1.29, .323, -.898,-.226, 1.68, 2.174,.696, '01'],
  legacy03: [4.656, 1.84, 1.34, .882, -1.35, 1.32, .322, -.965,-.209, .821, 1.60, .685, '23'],
  corolla:  [4.318, 1.75, 1.36, .843, -1.27, 1.20, .302, -.932,-.263, .764, 1.51, .664, '98'],
} as const
const sides = [-1, 1] as const
const tau = 2 * Math.PI

export const makeVehicle = (car: Car, tune: Tune): VehicleModel => drain(vehicleSteps(car, tune))

/** The same build with a pause every few panels. */
export function* vehicleSteps(car: Car, tune: Tune): Steps<VehicleModel> {
  const vehicle = yield* bodySteps(car, tune)
  vehicle.lamps.kind = lampKind(car.id)
  return vehicle
}
function* bodySteps(car: Car, tune: Tune): Steps<VehicleModel> {
  if (!car.id.startsWith('massey')) yield* aheadSteps('prints', lampSteps(), 'print of the lamps')
  if (car.id === 'lundi') return yield* finishRoadCar(car,tune,yield* lundiBody(car,tune))
  if (car.id === 'toggi') return yield* finishRoadCar(car,tune,yield* toggiBody(car,tune))
  if (car.id === 'motorbike') return yield* motorbikeSteps(car, tune)
  if (car.id === 'rover') return yield* finishRoadCar(car, tune, yield* roverBody(car, tune))
  if (car.id.startsWith('massey')) return yield* tractorSteps(car, tune)
  const id = car.id as keyof typeof bodies, coach = coachOf(id)
  if (coach) return yield* finishRoadCar(car, tune, yield* modelledBody(car, tune, coach, bodies[id][12]))
  const [length, width, height, belt, front, rear, r, cowl, roofF, roofR, deck, gutter, number] = bodies[id]
  const boxy = id === 'volvo'
  const mazda = id === 'cx30' || id === 'cx3'
  const wagon = boxy || id === 'legacy01'
  const hatch = wagon || mazda
  const subaru = id === 'legacy01' || id === 'legacy03'
  const rally = tune.kit === 'rally'
  const W = width / 2, N = -length / 2, T = length / 2
  const floor = rally ? .195 : .143
  const root = new THREE.Group()
  root.name = car.make + ' ' + car.model
  const shell = new THREE.Group()
  root.add(shell)
  const g = new BodyMesh()
  const glow = lampGlow(shell)
  const pbr = (name: string, color: string, roughness: number, metalness: number) =>
    new THREE.MeshStandardMaterial({ name, color, roughness, metalness, side: THREE.DoubleSide })
  const lit = (name: string, color: string) =>
    new THREE.MeshBasicMaterial({ name, color, side: THREE.DoubleSide, toneMapped: false })
  yield
  const livery = makeLivery(car, tune, number)
  yield
  // Keep a dark metallic base under a separate glossy highlight, including the wrapped panels.
  const painted = (name: string, color: string, roughness: number, metalness: number) =>
    car.id === 'cx30' && tune.paint === car.paint
      ? new THREE.MeshPhysicalMaterial({ name, color, side: THREE.DoubleSide, roughness: .27,
        metalness: .49, clearcoat: .86, clearcoatRoughness: .17, specularIntensity: .62 })
      : pbr(name, color, roughness, metalness)
  const paint = painted('Bodywork', tune.paint, .24, .35)
  const vinyl = painted('Motorsport wrap', livery ? '#ffffff' : tune.paint, .265, .31)
  vinyl.map = livery
  const decals = lit('Lettering', '#ffffff')
  decals.map = livery
  decals.alphaTest = .45
  const carbon = pbr('Clear-coated carbon', '#191e26', .285, .47)
  const black = pbr('Recesses', '#080a11', .84, .08)
  const rubber = pbr('Lower trim', '#22262d', .55, .18)
  const glass = pbr('Privacy glass', '#0d1c2d', .155, .51)
  glass.envMapIntensity = .71
  const chrome = pbr('Polished alloy', '#bccbd9', .19, .81)
  const accent = pbr('Accent', tune.accent, .26, .3)
  const redLens = pbr('Red lens', '#510b16', .19, .27)
  redLens.emissive.set('#300108')
  const lights = roadLamps(boxy, glow.taillights)
  const { tail, stop, headlight, amber } = lights
  redLens.map = stop.map
  if (boxy) glow.headlights.color.setHex(0xffedc4)
  const neon = lit('Sill LEDs', tune.accent)
  const darkSide = (side: number): P => [side, 0, 0]
  const endN = (end: number): P => [0, 0, end]
  const shoulder = (z: number) => belt +
    (boxy ? .012 : .055) * (smooth((z - cowl) / (deck - cowl)) - .4)
    - (boxy ? .043 : mazda ? .119 : .087) * smooth((cowl - z) / (cowl - N))
    - (boxy ? .003 : .028) * smooth((z - deck) / (T - deck))
  const shoulderWidth = (z: number, t: number) => {
    const dz = Math.min(Math.abs(z - front), Math.abs(z - rear))
    const flare = Math.exp(-(dz ** 2) * 5.7)
    const tip = clamp(1 - (T - Math.abs(z)) / (boxy ? .20 : .44))
    const taper = (boxy ? .028 : .094) * (.28 * tip ** 2 + .72 * tip ** 6)
    const upper = smooth((t - .825) / .175)
    return W - taper - .046 + (.035 + .035 * Math.sin(t * Math.PI)) * flare
      - .028 * (1 - smooth(t / .32)) + .013 * smooth((t - .52) / .24)
      - upper * (boxy ? .023 : .047) - .011 * Math.exp(-(((t - .64) / .065) ** 2))
  }
  const bow = (e: number, x: number, t: number) => {
    const a = Math.abs(x / (W - .061))
    const cheek = e > 0 && !boxy ? .037 * smooth((t - .35) / .099)
      * smooth((.684 - t) / .107) * smooth((.451 - a) / .144) : 0
    const bumper = !boxy ? .042 * Math.exp(-(((t - .312) / .135) ** 2)) : 0
    return (boxy ? .075 : .245) * (a ** 6 + a ** 2 * .23) + cheek - bumper
      + (boxy ? .023 : .058) * (smooth((t - .74) / .26) + smooth((.27 - t) / .27))
  }
  function realZ(z: number, x: number, t: number) {
    if (Math.abs(z) < T - .47) return z
    // Use the width at the fascia throughout the corner. Sampling bow at
    // the flared wing can otherwise fold the sheet back onto itself.
    const endX = x / shoulderWidth(z, t) * shoulderWidth(Math.sign(z) * T, t)
    return z - Math.sign(z) * bow(z, endX, t) * smooth((Math.abs(z) - T + .47) / .47)
  }
  function sidePoint(s: number, z: number, t: number, out = 0): P {
    const x = s * shoulderWidth(z, t)
    return [x + s * (out + (id === 'cx30' ? cx30Shoulder(z, t) : 0)), mix(floor, shoulder(z), t), realZ(z, x, t)]
  }
  function topPoint(x: number, z: number): P {
    const crown = (boxy ? .026 : .046) * (1 - x ** 4)
    const ridge = (boxy ? 0 : .022) * Math.exp(-(((Math.abs(x) - .78) / .14) ** 2))
      * smooth((cowl - z) / .4) * smooth((1 - Math.abs(x)) / .15)
    const px = x * shoulderWidth(z, 1)
    return [px, shoulder(z) + crown + ridge + (id === 'cx30' ? cx30Hood(x, z) : 0), realZ(z, px, 1)]
  }
  function face(e: number, x: number, t: number, out = 0): P {
    const z = e * T
    const px = x * shoulderWidth(z, t)
    return [px, mix(floor, shoulder(z), t), z + e * (out - bow(e, px, t))]
  }
  const zUV = (z: number) => (z - N) / length
  // Allow the outside shoulder to compress at full steering lock.
  const archRadius = r + (rally ? .054 : .035)
  const archTrims = mazda || rally
  const sideHeight = (z: number, v: number) => {
    const axis = (r - floor) / (shoulder(z) - floor)
    return v <= .25 ? 4 * v * axis : mix(axis, 1, (4 * v - 1) / 3)
  }
  const opening = (axle: number, a: number, radius = archRadius) => {
    const z = axle - radius * Math.cos(a)
    const y = r + radius * Math.sin(a)
    return [z, (y - floor) / (shoulder(z) - floor)]
  }
  // Cut the tyre apertures into the shell. Same samples on the rolled lip,
  // liner and body keep these edges watertight, even on the shorter overhangs.
  const stations: number[] = [N]
  for (const s of sides) {
    for (const [a, b] of [[N, front - archRadius], [front + archRadius, rear - archRadius], [rear + archRadius, T]]) {
      yield
      const n = Math.ceil((b - a) * (a === N || b === T ? 24 : 12))
      g.grid(vinyl, n, 20, (u, v) => sidePoint(s, mix(a, b, u), sideHeight(mix(a, b, u), v)),
        (u, v) => sideUV(s, zUV(mix(a, b, u)), sideHeight(mix(a, b, u), v)))
      if (s === 1) for (let i = 1; i <= n; i++) stations.push(mix(a, b, i / n))
      const trim = (u: number, v: number) => sidePoint(s, mix(a, b, u), v * (mazda ? .145 : .073), .009 + .01 * (1 - v))
      g.grid(rubber, n, 3, trim)
      g.grid(accent, n, 1, (u, v) => sidePoint(s, mix(a, b, u), .01 + .024 * v, .022))
    }
    for (const axle of [front, rear]) {
      yield
      const arc = vehicleDetail(22, 30, 40)
      g.grid(vinyl, arc, 15, (u, v) => {
        const [z, t] = opening(axle, Math.PI * u)
        return sidePoint(s, z, mix(t, 1, v))
      }, (u, v) => {
        const [z, t] = opening(axle, Math.PI * u)
        return sideUV(s, zUV(z), mix(t, 1, v))
      })
      const frame = (u: number, v: number, out: number) => {
        const [z, t] = opening(axle, Math.PI * u, archRadius + v * (archTrims ? .059 : .033))
        return sidePoint(s, z, t, out)
      }
      g.grid(archTrims ? rubber : paint, arc, 3, (u, v) => frame(u, v, .008 + .017 * (1 - v)))
      g.grid(black, arc, 1, (u, v) => frame(u, 0, mix(.025, -.285, v)))
      // Seal the back of the wheel well so the opposite door is never
      // visible through the gap above a loaded tyre.
      g.grid(black, arc, 1, (u, v) => {
        const p = frame(u, 0, -.285)
        return v ? [p[0] - s * .024, floor, p[2]] : p
      })
      for (const edge of [0, 1]) {
        const a = frame(edge, 0, .025), b = frame(edge, 1, .008)
        const low = (p: P): P => [p[0] - s * .024, floor, p[2]]
        g.quad(archTrims ? rubber : paint, a, b, low(b), low(a))
        const d = frame(edge, 0, -.285)
        g.quad(black, a, d, low(d), low(a))
      }
      if (s === 1) for (let i = 1; i <= arc; i++) stations.push(opening(axle, Math.PI * i / arc)[0])
      if (rally) g.box(black, [s * (W - .13), .19, axle + archRadius + .014], .247, .304, .016)
    }
    const start = front + archRadius, end = rear - archRadius
    g.beam(carbon, [s * (W - .064), floor, start], [s * (W - .064), floor, end], .135, .061)
    if (tune.neon) g.beam(neon, [s * (W - .02), floor - .032, start], [s * (W - .02), floor - .032, end], .021, .018)
  }
  stations.sort((a, b) => a - b)
  const station = (v: number) => stations[Math.round(v * (stations.length - 1))]
  const across = vehicleDetail(24, 30, 36)
  yield
  g.grid(vinyl, across, stations.length - 1, (u, v) => topPoint(2 * u - 1, station(v)),
    (u, v) => topUV(2 * u - 1, zUV(station(v))))
  for (const e of sides) {
    yield
    g.grid(paint, across, 20, (u, v) => face(e, u * 2 - 1, sideHeight(e * T, v)))
    g.grid(paint, across, 1, (u, v) => v ? topPoint(u * 2 - 1, e * T) : face(e, u * 2 - 1, 1))
  }
  g.box(black, [0, .32, 0], width - .58, .39, length - .26)

  // The same parametric cabin supports a blunt estate tail, fast sedan glass
  // and a steeply raked crossover hatch. Curved edges are shared by each pane.
  function cab(s: number, u: number, v: number, out = 0): P {
    const z0 = mix(cowl, deck, u), z1 = mix(roofF, roofR, u)
    const blend = v - (boxy ? .035 : .095) * Math.sin(v * Math.PI)
    const z = mix(z0, z1, blend)
    const crown = (boxy ? .014 : .054) * (1 - (2 * u - 1) ** 2)
    const y = mix(shoulder(z) - .004, height - (boxy ? .049 : .103) + crown, v)
      + (boxy ? .01 : .047) * Math.sin(v * Math.PI)
    const x = mix(shoulderWidth(z, 1) * .954, gutter, v)
      + (boxy ? .008 : .026) * Math.sin(v * Math.PI)
    return [s * (x + out), y, realZ(z, x, 1)]
  }
  function roof(x: number, u: number): P {
    const [w, y, z] = cab(1, u, 1)
    return [x * w, y + (boxy ? .034 : .056) * (1 - x ** 4),
      z + (2 * u - 1) * (1 - x * x) * (boxy ? .024 : .094)]
  }
  function screen(e: number, x: number, v: number, out = 0): P {
    const [w, y, z] = cab(1, e > 0 ? 1 : 0, v)
    const f = 1 - x * x
    const camber = mix(.042, boxy ? .034 : .056, v)
    const bend = boxy ? .024 : mix(e > 0 ? .075 : .142, .094, v)
    return [x * w, y + (1 - x ** 4) * camber + out * .7, z + e * (f * bend + out)]
  }
  const aft = boxy ? .958 : id === 'cx30' ? .869 : hatch ? .898 : .913
  function windowAt(u: number, v: number, border: number): [number, number] {
    const frontAngle = (1 - v) * (mazda ? .064 : .034) + (v ** 9) * .02
    const rearAngle = (1 - v) * (mazda ? .038 : .009) + (v ** 7) * .032
    const rise = (mazda ? .151 : .022) * smooth((u - .71) / .29)
    return [mix(.024 + frontAngle + border, aft - rearAngle - border, u),
      mix(.075 + rise + border * 4, .925 - border * 4, v)]
  }
  function paneAt(e: number, u: number, v: number, edge: number): [number, number] {
    const post = e > 0 ? (boxy ? .084 : .162) : .069
    return [(u * 2 - 1) * (1 - post - edge - v ** 10 * .034 - (1 - v) ** 8 * .032),
      mix((e > 0 ? .097 : .053) + edge, .944 - edge, v)]
  }
  const roofSteps = vehicleDetail(18, 24, 30)
  const pillar = boxy ? .064 : hatch ? .168 : .223
  const pillarU = (base: number, top: number, t: number) =>
    (mix(base, top, t) - mix(cowl, roofF, t)) / (mix(deck, roofR, t) - mix(cowl, roofF, t))
  const pillars = [[pillar, pillar + .083, .094], [wagon ? 1.073 : .945, wagon ? 1.112 : .827, wagon ? .086 : .035]]
  // Reserve the second UV tile for full panes. The same material also
  // covers small unmapped parts like the lens cups and exhaust tips.
  const paneUV = (u: number, v: number): [number, number] => [1 + u, v]
  g.grid(vinyl, roofSteps, roofSteps, (u, v) => roof(2 * u - 1, v), (u, v, p) => topUV(2 * u - 1, zUV(p[2])))
  for (const s of sides) {
    yield
    g.grid(paint, 24, 9, (u, v) => cab(s, u, v))
    const windowPoint = (u: number, v: number, out: number, border: number): P => {
      const [alongGlass, upGlass] = windowAt(u, v, border)
      return cab(s, alongGlass, upGlass, out)
    }
    g.grid(black, 24, 8, (u, v) => windowPoint(u, v, .007, 0))
    g.grid(glass, 24, 8, (u, v) => windowPoint(u, v, .012, .009), paneUV)
    g.tube(chrome, t => windowPoint(t, 0, .014, .001), 24, .0065, darkSide(s), 4)
    for (const [base, top, thickness] of pillars) {
      if (!hatch && base > .7) continue
      g.grid(carbon, 2, 9, (u, v) => {
        const h = mix(.073, .923, v)
        const d = (u - .5) * thickness
        return cab(s, pillarU(base + d, top + d, h), h, .018)
      })
    }
    g.tube(carbon, t => cab(s, t, 1, .001), 18, .009, darkSide(s))
    for (const [z, foot] of [[cowl + .116, front + archRadius + .105], [pillar, pillar - .07], [1.06, rear - archRadius - .087]]) {
      g.tube(black, t => {
        const q = mix(foot, z, smooth((t - .38) / .52))
        const v = mix(.133, .995, t)
        return sidePoint(s, q, v, .004)
      }, 17, .0046, darkSide(s), 4)
    }
    yield
    for (const z of [pillar - .15, .835]) {
      g.oval(carbon, sidePoint(s, z, .806, .002), .016, .023, .093)
      g.oval(boxy ? black : paint, sidePoint(s, z, .818, .018), .018, .014, .085)
    }
    const mount = cab(s, .108, .117, .012)
    const mirror: P = [s * (W + .084), mount[1] + .061, mount[2] + .027]
    g.beam(black, mount, mirror, .057, .046, .77)
    g.oval(carbon, mirror, .112, .057, .079)
    g.oval(accent, [mirror[0], mirror[1] + .022, mirror[2] - .008], .11, .042, .077)
    g.oval(chrome, [mirror[0], mirror[1], mirror[2] + .05], .094, .047, .023)
    if (wagon || id === 'cx3') {
      for (const u of [.12, .84]) {
        const p = roof(s * .82, u)
        g.box(black, p, .055, .08, .226)
      }
      g.tube(carbon, u => {
        const [x, y, z] = roof(s * .82, mix(.07, .89, u))
        return [x, y + .046, z]
      }, 14, .023, [1, 0, 0], 7)
    }
    // Bonnet cut lines, leading up to the cowl.
    g.tube(black, u => {
      const [x, y, z] = topPoint(s * mix(.698, .896, u), mix(N, cowl, u))
      return [x, y + .002, z]
    }, 18, .0042, [0, 1, 0], 4)
    if (boxy) {
      g.tube(rubber, u => sidePoint(s, mix(N + .055, T - .175, u), .894, .011), 48, .016, darkSide(s))
      g.tube(chrome, u => sidePoint(s, mix(N + .061, T - .181, u), .907, .024), 48, .004, darkSide(s), 4)
      for (let k = 0; k < 4; k++) {
        g.grid(black, 6, 1, (u,v) => sidePoint(s, T - .61 + .316 * u, .927 + k * .018 + .011 * v, .006))
      }
    }
  }
  for (const e of sides) {
    yield
    const rearward = e > 0
    const screenPane = (u: number, v: number, d: number, edge: number) => {
      const [x, t] = paneAt(e, u, v, edge)
      return screen(e, x, t, d)
    }
    g.grid(paint, 20, 8, (u, v) => screen(e, 2 * u - 1, v))
    g.grid(black, 20, 8, (u, v) => screenPane(u, v, .008, 0))
    g.grid(glass, 20, 8, (u, v) => screenPane(u, v, .015, .024), paneUV)
    if (!rearward) {
      g.grid(decals, 18, 2, (u, v) => screenPane(1 - u, mix(.767, .976, v), .019, .014),
        (u, v) => atlas(531 + 988 * u, 894 - v * 113))
      for (const s of sides) {
        g.tube(black, t => screen(e, s * .43 + (t - .5) * .646, .135 - .068 * t, .023), 8, .008, endN(e))
      }
    } else {
      if (!hatch) for (let i = 0; i < 7; i++) {
        g.grid(carbon, 12, 1, (u, v) => screenPane(.06 + .88 * u, .115 + i * .112 + v * .004, .018, .034))
      }
      if (boxy) {
        for (const side of sides) {
          g.tube(chrome, t => screenPane(t, side > 0 ? 1 : 0, .01, .006), 20, .003, endN(e), 4)
          g.tube(chrome, t => screenPane(side > 0 ? 1 : 0, t, .01, .006), 10, .003, endN(e), 4)
          g.beam(chrome, roof(.62 * side, .981), screen(1, .62 * side, .946, .027), .064, .024)
          g.box(rubber, screen(1, .62 * side, .988, .023), .072, .016, .036)
        }
        g.grid(black, 6, 1, (u, v) => screen(e, (u - .5) * .266, .121 + .122 * v, .019))
      }
      if (id === 'cx30') {
        // The roof spoiler and the optional race wing are separate pieces.
        const lip = (u: number, v: number, dy: number): P => {
          const x = 2 * u - 1
          const p = screen(1, x * (.93 - .058 * v), .949, .015)
          return [p[0], p[1] + .015 + dy - .024 * x ** 6, p[2] + .145 * v * (1 - .28 * x ** 4)]
        }
        for (const d of [0, -.042]) g.grid(carbon, 18, 1, (u, v) => lip(u, v, d))
        g.grid(black, 18, 1, (u, v) => lip(u, 1, -.042 * v))
        g.grid(stop, 12, 1, (u, v) => lip(.347 + .306 * u, 1.014, -.034 + .023 * v),
          (u, v) => lensUV(lens.diodes, u, v))
        for (const t of [0, 1]) {
          const side = 2 * t - 1
          g.grid(carbon, 1, 1, (u, v) => lip(t, u, -.042 * v))
          g.grid(black, 2, 9, (u, v) => {
            const top = lip(t, u, -.042 * u)
            const p = screen(1, side * (.835 + .055 * v - u * (.008 + .06 * v)), .154 + .795 * v, .024)
            const k = v ** 5
            return [mix(p[0], top[0], k), mix(p[1], top[1], k), mix(p[2], top[2], k)]
          })
        }
      } else {
        const centre = boxy ? .139 : .855, span = boxy ? .215 : .524, h = boxy ? .084 : .04
        g.grid(boxy ? tail : stop, 8, 1, (u, v) => screen(e, (u - .5) * span, centre + h * v, .021),
          (u, v) => lensUV(boxy ? lens.fluted : lens.diodes, u, v))
      }
    }
  }
  // Panels on the fascia follow its compound curve. The centre stays flatter
  // for the plate while the outboard lamps roll around the corner.
  const panel = (mat: THREE.Material, e: number, depth: number, from: number, to: number,
    low: number | ((x: number) => number), high: number | ((x: number) => number), cols = 16,
    tile = mat === stop ? lens.diodes : mat === tail || mat === headlight ? lens.ribbon : mat === amber ? lens.prism : 0) =>
    g.grid(mat, cols, 3, (u, v) => {
      const x = mix(from, to, u)
      const l = typeof low === 'number' ? low : low(x)
      const h = typeof high === 'number' ? high : high(x)
      return face(e, x, mix(l, h, v), depth)
    }, tile ? (u, v) => lensUV(tile, u, v) : undefined)
  const ovalOn = (mat: THREE.Material, e: number, x: number, t: number, rx: number, ry: number, d: number, thick: number, count = 22) =>
    g.tube(mat, u => face(e, x + rx * Math.cos(tau * u), t + ry * Math.sin(tau * u), d), count, thick, endN(e), 6)
  // Keep the face upright on both ends, following the crown of the
  // grille or tailgate. A clear margin keeps the plate lights visible.
  function badge(e: number, y: number, d: number) {
    const width = e < 0 ? boxy ? .39 : mazda ? .352 : .28
      : boxy ? .204 : mazda ? .305 : .245
    const w = width / shoulderWidth(e * T,y)
    // The upper half of the tailgate slopes inwards. Compensate a little
    // for its extra surface length when viewed from the chase camera.
    const h = width * (e < 0 ? .655 : .595) / (shoulder(e*T) - floor)
    g.grid(decals, 6, 6, (u,v) => face(e,e*(u-.5)*w,y+(v-.5)*h,d),brandUV)
  }

  const grilleHalf = boxy ? .363 : mazda ? .562 : subaru ? .397 : .354
  const grilleFloor = (x: number) => boxy ? .408 : mazda ? .247 + .191 * (x / grilleHalf) ** 4 : .516 + .055 * (x / grilleHalf) ** 4
  const rimX = (v: number) => grilleHalf * (boxy ? 1 : .81 + .19 * smooth(v))
  const grilleAt = (x: number, v: number, d: number) => face(-1, x * rimX(v), mix(grilleFloor(x * grilleHalf), boxy ? .928 : .813, v), d)
  yield
  g.grid(black, 24, 10, (u, v) => grilleAt(u * 2 - 1, v, .015))
  g.tube(mazda || boxy ? chrome : carbon, t => grilleAt(2 * t - 1, 0, .025), 20, .016, endN(-1))
  g.tube(carbon, t => grilleAt(2 * t - 1, 1, .025), 20, .012, endN(-1))
  if (boxy) {
    for (let i = -6; i <= 6; i++) g.tube(carbon, t => grilleAt(i / 7, t, .022), 5, .009, endN(-1))
    g.tube(chrome, t => grilleAt(1 - t * 2, t, .033), 12, .013, endN(-1))
  } else if (id === 'cx30') {
    // Folded staggered vanes catch a moving sky highlight inside each cell.
    const folds = vehicleDetail(2, 4, 6)
    for (let i = 1; i < 11; i++) {
      if (i % 3 === 0) yield
      for (let j = -9; j <= 9 - (i % 2); j++) {
        const x = (j + (i % 2) / 2) / 9.5, y = i / 11
        g.grid(carbon, folds, 1, (u, v) => {
          const dip = u === 1 ? 0 : .048 * Math.sin(Math.PI * u) ** 2
          return grilleAt(x + (u - .5) / 9.5, y + .021 * v - dip, .024 + dip * .15 + .009 * v)
        })
      }
    }
  } else {
    const count = mazda ? 10 : 4
    for (let i = 1; i < count; i++) {
      g.grid(carbon, 16, 1, (u, v) => grilleAt(2 * u - 1, (i + v * .24) / count, .025))
    }
  }
  badge(-1, boxy ? .669 : mazda ? .6 : .682, .048)
  if (!mazda) {
    panel(black, -1, .014, -.492, .492, .116, boxy ? .336 : .425)
    for (let i = 0; i < 4; i++) panel(rubber, -1, .024, -.494, .494, .171 + .047 * i, .185 + .047 * i)
  }
  for (const s of sides) {
    yield
    g.tube(chrome, t => grilleAt(s, t, .026), 10, .014, endN(-1))
    const start = s * (grilleHalf - (mazda ? .071 : -.02))
    const low = (x: number) => boxy ? .475 : id === 'corolla' ? .541 + .616 * (Math.abs(x) - .66) ** 2
      : .596 + (mazda ? .107 : -.02) * Math.abs(x)
    const high = (x: number) => boxy ? .914 : id === 'lancer' ? .824 + .038 * Math.abs(x)
      : .756 + .142 * Math.abs(x)
    panel(carbon, -1, .018, start, s * .985, low, high)
    const hx = mazda ? .737 : .69
    if (boxy) {
      panel(headlight, -1, .027, s * .413, s * .825, .516, .881, 10, lens.halogen)
      for (let i = 0; i < 3; i++) panel(chrome, -1, .03, .415 * s, .822 * s, .58 + i * .102, .589 + i * .102)
      panel(amber, -1, .035, s * .848, s * .98, .51, .899, 6)
    } else {
      // A fluted rectangular high beam on the older wagon, a swept oval
      // on the Corolla and a tight pair of projectors on the later Legacy.
      const bulbs = mazda ? [0] : id === 'legacy01' ? [.022] : id === 'corolla' ? [] : [-.159, .022]
      for (const offset of bulbs) {
        const y = mazda ? .777 : .716
        g.oval(chrome, face(-1, (hx + offset) * s, y, .023), .051, .046, .022)
        g.oval(headlight, face(-1, (hx + offset) * s, y, .037), .044, .038, .014)
        ovalOn(headlight, -1, (hx + offset) * s, y, .073, .077, .036, .0072, 16)
      }
      if (id === 'legacy01') {
        panel(chrome, -1, .025, s * .442, s * .612, .613, .807, 7)
        panel(headlight, -1, .036, s * .454, s * .599, .629, .79, 7, lens.halogen)
        panel(chrome, -1, .035, s * .43, s * .842, x => high(x) - .049, x => high(x) - .022, 12)
        panel(amber, -1, .032, s * .851, s * .977, .616, x => high(x) - .044, 6)
      } else if (id === 'corolla') {
        const bowl = (u: number, r: number, d: number) => {
          const a = tau*u, x = Math.cos(a)*r
          return face(-1, s*(.638+.199*x), .699+.11*Math.sin(a)*r+.041*x, d)
        }
        g.grid(chrome,24,3,(u,v) => bowl(u,.74+.26*v,.045-.024*v*v))
        g.grid(headlight,24,4,(u,v) => bowl(u,.79*v,.065-.019*v*v),
          (u,v) => lensUV(lens.halogen,.5+.5*v*Math.cos(tau*u),.5+.5*v*Math.sin(tau*u)))
        panel(amber, -1, .035, s * .859, s * .989, x => low(x)+.041, x => high(x)-.076, 7)
      } else if (id === 'lancer') {
        panel(headlight, -1, .037, start, s * .813, .804, .834, 12)
        panel(amber, -1, .034, s * .838, s * .982, .614, .807, 7)
        panel(carbon, -1, .041, s * .838, s * .986, .691, .713, 7)
      } else if (id === 'cx3') {
        // The smaller Mazda carries the grille's chrome underneath the
        // projector. The white strip rises into the corner above it.
        const sweep = (x: number) => .675 + .154 * smooth((Math.abs(x)-.748)/.252)
        panel(chrome, -1, .033, start, s*.978, x => sweep(x)-.036, x => sweep(x)-.012)
        panel(headlight, -1, .042, s*.533, s*.996, sweep, x => sweep(x)+.032)
        panel(amber, -1, .036, s*.905, s*.988, .706, .742, 5)
      } else {
        panel(headlight, -1, .03, start, s * .994, x => high(x) - .05, x => high(x) - .02)
        panel(amber, -1, .03, s * .893, s, x => low(x) + .012, x => low(x) + .054, 5)
      }
      const sideLens = (u: number, v: number, d: number): P =>
        sidePoint(s, N + u * (mazda ? .354 : .183), mix(low(1) + u * .177, high(1) + .014 * u, v), d)
      g.grid(carbon, 8, 2, (u, v) => sideLens(u, v, .012))
      g.grid(carbon, 1, 2, (u, v) => u ? sideLens(0, v, .012) : face(-1, s * .984, mix(low(1), high(1), v), .018))
      g.grid(headlight, 8, 1, (u, v) => sideLens(u, .779 + .113 * v, .016))
      g.grid(amber, 6, 1, (u, v) => sideLens(.05 + u * .432, .188 + .252 * v, .017))
    }
    const vent = (u: number, v: number, d: number) =>
      face(-1, s * mix(.561 + .077 * v, .96 - .041 * v, u), mix(.098, (boxy ? .359 : .512) + .035 * u, v), d)
    brakeDuct(g, vent, { carbon, paint, black, accent }, !boxy && id !== 'cx30')
    if (subaru || id === 'lancer') {
      const fog = vent(.508, .535, .055)
      const radius = subaru ? .082 : .098
      g.oval(carbon, fog, radius, radius, .039)
      g.oval(chrome, [fog[0], fog[1], fog[2] - .012], radius * .79, radius * .79, .031)
      g.oval(id === 'lancer' ? amber : headlight,
        [fog[0], fog[1], fog[2] - .028], radius * .68, radius * .68, .022)
    } else if (!boxy) g.tube(headlight, t => vent(.32 + .45 * t, .733, .07), 6, .009, endN(-1))
    if (rally) {
      for (const x of [.13, .375]) {
        g.oval(carbon, face(-1, s * x, .45, .081), .098, .098, .067)
        g.oval(headlight, face(-1, s * x, .45, .116), .082, .082, .039)
      }
    }
  }
  // Reuse the body batches for the black frames and both enamel faces.
  // The nose faces -Z, so the viewer's right lies along local -X there.
  function registration(end: number, center: P, w: number, h: number) {
    g.plateRim(chrome, center[1], center[2] + end * .034, w, h)
    // The low rally mount reaches back under the auxiliary lights.
    const inset = end < 0 && rally ? .032 : 0
    g.box(black, [0, center[1], center[2] + inset], w + .019, h + .015, .064 + 2 * inset)
    g.grid(decals, 1, 1, (u, v) => [end * (u - .5) * w, center[1] + (v - .5) * h, center[2] + end * .034],
      (u, v) => atlas(2 + 508 * u, 902 - 124 * v))
  }
  yield
  const nose = face(-1, 0, .31, .024)
  if (rally) nose[1] = face(-1, 0, .45)[1] - .172
  registration(-1, nose, rally ? .503 : .566, rally ? .113 : .133)

  // Deep painted hatch recess, separate moulded black number plate plinth.
  const plateH = boxy ? .603 : .481
  if (id === 'cx30') {
    g.grid(rubber, 20, 4, (u, v) => face(1, (2 * u - 1) * (.441 - .112 * v), plateH - .127 + v * .261, .012))
    for (const s of sides) {
      g.grid(paint, 4, 6, (u,v) => face(1, s * (.44 - .112 * v + .045 * u), plateH - .127 + v * .261, .015 * (1 - u)))
    }
  } else panel(rubber, 1, .009, -.399, .399, x => plateH - .124 + .19 * x ** 2, x => plateH + .135 - .21 * x ** 2)
  registration(1, face(1, 0, plateH, .048), .599, .144)
  const plinth = id === 'cx30' ? .335 : .39
  g.tube(carbon, t => face(1, (t * 2 - 1) * plinth, plateH + .131, .041), 9, .017, endN(1))
  for (const s of sides) {
    const x = s * .202
    panel(black, 1, .039, x - .062, x + .062, plateH + .098, plateH + .153, 4)
    panel(headlight, 1, .05, x - .038, x + .038, plateH + .103, plateH + .121, 4, lens.clear)
  }
  badge(1, boxy ? .867 : .797, .042)
  if (subaru) {
    panel(id === 'legacy01' ? redLens : carbon, 1, .012, -.744, .744, .725, .866)
    if (id === 'legacy03') {
      for (const s of sides) for (let j = 0; j < 3; j++) {
        const x = .145 + j * .066
        g.grid(tail, 1, 1, (u,v) => face(1, s * (x + .037 * u + .053 * v),
          .763 + .079 * v, .029), (u,v) => lensUV(lens.ribbon, u, v))
      }
    }
  }
  if (id === 'lancer') {
    panel(carbon, 1, .012, -.51, .51, .675, .902)
    for (const s of sides) panel(redLens, 1, .016, .12 * s, .415 * s, .776, .874)
  }
  if (boxy) {
    panel(rubber, 1, .015, -1, 1, .134, .365)
    panel(chrome, 1, .023, -.988, .988, .331, .357)
    g.tube(black, u => face(1, (u * 2 - 1) * .726, .382, .006), 20, .004, endN(1))
    g.box(black, face(1, 0, .435, .026), .189, .052, .066)
    g.box(rubber, face(1, 0, .443, .056), .181, .024, .011)
    g.oval(chrome, face(1, .163, .436, .009), .019, .019, .013)
    g.oval(black, face(1, .163, .436, .018), .012, .012, .006)
  }
  const labelX = boxy ? -.539 : -.572, labelY = boxy ? .448 : .555
  const labelW = boxy ? .237 : car.model.length >= 8 ? .211 : .173
  g.grid(vinyl, 5, 1, (u, v) => face(1, labelX + (u - .5) * labelW, labelY + v * .049, .012),
    (u, v) => atlas(5 + u * 788, 1016 - 96 * v))
  g.grid(vinyl, 5, 1, (u, v) => face(1, -labelX + (u - .5) * .186, labelY + v * .049, .012),
    (u, v) => atlas(1001 + u * 507, 1016 - 96 * v))
  if (!boxy) {
    const seam = id === 'cx30' ? .675 : .695
    g.tube(black, u => face(1, (2 * u - 1) * seam, .305, .006), 18, .0034, endN(1))
  }
  const twin = tune.kit === 'turbo' || id === 'lancer'
  const emission = new THREE.Vector4(0, Number(boxy), 0, 0)
  const lamps: Vehicle['lamps'] = {
    emission, frame: shell, front: boxy ? face(-1, .619, .699, .085) : face(-1, .702, .739, .085),
    rear: boxy ? face(1, .871, .495, .079)
      : id === 'cx30' ? face(1, .815, .821, .069)
      : id === 'cx3' ? face(1, .651, .81, .069) : face(1, .789, .758, .077),
    exhaust: [twin ? .581 : .598, floor + .083, T + .31],
    paint: paint.color, halfWidth: W, brake: false, boosting: false
  }
  for (const s of sides) {
    yield
    const { front: f, rear: r } = lamps
    glow.add([s * f[0], f[1], f[2]], [s * r[0], r[1], r[2]])
    if (boxy) {
      // The estate lamps wrap a narrow corner. From the bumper up, only
      // the lowest lens doubles as a brake light. The others stay passive.
      panel(black, 1, .025, .755 * s, s, .406, .997, 6)
      g.grid(black, 5, 12, (u,v) => sidePoint(s, T - u * .161, .406 + .591 * v, .012))
      g.tube(black, t => face(1, s * .726, mix(.382, .994, t), .006), 12, .004, endN(1))
      for (const [i, mat] of [stop, amber, headlight, redLens].entries()) {
        const bottom = .426 + i * .143, top = bottom + .129
        const tile = [lens.fluted, lens.prism, lens.clear, lens.fluted][i]
        panel(mat, 1, .04, .774 * s, .993 * s, bottom, top, 6, tile)
        const wrap = (u: number, v: number): P => sidePoint(s, T - u * .141, mix(bottom, top, v), .024)
        g.grid(mat, 5, 2, wrap, (u,v) => lensUV(tile, u, v))
        g.grid(mat, 1, 2, (u,v) => u ? wrap(0, v) : face(1, s * .993, mix(bottom, top, v), .04),
          (u,v) => lensUV(tile, u, v))
        g.tube(carbon, u => face(1, s * mix(.766, .996, u), bottom, .04), 5, .0045, endN(1), 4)
      }
    } else {
      const open = id === 'cx30'
      const low = (x: number) => open ? .835 - .119 * smooth((Math.abs(x) - .271) / .46)
        : (mazda ? .735 : .669) - .034 * Math.sin(6 * Math.abs(x) - 2.5)
      const high = (x: number) => open ? .875 + .043 * smooth((Math.abs(x) - .28) / .474) : id === 'lancer' ? .883 + .034 * Math.abs(x)
        : .801 + (mazda ? .108 : .136) * Math.abs(x)
      const a = mazda ? .284 : id === 'corolla' ? .438 : .347
      panel(black, 1, .015, s * a, s, low, high)
      panel(redLens, 1, .024, s * (a + .027), s * .994, x => low(x) + .017, x => high(x) - .015)
      if (mazda) {
        const x = (open ? .815 : .651) * s, y = open ? .821 : .81
        const circle = (a: number, radius: number, d: number) => {
          const t = y + Math.sin(a) * .108 * radius
          // Keep the cup round despite the fascia pulling in at the shoulder.
          const centre = x * shoulderWidth(T, y) / shoulderWidth(T, t)
          return face(1, centre + Math.cos(a) * .117 * radius, t, d)
        }
        const ring = vehicleDetail(32, 40, 52)
        g.grid(black, ring, 2, (u, v) => circle(u * tau, v, .034))
        g.grid(carbon, ring, 1, (u, v) => circle(u * tau, .851 + .149 * v, .046 - .011 * v))
        g.grid(stop, ring, 3, (u, v) => circle(u * tau, v * .64, .045 - .006 * v),
          (u,v) => lensUV(lens.round, .5 + .5 * v * Math.cos(tau * u), .5 + .5 * v * Math.sin(tau * u)))
        g.tube(glass, u => circle(tau * u, .606, .043), 28, .0048, endN(1), 4)
        const angle = (u: number) => open ? 2.355 + u * 4.715 : tau * u
        g.grid(tail, ring, 2, (u,v) => circle(angle(u), .648 + .288 * v, .048 + .008 * Math.sin(v * Math.PI)),
          (u, v) => lensUV(lens.ribbon, u, v))
        if (open) {
          // A dark brow cuts across the open top of each lamp. The clear
          // spear terminates at the vertical seam in the hatch.
          panel(glass, 1, .042, .341 * s, .674 * s, v => low(v) + .034, v => high(v) - .022, 10)
          panel(headlight, 1, .047, .445 * s, .661 * s, v => .846 - .21 * (Math.abs(v) - .445), .859, 8, lens.clear)
          panel(black, 1, .055, .674 * s, .992 * s, .894, .925, 10)
          g.tube(black, t => face(1, s * .682, mix(.31, .912, t), .01 + .041 * smooth((t - .543) * 6)), 14, .004, endN(1))
          g.tube(black, t => face(1, s * mix(.087, .333, t), .841, .006), 7, .0035, endN(1))
        } else {
          ovalOn(tail, 1, s * .848, .823, .062, .065, .04, .013)
          panel(tail, 1, .031, s * .314, x - .084 * s, v => .742 + .057 * Math.abs(v), v => .764 + .162 * Math.abs(v), 10)
          panel(tail, 1, .032, x + .226 * s, s * .997, v => high(v) - .067, v => high(v) - .027, 9)
        }
      }
      rearSignature(g, face, id, s, { tail, stop, amber, chrome, black, glass, redLens })
      const wrap = (u: number, v: number, d: number) =>
        sidePoint(s, T - u * (mazda ? .43 : .244), mix(low(1) + u * (open ? .16 : .107), high(1) + u * .004, v), d)
      g.grid(redLens, 8, 3, (u, v) => wrap(u, v, .011))
      g.grid(redLens, 1, 3, (u, v) => u ? wrap(0, v, .011) : face(1, s * .994, mix(low(1), high(1), v), .023))
      g.grid(tail, 8, 1, (u, v) => wrap(u, .656 + .191 * v, .015),
        (u, v) => lensUV(lens.ribbon, u, v))
      if (id !== 'cx30') g.tube(black, t => face(1, s * (.723 - .025 * (1 - t) ** 6), mix(.305, .723, t), .006), 10, .0037, endN(1))
    }
  }

  // Splitter, corner reflectors, diffuser and inset tail pipes.
  for (const e of sides) {
    yield
    const lip = (u: number, t: number, d: number) => face(e, u * 2 - 1, t, d)
    g.grid(carbon, 24, 2, (u, v) => lip(u, mix(-.053, .078, v), .073 - v * .041))
    g.grid(carbon, 24, 1, (u, v) => lip(u, -.053, mix(-.138, .073, v)))
    g.grid(accent, 24, 1, (u, v) => lip(u, mix(-.05, -.022, v), .077))
    for (const s of sides) {
      const short = (u: number, v: number): P => {
        const a = face(e, s, mix(-.052, .064, v), mix(.078, .043, v))
        const b = sidePoint(s, e * (T - .192), .033 * v, .02)
        return [mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u)]
      }
      g.grid(carbon, 1, 1, short)
      g.grid(accent, 1, 1, (u, v) => {
        const p = short(u, v * .27)
        p[0] += s * .003
        return p
      })
    }
  }
  // The diffuser folds at its centre. Split there so the distant mesh
  // keeps both exhaust corners outside the curved painted bumper.
  const diffuser = (x: number) => .246 + .082 * Math.abs(x) - .093 * x ** 8
  if (id === 'cx30') {
    panel(carbon, 1, .018, -1, 0, -.028, diffuser, 8)
    panel(carbon, 1, .018, 0, 1, -.028, diffuser, 8)
  } else panel(carbon, 1, .018, -1, 1, -.028, diffuser)
  panel(black, 1, .03, -.557, .557, -.018, x => .196 - .39 * x ** 2)
  panel(stop, 1, .06, -.121, .121, .087, .143)
  valance(g, id, face, { carbon, chrome, paint, black, tail, redLens, accent })
  yield
  const { outlets, radius } = roadExhaust(g, id, floor, T, twin, { chrome, carbon, black, rubber, accent, glass })
  const exhaust = makeExhaust(shell, outlets, floor + .083, T + .035, radius * .84, twin ? 1.22 : 1.15, emission)

  let wing: Wing | undefined
  if (tune.wing && (tune.spoiler === 'lip' || tune.spoiler === 'gt')) {
    const mount = {
      halfWidth: W, centre: hatch ? roofR + (boxy ? .19 : .344) : T - .215,
      elevation: height + (hatch ? .146 : .026),
      foot: (x: number) => hatch ? roof(x, .964) : topPoint(x, T - .483),
      edge: (x: number) => hatch ? roof(x * .94, .975) : topPoint(x * .96, T - .156),
      hatch
    }
    fitSpoiler(g, tune.spoiler, { paint, carbon, accent, chrome, decals }, mount)
    if (tune.spoiler === 'gt') wing = {
      span: W * 1.04, y: mount.elevation, z: mount.centre, gt: true, foot: mount.foot(.575)
    }
  } else if (tune.wing) {
    const lift = { cx30: .076, cx3: .041, volvo: .042, legacy01: .054, legacy03: .255, lancer: .448, corolla: .203 }
    wing = fitBlade(g, id, { paint, carbon, accent, chrome, decals }, {
      halfWidth: W, centre: hatch ? roofR + (boxy ? .238 : .368) : T - .218,
      elevation: (hatch ? height : belt) + lift[id], hatch,
      foot: x => hatch ? roof(x, .959) : topPoint(x, T - .348)
    })
  }
  yield
  if (subaru || tune.kit === 'turbo') {
    const scoop = (u: number, v: number, d: number): P => {
      const edge = Math.abs(2 * u - 1)
      const p = topPoint((u - .5) * (.867 - .139 * v), mix(cowl - .658, cowl - .19, v))
      const rise = .084 * smooth((1 - edge) * 3.92) * (1 - v ** 1.476)
      return [p[0], p[1] + d * rise + .004, p[2] + edge ** 3 * .065]
    }
    g.grid(paint, 22, 7, (u, v) => scoop(u, v, 1))
    g.grid(black, 22, 1, (u, v) => scoop(u, 0, v))
    g.tube(paint, u => scoop(u, 0, 1), 22, .009, endN(-1))
    for (const x of [.265, .499, .734]) g.beam(carbon, scoop(x, 0, 0), scoop(x, 0, 1), .012, .014)
  }
  if (mazda || id === 'lancer') {
    for (const s of sides) {
      const vent = (u: number, v: number, d: number): P => {
        const x = s * (.527 + .156 * u - .064 * v)
        const p = topPoint(x, mix(cowl - .73, cowl - .373, v) - .059 * u)
        p[1] += d
        return p
      }
      g.grid(black, 5, 5, (u, v) => vent(u, v, .008))
      for (let k = 0; k < 4; k++) {
        g.grid(carbon, 5, 1, (u, v) => vent(u, k * .25 + .151 * v, .011 + .015 * v))
      }
    }
  }

  const rearWiper = hatch ? makeRearWiper(shell, g, glass, black, screen, id) : undefined
  if (id === 'cx30') fitCX30(g, { paint, carbon, black, chrome }, face)
  yield* g.finishSteps(shell)
  return yield* finishRoadCar(car, tune, {
    root, front, rear, r, width, length, tyreWidth: rally ? .232 : .257, lights, lamps, exhaust, rearWiper, wing,
    cabin: { belt, height, gutter, cowl, deck, roofF, roofR, pillar, backlitHatch: id === 'cx30',
      house: { side: cab, screen, roof, sill: shoulder,
        window: (u, v) => windowAt(u, v, .009), pane: (e, u, v) => paneAt(e, u, v, .024),
        posts: pillars.filter(([base]) => hatch || base <= .7)
          .map(([base, top, wide]) => ({ wide, at: (d, v) => pillarU(base + d, top + d, v) })) } }
  })
}

export interface RoadShell {
  animate?(dt:number,speed:number,steer:number,brake:boolean,boosting:boolean,motion:boolean):void
  root: THREE.Group
  front: number
  rear: number
  r: number
  width: number
  length: number
  tyreWidth: number
  lights: ReturnType<typeof roadLamps>
  lamps: Vehicle['lamps']
  exhaust: ReturnType<typeof makeExhaust>
  rearWiper?: ReturnType<typeof makeRearWiper>
  wing?: Wing
  cabin?: Cabin
}

// Hand-built shells and the station-based cars use the same live road rig.
function* finishRoadCar(car: Car, tune: Tune, body: RoadShell): Steps<VehicleModel> {
  yield
  const {root, front, rear, r, width, length, tyreWidth, lights, lamps, exhaust, rearWiper} = body
  if(body.animate)root.userData.sandurFriend=true
  const {frame: shell, emission} = lamps
  finishPanels(shell, body.wing, body.cabin)
  const wheels: THREE.Group[] = []
  const steered: THREE.Group[] = []
  const forged: (() => void)[] = []
  const trackX = width / 2 - tyreWidth * .5 + .003
  const axles = addGround(root, width, length, tune,
    { x: trackX, z: front, width: tyreWidth, radius: r },
    { x: trackX, z: rear, width: tyreWidth, radius: r })
  for (const s of sides) {
    for (const axle of [front, rear]) {
      yield
      const hub = new THREE.Group()
      hub.position.set(s * trackX, r, axle)
      root.add(hub)
      if (axle === front) steered.push(hub)
      const wheel = makeWheel(r, tyreWidth, tune.accent, s, false, axle === front ? 'front' : 'rear', car.id, tune)
      hub.add(wheel)
      wheels.push(wheel)
      yield* forgeSteps(wheel, s, tune)
      const turn = forgeWheel(wheel, s, axle === front ? 'front' : 'rear', tune)
      if (turn) forged.push(turn)
    }
  }
  const pose = roadPose(shell, wheels, steered, r, car.id)
  springsOf.set(root, pose.springs)
  const update: Vehicle['update'] = (dt, speed, steer, brake, boosting, motion = true, twist = 0, gridRpm, load) => {
    pose.update(dt, speed, steer, brake, boosting, motion, twist, gridRpm, load)
    for (const wheel of wheels) setWheelSpeed(wheel, speed, r, dt, brake, shell)
    for (const turn of forged) turn()
    lamps.brake = brake
    lamps.boosting = boosting
    emission.x = lights.update(dt, brake, motion)
    body.animate?.(dt,speed,steer,brake,boosting,motion)
    rearWiper?.(dt, motion)
    exhaust(dt, speed, steer, boosting, motion)
  }
  function resetMotion() {
    pose.reset()
    for (const wheel of wheels) setWheelSpeed(wheel, 0, r)
    for (const turn of forged) turn()
    body.animate?.(0,0,0,false,false,false)
    rearWiper?.(0, false)
    lamps.brake = lamps.boosting = false
    emission.x = lights.update(0, false, false)
    exhaust(0, 0, 0, false)
  }
  // The ghost starts on the same grid with the same car and tune. Clone
  // its moving parts, sharing only static buffers for this scene's lifetime.
  function makeGhost() {
    const copy = root.clone()
    const twin = (part: THREE.Object3D) => copy.children[root.children.indexOf(part)] as THREE.Group
    const tyres = wheels.map(wheel => twin(wheel.parent!).children[0] as THREE.Group)
    // The player's wiper deforms in rain. The ghost stays at its dry pose.
    copy.traverse(obj => {
      if (obj instanceof THREE.Mesh && obj.geometry.attributes.position.usage === THREE.DynamicDrawUsage) {
        obj.geometry = obj.geometry.clone()
      }
    })
    return { root: copy, update: roadPose(twin(shell), tyres, steered.map(twin), r, car.id).update }
  }
  function renew() {
    pose.renew()
    resetMotion()
  }
  return { root, lamps, axles, update, resetMotion, renew, makeGhost }
}

function roadPose(shell: THREE.Group, wheels: THREE.Group[], steered: THREE.Group[], r: number, id: Car['id']) {
  const suspension = new Suspension(false), springs = new SprungBody(springsFor(id)), rearing = new Rearing(id)
  let roll = 0
  // On the road the body rides its springs over the ground under each tyre.
  function ride(dt: number, speed: number, brake: boolean, boosting: boolean, load: BodyLoad) {
    rearing.update(dt, boosting && speed > 2, load.air, springs)
    springs.update(dt, load)
    const { up, rear, reach } = rearing
    roll = (roll - dt * speed / r) % tau
    for (const wheel of wheels) {
      const axle = wheel.parent!, i = (axle.position.z < 0 ? 0 : 2) + (axle.position.x > 0 ? 1 : 0)
      axle.position.y = r + springs.hub[i] + (i < 2 ? up * reach : 0)
      axle.rotation.z = springs.camber[i]
      // Locked for an instant under hard braking, never for long enough to look broken.
      wheel.rotation.x = roll
    }
    for (const axle of steered) axle.rotation.y = -load.lock
    const { roll: lean, heave } = springs, pitch = springs.pitch + up
    shell.rotation.set(pitch, 0, lean)
    shell.position.set(r * Math.sin(lean), heave + up * rear, -r * Math.sin(pitch))
  }
  const update: Vehicle['update'] = (dt, speed, steer, brake, boosting, motion = true, twist = 0, gridRpm, load) => {
    if (load && motion && gridRpm === undefined) return ride(dt, speed, brake, boosting, load)
    roll = (roll - dt * speed / r) % tau
    for (const wheel of wheels) {
      const axle = wheel.parent!.position
      axle.y = r + (axle.x * axle.z > 0 ? twist : -twist)
      wheel.rotation.x = roll
    }
    for (const axle of steered) axle.rotation.y = -.384 * steer
    // Freeze the engine reaction as well as moving suspension in Photo mode.
    if (dt > 0 || (speed === 0 && gridRpm === undefined)) suspension.update(dt, speed, steer, brake, boosting, gridRpm)
    const { pitch, roll: lean, heave } = suspension
    shell.rotation.set(pitch, 0, lean)
    shell.position.set(r * Math.sin(lean), heave, -r * Math.sin(pitch))
  }
  // Retry leaves the wheels where they stopped. A renewed car has not rolled yet.
  return { update, springs, reset: () => { suspension.update(0, 0, 0, false, false); springs.reset(); rearing.reset() }, renew() {
    roll = 0
    for (const wheel of wheels) wheel.rotation.x = 0
  } }
}
