import * as T from 'three'
import { gateLift } from '../grid-signals'
import { addedLight, drawLate, lateGLSL, lateUniforms } from '../late-light'
import type { SceneState } from '../replay'
import { gateHalfSpan } from '../road-surface'
import type { SkyLight } from '../sky'
import { makeTrackFrame } from '../tracks'
import type { Track, VehicleModel } from '../types'
import { box, rod, welded, type Part } from './parts'
import type { ShowDust } from './show-dust'

// The start, for somebody who cannot read a number: three lamps as big as a
// tractor wheel on top of the gantry, and the same three on masts beside the
// grid. One, two, three in red, amber for the blink in which a perfect start
// is made, and then everything is green, the green runs away down the road and
// the whole field goes in its own dust.

/** The last seconds of the countdown in which the lamps say: now. */
export const nowWindow = .45
/** Metres along the course where a pair of masts stands. The last row waits at -32. */
export const masts = [-27, -16, -5] as const
const crownHigh = 7.72 + gateLift + .98, crownApart = 2.16, crownSize = .86, mastSize = .37, mastFirst = 1.62, mastApart = .9

/** How far from the middle of the road they stand, and how tall they are. */
export const mastAt = (track: Track) => ({ out: gateHalfSpan(track) + (track.id === 'airport' ? .8 : 1.15), tall: mastFirst + mastApart * 2 + .62 })

export type StartLamps = { /** Lamps lit in each tower, 0 to 3. */ lit: number, /** 0 red, 1 amber, 2 green. */ colour: 0 | 1 | 2, /** Nobody counts yet. */ idle: boolean }

/** What the lamps show at a moment of the countdown, 3 to 0. */
export function startLamps(countdown: number, time: number): StartLamps {
  if (countdown >= 3) return { lit: 0, colour: 1, idle: true }
  if (countdown <= 0) return { lit: time < 9 ? 3 : 0, colour: 2, idle: false }
  return { lit: 4 - Math.ceil(countdown), colour: countdown <= nowWindow ? 1 : 0, idle: false }
}

const stateGLSL = /* glsl */`
  uniform vec4 lamps; // how many are lit, their colour, seconds since that changed, seconds of the show
  uniform float idle;
  const vec3 red = vec3(1.,.035,.008), amber = vec3(1.,.36,.012), green = vec3(.02,1.,.26);
  vec3 lampColour() { return lamps.y < .5 ? red : lamps.y < 1.5 ? amber : green; }
  float lampPower(float tier) {
    if (idle > .5) return .16 + .5*pow(max(0.,sin(lamps.w*2.6 - tier*1.05)),6.);
    float on = step(tier,lamps.x - .5), age = lamps.z;
    // A filament that comes up a little too hot, and settles.
    float fresh = lamps.y > .5 ? 1. : step(lamps.x - 1.5,tier);
    float strike = 1. - exp(-age*42.);
    float over = 1. + 1.15*fresh*exp(-age*6.5);
    float flutter = lamps.y > .5 && lamps.y < 1.5 ? .82 + .3*sin(age*74.) : 1.;
    float rest = lamps.y > 1.5 ? mix(1.,.34,smoothstep(1.6,3.4,age))*(1. - smoothstep(7.5,9.,age)) : 1.;
    return on*mix(1.,strike,fresh)*over*flutter*rest;
  }
`

