import * as T from 'three'
import { lampField } from '../../lamp-field'

// Sparks and fireworks. A spark is thrown once and then belongs to the graphics
// card: its path through the air is a formula, so ten thousand of them cost the
// processor nothing. Fireworks are made of them, with a flash that lights the
// ground and everybody who stands on it.

const vertex = /* glsl */`
  attribute vec4 born, thrown, paint; attribute vec2 how;
  uniform float clock, shutter;
  varying vec3 vColour; varying vec2 vAt;
  vec3 path(float t) {
    float d = how.x, k = (1. - exp(-d*t))/d;
    return born.xyz + thrown.xyz*k - vec3(0.,how.y*(t - k)/d,0.);
  }
  void main() {
    float age = clock - born.w, life = thrown.w, u = age/life;
    if (age < 0. || u >= 1.) { gl_Position = vec4(2.,2.,2.,1.); return; }
    // As long as the shutter is open they draw a line.
    vec4 a = viewMatrix*vec4(path(age),1.), b = viewMatrix*vec4(path(max(0.,age - shutter)),1.);
    vec2 along = a.xy - b.xy; float far = length(along);
    along = far > 1e-4 ? along/far : vec2(0.,1.);
    float wide = paint.w*(.35 + .65*(1. - u))*max(1.,-a.z*.0011/paint.w);
    vec4 p = mix(b,a,position.y*.5 + .5);
    p.xy += along*position.y*wide + vec2(along.y,-along.x)*position.x*wide;
    float twinkle = .72 + .28*sin(age*41. + born.x*13. + thrown.x*7.);
    // White hot, then its own colour, then embers.
    vec3 hot = mix(vec3(1.6,1.45,1.2)*max(max(paint.r,paint.g),paint.b),paint.rgb,smoothstep(0.,.16,u));
    vColour = mix(hot,paint.rgb*vec3(.9,.42,.25),smoothstep(.55,1.,u))*pow(1. - u,.8)*twinkle*step(a.z,-.2);
    vAt = position.xy;
    gl_Position = projectionMatrix*p;
  }`, fragment = /* glsl */`
  varying vec3 vColour; varying vec2 vAt;
  void main() { float d = max(0.,1. - dot(vAt,vAt)); gl_FragColor = vec4(vColour*d*d,0.); }`

let turn = 11
const lot = () => (turn = turn * 16807 % 2147483647) / 2147483647
const paint = new T.Color()

export class Sparks {
  readonly mesh: T.Mesh
  private readonly born: T.InstancedBufferAttribute
  private readonly thrown: T.InstancedBufferAttribute
  private readonly paint: T.InstancedBufferAttribute
  private readonly how: T.InstancedBufferAttribute
  private readonly clock = { value: 0 }
  private next = 0
  private first = -1
  private dead = 0
  constructor(readonly room: number, name = 'Sparks') {
    const g = new T.InstancedBufferGeometry(), own = (n: number) => new T.InstancedBufferAttribute(new Float32Array(n * room), n).setUsage(T.DynamicDrawUsage)
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2])
    this.born = own(4); this.thrown = own(4); this.paint = own(4); this.how = own(2)
    this.born.array.fill(-99); this.thrown.array.fill(.01); this.how.array.fill(1)
    g.setAttribute('born', this.born); g.setAttribute('thrown', this.thrown); g.setAttribute('paint', this.paint); g.setAttribute('how', this.how)
    g.instanceCount = room
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ name, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, uniforms: { clock: this.clock, shutter: { value: .035 } },
      blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendEquation: T.AddEquation }))
    this.mesh.name = name; this.mesh.frustumCulled = false; this.mesh.renderOrder = 9
  }
  /** drag: how the air holds it. weight: metres a second and second it falls. */
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, colour: T.Color, bright: number, size: number, drag = 1.2, weight = 7) {
    const i = this.next
    if (this.first < 0) this.first = i
    this.next = (i + 1) % this.room
    this.born.setXYZW(i, x, y, z, this.clock.value); this.thrown.setXYZW(i, vx, vy, vz, life)
    this.paint.setXYZW(i, colour.r * bright, colour.g * bright, colour.b * bright, size); this.how.setXY(i, drag, weight)
    this.dead = Math.max(this.dead, this.clock.value + life)
  }
  update(dt: number) {
    this.clock.value += dt
    // Nothing glows any more: nothing is drawn.
    this.mesh.visible = this.clock.value < this.dead + .1
    if (this.first < 0) return
    const { first, next, room } = this
    for (const a of [this.born, this.thrown, this.paint, this.how]) {
      a.clearUpdateRanges()
      if (next > first) a.addUpdateRange(first * a.itemSize, (next - first) * a.itemSize)
      else { a.addUpdateRange(first * a.itemSize, (room - first) * a.itemSize); if (next) a.addUpdateRange(0, next * a.itemSize) }
      a.needsUpdate = true
    }
    this.first = -1
  }
}

export type Shell = 'peony' | 'ring' | 'willow' | 'heart' | 'cake'
interface Rocket { x: number, y: number, z: number, vx: number, vy: number, vz: number, fuse: number, kind: Shell, colour: number, big: number, debt: number }
interface Flash { x: number, y: number, z: number, colour: number, left: number, all: number, big: number }

