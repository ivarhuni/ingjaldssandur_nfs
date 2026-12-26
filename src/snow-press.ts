import * as T from 'three'
import type { GrassCar } from './meadow'
import type { SnowPlume } from './snow-plume'
import { heightOf, pressAcross, pressFarAcross, pressParts, pressProfileGLSL, pressTexels, pressUniforms, type PressProfile } from './snow-skin'

// What drives over snow leaves a trench. The last forty metres of it are
// there: whole behind the wheel, and then the drift fills it again. Whoever turns
// on the spot loses it sooner, when he has gone most of the way round, so that
// nobody draws rings on a field. What feet have trodden stays.
//
// One picture of 2048 by 2048 that wraps round the valley twice over. Its red
// is a height, 3 cm a texel over 64 metres round the lens: 128 is snow that
// nobody has touched, less is pressed down, more is the rim that a wheel throws
// up. Its green says how much of a place is trodden, half a metre a texel over
// a kilometre, for whoever looks from afar. One picture, because the land has
// room for one more and no more (sixteen in a shader).
//
// Of the sixteen squares of either each belongs to one place in the valley at a
// time. What has been driven is written down here as well, a line for every
// straight piece of a track, so a square that comes round to another place and
// back again is drawn as it was. (The pattern is meadow-tracks.ts.)
//
// A piece is a line with a breadth, round at both ends. The rims go in first
// and only ever raise the snow, the floors go in after them and only ever press
// it down. So a wheel cuts every rim it crosses, no rim fills a trench, and a
// piece that is drawn twice changes nothing.

const near = pressAcross / pressParts, far = pressFarAcross / pressParts, part = pressTexels / pressParts
/** Pieces that one draw takes, and new ones a picture may bring. What stands in line longer comes as one longer piece. */
const most = 512, turn = 64
/** Metres between two marks, and how far one piece of a straight track may run in the book. */
const spacing = .12, longest = 1.5
/** Metres before the lens, on the ground, that the near half has its middle: what lies behind nobody sees. */
const ahead = 12
/** Metres to either side of a track that the far half marks as near one, however little: the land looks for trenches only there. */
const beside = 1.9
/** Metres that a wheel has rolled on since: until then its track is whole, and from then on it is filled. */
export const lasts = { whole: 24, filled: 42 } as const
/** Degrees that a wheel has turned to one side since, and the same: no ring closes, however small it is. */
export const turns = { whole: 215, filled: 285 } as const
/** Metres a wheel rolls, or degrees it turns, between two looks at what fills up behind it, and pictures between two squares that are drawn again for that. */
const fillStep = 2.5, fillTurn = 12, fillEvery = 4
/** Metres from the edge of a ploughed lane to the middle of the bank beside it. */
const bankAt = .38
/** The middle of a lane that a plough keeps open, and half its breadth. */
export type Ploughed = { points: readonly (readonly [x: number, z: number])[], half: number }

type Cut = PressProfile & { /** how wide it is trodden from afar, and how much */ far: number, dark: number }
/** Across a track, in metres: half its floor, the slope of its wall, the rim outside that, how high the rim stands and how deep the floor lies. */
export const tracks = {
  tyre: { floor: .11, wall: .07, rim: .17, lip: .06, depth: .12, far: .62, dark: .85 },
  tractor: { floor: .24, wall: .08, rim: .22, lip: .08, depth: .16, far: .75, dark: 1 },
  belt: { floor: .237, wall: .07, rim: .10, lip: .035, depth: .09, far: .75, dark: .9 },
  ski: { floor: .055, wall: .045, rim: .06, lip: .02, depth: .05, far: 0, dark: 0 },
  belly: { floor: .30, wall: .16, rim: 0, lip: 0, depth: .03, far: 0, dark: 0 },
  // A foot is a short piece from heel to toe, 26 by 11 cm. A sheep has small hooves, and its belly brushes the snow.
  foot: { floor: .038, wall: .017, rim: .05, lip: .012, depth: .06, far: .3, dark: .3 },
  hoof: { floor: .025, wall: .02, rim: .03, lip: .01, depth: .06, far: .3, dark: .3 },
  path: { floor: .08, wall: .10, rim: 0, lip: 0, depth: .025, far: .45, dark: .5 },
  // What a plough has pushed aside: no floor, only a ridge. A wheel that crosses it cuts a gap.
  bank: { floor: 0, wall: 0, rim: .44, lip: .135, depth: 0, far: .3, dark: 0 },
} satisfies Record<string, Cut>
type Kind = keyof typeof tracks
const kinds = Object.keys(tracks) as Kind[]
/** How far from its middle a track may reach, crumbs and all. */
const breadth = ({ floor, wall, rim }: PressProfile) => floor + wall + rim * 1.22 + .02