const lensVertex = /* glsl */`
  ${stateGLSL}
  attribute vec4 spot; // where, and how big
  attribute vec3 face; // which way it looks, and which of the three it is
  varying vec2 p;
  varying vec3 tone, back;
  varying float power;
  void main() {
    p = position.xy;
    vec3 right = vec3(face.y,0.,-face.x);
    vec3 world = spot.xyz + (right*position.x + vec3(0.,1.,0.)*position.y)*spot.w + vec3(face.x,0.,face.y)*position.z*spot.w;
    vec4 view = viewMatrix*vec4(world,1.);
    vec3 toLens = normalize(cameraPosition - world);
    back = vec3(dot(toLens,right),toLens.y,dot(toLens,vec3(face.x,0.,face.y)));
    tone = lampColour();
    power = lampPower(face.z);
    gl_Position = projectionMatrix*view;
  }
`
const lensFragment = /* glsl */`
  uniform float bright;
  varying vec2 p;
  varying vec3 tone, back;
  varying float power;
  void main() {
    float r = length(p);
    if (r > 1.) discard;
    float pixel = fwidth(r);
    // Glass in rings over a nest of emitters, seen a little deeper than its rim.
    vec2 q = p - back.xy*.07/max(.35,back.z);
    float depth = length(q), rings = .5 + .5*cos(depth*58.), clear = smoothstep(.09,.02,pixel);
    vec2 cell = vec2(9.,10.392)*q; cell.x += .5*mod(floor(cell.y),2.);
    float seed = 1. - smoothstep(.18,.5,length(fract(cell) - .5));
    float nest = mix(.8,.34 + 1.35*seed,clear);
    float bowl = 1. - .55*smoothstep(.35,1.,r);
    vec3 cold = vec3(.018,.02,.024) + tone*.02 + vec3(.05,.06,.07)*smoothstep(.2,.9,p.y)*(.6 + .4*rings*clear);
    vec3 hot = mix(tone,vec3(1.),.10*exp(-depth*depth*5.))*bright*nest*bowl*(1. + .16*(rings - .5)*clear);
    gl_FragColor = vec4(cold + hot*power,1.);
    #include <colorspace_fragment>
  }
`

const floorVertex = /* glsl */`
  attribute vec2 road; // metres along the course, and out from its middle
  uniform float eyeLift;
  varying vec2 at, ground;
  varying float away;
  void main() {
    at = road;
    ground = position.xz;
    vec4 view = viewMatrix*vec4(position,1.);
    away = -view.z;
    view.xyz *= 1. - min(.02,eyeLift/max(1.,away));
    gl_Position = projectionMatrix*view;
  }
`
const floorFragment = /* glsl */`
  ${lateGLSL}
  ${stateGLSL}
  uniform float half_, bright, reach;
  uniform vec4 jump[2]; // where a car got away perfectly, seconds ago, and how well
  varying vec2 at, ground;
  varying float away;
  float lot(vec2 p) { return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }
  float stones(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
    return mix(mix(lot(i),lot(i + vec2(1.,0.)),f.x),mix(lot(i + vec2(0.,1.)),lot(i + vec2(1.,1.)),f.x),f.y);
  }
  float pool(vec2 d, vec2 size) { d /= size; float f = 1./(1. + dot(d,d)); return f*f; }
  void main() {
    if (hidden()) discard;
    float light = 0., all = 0.;
    for (int k = 0; k < 3; k++) all += lampPower(float(k));
    // Under the crown, and at the foot of every mast.
    float calm = lamps.y > 1.5 ? .5 : 1.;
    light += .5*calm*all*pool(at - vec2(-8.,0.),vec2(9.,6.5));
    for (int k = 0; k < 3; k++) {
      float s = k == 0 ? ${masts[0].toFixed(1)} : k == 1 ? ${masts[1].toFixed(1)} : ${masts[2].toFixed(1)};
      light += .62*calm*all*pool(vec2(at.x - s + 2.6,abs(at.y) - half_ - .4),vec2(3.4,4.2));
    }
    vec3 tone = lampColour(), extra = vec3(0.);
    // A perfect start: a ring of cold light jumps out from under the car.
    for (int k = 0; k < 2; k++) {
      vec4 j = jump[k];
      if (j.w <= 0. || j.z > .8) continue;
      float d = length(ground - j.xy), ring = d - 1.6 - j.z*15.;
      extra += vec3(.08,.78,1.)*j.w*(2.6*exp(-ring*ring*3.) + 1.7*exp(-d*d/5.))*exp(-j.z*4.2)*(1. - smoothstep(.6,.8,j.z));
    }
    // Each lamp that strikes sends a bar of light down the grid.
    float age = lamps.z, across = smoothstep(half_ + .3,half_ - 1.2,abs(at.y));
    if (idle < .5 && lamps.y < 1.5) {
      float bar = at.x - (2. - age*95.);
      light += .8*exp(-bar*bar/9.)*exp(-age*3.)*across;
    } else if (lamps.y > 1.5) {
      // Green: arrows that run away down the road, and show where it goes.
      float front = -46. + age*78., behind = front - at.x;
      float arrow = fract((at.x + abs(at.y)*.8 - age*26.)/7.), edge = max(.012,fwidth(at.x)*.11);
      arrow = smoothstep(.0,edge,arrow)*smoothstep(.26 + edge,.26,arrow)*smoothstep(3.3,3.1,abs(at.y));
      float lead = step(0.,behind)*exp(-max(0.,behind)/34.);
      light += across*lead*(.10 + 3.6*arrow)*(1. - smoothstep(1.7,2.9,age));
      light += across*1.4*exp(-behind*behind/14.);
    }
    light *= (.62 + .5*stones(at*3.1) + .3*stones(at*9.7))*bright*smoothstep(.6,3.5,away);
    light *= 1. - smoothstep(reach*.75,reach,at.x);
    vec3 sum = tone*light + extra*(.7 + .5*stones(at*3.1));
    if (sum.r + sum.g + sum.b < .004) discard;
    gl_FragColor = vec4(sum,1.);
    #include <colorspace_fragment>
  }
`

