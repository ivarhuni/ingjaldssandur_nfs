import * as T from 'three'
import { linkAhead } from './link-ahead'
import { landAt } from './terrain-height'
import type { Racer, Track, VehicleModel } from './types'

// Where somebody has driven in the heath one can see it for the rest of the
// race: two dark ruts in the turf, blue ones in the snow. A list of short strips
// on the ground, one draw. The standing grass has its own map of the ground
// from above (meadow-plan.ts), and the same strips are pressed into that too,
// so the blades lie down where the wheels went, also on the next lap.

const across = 4, room = { high: 24000, low: 9000 } as const
/** Metres between two cross sections of a rut. */
const stride = 1.4

const vertex = /* glsl */`
  attribute vec3 rut;    // across -1..1, how deep, metres along
  varying vec3 vRut;
  varying float vFar;
  void main() {
    vRut = rut;
    vec4 p = viewMatrix * vec4(position,1.);
    vFar = -p.z;
    gl_Position = projectionMatrix * p;
  }
`
// Ruts multiply what lies below them, so sun, shade, rain and fog stay right.
const shape = /* glsl */`
  varying vec3 vRut;
  varying float vFar;
  uniform vec3 deep, lip;
  float tornAt(float d) { return .5 + .25 * sin(d * 2.31) + .17 * sin(d * 5.93 + 1.1) + .08 * sin(d * 14.7); }
  vec3 rutColour(float wide, out float tyre) {
    float a = abs(vRut.x) + .10 * (tornAt(vRut.z + 7. * sign(vRut.x)) - .5), w = max(.16,fwidth(vRut.x) * wide);
    tyre = (1. - smoothstep(.62 - w,.62 + w,a)) * vRut.y;
    float rim = smoothstep(.5,.72,a) * (1. - smoothstep(.8,1.,a)) * vRut.y / (1. + 2. * w);
    return mix(vec3(1.),deep,tyre * (.72 + .5 * (tornAt(vRut.z * .7) - .5))) * mix(vec3(1.),lip,rim);
  }
`

export class HeathTracks {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  /** Strips laid since the start, and which start that was. */
  laid = 0
  era = 0
  private readonly place: T.BufferAttribute
  private readonly marks: T.BufferAttribute
  private readonly room: number
  private readonly wheels = new Map<Racer, { x: number, z: number, along: number, live: boolean, edge: Float32Array }>()
  private readonly above = new T.Scene()
  private readonly press: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private readonly whole = new T.Box3()
  private paintOnly = false
  private linked = false
  private sent = 0

  constructor(private readonly track: Track, winter: boolean, plain: boolean) {
    this.room = plain ? room.low : room.high
    const geometry = new T.BufferGeometry(), index = new Uint32Array(6 * this.room)
    for (let i = 0; i < this.room; i++) index.set([0, 1, 2, 2, 1, 3].map(k => 4 * i + k), 6 * i)
    this.place = new T.BufferAttribute(new Float32Array(3 * across * this.room), 3).setUsage(T.DynamicDrawUsage)
    this.marks = new T.BufferAttribute(new Float32Array(3 * across * this.room), 3).setUsage(T.DynamicDrawUsage)
    geometry.setIndex(new T.BufferAttribute(index, 1)).setAttribute('position', this.place).setAttribute('rut', this.marks)
    geometry.setDrawRange(0, 0)
    const multiply = { transparent: true, depthWrite: false, toneMapped: false, side: T.DoubleSide, blending: T.CustomBlending,
      blendEquation: T.AddEquation, blendSrc: T.ZeroFactor, blendDst: T.SrcColorFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor } as const
    const uniforms = winter ? { deep: { value: new T.Color().setRGB(.50, .62, .82) }, lip: { value: new T.Color().setRGB(1.10, 1.09, 1.06) } }
      : { deep: { value: new T.Color().setRGB(.52, .37, .25) }, lip: { value: new T.Color().setRGB(1.16, 1.10, .92) } }
    this.mesh = new T.Mesh(geometry, new T.ShaderMaterial({ ...multiply, name: 'Heath tracks', uniforms, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      vertexShader: vertex, fragmentShader: shape + /* glsl */`
        void main() {
          float tyre;
          vec3 c = rutColour(1.,tyre);
          gl_FragColor = vec4(mix(c,vec3(1.),smoothstep(90.,210.,vFar)),1.);
        }` }))
    this.mesh.name = 'Heath tracks'
    this.mesh.frustumCulled = this.mesh.matrixAutoUpdate = false
    this.mesh.renderOrder = -1
    // From above: the colour of the soil, and in alpha what is left of the grass.
    // What grows there is the map's second picture. It stays as it is.
    this.press = new T.Mesh(geometry, new T.ShaderMaterial({ ...multiply, name: 'Heath tracks from above', uniforms, depthTest: false, blendDstAlpha: T.SrcAlphaFactor,
      vertexShader: vertex, fragmentShader: 'layout(location = 1) out highp vec4 herb;\n' + shape + /* glsl */`
        void main() {
          float tyre;
          vec3 c = rutColour(1.,tyre);
          gl_FragColor = vec4(c,1. - .9 * tyre);
          herb = vec4(1.);
        }` }))
    this.press.frustumCulled = this.press.matrixAutoUpdate = false
    this.press.onBeforeRender = renderer => { if (this.paintOnly) renderer.getContext().colorMask(true, true, true, false) }
    this.press.onAfterRender = renderer => { if (this.paintOnly) renderer.getContext().colorMask(true, true, true, true) }
    this.above.matrixWorldAutoUpdate = false
    this.above.add(this.press)
  }