/** Numbers of a piece in the book: from x z, to x z, how deep it starts and ends (1 is the depth of its kind), the kind, whose it is, how far that had rolled and turned, and the most it has turned away since. */
const stride = 11
/** And on its way into the picture: the same two ends, the cut, the two depths and how far its square reaches beside the line. */
const each = 11
/** Metres from one print to the next, from the middle to either foot, and from heel to toe but for the round ends. */
const gaits = { foot: { step: .36, apart: .09, long: .15 }, hoof: { step: .26, apart: .10, long: .03 } }
type Walk = { x: number, z: number, side: number, /** pictures in one place */ still: number, stood: boolean, atX: number, atZ: number }
type Contact = { x: number, z: number, deep: number, /** its last line in the book */ line: number, /** in the air */ up: boolean, /** its place in runs */ id: number, /** its lines that are not filled yet, the oldest first */ tail: number[], looked: number, /** and how far it had turned then, and the furthest to either side since */ faced: number, most: number, least: number, /** the way it went last, in degrees */ heading?: number }

/** The ground as the press needs it (terrain-height.ts). */
export type PressLand = {
  height(x: number, z: number): number
  roadEdge(x: number, z: number): number
  inYard(x: number, z: number, reach?: number): boolean
  stripOffset(x: number, z: number): number
  wet(x: number, z: number, height?: number): boolean
}

/** One square of the picture to draw: whole from the book, or only what is new. */
type Job = { distant: boolean, a: number, b: number, whole: boolean }

const place = new T.Vector3(), nose = new T.Vector3()
const smooth = T.MathUtils.smoothstep
const wrap = (n: number) => ((n % pressParts) + pressParts) % pressParts

/** The snow of the valley that stands. Undefined in summer, in a race and on Low. */
let live: SnowPress | undefined
/** One of the cast is here (cast-kit.ts), or a sheep (creatures/herd.ts). Where no snow takes prints nothing happens. */
export function footprint(who: object, x: number, y: number, z: number, yaw: number, kind: 'foot' | 'hoof' = 'foot') { live?.walk(who, x, y, z, yaw, kind) }
/** For a hill of a mission's own that wears the land's material: something of `who` touches the snow here, however high that lies. deep: 0 to 1. Call it once a picture for each wheel or runner, and with deep 0 while it is in the air. */
export function pressSnow(who: object, which: string, x: number, z: number, deep = 1, kind: Kind = 'tyre') { live?.roll(who, which, kind, x, z, deep) }
/** Whether the snow at this place keeps a track by itself, so that a machine need not paint its own. */
export const snowKeeps = (x: number, z: number) => !!live && live.lies(x, z) > .5

export class SnowPress {
  readonly target = new T.WebGLRenderTarget(pressTexels, pressTexels, { type: T.UnsignedByteType, format: T.RGFormat,
    minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, generateMipmaps: true, anisotropy: 8, depthBuffer: false })
  /** Whose place each square shows now. */
  readonly nearOwners = pressUniforms.pressNear.value
  readonly farOwners = pressUniforms.pressFar.value
  /** Every piece of every track of this visit. */
  book = new Float32Array(stride * 4096)
  lines = 0
  private readonly nearCells = new Map<string, number[]>()
  private readonly farCells = new Map<string, number[]>()
  /** What has come since the last picture. */
  private fresh = new Float32Array(stride * 64)
  private count = 0
  private linked = false
  /** New pieces went into the last picture, so the next may do without: the wheel stands over what is missing, a third of a metre at 70. */
  private drew = false
  /** Pictures with new marks since the smaller sizes were made. */
  private stale = 0
  private readonly contacts = new Map<object, Map<string, Contact>>()
  /** Metres that each contact has rolled. The first belongs to what never fills. */
  private runs = [0]
  /** Degrees that each has turned, to the right more and to the left less. Backwards along its own track is no turn. */
  private bends = [0]
  /** Squares in which a track is filling up. */
  private readonly filling = [new Set<string>(), new Set<string>()] as const
  private pictures = 0
  /** Lanes that a plough keeps open. */
  private lanes: (Ploughed & { box: readonly [number, number, number, number] })[] = []
  /** Where each machine stood before, and the powder it still owes. */
  private readonly ways = new Map<object, { x: number, z: number, owed: { grains: number }[] }>()
  private walks = new WeakMap<object, Walk>()
  private room = turn
  /** Machines that threw powder last time: they share the grains. */
  private throwing = 1