const powers: Record<SkyLight, { lens: number, floor: number }> = {
  day: { lens: 3, floor: .2 }, sunset: { lens: 2.7, floor: .26 }, aurora: { lens: 2.3, floor: .2 }, rain: { lens: 2.7, floor: .3 },
}

export class StartLine {
  readonly root = new T.Group()
  private readonly lamps = { value: new T.Vector4(0, 1, 9, 0) }
  private readonly idle = { value: 1 }
  private readonly jumps = [new T.Vector4(0, 0, 9, 0), new T.Vector4(0, 0, 9, 0)]
  private readonly floor: T.Mesh
  private readonly half: number
  private key = ''
  /** Seconds since the lamps turned green, while the show of it lasts. */
  private gone = Infinity
  private waited = false
  private readonly smoke: number[] = []
  private readonly foot = new T.Vector3()
  private readonly back = new T.Vector3()
  private readonly side = new T.Vector3()
  private readonly frame = makeTrackFrame()

  constructor(private readonly track: Track, light: SkyLight, private readonly winter: boolean) {
    const half = this.half = gateHalfSpan(track), power = powers[light], { frame } = this
    const steel: Part[] = [], drums: Part[] = [], spots: number[] = [], faces: number[] = []
    const zinc = 0x9aa3a8, ink = 0x0b1826, rubber = 0x15171a
    const matrix = new T.Matrix4(), up = new T.Vector3(0, 1, 0), way = new T.Vector3(), right = new T.Vector3()
    const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
    // Everything is built level in the axes of its own station: x across, z back towards the drivers.
    const stand = (station: number, build: (steel: Part[], drums: Part[], lamp: (x: number, y: number, z: number, r: number, tier: number, towards?: 1 | -1) => void) => void) => {
      track.at(station, frame)
      way.copy(frame.forward).setY(0).normalize().negate()
      right.crossVectors(up, way)
      matrix.makeBasis(right, up, way).setPosition(frame.position)
      const s: Part[] = [], d: Part[] = []
      build(s, d, (x, y, z, r, tier, towards = 1) => {
        const at = v(x, y, z).applyMatrix4(matrix)
        spots.push(at.x, at.y, at.z, r)
        faces.push(way.x * towards, way.z * towards, tier)
      })
      for (const [from, to] of [[s, steel], [d, drums]] as const) for (const part of from) {
        part.geometry.applyMatrix4(matrix)
        to.push(part)
      }
    }
    // One lamp: a deep drum with a rolled rim, a hood over it, and eight nuts.
    const drum = (list: Part[], x: number, y: number, z: number, r: number) => {
      const turned = (points: number[][]) => points.map(([a, b]) => new T.Vector2(a * r, b * r))
      const wall = turned([[0, -.62], [.42, -.6], [.8, -.42], [1.02, -.1], [1.06, .02], [1.16, .04], [1.2, .1], [1.16, .16], [1.05, .17], [1.02, .08], [1, 0]])
      list.push({ geometry: new T.LatheGeometry(wall, 40).rotateX(Math.PI / 2).translate(x, y, z), colour: ink })
      const hood = new T.LatheGeometry(turned([[1.1, .1], [1.14, .1], [1.17, .82], [1.13, .82], [1.1, .1]]), 26, Math.PI * .56, Math.PI * .88)
      list.push({ geometry: hood.rotateX(Math.PI / 2).translate(x, y, z), colour: 0x101a24 })
      for (let k = 0; k < 8; k++) {
        const a = (k + .5) / 8 * Math.PI * 2, nut = new T.CylinderGeometry(.034 * r + .004, .034 * r + .004, .05 * r + .01, 6).rotateX(Math.PI / 2)
        list.push({ geometry: nut.translate(x + Math.cos(a) * r * 1.115, y + Math.sin(a) * r * 1.115, z + .17 * r), colour: 0xc7ced4 })
      }
    }

    // The crown: a ladder truss on the gantry's own beam, with three lamps.
    stand(0, (s, d, lamp) => {
      const wide = crownApart + crownSize * 1.45, low = 7.72 + gateLift - .06, top = crownHigh + crownSize * 1.32
      for (const z of [-.3, .12]) for (const y of [low + .06, top]) rod(s, zinc, .036, v(-wide, y, z), v(wide, y, z))
      for (const x of [-wide, -crownApart / 2, crownApart / 2, wide]) {
        for (const z of [-.3, .12]) {
          rod(s, zinc, .032, v(x, low, z), v(x, top, z))
          box(s, 0x5d676e, .2, .05, .2, x, low, z, .012)
        }
        rod(s, zinc, .024, v(x, low + .06, -.3), v(x, top, .12), 10)
      }
      for (const [a, b] of [[-wide, -crownApart / 2], [crownApart / 2, wide]]) {
        rod(s, zinc, .02, v(a, low + .06, -.3), v(b, top, -.3), 10)
        rod(s, zinc, .02, v(b, low + .06, -.3), v(a, top, -.3), 10)
      }
      for (const k of [0, 1, 2]) {
        const x = (k - 1) * crownApart
        drum(d, x, crownHigh, .32, crownSize)
        lamp(x, crownHigh, .33, crownSize, k)
        // A smaller eye on its back, for whoever stands beyond the line with a camera.
        const rim = [[.9, -.16], [1.12, -.16], [1.16, .02], [1.12, .14], [1.02, .14], [1, 0]].map(([a, b]) => new T.Vector2(a * .56, b * .56))
        d.push({ geometry: new T.LatheGeometry(rim, 34).rotateX(-Math.PI / 2).translate(x, crownHigh, -.3), colour: ink })
        lamp(x, crownHigh, -.32, .56, k, -1)
        rod(s, rubber, .018, v(x, crownHigh - .3, -.2), v(x + .3, low + .05, -.34), 8)
        for (const side of [-1, 1]) rod(s, zinc, .03, v(x + side * crownSize * .9, crownHigh, .1), v(x + side * crownSize * 1.1, crownHigh + side * .02, -.3), 10)
      }
      // Two stays down to the uprights.
      for (const side of [-1, 1]) rod(s, 0x596066, .011, v(side * wide, top - .02, -.3), v(side * (half - .3), 7 + gateLift, -.34), 8)
    })

    // Beside the grid: a square mast on a concrete foot.
    for (const station of masts) stand(station, (s, d, lamp) => {
      const { out, tall } = mastAt(track), step = (tall - .4) / 9
      for (const side of [-1, 1]) {
        const x = side * out
        for (const dx of [-.17, .17]) for (const z of [-.42, -.08]) rod(s, zinc, .024, v(x + dx, -.6, z), v(x + dx, tall, z), 10)
        for (let i = 0; i < 9; i++) {
          const y = .34 + i * step, next = y + step, turn = i % 2 ? 1 : -1
          for (const z of [-.42, -.08]) rod(s, zinc, .012, v(x - .17 * turn, y, z), v(x + .17 * turn, next, z), 8)
          for (const dx of [-.17, .17]) rod(s, zinc, .012, v(x + dx, y, -.25 - .17 * turn), v(x + dx, next, -.25 + .17 * turn), 8)
        }
        box(s, 0x8f8d86, .92, .62, .92, x, .04, -.25, .03)
        box(s, 0xffc61a, .94, .09, .94, x, .24, -.25, .02)
        box(s, zinc, .5, .03, .5, x, tall, -.25, .008)
        for (const k of [0, 1, 2]) {
          drum(d, x, mastFirst + mastApart * k, .1, mastSize)
          lamp(x, mastFirst + mastApart * k, .105, mastSize, k)
        }
      }
    })
    const metal = welded(steel, new T.MeshStandardMaterial({ name: 'Start steel', vertexColors: true, roughness: .46, metalness: .55 }), 'Start steel')
    const enamel = welded(drums, new T.MeshStandardMaterial({ name: 'Start drums', vertexColors: true, roughness: .34, metalness: .25, side: T.DoubleSide }), 'Start drums')

    // A shallow dome of glass on every drum.
    const dome = new T.CircleGeometry(1, 40), { position } = dome.attributes, lens = new T.InstancedBufferGeometry()
    for (let i = 0; i < position.count; i++) position.setZ(i, .1 * (1 - position.getX(i) ** 2 - position.getY(i) ** 2))
    lens.setIndex(dome.index)
    lens.setAttribute('position', position)
    lens.setAttribute('spot', new T.InstancedBufferAttribute(new Float32Array(spots), 4))
    lens.setAttribute('face', new T.InstancedBufferAttribute(new Float32Array(faces), 3))
    lens.instanceCount = spots.length / 4
    lens.boundingSphere = new T.Sphere().setFromPoints(Array.from({ length: spots.length / 4 }, (_, i) => new T.Vector3().fromArray(spots, i * 4)))
    lens.boundingSphere.radius += 2
    const uniforms = { lamps: this.lamps, idle: this.idle }
    const glass = new T.Mesh(lens, new T.ShaderMaterial({ name: 'Start lamps', toneMapped: false, vertexShader: lensVertex, fragmentShader: lensFragment, uniforms: { ...uniforms, bright: { value: power.lens } } }))
    glass.name = 'Start lamps'

    this.floor = this.pool(power.floor, uniforms)
    this.root.name = 'Start line'
    this.root.add(metal, enamel, glass, this.floor)
    this.reset()
  }

