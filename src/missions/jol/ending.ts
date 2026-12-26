import * as T from 'three'
import './jol.css'
import { parcel } from '../../christmas-world-sites'
import { Company } from '../../cutscene-cast'
import { FarmKit } from '../../farm-kit'
import { GlassKey } from '../../glass'
import { success } from '../../field-success'
import { lampField } from '../../lamp-field'
import type { FieldContext } from '../../field'
import type { MissionKit } from '../../mission-kit'
import { flakes } from './flakes'
import { smooth } from './route'

// He is home. The car falls silent, the door opens and its light lies on the
// snow, Adda Langamma stands in it and says what one says tonight. Then the
// lens goes up behind the car and the tree and stays there: his own Christmas
// card. No dance, no song, nothing that pops.

const mix = (a: number, b: number, u: number) => a + (b - a) * u
/** Seconds after the car stood still. */
export const ending = { door: .5, look: 1.4, adda: .8, wave: 1.7, first: 1.9, second: 4.2, back: 5.4, snow: 7, held: 10, greeting: 10.2, key: 12 } as const
/** Seconds from her second line, for whoever has pressed, until the greeting stands there. */
const hurry = 2.2
const leafWide = .88, leafHigh = 1.98, sill = .37, wide = 150 * Math.PI / 180

/** A lit passage behind the door, worked out per pixel from where one looks: floor, walls, a door further in. Nothing stands behind the wall. */
function hallway() {
  const mesh = new T.Mesh(new T.PlaneGeometry(leafWide, leafHigh).translate(0, leafHigh / 2, 0), new T.ShaderMaterial({
    name: 'Heim fyrir jól · gangur', toneMapped: false, uniforms: { open: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec3 at, ray;
      void main() {
        at = position;
        ray = position - (inverse(modelMatrix) * vec4(cameraPosition,1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: /* glsl */`
      uniform float open;
      varying vec3 at, ray;
      void main() {
        // The passage is wider than its door, 2.4 m high and 3.4 m deep.
        vec3 d = normalize(ray);
        d += step(abs(d),vec3(1e-4)) * 1e-4;
        const vec3 low = vec3(-.62,0.,-3.4), high = vec3(.95,2.4,0.);
        vec3 far = (mix(low,high,step(0.,d)) - at) / d;
        float t = min(far.x,min(far.y,far.z));
        vec3 p = at + d * t, paint;
        if (t == far.y) paint = d.y > 0. ? vec3(.86,.82,.74) : vec3(.40,.23,.12) * (.86 + .24 * step(.5,fract(p.x * 6.)));
        else {
          float along = t == far.x ? p.z : p.x;
          // Boards to the hip, a rail, and a quiet wall above it.
          float boards = 1. - .12 * smoothstep(.035,.0,abs(fract(along * 7.) - .5) * .14);
          paint = p.y < .92 ? vec3(.78,.72,.60) * boards : p.y < .97 ? vec3(.62,.50,.36) : vec3(.88,.76,.56);
          if (p.y < .1) paint = vec3(.60,.48,.34);
          // Another lit door at the end of it.
          if (t == far.z) {
            vec2 q = abs(p.xy - vec2(.12,1.02)) - vec2(.40,1.02);
            float edge = max(q.x,q.y);
            if (edge < .07) paint = edge > 0. ? vec3(.92,.88,.80) : vec3(1.25,.98,.62) * (.86 + .2 * p.y / 2.);
          }
        }
        // The lamp under the ceiling.
        vec3 to = p - vec3(.16,2.15,-1.35);
        float light = 1.15 / (.62 + .42 * dot(to,to)) + .20;
        vec3 colour = paint * light * vec3(1.18,.86,.52);
        float bulb = length(cross(vec3(.16,2.12,-1.35) - at,d));
        colour += vec3(1.,.78,.46) * smoothstep(.16,.10,bulb) * 1.1;
        colour = mix(vec3(.02,.018,.015),colour,open);
        gl_FragColor = vec4(colour / (1. + .22 * colour),1.);
        #include <colorspace_fragment>
      }`,
  }))
  mesh.name = 'Heim fyrir jól · gangur'
  return mesh
}

/** The leaf itself, as it is painted on the house: dark, with a pane at the height of a face. */
function leaf() {
  const root = new T.Group(), green = new T.MeshStandardMaterial({ color: 0x33474c, roughness: .5 }), white = new T.MeshStandardMaterial({ color: 0xb8bfbc, roughness: .5 }), pane = new T.MeshStandardMaterial({ color: 0x4a3b22, roughness: .12, emissive: 0xffb45c, emissiveIntensity: .35 })
  const box = (m: T.Material, x: number, y: number, z: number, w: number, h: number, d: number) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z); root.add(b) }
  // From the hinge out: x runs along the leaf.
  box(green, leafWide / 2, leafHigh / 2, 0, leafWide, leafHigh, .042)
  box(pane, leafWide / 2, 1.36, 0, .34, .84, .052)
  box(white, leafWide / 2, .06, 0, leafWide - .06, .09, .05)
  for (const side of [-1, 1]) box(white, leafWide - .08, .95, side * .045, .03, .2, .05)
  root.name = 'Heim fyrir jól · hurð'
  return root
}

export class Homecoming {
  readonly root = new T.Group()
  /** Seconds since the car stood, or further on when somebody could not wait. */
  private t = -1
  private rush = 0
  /** Somebody has pressed before she was done. */
  private asked = false
  private done = false
  private greeted = -1
  private readonly said = new Set<string>()
  private readonly hall = hallway()
  private readonly hinge = new T.Group()
  private readonly snow = flakes()
  private readonly cast: Company
  private readonly path
  private readonly door
  private readonly house
  private readonly face: T.Vector3
  private readonly glass?: HTMLElement
  private readonly key?: GlassKey
  private readonly at = new T.Vector3()

  constructor(private readonly ctx: FieldContext, private readonly kit: MissionKit, private readonly confirm: () => string = () => 'Enter') {
    const { root } = this, { p, w } = parcel(new FarmKit(ctx.ground, ctx.light), ctx, 'brekka')
    root.name = 'Heim fyrir jól · heima'
    this.house = p
    // Out of the wall that looks toward the lane: x to the right along it, z out into the yard.
    const door = this.door = p.at(w / 2, 0, 0, Math.PI / 2).at(1.5, 0, 0)
    const place = (o: T.Object3D, x: number, y: number, z: number) => { o.position.copy(door.point(x, y, z)); o.rotation.y = door.yaw }
    place(this.hall, 0, sill, -.074)
    place(this.hinge, -leafWide / 2, sill, 0)
    this.hinge.add(leaf())
    const step = door.point(0, .35, .47), tread = (x: number, z: number) => {
      const dx = x - door.origin.x, dz = z - door.origin.z, c = Math.cos(door.yaw), s = Math.sin(door.yaw), along = c * dx - s * dz, out = s * dx + c * dz
      return Math.abs(along) < .76 && out < .95 ? step.y : ctx.ground(x, z)
    }
    this.cast = new Company(['arelia'], tread)
    const from = door.point(0, 0, -.42), to = door.point(-.02, 0, .46)
    this.face = door.point(0, 1.62, .46)
    // She comes out to them, and turns to the car.
    this.path = this.cast.path('arelia', { x: from.x, z: from.z, yaw: door.yaw }, [{ t: ending.adda, to: [to.x, to.z], face: door.yaw - .5, speed: 1 }])
    root.add(this.hall, this.hinge, this.cast.root, this.snow.mesh)
    ctx.root.add(root)
    if (typeof document !== 'undefined') {
      const glass = this.glass = document.createElement('div')
      glass.className = 'jol-end'
      glass.innerHTML = '<p>Gleðileg jól</p>'
      this.key = new GlassKey(glass)
      ctx.hud.append(glass)
    }
    this.pose(0)
  }

  /** A place in the garden's own metres, and the way from there out into the yard. */
  beside(x: number, z: number) { const p = this.house.point(x, 0, z); return { x: p.x, z: p.z, yaw: this.door.yaw } }
  /** Somebody has pressed, and the page may come. Until then the picture stands. */
  get over() { return this.done }
  /** A press: the last picture comes soon, or it is there and the page comes. The door, her wave and her two lines are never run past. */
  press(stood: number) {
    if (stood < .5) return
    if (this.t < ending.greeting) this.asked = true
    else if (this.greeted >= 1) this.done = true
  }
  /** On the keyboard the key he has driven with all evening, not one he has never pressed. */
  private cap() { const name = this.confirm(); return name === 'Enter' ? this.ctx.hint?.('throttle') ?? 'W' : name }
  private line(id: string) { if (!this.said.has(id)) { this.said.add(id); this.kit.say(id) } }

  update(dt: number, stood: number) {
    if (stood < 0) { if (this.t >= 0) this.reset(); return }
    this.t = this.t < 0 ? 0 : this.t + dt * (this.rush && this.t < ending.greeting ? this.rush : 1)
    const { t, ctx, glass } = this
    if (t >= ending.door && !this.said.has('door')) { this.said.add('door'); success(ctx) }
    for (const [id, at] of [['jol-4a', ending.first], ['jol-4b', ending.second]] as const) if (t >= at) this.line(id)
    if (this.asked && t >= ending.second) this.rush ||= Math.max(1, (ending.greeting - t) / hurry)
    if (t >= ending.greeting) this.greeted = Math.max(0, this.greeted) + dt
    glass?.toggleAttribute('data-said', t >= ending.greeting)
    this.key?.show(t >= ending.key ? this.cap() : undefined, { press: 'tap' })
    this.pose(t)
    // The light from the door: a fan over the step and out on the snow.
    const open = smooth(t, ending.door, ending.door + .8)
    if (open) for (const [x, z, reach, power] of [[-.1, 1.7, 3.6, 2.3], [-.3, 3.1, 4.6, 1.8], [-.6, 4.8, 6, 1.4], [-1.1, 7, 7.6, .9]] as const) { const q = this.door.point(x, 0, z), y = ctx.ground(q.x, q.z); lampField.add(q.x, y + 1, q.z, reach, 0xffc68c, power * open) }
  }
  private reset() {
    this.t = this.greeted = -1
    this.rush = 0
    this.asked = this.done = false
    this.said.clear()
    this.glass?.removeAttribute('data-said')
    this.key?.show(undefined)
    this.pose(0)
  }
  private pose(t: number) {
    const swing = smooth(t, ending.door, ending.door + 1.1), a = wide * swing
    this.snow.fall(t, smooth(t, ending.snow, ending.snow + 8))
    this.hall.visible = this.hinge.visible = swing > 0
    this.hall.material.uniforms.open.value = smooth(t, ending.door, ending.door + .5)
    // It stands in the wall when it is shut, and swings free of it.
    this.hinge.position.copy(this.door.point(-leafWide / 2 - .02 * swing, sill, mix(-.05, .05, Math.min(1, swing * 2.4))))
    this.hinge.rotation.y = this.door.yaw - a
    if (t >= ending.adda) {
      const id = this.kit.host.speaking, voice = id?.startsWith('jol-4') ? .45 + .4 * Math.abs(Math.sin(t * 9.1) * Math.sin(t * 5.3 + 1)) : 0
      this.cast.play('arelia', t, [{ do: 'wave', t: ending.wave, dur: 2.6 }], { blocking: this.path, voice })
    } else this.cast.exit('arelia')
  }

  /** The lens after the car has stood: beside the red wing, then up behind the tree. eye, aim and fov come in as play had them. */
  lens(eye: T.Vector3, aim: T.Vector3, fov: number, car: T.Object3D, height: number) {
    const { t, ctx, at, face } = this
    if (t < ending.look - .9) return fov
    const yaw = -car.rotation.y, s = Math.sin(yaw), c = -Math.cos(yaw)
    const spot = (right: number, up: number, on: number, out: T.Vector3) => out.set(car.position.x + s * on - c * right, height + up, car.position.z + c * on + s * right)
    // Along the right side of the car, never through it: a bough and the wing stay in the corner of the picture.
    const u = smooth(t, ending.look - .9, ending.look + .9), push = .4 * smooth(t, ending.look + .9, ending.back)
    const wing = spot(1.5, 1.6, -1.7, new T.Vector3())
    // Low over the roof and down: the lamp post stands to the right, and has left the picture before the lens comes near it.
    const mid = spot(-.3, 3.3, -3.2, new T.Vector3())
    const bow = (from: T.Vector3, over: T.Vector3, to: T.Vector3, k: number, out: T.Vector3) => { const a = (1 - k) ** 2, b = 2 * k * (1 - k), d = k * k; return out.set(a * from.x + b * over.x + d * to.x, a * from.y + b * over.y + d * to.y, a * from.z + b * over.z + d * to.z) }
    at.copy(face).sub(wing).setY(0).normalize()
    wing.addScaledVector(at, push)
    const start = eye.clone()
    bow(start, mid, wing, u, eye)
    aim.lerp(face, u)
    let lens = mix(fov, 34, smooth(t, ending.look - .9, ending.look + .5))
    // Back and up, in one breath, and there it stays.
    const k = smooth(t, ending.back, ending.held)
    if (k > 0) {
      const drift = .5 * smooth(t, ending.held, ending.held + 12), last = spot(-9, 7.8, -18.4 - drift, new T.Vector3()), over = spot(-2.5, 5.5, -7.5, new T.Vector3())
      // The wall with the door is still open to the lens: Adda in her light, the car and the tree below, the valley and the sky beyond.
      const far = spot(11.3, 8, 16.9, new T.Vector3())
      last.y = Math.max(last.y, ctx.ground(last.x, last.z) + 3)
      bow(wing, over, last, k, eye)
      aim.copy(face).lerp(far, .78 * k)
      lens = mix(lens, 46, k)
    }
    return lens
  }

  dispose() {
    this.glass?.remove()
    this.snow.dispose()
    // The rest stays in the scene: the stage gives it back.
  }
}