  private readonly pieces = new Float32Array(most * each)
  private readonly buffer = new T.InstancedInterleavedBuffer(this.pieces, each)
  private readonly geometry = new T.InstancedBufferGeometry()
  private readonly scene = new T.Scene()
  private readonly camera = new T.Camera()
  private readonly mesh: T.Mesh
  // Red alone: a one in green leaves the smaller of two as it is, and a nought the greater.
  private readonly raising = this.paint('Snow · rims near the lens', { blendEquation: T.MaxEquation }, pressProfileGLSL + `
    void main() { float deep, off = offLine(deep); gl_FragColor = vec4(${heightOf.zero} + pressHeight(off,shape,at,true) * deep * ${heightOf.per},0.,0.,0.); }`)
  private readonly pressing = this.paint('Snow · trenches near the lens', { blendEquation: T.MinEquation }, pressProfileGLSL + `
    void main() { float deep, off = offLine(deep); gl_FragColor = vec4(${heightOf.zero} + pressHeight(off,shape,at,false) * deep * ${heightOf.per},1.,1.,1.); }`)
  // Green alone, the most that ever was.
  private readonly treading = this.paint('Snow · tracks from afar', { blendEquation: T.MaxEquation }, `
    void main() {
      float deep, off = offLine(deep);
      if (off > ${beside.toFixed(2)}) discard;
      gl_FragColor = vec4(0.,.05 + .95 * shape.y * (1. - smoothstep(.35,1.,off / shape.x)) * deep,0.,0.);
    }`)
  private readonly wiping = [new T.Color(1, 0, 0), new T.Color(0, 1, 0)].map((only, i) => this.paint('Snow · a fresh square ' + i,
    { blendSrc: T.ConstantColorFactor, blendDst: T.OneMinusConstantColorFactor, blendColor: only }, `void main() { gl_FragColor = vec4(${heightOf.zero},0.,0.,1.); }`, true))
  private readonly blank = new T.Mesh(new T.PlaneGeometry(2, 2), this.wiping[0])
  private readonly clean = new T.Scene()

  constructor(private readonly land: PressLand) {
    this.target.texture.name = 'Snow · tracks'
    this.buffer.setUsage(T.DynamicDrawUsage)
    this.geometry.setIndex([0, 1, 2, 2, 1, 3])
    this.geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
    for (const [name, size, from] of [['ends', 4, 0], ['cut', 4, 4], ['deeps', 2, 8], ['wide', 1, 10]] as const) this.geometry.setAttribute(name, new T.InterleavedBufferAttribute(this.buffer, size, from))
    this.mesh = new T.Mesh(this.geometry, this.pressing)
    this.mesh.frustumCulled = this.blank.frustumCulled = false
    this.scene.add(this.mesh)
    this.clean.add(this.blank)
    this.scene.matrixWorldAutoUpdate = this.clean.matrixWorldAutoUpdate = false
    this.reset()
    pressUniforms.snowPress.value = this.target.texture
    live = this
  }

  /** One way to draw into the picture. plain: the whole square at once, not pieces. */
  private paint(name: string, blend: Partial<T.ShaderMaterialParameters>, fragmentShader: string, plain = false) {
    return new T.ShaderMaterial({ name, depthTest: false, depthWrite: false, toneMapped: false, transparent: true, side: T.DoubleSide,
      blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, ...blend, uniforms: { square: { value: new T.Vector3() } },
      vertexShader: plain ? 'void main() { gl_Position = vec4(position.xy,0.,1.); }' : `
        attribute vec4 ends, cut; attribute vec2 deeps; attribute float wide; uniform vec3 square;
        flat varying vec4 line, shape; flat varying vec2 depth; varying vec2 at;
        void main() {
          vec2 way = normalize(ends.zw - ends.xy);
          at = (position.y < 0. ? ends.xy : ends.zw) + (way * position.y + vec2(-way.y,way.x) * position.x) * wide;
          line = ends; shape = cut; depth = deeps;
          gl_Position = vec4((at - square.xy) * square.z * 2. - 1.,0.,1.);
        }`,
      fragmentShader: plain ? fragmentShader : `
        flat varying vec4 line, shape; flat varying vec2 depth; varying vec2 at;
        // How far from the line, and how deep the track is at the nearest point of it.
        float offLine(out float deep) {
          vec2 way = line.zw - line.xy, from = at - line.xy;
          float t = clamp(dot(from,way) / dot(way,way),0.,1.);
          deep = mix(depth.x,depth.y,t);
          return length(from - way * t);
        }` + fragmentShader })
  }