  /** What the lamps throw on the road, and the green that runs away along it. */
  private pool(bright: number, uniforms: Record<string, T.IUniform>) {
    const { track, half, frame } = this, from = -50, to = 150, step = 2.5, rows = (to - from) / step + 1, wide = half + 2.2
    const at: number[] = [], road: number[] = [], index: number[] = []
    for (let i = 0; i < rows; i++) {
      const s = from + i * step
      track.at(s, frame)
      for (const u of [-1, -.5, 0, .5, 1]) {
        const p = frame.position.clone().addScaledVector(frame.right, u * wide), n = at.length / 3
        at.push(p.x, p.y + .05, p.z)
        road.push(s, u * wide)
        if (i && u > -1) index.push(n - 6, n - 5, n - 1, n - 1, n - 5, n)
      }
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(at, 3))
    geometry.setAttribute('road', new T.Float32BufferAttribute(road, 2))
    geometry.setIndex(index)
    geometry.computeBoundingSphere()
    const mesh = new T.Mesh(geometry, new T.ShaderMaterial({ ...addedLight, name: 'Start light on the road', side: T.DoubleSide, vertexShader: floorVertex, fragmentShader: floorFragment,
      uniforms: { ...lateUniforms, ...uniforms, jump: { value: this.jumps }, half_: { value: track.width * .5 }, bright: { value: bright }, reach: { value: to }, eyeLift: { value: .12 } } }))
    mesh.name = 'Start light on the road'
    drawLate(mesh, 'light', 'course light')
    return mesh
  }