/** Rockets, and what becomes of them. */
export class Fireworks {
  readonly sparks: Sparks
  private readonly rockets: Rocket[] = []
  private readonly flashes: Flash[] = []
  private readonly waiting: { t: number, go: () => void }[] = []
  /** Told when one goes up and when it bursts. */
  bang?: (what: 'up' | 'burst', x: number, y: number, z: number, big: number) => void
  constructor(room = 6000) { this.sparks = new Sparks(room, 'Fireworks') }
  get mesh() { return this.sparks.mesh }

  up(x: number, y: number, z: number, high: number, kind: Shell, colour: number, big = 1, drift = 0) {
    const fuse = .9 + high * .016, vy = high / fuse + 1.2 * fuse
    this.rockets.push({ x, y, z, vx: drift + (lot() - .5) * 2, vy, vz: (lot() - .5) * 2, fuse, kind, colour, big, debt: 0 })
    this.bang?.('up', x, y, z, big)
  }
  after(t: number, go: () => void) { this.waiting.push({ t, go }) }

  burst(x: number, y: number, z: number, kind: Shell, colour: number, big = 1) {
    const { sparks } = this, own = new T.Color(colour), pale = new T.Color(0xffe2a0), n = Math.round((kind === 'willow' ? 190 : kind === 'peony' ? 240 : 150) * Math.min(1.6, big)), fast = 15 * Math.sqrt(big)
    const face = lot() * Math.PI, fx = Math.cos(face), fz = Math.sin(face), tilt = .5 * (lot() - .5)
    for (let i = 0; i < n; i++) {
      let a = lot() * 2 * Math.PI, vx = 0, vy = 0, vz = 0, life = 1.5 + .7 * lot(), drag = 1.7, weight = 3.2, size = .10 * Math.sqrt(big), c = own
      if (kind === 'peony' || kind === 'willow') {
        const h = lot() * 2 - 1, r = Math.sqrt(1 - h * h), k = fast * (kind === 'willow' ? .82 : i % 3 ? 1 : .55) * (.93 + .14 * lot())
        vx = Math.cos(a) * r * k; vy = h * k; vz = Math.sin(a) * r * k
        if (kind === 'willow') { life = 2.6 + 1.1 * lot(); drag = 1.15; weight = 5.6; c = pale; size *= .8 } else if (i % 3 === 0) c = pale
      } else {
        // Flat pictures in the sky, and everybody sees them from somewhere.
        let u = 0, v = 0
        a = i / n * 2 * Math.PI
        if (kind === 'ring') { u = Math.cos(a); v = Math.sin(a) } else if (kind === 'heart') { u = .062 * 16 * Math.sin(a) ** 3; v = .062 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) + .1 }
        else [u, v, c] = cakeIn(i / n, own)
        const k = fast * (.98 + .04 * lot())
        vx = u * k * fx - v * k * tilt * fz; vz = u * k * fz + v * k * tilt * fx; vy = v * k; drag = 2.1; weight = 1.6; life = 2.1 + .5 * lot(); size *= 1.15
      }
      sparks.add(x, y, z, vx, vy, vz, life, c, 3.4, size, drag, weight)
    }
    this.flashes.push({ x, y, z, colour, left: 1.1, all: 1.1, big })
    this.bang?.('burst', x, y, z, big)
  }
  update(dt: number) {
    for (const w of this.waiting) if ((w.t -= dt) <= 0) w.go()
    for (let i = this.waiting.length - 1; i >= 0; i--) if (this.waiting[i].t <= 0) this.waiting.splice(i, 1)
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i]
      r.fuse -= dt; r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt; r.vy -= 2.4 * dt
      r.debt += dt * 90
      while (r.debt > 1) { r.debt--; sparksColour.setHex(0xffb45a); this.sparks.add(r.x, r.y - .3 * lot(), r.z, (lot() - .5) * 1.6, -3 - 3 * lot(), (lot() - .5) * 1.6, .35 + .5 * lot(), sparksColour, 2.6, .05, 1.4, 5) }
      if (r.fuse <= 0) { this.rockets.splice(i, 1); this.burst(r.x, r.y, r.z, r.kind, r.colour, r.big) }
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i], k = (f.left / f.all) ** 2
      f.left -= dt
      if (f.left <= 0) { this.flashes.splice(i, 1); continue }
      // As if it hung lower than it does, or its light would never reach the grass.
      lampField.add(f.x, f.y - Math.max(0, f.y - this.floor - 22), f.z, 78 * Math.sqrt(f.big), f.colour, 3.2 * k)
    }
    this.sparks.update(dt)
  }
  /** Where the ground lies about here. */
  floor = 0
}
const sparksColour = new T.Color()
/** A cake with a candle, drawn with sparks. */
function cakeIn(t: number, own: T.Color): [number, number, T.Color] {
  const lines: readonly [number, number, number, number, number][] = [[-.9, -.8, .9, -.8, 0], [-.9, -.8, -.9, -.2, 0], [.9, -.8, .9, -.2, 0], [-.9, -.2, .9, -.2, 1], [-.55, -.2, -.55, .3, 0], [.55, -.2, .55, .3, 0], [-.55, .3, .55, .3, 1], [0, .3, 0, .68, 2], [-.10, .82, .10, .98, 3], [.10, .82, -.10, .98, 3]]
  const k = Math.min(lines.length - 1, Math.floor(t * lines.length)), u = t * lines.length - k, [a, b, c, d, w] = lines[k]
  return [a + (c - a) * u, b + (d - b) * u, w === 0 ? own : paint.setHex(w === 1 ? 0xffffff : w === 2 ? 0x4aa8ff : 0xffb020)]
}
