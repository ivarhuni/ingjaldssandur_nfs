import * as T from 'three'
import { addedLight, drawLate, lateGLSL, lateUniforms } from '../late-light'
import { coursePieces } from '../set-piece-director'
import type { SkyLight } from '../sky'
import { makeJumpPose } from '../race-jumps'
import { stuntFrame } from '../stunt-pose'
import { makeTrackFrame } from '../tracks'
import type { Track } from '../types'

// The course drawn in light over the real road. A comet runs the lap: from the
// air it leaves a line of light through the valley, over the jumps and round the
// ring, and near the ground it is a street of light with a wall on either side.
// Every great construction answers with a pillar when the comet reaches it.

/** Metres between two samples of the line. */
const step = 1.6
/** How fast it takes the constructions, which decides how far it flies. */
const pace = 46

// near is the share of the light on the road itself when the lens is close.
type Look = { hot: number, tail: number, rest: number, power: number, near: number }
const looks: Record<SkyLight, Look> = {
  day: { hot: 0xfff0c8, tail: 0xff3d05, rest: 0xff8a08, power: 1.25, near: .5 },
  sunset: { hot: 0xffffff, tail: 0x29c8ff, rest: 0x5fe2ff, power: .72, near: .85 },
  aurora: { hot: 0xffffff, tail: 0x19e3c4, rest: 0x62ffd9, power: .5, near: 1 },
  rain: { hot: 0xfff0d0, tail: 0xff6a1c, rest: 0xffb24a, power: .62, near: .8 },
}

/** Where the light runs, metre by metre, with the jumps and rings in it. */
export function courseLine(track: Track) {
  const count = Math.ceil(track.length / step), spacing = track.length / count
  const frame = makeTrackFrame(), jump = makeJumpPose(), up = new T.Vector3()
  const centre = new Float32Array((count + 1) * 3), across = new Float32Array((count + 1) * 3), above = new Float32Array((count + 1) * 3)
  for (let i = 0; i <= count; i++) {
    const s = i === count ? 0 : i * spacing
    track.at(s, frame)
    stuntFrame(track, s, 0, pace, frame, jump)
    up.crossVectors(frame.right, frame.forward).normalize()
    frame.position.toArray(centre, i * 3)
    frame.right.toArray(across, i * 3)
    up.toArray(above, i * 3)
  }
  return { count, spacing, centre, across, above }
}

const lineVertex = /* glsl */`
  attribute vec3 across, above;
  attribute vec2 rail; // -1 to 1 over the road, and 0 on it or 1 on top of its wall
  attribute float metres, wall;
  uniform float half_, eyeLift;
  varying float x, h, s, standing, away;
  void main() {
    vec3 p = position + across*rail.x*half_*mix(1.,1.04,wall) + above*(.16 + rail.y*3.4);
    vec4 view = viewMatrix*vec4(p,1.);
    away = -view.z;
    // From far away the depth buffer cannot tell it from the road it lies on.
    view.xyz *= 1. - min(.02,eyeLift/max(1.,away) + away*2.5e-6);
    x = rail.x; h = rail.y; s = metres; standing = wall;
    gl_Position = projectionMatrix*view;
  }
`
const lineFragment = /* glsl */`
  ${lateGLSL}
  uniform float head, lap, seconds, strength, floorShare, nearShare, wallShare, half_, sweep;
  uniform vec3 hot, tail, rest;
  varying float x, h, s, standing, away;
  void main() {
    float behind = head - s;
    // Once the comet has gone round, what it drew stays.
    if (behind < 0. || strength <= 0.) discard;
    if (hidden()) discard;
    float across = abs(x)*half_, pixel = max(fwidth(across),.001);
    float near = exp(-behind/14.), warm = exp(-behind/120.), old = exp(-behind/900.);
    float air = smoothstep(120.,500.,away);
    vec3 colour = hot*near*mix(5.,9.,air) + mix(tail,hot,.22*air)*warm*mix(1.5,3.4,air) + mix(rest,tail,old)*(mix(.55,1.5,air) + .6*old);
    // A pulse that keeps running round the finished line.
    float lapse = mod(sweep - s,lap);
    colour += hot*2.4*exp(-lapse/22.)*step(lap,head);
    float light;
    if (standing > .5) {
      float bars = .72 + .28*sin(s*1.9);
      light = wallShare*(1. - h)*(1. - h)*(.32 + .68*bars)*(.35 + near*1.6 + warm*.7)*smoothstep(3.,16.,away);
      light += wallShare*1.5*(1. - smoothstep(.0,.05 + pixel*.12,h));
    } else {
      float core = exp(-across*across/(2.*1.5*1.5));
      float rim = smoothstep(.34 + pixel,.10,abs(across - half_ + .42));
      // Arrows on the road that point the way, as long as the lens can tell them apart.
      float place = fract((s - abs(across)*.55 - seconds*26.)/11.);
      float arrow = smoothstep(.0,.06,place)*smoothstep(.36,.30,place)*smoothstep(half_*.86,half_*.7,across);
      arrow = mix(.3,arrow,smoothstep(1.3,.3,pixel));
      float far = smoothstep(.25,1.2,pixel);
      light = floorShare*mix((rim*1.5 + arrow*.42 + core*.12)*nearShare,core*1.25 + rim*.3,far);
    }
    // Right under the lens it would only dazzle.
    light *= smoothstep(1.,9.,away)*(1. - .55*near*(1. - smoothstep(14.,60.,away)));
    gl_FragColor = vec4(colour*light*strength,1.);
    #include <colorspace_fragment>
  }
`