  /** Seat 0 or 1 pressed on amber and was right: 0 to 1, how right. */
  perfect(seat: 0 | 1, car: VehicleModel, how = 1) {
    const { x, z } = car.root.position
    this.jumps[seat].set(x, z, 0, how)
  }

  /** The race draws this moment. live is false for a picture nobody drives in. */
  update(dt: number, race: SceneState, cars: readonly VehicleModel[], dust: ShowDust, live: boolean) {
    const { value: lamps } = this.lamps, now = startLamps(race.countdown, race.time), key = now.lit + ' ' + now.colour + now.idle
    lamps.w += dt
    lamps.z += dt
    if (key !== this.key) {
      if (this.key) lamps.z = 0
      this.key = key
      lamps.x = now.lit
      lamps.y = now.colour
    }
    for (const jump of this.jumps) jump.z += dt
    this.idle.value = Number(now.idle)
    this.floor.visible = !now.idle && now.lit > 0
    if (race.countdown > 0) {
      this.waited = true
      this.gone = Infinity
      this.smoke.length = 0
      return
    }
    if (this.waited) {
      this.waited = false
      if (live && race.time < .5) this.gone = 0
    }
    if (this.gone > 5.4) return
    this.gone += dt
    if (dt > 0) this.launch(dt, race, cars, dust)
  }

