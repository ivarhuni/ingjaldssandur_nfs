import * as T from 'three'
import { mountFor } from './item-mounts'
import { laidSmoke } from './late-light'
import type { Race } from './race'
import type { Minded, RivalMinds } from './rival-minds'
import { trackStep } from './rival-scenes'
import { makeTrackFrame } from './tracks'
import type { VehicleModel } from './types'
import { lensCentre } from './vehicle-light'

// What a driver shows a moment before he does something: the indicator on the
// side he is about to take, lamps that flash twice, a tall black breath out of
// the stack. A child who
// cannot read learns these in a race or two. Everything follows from the minds
// of the field (rival-minds.ts) and holds nothing the race depends on.

const amber = [5.2, 1.75, .12] as const, cold = [5.2, 5.6, 6.2] as const, warm = [6.4, 4.7, 2.5] as const
const most = 96, plumes = 26

/** Seconds since somebody last did this, or infinity. */
const since = (minds: RivalMinds, racer: number, kind: string, now: number) => {
  for (let i = minds.events.length - 1; i >= 0; i--) { const e = minds.events[i]; if (e.racer === racer && e.kind === kind) return now - e.time }
  return Infinity
}
/** Two short flashes with a rest between them. */
export const twice = (age: number, on: number, off: number) => age >= 0 && (age < on || age > on + off && age < 2 * on + off)

export interface Signs {
  // -1 left, 1 right, 2 both, 0 dark.
  blink: number
  // The head lamps flash.
  flash: boolean
  // Everything on the roof is lit: he is after somebody.
  roof: boolean
  smoke: boolean
}
/** What one of them shows now. Reads only the race. */
export function signsOf(minds: RivalMinds, slot: number, now: number, out: Signs): Signs {
  const mind = minds.of(slot) as Minded, { sheet } = mind, greeted = since(minds, slot, 'greet', now)
  out.blink = 0
  if (mind.turning) out.blink = now * 3.6 % 1 < .56 ? mind.turning : 0
  // Bettý and Jói say hello with the hazard lamps, the others with a flash.
  const kind = sheet.greet > .95
  if (kind && twice(greeted, .28, .2)) out.blink = 2
  out.flash = !kind && twice(greeted, .13, .11) || twice(since(minds, slot, 'tow', now), .13, .11) || twice(since(minds, slot, 'even', now), .13, .11)
  out.roof = mind.grudge >= 0
  out.smoke = sheet.id === 'oskar' && (mind.pushing || since(minds, slot, 'train', now) < 2.4)
  return out
}

const vertex = /* glsl */`
  attribute vec4 spot;  // where, and how big
  attribute vec4 tone;  // light, or for smoke the share of what is behind it that it hides
  varying vec2 at;
  varying vec4 hue;
  void main() {
    vec4 seen = viewMatrix * vec4(spot.xyz,1.);
    // A lamp far away is still a lamp: it never gets smaller than a few points.
    float size = tone.a > 0. ? spot.w : max(spot.w,-seen.z*.0085);
    seen.xy += position.xy*size;
    at = position.xy*2.;
    hue = tone;
    gl_Position = projectionMatrix*seen;
    // In front of its own glass, not inside it.
    if (tone.a <= 0.) gl_Position.z -= .0004*gl_Position.w;
  }
`
const fragment = /* glsl */`
  varying vec2 at;
  varying vec4 hue;
  void main() {
    float r = length(at);
    if (r > 1.) discard;
    if (hue.a > 0.) {
      float curl = .8 + .2*sin(at.x*5. + hue.r*40.)*sin(at.y*4.3 - hue.r*31.);
      float cover = hue.a*pow(1. - r*r,1.4)*curl;
      gl_FragColor = vec4(vec3(.012 + .05*hue.r)*cover,cover);
    } else {
      float glass = 1. - smoothstep(.26,.40,r), halo = pow(1. - r,2.6);
      gl_FragColor = vec4(hue.rgb*(glass + .30*halo),0.);
    }
  }
`

const place = new T.Vector3(), matrix = new T.Matrix4()

export class RivalSigns {
  readonly root = new T.Group()
  readonly lamps: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private readonly spots = new T.InstancedBufferAttribute(new Float32Array(4 * most), 4).setUsage(T.DynamicDrawUsage)
  private readonly tones = new T.InstancedBufferAttribute(new Float32Array(4 * most), 4).setUsage(T.DynamicDrawUsage)
  private readonly now: Signs = { blink: 0, flash: false, roof: false, smoke: false }
  private readonly puffs: { at: T.Vector3, age: number, seed: number }[] = []
  private readonly sparks: { at: T.Vector3, way: T.Vector3, age: number, life: number }[] = []
  readonly tracks = new GoodLine()
  private heard = 0
  private readonly stacks = new WeakMap<VehicleModel, T.Mesh | null>()
  private due = 0
  private clock = -1
  private count = 0