const flareVertex = /* glsl */`
  attribute vec4 place; // where it stands, and how tall it is: 0 for the comet itself
  attribute vec2 born;  // metres along the course, and a lot
  uniform float head, seconds, strength, sweep, lap;
  uniform vec3 comet;
  uniform vec2 least; // metres that a pixel covers, one metre away
  varying vec2 at;
  varying float power, tall;
  void main() {
    at = position.xy*2.;
    tall = step(.5,place.w);
    vec3 centre = mix(comet,place.xyz,tall);
    vec4 view = viewMatrix*vec4(centre,1.);
    float away = max(1.,-view.z);
    if (tall > .5) {
      float since = (head - born.x)/90.;
      float alive = clamp(since*3.,0.,1.);
      power = alive*(.20 + 3.2*exp(-max(0.,since)*1.6));
      float lapse = mod(sweep - born.x,lap)/120.;
      power += .9*exp(-lapse*3.)*step(lap,head);
      // One right beside the lens would only be fog.
      power *= smoothstep(16.,80.,away);
      vec3 upward = mat3(viewMatrix)*vec3(0.,1.,0.);
      vec3 sideways = normalize(cross(upward,-view.xyz));
      float width = max(4.6,away*least.x*4.);
      view.xyz += sideways*position.x*2.*width + upward*(position.y + .5)*place.w*(.25 + .75*alive);
    } else {
      float size = max(min(17.,.42*away),away*least.x*70.);
      view.xy += position.xy*2.*size;
      view.xyz *= 1. - min(.05,2.5/away);
      power = mix(.16,1.,smoothstep(12.,70.,away))*smoothstep(2.,7.,away);
    }
    if (strength*power <= .001) { gl_Position = vec4(2.,2.,2.,1.); return; }
    gl_Position = projectionMatrix*view;
  }
`
const flareFragment = /* glsl */`
  ${lateGLSL}
  uniform float strength, seconds;
  uniform vec3 hot, tail;
  varying vec2 at;
  varying float power, tall;
  void main() {
    if (hidden()) discard;
    float light; vec3 colour;
    if (tall > .5) {
      float x = abs(at.x), y = at.y*.5 + .5;
      float shaft = exp(-x*x*26.) + .34*exp(-x*x*3.6);
      light = shaft*pow(max(0.,1. - y),1.7)*smoothstep(0.,.02,y)*(.86 + .14*sin(y*60. - seconds*14.));
      light *= smoothstep(1.,.8,x);
      colour = mix(tail,hot,exp(-x*x*30.)*.8)*2.2;
    } else {
      float r = length(at);
      float star = max(0.,1. - abs(at.x))*exp(-at.y*at.y*420.) + .5*max(0.,1. - abs(at.y)*1.6)*exp(-at.x*at.x*700.);
      light = 11.*exp(-r*r*150.) + .95*exp(-r*r*9.)*smoothstep(1.,.6,r) + 1.5*star*star;
      colour = mix(tail,hot,exp(-r*5.)*.8 + .2);
    }
    gl_FragColor = vec4(colour*light*power*strength,1.);
    #include <colorspace_fragment>
  }
`

export class CourseLight {
  readonly root = new T.Group()
  private readonly shared
  private readonly line
  private readonly comet = new T.Vector3()
  private readonly frame = makeTrackFrame()
  private readonly jump = makeJumpPose()
  /** Metres along the lap that the comet has reached, 0 at the start line. */
  head = 0
  /** 0 is off, 1 the full light. */
  strength = 0
  /** The share of the walls beside the road, for a lens that flies low. */
  walls = 1
  private seconds = 0
  private sweep = 0