  /** Where the machines stand, once a frame. Their hind wheels, their belts and their skis press the snow, and near the lens they throw it up. */
  part(cars: readonly GrassCar[], dt: number, plume?: SnowPlume, eye?: T.Vector3) {
    if (!(dt > 0)) return
    this.room = turn
    let throwing = 0
    for (const { root, axles } of cars) {
      const { rear, rearTyre, front } = (axles ?? {}) as { rear?: number, front?: number, rearTyre?: { x: number, width: number } }
      // A plough drives in the lane it has just cleared: no snow is left there to press or to throw.
      if (!root.visible || root.userData.clearsSnow || rear === undefined || !rearTyre) continue
      place.setFromMatrixPosition(root.matrixWorld)
      nose.set(0, 0, -1).transformDirection(root.matrixWorld)
      const flat = Math.hypot(nose.x, nose.z) || 1, nx = nose.x / flat, nz = nose.z / flat
      // In the air it touches nothing, and what comes down again starts a track of its own.
      let way = this.ways.get(root)
      if (!way) this.ways.set(root, way = { x: place.x, z: place.z, owed: [{ grains: 0 }, { grains: 0 }] })
      const gone = Math.hypot(place.x - way.x, place.z - way.z), speed = gone > 6 ? 0 : gone / dt
      const along = gone ? ((place.x - way.x) * nx + (place.z - way.z) * nz) / gone : 0
      way.x = place.x; way.z = place.z
      if (place.y - this.land.height(place.x, place.z) > .5) { for (const contact of this.contacts.get(root)?.values() ?? []) contact.up = true; continue }
      const belt = rearTyre.x < .05 && rearTyre.width > .3, kind: Kind = belt ? 'belt' : rearTyre.width > .36 ? 'tractor' : 'tyre'
      const x = place.x - nx * rear, z = place.z - nz * rear
      if (belt) {
        this.roll(root, 'belt', kind, x, z)
        // The runners of a snowmobile stand 56 cm to either side.
        for (const side of [-1, 1]) this.roll(root, 'ski' + side, 'ski', place.x - nx * (front ?? -.9) - nz * .565 * side, place.z - nz * (front ?? -.9) + nx * .565 * side)
      } else if (rearTyre.x < .05) this.roll(root, 'wheel', kind, x, z)
      else {
        if (rearTyre.x > .5) this.roll(root, 'belly', 'belly', x, z)
        for (const side of [-1, 1]) {
          this.roll(root, 'wheel' + side, kind, x - nz * rearTyre.x * side, z + nx * rearTyre.x * side)
          // In a bend the front wheels cut a line of their own.
          if (front !== undefined) this.roll(root, 'front' + side, 'tyre', place.x - nx * front - nz * rearTyre.x * side, place.z - nz * front + nx * rearTyre.x * side)
        }
      }
      if (!plume || !eye || along < .5 || speed < 4.5 || Math.hypot(place.x - eye.x, place.z - eye.z) > 45) continue
      throwing++
      for (const [i, side] of (rearTyre.x < .05 ? [0] : [-1, 1]).entries()) {
        const px = x - nz * rearTyre.x * side, pz = z + nx * rearTyre.x * side
        if (this.lies(px, pz) > .3) plume.throw(px, this.land.height(px, pz), pz, nx, nz, side, speed, dt, way.owed[i], 1 / this.throwing)
      }
    }
    this.throwing = Math.max(1, throwing)
  }