  constructor() {
    this.root.name = 'Rival signs'
    const card = new T.PlaneGeometry(), geometry = new T.InstancedBufferGeometry()
    geometry.setIndex(card.index)
    geometry.setAttribute('position', card.attributes.position)
    geometry.setAttribute('spot', this.spots)
    geometry.setAttribute('tone', this.tones)
    geometry.instanceCount = 0
    this.lamps = new T.Mesh(geometry, new T.ShaderMaterial({ ...laidSmoke, name: 'Rival signs', vertexShader: vertex, fragmentShader: fragment }))
    this.lamps.name = 'Rival signs'
    this.lamps.frustumCulled = false
    this.lamps.renderOrder = 2
    this.root.add(this.lamps, this.tracks.mesh)
  }

  reset() {
    this.puffs.length = this.sparks.length = 0
    this.due = this.count = this.heard = 0
    this.tracks.reset()
    this.lamps.geometry.instanceCount = 0
    this.lamps.visible = false
  }

  private put(p: T.Vector3, size: number, [r, g, b]: readonly [number, number, number], cover = 0, share = 1) {
    if (this.count >= most) return
    this.spots.setXYZW(this.count, p.x, p.y, p.z, size)
    this.tones.setXYZW(this.count++, r * share, g * share, b * share, cover)
  }

  /** Once a frame, after the cars stand where they are. */
  update(dt: number, race: Race | undefined, cars: readonly VehicleModel[], motion = true) {
    const minds = race?.minds
    if (!race || !minds) { this.reset(); return }
    if (race.time < this.clock) this.reset()
    this.clock = race.time
    this.count = 0
    for (let i = 1; i < cars.length; i++) {
      const car = cars[i], d = race.racers[i]
      if (!car.root.visible || !minds.of(i)) continue
      const { lamps } = car, signs = signsOf(minds, i, race.time, this.now)
      // In the fog of the duel their white lamps are turned down (ridge-fog.ts), these too.
      const white = (lamps.white ?? 1) ** 2
      if (signs.blink) for (const side of [-1, 1]) if (signs.blink === 2 || signs.blink === side) {
        this.put(lensCentre(place, car, lamps.rear, side * 1.06), .36, amber)
        this.put(lensCentre(place, car, lamps.front, side * 1.08), .36, amber)
      }
      if (signs.flash) for (const side of [-1, 1]) this.put(lensCentre(place, car, lamps.front, side), .62, lamps.kind === 'halogen' || lamps.kind === 'work' ? warm : cold, 0, white)
      if (signs.roof) {
        const { height, halfSpan, z } = mountFor(d.car.id)
        for (const x of [-1, -.36, .36, 1]) this.put(car.root.localToWorld(place.set(x * halfSpan, height + .1, z - .5)), .44, warm, 0, white)
      }
      if (signs.smoke && motion) this.breathe(dt, car)
    }
    this.drift(dt)
    for (const e of minds.events) if (e.id > this.heard) {
      this.heard = e.id
      if (e.kind === 'bump' && motion && race.time - e.time < .3) this.scrape(cars[e.racer], cars[e.on], race.racers[e.racer].speed)
    }
    this.fly(dt)
    this.tracks.update(race)
    this.lamps.geometry.instanceCount = this.count
    this.lamps.visible = this.count > 0
    if (this.count) this.spots.needsUpdate = this.tones.needsUpdate = true
  }

  // Black smoke hangs over the road where he pulled: world, not car.
  private breathe(dt: number, car: VehicleModel) {
    this.due -= dt
    if (this.due > 0) return
    this.due = .045
    let pipe = this.stacks.get(car)
    if (pipe === undefined) this.stacks.set(car, pipe = car.root.getObjectByName('Stack smoke') as T.Mesh ?? null)
    if (pipe) {
      const p = pipe.geometry.getAttribute('position')
      place.set(p.getX(0), p.getY(0), p.getZ(0)).applyMatrix4(pipe.matrixWorld)
    } else { const { height, z } = mountFor('massey-super'); car.root.localToWorld(place.set(.2, height + .1, z - 1.3)) }
    const puff = this.puffs.length < plumes ? { at: new T.Vector3(), age: 0, seed: 0 } : this.puffs.shift()!
    puff.at.copy(place)
    puff.age = 0
    puff.seed = (Math.abs(place.x * 12.9 + place.z * 78.2) * 43.7) % 1
    this.puffs.push(puff)
  }
  private drift(dt: number) {
    // Older first, then gone: a breath past its end has no cover but a root of less than nought, and stood in the sky as a black disc for one picture.
    for (const puff of this.puffs) puff.age += dt
    while (this.puffs.length && this.puffs[0].age >= 1.25) this.puffs.shift()
    for (const puff of this.puffs) {
      puff.at.y += dt * 2.6 * Math.exp(-puff.age * 1.3)
      const u = puff.age / 1.25
      this.put(puff.at, .42 + 2.1 * Math.sqrt(u), [puff.seed * u, 0, 0], Math.max(1e-3, .74 * Math.min(1, puff.age / .06) * (1 - u) ** 1.2))
    }
  }