  constructor(private readonly track: Track, light: SkyLight) {
    const look = looks[light], path = this.line = courseLine(track)
    const { count, spacing } = path
    const shared = this.shared = { ...lateUniforms,
      head: { value: 0 }, lap: { value: track.length }, seconds: { value: 0 }, strength: { value: 0 }, sweep: { value: 0 },
      floorShare: { value: 1 }, nearShare: { value: look.near }, wallShare: { value: .5 }, half_: { value: track.width * .5 - .3 }, eyeLift: { value: .5 },
      hot: { value: new T.Color(look.hot) }, tail: { value: new T.Color(look.tail) }, rest: { value: new T.Color(look.rest) },
      comet: { value: this.comet }, least: { value: new T.Vector2(.001, .001) },
    }
    this.power = look.power
    // Seven points across at every station: three for the road, two for each wall.
    const rails = [[-1, 0, 0], [0, 0, 0], [1, 0, 0], [-1, 0, 1], [-1, 1, 1], [1, 0, 1], [1, 1, 1]] as const
    const n = (count + 1) * rails.length
    const position = new Float32Array(n * 3), across = new Float32Array(n * 3), above = new Float32Array(n * 3)
    const rail = new Float32Array(n * 2), metres = new Float32Array(n), wall = new Float32Array(n), index: number[] = []
    for (let i = 0; i <= count; i++) for (const [j, [x, h, standing]] of rails.entries()) {
      const k = i * rails.length + j
      for (let axis = 0; axis < 3; axis++) {
        position[k * 3 + axis] = path.centre[i * 3 + axis]
        across[k * 3 + axis] = path.across[i * 3 + axis]
        above[k * 3 + axis] = path.above[i * 3 + axis]
      }
      rail[k * 2] = x
      rail[k * 2 + 1] = h
      metres[k] = i * spacing
      wall[k] = standing
    }
    for (let i = 0; i < count; i++) for (const a of [0, 1, 3, 5]) {
      const k = i * rails.length + a, next = k + rails.length
      index.push(k, k + 1, next, next, k + 1, next + 1)
    }
    const geometry = new T.BufferGeometry()
    geometry.setIndex(index)
    geometry.setAttribute('position', new T.BufferAttribute(position, 3))
    geometry.setAttribute('across', new T.BufferAttribute(across, 3))
    geometry.setAttribute('above', new T.BufferAttribute(above, 3))
    geometry.setAttribute('rail', new T.BufferAttribute(rail, 2))
    geometry.setAttribute('metres', new T.BufferAttribute(metres, 1))
    geometry.setAttribute('wall', new T.BufferAttribute(wall, 1))
    const line = new T.Mesh(geometry, new T.ShaderMaterial({ ...addedLight, name: 'Course in light', uniforms: shared, vertexShader: lineVertex, fragmentShader: lineFragment }))
    line.name = 'Course in light'
    line.frustumCulled = false
    drawLate(line, 'light', 'course light')

    // The comet and a pillar at the start line and at every construction.
    const marks = [{ s: 0, tall: 84 }, ...coursePieces(track).map(({ start, span, kind }) => ({ s: start + span * .5, tall: kind === 'orbit' ? 175 : 118 }))]
    const plane = new T.PlaneGeometry(1, 1), flares = new T.InstancedBufferGeometry()
    flares.setIndex(plane.index)
    flares.setAttribute('position', plane.getAttribute('position'))
    flares.setAttribute('place', new T.InstancedBufferAttribute(new Float32Array([0, 0, 0, 0, ...marks.flatMap(({ s, tall }) => {
      track.at(s, this.frame)
      return [...this.frame.position.toArray(), tall]
    })]), 4))
    flares.setAttribute('born', new T.InstancedBufferAttribute(new Float32Array([0, 0, ...marks.flatMap(({ s }, i) => [s, i * .37 % 1])]), 2))
    flares.instanceCount = marks.length + 1
    const flare = new T.Mesh(flares, new T.ShaderMaterial({ ...addedLight, name: 'Course beacons', uniforms: shared, vertexShader: flareVertex, fragmentShader: flareFragment }))
    flare.name = 'Course beacons'
    flare.frustumCulled = false
    drawLate(flare, 'light', 'course light')
    this.root.name = 'Course light'
    this.root.add(line, flare)
    this.root.visible = false
  }
  private readonly power: number

  /** The place of the light at a station, over the jumps and round the ring. */
  at(distance: number, out: T.Vector3) {
    const { track, frame, jump } = this
    track.at(distance, frame)
    stuntFrame(track, distance, 0, pace, frame, jump)
    return out.crossVectors(frame.right, frame.forward).normalize().multiplyScalar(1.3).add(frame.position)
  }

  update(dt: number, camera: T.PerspectiveCamera, height: number) {
    this.root.visible = this.strength > .001
    if (!this.root.visible) return
    const { shared } = this
    this.seconds += dt
    if (this.head >= this.track.length) this.sweep += dt * 620
    else this.sweep = 0
    this.at(Math.min(this.head, this.track.length) % this.track.length, this.comet)
    shared.head.value = this.head
    shared.seconds.value = this.seconds
    shared.sweep.value = this.sweep
    shared.strength.value = this.strength * this.power
    shared.wallShare.value = .5 * this.walls
    shared.least.value.setScalar(2 * Math.tan(T.MathUtils.degToRad(camera.fov * .5)) / Math.max(1, height))
  }

  reset() {
    this.head = this.strength = this.seconds = this.sweep = 0
    this.walls = 1
    this.root.visible = false
  }
}