  /** How deep the snow lets itself be pressed here: 0 on a road, on a ploughed lane, in a yard, in water. */
  lies(x: number, z: number) {
    const { land } = this, edge = land.roadEdge(x, z)
    if (edge <= .2 || land.inYard(x, z) || land.wet(x, z)) return 0
    return smooth(edge, .2, 1.4) * smooth(land.stripOffset(x, z), .5, 2.5) * smooth(this.offLane(x, z), -.12, .08)
  }
  /** Metres to the edge of the nearest ploughed lane, less than 0 on it, 9 when none is near. */
  private offLane(x: number, z: number) {
    let least = 9
    for (const { points, half, box } of this.lanes) {
      if (x < box[0] || x > box[1] || z < box[2] || z > box[3]) continue
      for (let i = 1; i < points.length; i++) {
        const [ax, az] = points[i - 1], dx = points[i][0] - ax, dz = points[i][1] - az, t = T.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1)
        least = Math.min(least, Math.hypot(x - ax - dx * t, z - az - dz * t) - half)
      }
    }
    return least
  }
  /** These lanes are ploughed: a bank lies along both sides, but not across a road or in a yard. */
  plough(lanes: readonly Ploughed[]) {
    this.lanes = lanes.map(lane => {
      const xs = lane.points.map(p => p[0]), zs = lane.points.map(p => p[1])
      return { ...lane, box: [Math.min(...xs) - 9, Math.max(...xs) + 9, Math.min(...zs) - 9, Math.max(...zs) + 9] }
    })
    this.pile()
  }
  private pile() {
    for (const { points, half } of this.lanes) for (const side of [-1, 1]) {
      // A point every metre or so, each a little nearer or further, higher or lower than the last.
      let from: { x: number, z: number, deep: number } | undefined, n = 0
      for (let i = 1; i < points.length; i++) {
        const [ax, az] = points[i - 1], dx = points[i][0] - ax, dz = points[i][1] - az, long = Math.hypot(dx, dz) || 1, steps = Math.max(1, Math.round(long / 1.1))
        for (let k = i === 1 ? 0 : 1; k <= steps; k++, n++) {
          const off = (half + bankAt + .09 * Math.sin(n * 1.7 + side) + .06 * Math.sin(n * .41 + side * 2)) * side
          const x = ax + dx * k / steps - dz / long * off, z = az + dz * k / steps + dx / long * off, deep = this.lies(x, z) * (.82 + .18 * Math.sin(n * 2.3 + side * 2))
          if (from && (deep > .05 || from.deep > .05)) this.write([from.x, from.z, x, z, from.deep, deep, kinds.indexOf('bank'), 0, 0, 0, 0], -1)
          from = { x, z, deep }
        }
      }
    }
  }

  /** One thing that touches the snow has come to here. */
  roll(who: object, which: string, kind: Kind, x: number, z: number, deep = this.lies(x, z)) {
    let own = this.contacts.get(who)
    if (!own) this.contacts.set(who, own = new Map())
    const from = own.get(which)
    if (!from) { own.set(which, { x, z, deep, line: -1, up: false, id: this.runs.push(0) - 1, tail: [], looked: 0, faced: 0, most: 0, least: 0 }); this.bends.push(0); return }
    const way = Math.hypot(x - from.x, z - from.z)
    // It comes down again somewhere else, or somebody has put it there.
    if (from.up || way > 6) { Object.assign(from, { x, z, deep, line: -1, up: false, heading: undefined }); return }
    if (way < spacing || this.room <= 0) return
    this.runs[from.id] += way
    const heading = Math.atan2(z - from.z, x - from.x) * 180 / Math.PI, bend = heading - (from.heading ?? heading)
    this.bends[from.id] += bend - 180 * Math.round(bend / 180)
    if (deep || from.deep) {
      const line = this.press(kind, from.x, from.z, x, z, from.deep, deep, from.line, from.id)
      if (line !== from.line) from.tail.push(from.line = line)
    } else from.line = -1
    Object.assign(from, { x, z, deep, heading })
    this.fill(from)
  }
  /** What lies far enough behind fills up: the squares it lies in are drawn again, a step at a time. */
  private fill(contact: Contact) {
    const { book } = this, { id } = contact, run = this.runs[id], bend = this.bends[id]
    contact.most = Math.max(contact.most, bend)
    contact.least = Math.min(contact.least, bend)
    if (run - contact.looked < fillStep && Math.abs(bend - contact.faced) < fillTurn) return
    contact.looked = run
    contact.faced = bend
    contact.tail = contact.tail.filter(line => {
      const i = line * stride
      // It may turn back again: what is filled stays filled.
      book[i + 10] = Math.max(book[i + 10], contact.most - book[i + 9], book[i + 9] - contact.least)
      const much = this.left(line)
      if (much < 1) {
        this.squares(book, i, near, (a, b) => this.filling[0].add(a + ',' + b))
        if (this.cutOf(book, i).far) this.squares(book, i, far, (a, b) => this.filling[1].add(a + ',' + b))
      }
      return much > 0
    })
    contact.most = contact.least = bend
  }
  /** How much of a line of the book is still there. */
  private left(line: number) {
    const { book } = this, i = line * stride, id = book[i + 7]
    return id ? Math.min(1 - smooth(this.runs[id] - book[i + 8], lasts.whole, lasts.filled), 1 - smooth(Math.max(book[i + 10], Math.abs(this.bends[id] - book[i + 9])), turns.whole, turns.filled)) : 1
  }

  /** Somebody walks here, or stands: a print under each foot in turn, and two side by side where he stays. yaw 0 looks along z. */
  walk(who: object, x: number, y: number, z: number, yaw: number, kind: keyof typeof gaits) {
    const { step, apart, long } = gaits[kind], from = this.walks.get(who)
    if (!from || Math.hypot(x - from.atX, z - from.atZ) > 1.5) { this.walks.set(who, { x, z, side: 1, still: 0, stood: false, atX: x, atZ: z }); return }
    from.still = Math.hypot(x - from.atX, z - from.atZ) < .002 ? from.still + 1 : 0
    from.atX = x; from.atZ = z
    const dx = x - from.x, dz = z - from.z, way = Math.hypot(dx, dz), stands = from.still > 5 && (!from.stood || way > .08)
    if (!stands && way < step || this.room <= 1) return
    // Whoever walks turns his feet along his way, whoever stands along his look.
    const fx = stands ? Math.sin(yaw) : dx / way, fz = stands ? Math.cos(yaw) : dz / way
    // On a step, a wagon or a drift the snow of the field is not under his feet.
    const deep = y - this.land.height(x, z) < .25 ? this.lies(x, z) : 0
    for (const side of stands ? [-1, 1] : [from.side = -from.side]) {
      const px = x + fz * apart * side, pz = z - fx * apart * side
      if (deep) this.press(kind, px - fx * long / 2, pz - fz * long / 2, px + fx * long / 2, pz + fz * long / 2, deep, deep, -1)
    }
    if (kind === 'hoof' && !stands && deep) this.press('path', from.x, from.z, x, z, deep, deep, -1)
    from.stood = stands
    from.x = x; from.z = z
  }

  /** One straight piece, for the next picture and for the book. */
  private press(kind: Kind, ax: number, az: number, x: number, z: number, from: number, to: number, line: number, id = 0) {
    this.room--
    const piece = [ax, az, x, z, from, to, kinds.indexOf(kind), id, this.runs[id], this.bends[id], 0]
    if ((this.count + 1) * stride > this.fresh.length) { const more = new Float32Array(this.fresh.length * 2); more.set(this.fresh); this.fresh = more }
    this.fresh.set(piece, this.count++ * stride)
    return this.write(piece, line)
  }

  /** Into the book. A track that runs straight on is one line, not ten. */
  private write(piece: number[], line: number) {
    const { book } = this, [ax, az, x, z, , deep] = piece
    if (line >= 0) {
      const i = line * stride, dx = x - book[i], dz = z - book[i + 1], long = Math.hypot(dx, dz)
      if (long < longest && Math.abs((ax - book[i]) * dz - (az - book[i + 1]) * dx) < .006 * long && Math.abs(book[i + 5] - deep) < .02 && this.shared(book[i], book[i + 1], x, z)) {
        book[i + 2] = x; book[i + 3] = z; book[i + 5] = deep; book[i + 8] = piece[8]; book[i + 9] = piece[9]
        return line
      }
    }
    if ((this.lines + 1) * stride > book.length) { this.book = new Float32Array(book.length * 2); this.book.set(book) }
    this.book.set(piece, this.lines * stride)
    const n = this.lines++
    for (const [cells, size] of [[this.nearCells, near], [this.farCells, far]] as const) this.squares(piece, 0, size, (a, b) => {
      const key = a + ',' + b, list = cells.get(key)
      if (list) list.push(n)
      else cells.set(key, [n])
    })
    return n
  }
  /** Both ends in the middle of one square, so that the line needs no other list. */
  private shared(ax: number, az: number, x: number, z: number) {
    const same = (a: number, b: number) => Math.floor((a - beside) / near) === Math.floor((b - beside) / near) && Math.floor((a + beside) / near) === Math.floor((b + beside) / near)
    return same(ax, x) && same(az, z)
  }
  private squares(from: ArrayLike<number>, i: number, size: number, visit: (a: number, b: number) => void) {
    const x0 = Math.min(from[i], from[i + 2]) - beside, x1 = Math.max(from[i], from[i + 2]) + beside, z0 = Math.min(from[i + 1], from[i + 3]) - beside, z1 = Math.max(from[i + 1], from[i + 3]) + beside
    for (let a = Math.floor(x0 / size); a <= Math.floor(x1 / size); a++) for (let b = Math.floor(z0 / size); b <= Math.floor(z1 / size); b++) visit(a, b)
  }
  private cutOf(from: Float32Array, i: number): Cut { return tracks[kinds[from[i + 6]]] }

  /** One piece from here into the buffer. much: how much of it is left. */
  private lay(from: Float32Array, i: number, at: number, distant: boolean, much: number) {
    const cut = this.cutOf(from, i), { pieces } = this, k = at * each
    for (let c = 0; c < 4; c++) pieces[k + c] = from[i + c]
    pieces[k + 4] = distant ? cut.far : cut.floor
    pieces[k + 5] = distant ? cut.dark : cut.wall
    pieces[k + 6] = cut.rim
    pieces[k + 7] = Math.round(cut.lip * 1000) + cut.depth
    pieces[k + 8] = from[i + 4] * much
    pieces[k + 9] = from[i + 5] * much
    pieces[k + 10] = distant ? beside : breadth(cut)
  }

  /** Before a picture: the squares before this lens show what has been driven there. */
  prepare(renderer: T.WebGLRenderer, eye: T.Vector3, turned?: T.Quaternion) {
    const { x, z } = turned ? nose.set(0, 0, -ahead).applyQuaternion(turned).add(eye) : eye
    pressUniforms.pressLens.value.set(x, z)
    if (!this.lines && this.linked) return
    const rest = this.drew && this.count > 0
    const jobs = new Map<string, Job>()
    for (const distant of [false, true]) {
      const size = distant ? far : near, owners = distant ? this.farOwners : this.nearOwners, cells = distant ? this.farCells : this.nearCells
      let restored = 0
      // What is new goes into every square that shows its place, whichever lens asked for that.
      if (!rest) for (let k = 0; k < this.count; k++) this.squares(this.fresh, k * stride, size, (a, b) => {
        const owner = owners[wrap(a) + wrap(b) * pressParts]
        if (owner.x === a && owner.y === b) jobs.set(distant + ' ' + a + ' ' + b, { distant, a, b, whole: false })
      })
      for (let i = 0; i < pressParts; i++) for (let j = 0; j < pressParts; j++) {
        // The place nearest to the middle among all that share this square.
        const a = i + pressParts * Math.round((x / size - .5 - i) / pressParts), b = j + pressParts * Math.round((z / size - .5 - j) / pressParts)
        const owner = owners[i + j * pressParts]
        if (owner.x === a && owner.y === b || !cells.has(a + ',' + b) || distant && restored === 2) continue
        // Somebody comes back to where he was: that square is drawn again from the book. What it showed is far away.
        jobs.delete(distant + ' ' + owner.x + ' ' + owner.y)
        jobs.set(distant + ' ' + a + ' ' + b, { distant, a, b, whole: true })
        restored++
      }
    }
    // One square in which an old track fills up, far fewer than pictures: nobody sees a centimetre go thirty metres behind the car.
    if (this.filling[0].size + this.filling[1].size && ++this.pictures >= fillEvery) {
      this.pictures = 0
      for (const [i, keys] of this.filling.entries()) for (const key of keys) {
        keys.delete(key)
        const [a, b] = key.split(',').map(Number), owner = (i ? this.farOwners : this.nearOwners)[wrap(a) + wrap(b) * pressParts]
        if (owner.x !== a || owner.y !== b) continue
        jobs.set(!!i + ' ' + a + ' ' + b, { distant: !!i, a, b, whole: true })
        break
      }
    }
    // The look into the snow begins over the top of a bank wherever one is near.
    pressUniforms.pressTop.value = this.lanes.length && this.lanes.some(({ box }) => eye.x > box[0] - 40 && eye.x < box[1] + 40 && eye.z > box[2] - 40 && eye.z < box[3] + 40) ? .17 : .09
    this.drew = !rest && this.count > 0
    if (rest && !jobs.size) return
    if (jobs.size || this.stale || !this.linked) this.draw(renderer, [...jobs.values()])
    if (!rest) this.count = 0
  }

  private draw(renderer: T.WebGLRenderer, jobs: readonly Job[]) {
    const { target, mesh, blank, geometry, raising, pressing, treading } = this, before = renderer.getRenderTarget(), clear = renderer.autoClear, shadows = renderer.shadowMap, auto = shadows.autoUpdate, due = shadows.needsUpdate
    shadows.autoUpdate = shadows.needsUpdate = false
    renderer.autoClear = false
    target.scissorTest = true
    target.texture.generateMipmaps = true
    const fill = (material: T.ShaderMaterial, scene: T.Scene, on: T.Mesh) => { on.material = material; renderer.setRenderTarget(target); renderer.render(scene, this.camera) }
    let n = 0
    const flush = (material: T.ShaderMaterial) => {
      if (!n) return
      this.buffer.clearUpdateRanges()
      this.buffer.addUpdateRange(0, n * each)
      this.buffer.needsUpdate = true
      geometry.instanceCount = n
      fill(material, this.scene, mesh)
      n = 0
    }
    const lay = (from: Float32Array, i: number, material: T.ShaderMaterial) => {
      const cut = this.cutOf(from, i), much = from === this.book ? this.left(i / stride) : 1
      if (!much || (material === treading ? !cut.far : material === raising ? !cut.rim : !cut.depth)) return
      this.lay(from, i, n++, material === treading, much)
      if (n === most) flush(material)
    }
    try {
      if (!this.linked) {
        // Every program links and every texel is snow before the first wheel turns.
        target.viewport.set(0, 0, pressTexels, pressTexels)
        target.scissor.copy(target.viewport)
        for (const material of this.wiping) fill(material, this.clean, blank)
        geometry.instanceCount = 0
        for (const material of [raising, pressing, treading]) fill(material, this.scene, mesh)
        this.linked = true
      }
      target.texture.generateMipmaps = false
      for (const { distant, a, b, whole } of jobs) {
        const x = wrap(a), y = wrap(b), size = distant ? far : near, owners = distant ? this.farOwners : this.nearOwners
        const { book, fresh } = this, cells = distant ? this.farCells : this.nearCells, key = a + ',' + b, all = cells.get(key) ?? []
        // What is filled goes out of the lists as well, so a long evening does not make them longer.
        const lines = whole ? all.filter(line => this.left(line)) : all
        if (lines.length < all.length) { if (lines.length) cells.set(key, lines); else cells.delete(key) }
        target.viewport.set(x * part, y * part, part, part)
        target.scissor.copy(target.viewport)
        for (const material of [raising, pressing, treading]) material.uniforms.square.value.set(a * size, b * size, 1 / size)
        if (whole) {
          fill(this.wiping[+distant], this.clean, blank)
          owners[x + y * pressParts].set(a, b)
          for (const material of distant ? [treading] : [raising, pressing]) {
            for (const line of lines) lay(book, line * stride, material)
            flush(material)
          }
          continue
        }
        const first = distant ? treading : raising
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
        for (let i = 0; i < this.count * stride; i += stride) {
          const wide = breadth(this.cutOf(fresh, i))
          let here = false
          this.squares(fresh, i, size, (c, d) => { here ||= c === a && d === b })
          if (!here) continue
          x0 = Math.min(x0, fresh[i] - wide, fresh[i + 2] - wide); x1 = Math.max(x1, fresh[i] + wide, fresh[i + 2] + wide)
          z0 = Math.min(z0, fresh[i + 1] - wide, fresh[i + 3] - wide); z1 = Math.max(z1, fresh[i + 1] + wide, fresh[i + 3] + wide)
          lay(fresh, i, first)
        }
        flush(first)
        if (distant) continue
        // Every trench that the new rims came near, the new ones among them.
        for (const line of lines) {
          const i = line * stride, wide = breadth(this.cutOf(book, i))
          if (Math.min(book[i], book[i + 2]) - wide < x1 && Math.max(book[i], book[i + 2]) + wide > x0 && Math.min(book[i + 1], book[i + 3]) - wide < z1 && Math.max(book[i + 1], book[i + 3]) + wide > z0) lay(book, i, pressing)
        }
        flush(pressing)
      }
      const { value: made } = pressUniforms.pressNew
      if (jobs.length) { this.stale++; pressUniforms.pressOn.value = 1 }
      for (let i = 0; i < this.count * stride; i += stride) for (const k of [i, i + 2]) {
        const x = this.fresh[k], z = this.fresh[k + 1], first = made.x > made.z
        made.set(first ? x - beside : Math.min(made.x, x - beside), first ? z - beside : Math.min(made.y, z - beside), first ? x + beside : Math.max(made.z, x + beside), first ? z + beside : Math.max(made.w, z + beside))
      }
      // The smaller sizes, which the land reads for a flat view and to see where nothing is. They follow every fourth time: until then it reads the full size where new marks lie.
      if (this.stale > 3 || this.stale && !jobs.length || jobs.some(job => job.whole)) {
        this.stale = 0
        made.set(1, 1, 0, 0)
        target.texture.generateMipmaps = true
        geometry.instanceCount = 0
        fill(pressing, this.scene, mesh)
      }
    } finally {
      renderer.setRenderTarget(before)
      renderer.autoClear = clear
      shadows.autoUpdate = auto
      shadows.needsUpdate = due
    }
  }

  /** How far the snow is pressed down here (less than 0) or thrown up, in metres, by the book: the same as the picture shows, but for its crumbs. */
  at(x: number, z: number) {
    let rim = 0, floor = Infinity
    for (const line of this.nearCells.get(Math.floor(x / near) + ',' + Math.floor(z / near)) ?? []) {
      const { off, deep, cut } = this.nearest(line, x, z), top = cut.floor + cut.wall
      if (cut.rim) rim = Math.max(rim, cut.lip * (1 - smooth(off, top, top + cut.rim)) * deep)
      if (off < top) floor = Math.min(floor, T.MathUtils.lerp(-cut.depth, cut.lip, smooth(off, cut.floor, top)) * deep)
    }
    return Math.min(rim, floor)
  }
  /** How trodden this place looks from afar, 0 to 1. */
  trodden(x: number, z: number) {
    let most = 0
    for (const line of this.farCells.get(Math.floor(x / far) + ',' + Math.floor(z / far)) ?? []) {
      const { off, deep, cut } = this.nearest(line, x, z)
      if (cut.far) most = Math.max(most, cut.dark * (1 - smooth(off / cut.far, .35, 1)) * deep)
    }
    return most
  }
  private nearest(line: number, x: number, z: number) {
    const { book } = this, i = line * stride, dx = book[i + 2] - book[i], dz = book[i + 3] - book[i + 1]
    const t = T.MathUtils.clamp(((x - book[i]) * dx + (z - book[i + 1]) * dz) / (dx * dx + dz * dz), 0, 1)
    return { off: Math.hypot(x - book[i] - dx * t, z - book[i + 1] - dz * t), deep: T.MathUtils.lerp(book[i + 4], book[i + 5], t) * this.left(line), cut: this.cutOf(book, i) }
  }

  /** Nobody has driven here. */
  reset() {
    for (const owner of [...this.nearOwners, ...this.farOwners]) owner.set(1e6, 1e6)
    this.contacts.clear()
    this.ways.clear()
    this.walks = new WeakMap()
    this.nearCells.clear()
    this.farCells.clear()
    this.count = this.lines = 0
    this.runs.length = this.bends.length = 1
    for (const keys of this.filling) keys.clear()
    pressUniforms.pressOn.value = 0
    pressUniforms.pressNew.value.set(1, 1, 0, 0)
    this.pile()
  }

  dispose() {
    if (live === this) live = undefined
    if (pressUniforms.snowPress.value === this.target.texture) { pressUniforms.snowPress.value = null; pressUniforms.pressOn.value = 0 }
    this.target.dispose()
    this.geometry.dispose()
    this.blank.geometry.dispose()
    for (const material of [this.raising, this.pressing, this.treading, ...this.wiping]) material.dispose()
  }
}