  // Door against door: a fistful of sparks between the two, blown back along the road.
  private scrape(a: VehicleModel | undefined, b: VehicleModel | undefined, speed: number) {
    if (!a || !b) return
    const e = a.root.matrixWorld.elements
    place.copy(a.root.position).add(b.root.position).multiplyScalar(.5)
    for (let i = 0; i < 22; i++) {
      const r = (k: number) => Math.sin((i + 1) * (12.9 + k * 7.7) + speed) * .5 + .5
      const way = new T.Vector3(-e[8], -e[9], -e[10]).multiplyScalar(speed * (.45 + .35 * r(1)))
      way.x += (r(2) - .5) * 9; way.z += (r(3) - .5) * 9; way.y += 1.5 + 5 * r(4)
      this.sparks.push({ at: place.clone().add(new T.Vector3((r(5) - .5) * .5, .55 + .3 * r(6), (r(7) - .5) * 1.8)), way, age: 0, life: .35 + .4 * r(8) })
    }
  }
  private fly(dt: number) {
    const { sparks } = this
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]
      s.age += dt
      if (s.age > s.life) { sparks.splice(i, 1); continue }
      s.way.y -= 9.8 * dt
      s.at.addScaledVector(s.way, dt)
      const u = 1 - s.age / s.life
      this.put(s.at, .07, [9 * u + 1, 4.2 * u * u, 1.1 * u * u * u])
    }
  }

  dispose() {
    this.tracks.dispose()
    this.lamps.geometry.dispose()
    this.lamps.material.dispose()
  }
}

// Two wheel tracks that shine where Eyrún drove a moment ago: the good line, for
// whoever wants to be carried along. They light up under the one who found it.
const stations = 46
class GoodLine {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private readonly at = new Float32Array(stations * 4 * 3)
  private readonly glow = { value: 0 }
  private readonly seconds = { value: 0 }
  private readonly frame = makeTrackFrame()

  constructor() {
    const geometry = new T.BufferGeometry(), along: number[] = [], index: number[] = []
    for (let i = 0; i < stations; i++) for (let k = 0; k < 4; k++) {
      along.push(i / (stations - 1), k % 2 ? 1 : -1)
      if (i && k % 2) { const n = i * 4 + k; index.push(n - 5, n - 4, n - 1, n - 4, n, n - 1) }
    }
    geometry.setAttribute('position', new T.BufferAttribute(this.at, 3).setUsage(T.DynamicDrawUsage))
    geometry.setAttribute('along', new T.Float32BufferAttribute(along, 2))
    geometry.setIndex(index)
    this.mesh = new T.Mesh(geometry, new T.ShaderMaterial({ ...laidSmoke, name: 'Good line', polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
      uniforms: { glow: this.glow, seconds: this.seconds }, vertexShader: /* glsl */`
        attribute vec2 along; varying vec2 way;
        void main() { way = along; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`, fragmentShader: /* glsl */`
        uniform float glow, seconds; varying vec2 way;
        void main() {
          float edge = 1. - smoothstep(.55,1.,abs(way.y)), ends = smoothstep(0.,.35,way.x)*(1. - smoothstep(.94,1.,way.x));
          // Light that runs ahead along them, towards her.
          float run = .55 + .45*pow(.5 + .5*sin(way.x*34. - seconds*9.),3.);
          float light = edge*ends*run*(.16 + .55*glow);
          gl_FragColor = vec4(vec3(.98,.95,.84)*light,light*.35);
        }` }))
    this.mesh.name = 'Good line'
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 1
    this.mesh.visible = false
  }
  reset() { this.mesh.visible = false; this.glow.value = 0 }

  update(race: Race) {
    const { minds, track } = race, scenes = minds!.scenes, end = scenes.lineEnd, me = race.racers[0]
    const her = end * trackStep, near = end > stations && her - me.distance > -20 && her - me.distance < 190
    this.mesh.visible = near
    if (!near) return
    this.glow.value = Math.max(...scenes.carried)
    this.seconds.value = race.time
    let last = 0
    for (let i = 0; i < stations; i++) {
      const d = (end - stations + i) * trackStep, side = scenes.lineAt(d) ?? last, { position: p, right: r, forward: f } = track.at(d, this.frame)
      last = side
      // Up from the road, so that they lie on it in a banked bend as well.
      const ux = r.y * f.z - r.z * f.y, uy = r.z * f.x - r.x * f.z, uz = r.x * f.y - r.y * f.x
      for (let k = 0; k < 4; k++) {
        const w = side + (k < 2 ? -.86 : .86) + (k % 2 ? .15 : -.15), o = (i * 4 + k) * 3
        this.at[o] = p.x + r.x * w + ux * .03
        this.at[o + 1] = p.y + r.y * w + uy * .03
        this.at[o + 2] = p.z + r.z * w + uz * .03
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}