  // Every driven wheel digs in, and the whole grid stands in it.
  private launch(dt: number, race: SceneState, cars: readonly VehicleModel[], dust: ShowDust) {
    const { gone, foot, back, side } = this, tar = this.track.id === 'airport'
    cars.forEach((car, i) => {
      const r = race.racers[i]
      if (!r || !car.root.visible || r.speed < .15 || gone > 2.1) return
      const dig = T.MathUtils.smoothstep(r.speed, .1, 2) * (1 - T.MathUtils.smoothstep(r.speed, 15, 27))
      this.smoke[i] = (this.smoke[i] ?? dust.lot()) + dt * 27 * dig
      while (this.smoke[i] >= 1) {
        this.smoke[i]--
        const hand = dust.lot() > .5 ? 1 : -1, own = i === 0
        foot.set(hand * car.lamps.halfWidth * .84, .1, car.axles.rear + .25).applyMatrix4(car.root.matrixWorld)
        back.set(0, 0, 1).transformDirection(car.root.matrixWorld)
        side.set(1, 0, 0).transformDirection(car.root.matrixWorld)
        // It stands up beside the road and behind the grid. The way ahead stays open.
        const lane = r.lateral / Math.max(1, this.half), out = 5 + 8 * dust.lot(), away = own ? hand * 2 : lane * (7 + 6 * dust.lot()) + (dust.lot() - .5) * 1.6, aside = Math.min(1, Math.abs(away) / 5)
        dust.puff({ x: foot.x, y: foot.y, z: foot.z, vx: back.x * out + side.x * away, vy: .1 + (.2 + 1.1 * aside) * dust.lot(), vz: back.z * out + side.z * away,
          size: (own ? .55 : .7) + .5 * dust.lot() + 1.1 * aside, life: .7 + .6 * dust.lot() + 1.2 * aside, cover: own ? .14 : .07 + .2 * aside, smoke: tar ? 1 : this.winter ? .2 : .06, rise: .12 + .4 * aside })
      }
    })
  }

  reset() {
    this.lamps.value.set(0, 1, 9, 0)
    for (const jump of this.jumps) jump.set(0, 0, 9, 0)
    this.idle.value = 1
    this.key = ''
    this.gone = Infinity
    this.waited = false
    this.smoke.length = 0
    this.floor.visible = false
  }
}