  /** A new race: nobody has been here. */
  reset() {
    this.wheels.clear()
    if (!this.laid) return
    this.laid = this.sent = 0
    this.era++
    this.mesh.geometry.setDrawRange(0, 0)
  }

  /** Once a frame, after the cars stand where they are drawn. */
  mark(racers: readonly Racer[], cars: readonly VehicleModel[]) {
    const land = landAt(this.track)
    racers.forEach((r, i) => {
      const car = cars[i]
      if (!car) return
      let was = this.wheels.get(r)
      if (!was) this.wheels.set(r, was = { x: 0, z: 0, along: 0, live: false, edge: new Float32Array(12) })
      if ((r.heath ?? 0) < .05 || (r.air ?? 0) > .04 || r.finished !== null) { was.live = false; return }
      const m = car.root.matrixWorld.elements, rear = car.axles.rear, tyre = car.axles.rearTyre
      const x = m[12] + m[8] * rear, z = m[14] + m[10] * rear, dx = x - was.x, dz = z - was.z, run = Math.hypot(dx, dz)
      if (was.live && run < stride) return
      const joined = was.live && run < 9
      const half = Math.max(.16, .72 * (tyre?.width ?? .3)), out = tyre?.x ?? .77, ruts = out < .1 ? 1 : 2
      // Across the way it goes, not the way it looks: a car that slides ploughs.
      const nx = joined ? -dz / run : m[0], nz = joined ? dx / run : m[2]
      const flip = nx * m[0] + nz * m[2] < 0 ? -1 : 1
      const plough = 1 + 1.1 * Math.min(1, Math.abs(r.yaw + (r.attitude ?? 0)) * 1.4)
      const deep = Math.min(1, (.62 + .3 * (r.heath ?? 0)) * (/massey/.test(r.car.id) ? 1.15 : 1))
      const edge: number[] = []
      for (let k = 0; k < ruts; k++) for (const e of [-1, 1]) {
        const mid = ruts === 1 ? 0 : (2 * k - 1) * out
        const px = x + m[0] * mid + nx * flip * e * half * plough, pz = z + m[2] * mid + nz * flip * e * half * plough
        edge.push(px, land.height(px, pz) + .035, pz)
      }
      const along = joined ? was.along + run : 0
      if (joined) for (let k = 0; k < ruts; k++) this.strip(was.edge, edge, 6 * k, was.along, along, deep)
      was.edge.set(edge)
      Object.assign(was, { x, z, along, live: true })
    })
    this.upload()
  }

  private strip(a: ArrayLike<number>, b: ArrayLike<number>, at: number, from: number, to: number, deep: number) {
    const slot = across * (this.laid % this.room)
    for (let k = 0; k < 2; k++) {
      this.place.setXYZ(slot + k, a[at + 3 * k], a[at + 3 * k + 1], a[at + 3 * k + 2])
      this.place.setXYZ(slot + 2 + k, b[at + 3 * k], b[at + 3 * k + 1], b[at + 3 * k + 2])
      this.marks.setXYZ(slot + k, 2 * k - 1, deep, from)
      this.marks.setXYZ(slot + 2 + k, 2 * k - 1, deep, to)
    }
    this.laid++
  }

  private upload() {
    const fresh = this.laid - this.sent
    if (!fresh) return
    for (const list of [this.place, this.marks]) {
      const first = this.sent % this.room, tail = Math.min(fresh, this.room - first)
      list.addUpdateRange(3 * across * first, 3 * across * tail)
      if (fresh > tail) list.addUpdateRange(0, 3 * across * (fresh - tail))
      list.needsUpdate = true
    }
    this.sent = this.laid
    this.mesh.geometry.setDrawRange(0, 6 * Math.min(this.laid, this.room))
  }

  /** The ground that the strips since a number cover, or nothing if there are none. */
  reach(from: number) {
    if (from >= this.laid) return
    this.whole.makeEmpty()
    for (let i = Math.max(from, this.laid - this.room); i < this.laid; i++) for (let k = 0; k < across; k++) {
      const n = 3 * (across * (i % this.room) + k), p = this.place.array
      this.whole.min.x = Math.min(this.whole.min.x, p[n]); this.whole.max.x = Math.max(this.whole.max.x, p[n])
      this.whole.min.z = Math.min(this.whole.min.z, p[n + 2]); this.whole.max.z = Math.max(this.whole.max.z, p[n + 2])
    }
    return this.whole
  }

  link(renderer: T.WebGLRenderer, camera: T.Camera) { linkAhead(renderer, this.above, camera) }
  /** Into the grass's map, which must be the target with its square cut out. paint renews colours alone. */
  print(renderer: T.WebGLRenderer, camera: T.Camera, from = 0, paint = false) {
    // The first map is drawn behind the loading screen, before anybody has driven here. One strip
    // without size links the program there, not in the picture where the first car leaves the road.
    if (from >= this.laid && this.linked) return
    const geometry = this.press.geometry, clear = renderer.autoClear
    // A ring that has gone round once is drawn whole: that only presses old ruts a little more.
    const first = this.laid > this.room ? 0 : from
    renderer.autoClear = false
    this.paintOnly = paint
    this.linked = true
    geometry.setDrawRange(6 * first, 6 * Math.max(1, Math.min(this.laid, this.room) - first))
    renderer.render(this.above, camera)
    geometry.setDrawRange(0, 6 * Math.min(this.laid, this.room))
    this.paintOnly = false
    renderer.autoClear = clear
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.press.material.dispose() }
}
