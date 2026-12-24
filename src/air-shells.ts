import * as T from 'three'
import { aerialUniforms } from './aerial-fog'
import { addedLight, drawLate, lateUniforms } from './late-light'
import type { makeRain } from './rain'
import { dip, spread } from './vehicle-light'

// What falls through the air in front of a lens: rain and snow. It is far too
// small and too much to be made of things, so four shells of air hold it, from
// an arm's length to the next bend, each behind the cars it is behind. Every
// drop or flake is drawn along its own way past the lens while the shutter is
// open. Standing still that way is the wind's, and at speed it opens out of the
// point one drives towards.

/** Seconds the shutter is open for what falls. */
export const shutter = 1 / 70

export const placeGLSL = /* glsl */`
  uniform vec4 pane; // the rectangle of this lens in its target
  vec3 wayAt(vec2 n) {
    return vec3((n.x + projectionMatrix[2][0])/projectionMatrix[0][0],(n.y + projectionMatrix[2][1])/projectionMatrix[1][1],-1.)*mat3(viewMatrix);
  }
  float metres(float d, mat4 p) { return d >= 1. ? 1e5 : p[3][2]/(p[2][2] - 1. + 2.*d); }
`
export const lampGLSL = /* glsl */`
  uniform vec4 front[4];
  uniform vec3 right[4], forward[4];
  uniform vec4 warm;
  // Light of the lamps on water in the air at a place.
  vec3 lamps(vec3 p) {
    vec3 sum = vec3(0.);
    for (int i=0;i<4;i++) {
      if (front[i].w == 0.) continue;
      vec3 d = p - front[i].xyz;
      float z = dot(d,forward[i]);
      if (z < .1 || z > 34.) continue;
      float x = (abs(dot(d,right[i])) - front[i].w - ${spread}*z)/(.24 + .29*z);
      float y = (dot(d,cross(right[i],forward[i])) + ${dip}*z)/(.20 + .14*z);
      sum += mix(vec3(.80,.92,1.),vec3(1.,.77,.48),warm[i])*(1. - smoothstep(.02,1.5,x*x + y*y))*(1. - smoothstep(4.,34.,z))*(1. + 6./(2. + z));
    }
    return sum;
  }
`
export const dice = /* glsl */`
  vec3 lot(vec3 p) { p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p,p.yxz + 33.33); return fract((p.xxy + p.yxx)*p.zyx); }
`

const curtainVertex = /* glsl */`
  varying vec3 way;
  ${placeGLSL}
  void main() {
    way = wayAt(position.xy);
    gl_Position = vec4(position.xy,0.,1.);
  }
`
const curtainFragment = /* glsl */`
  varying vec3 way;
  uniform highp sampler2D relief;
  uniform mat4 seen;
  uniform vec4 divide;
  uniform vec3 axis, side;
  uniform float pace, run, level, open, time, thin;
  uniform vec3 ambient;
  uniform vec3 aerialSun, aerialWarm;
  #ifdef LAMPS
    ${lampGLSL}
  #endif
  ${dice}
  float metres(float d) { return d >= 1. ? 1e5 : seen[3][2]/(seen[2][2] - 1. + 2.*d); }
  // Showers have a grain of their own: thick here, almost dry there, and the wind carries it.
  float gust(vec2 p) {
    p += vec2(3.1,1.35)*time;
    float a = sin(dot(p,vec2(.21,.09)) + 1.7*sin(dot(p,vec2(-.047,.081)))), b = sin(dot(p,vec2(.071,-.113)) + time*.31);
    return clamp(.62 + .42*a + .34*b,.10,1.5);
  }
  void main() {
    if ((dot(gl_FragCoord.xy,divide.xy) + divide.z)*divide.w < 0.) discard;
    float size = length(way), wall = metres(texelFetch(relief,ivec2(gl_FragCoord.xy),0).r)*size;
    vec3 u = way/size, over = cross(axis,side), sum = vec3(0.);
    float c = dot(u,axis), s = sqrt(max(1. - c*c,1e-6)), turn = atan(dot(u,over),dot(u,side))*.15915494 + .5;
    float pixel = length(vec2(dFdx(way.x),dFdx(way.y)) + 1e-6) + abs(dFdx(way.z));
    pixel = max(pixel,length(dFdy(way)))/size;
    for (int i=0;i<4;i++) {
      float n = float(i), shell = i == 0 ? 2.1 : i == 1 ? 5.2 : i == 2 ? 11. : 24.;
      float t = shell/s;
      if (t > 90. || t > wall) continue;
      #ifdef FLAKES
        float columns = i == 0 ? 46. : i == 1 ? 96. : i == 2 ? 170. : 300.;
      #else
        float columns = i == 0 ? 150. : i == 1 ? 260. : i == 2 ? 380. : 560.;
      #endif
      float pitch = 6.2832*shell/columns;
      #ifdef FLAKES
        // They are light, and never fall in a line.
        float x = turn*columns + .30*sin(time*(1.1 + .3*n) + c/s*2.1 + n*2.), every = .74 + .42*n;
      #else
        float x = turn*columns, every = 1.9 + .5*n;
      #endif
      float col = floor(x);
      vec3 h = lot(vec3(col,n*7. + 3.,11.));
      float v = (c/s*shell - run)/every + h.x*7., row = floor(v);
      vec3 k = lot(vec3(col,row,n*5. + 1.));
      if (k.z > open) continue;
      float far = t*(1. + .35*(k.y - .5));
      if (far > wall) continue;
      #ifdef FLAKES
        float wide = .0026 + .0052*k.x*k.x*k.x;
        // An arm's length away they are out of focus.
        wide *= i == 0 ? 2.2 : 1.;
      #else
        float wide = .0011*(.7 + .8*k.x);
      #endif
      float px = pixel*t, half_ = max(wide,.52*px);
      float across = 1. - smoothstep(half_*.35,half_*1.25,abs(fract(x) - .25 - .5*k.y)*pitch);
      if (across <= 0.) continue;
      #ifdef FLAKES
        float length_ = clamp((pace - 7.)*${shutter.toFixed(5)},.002,.5) + half_*1.6;
      #else
        float length_ = clamp(pace*${shutter.toFixed(5)},.05,.9);
      #endif
      float away = abs(fract(v) - .5 - .26*(k.x - .5))*every, end = px/max(s,.05);
      #ifdef FLAKES
        float along = 1. - smoothstep(max(0.,length_*.5 - half_),length_*.5 + end*.5,away);
      #else
        float along = 1. - smoothstep(length_*.30,length_*.5 + end,away);
      #endif
      vec3 p = cameraPosition + u*far;
      #ifdef FLAKES
        float faint = min(1.,wide/(.52*px))*sqrt(2.*half_/(length_ + 2.*half_))*smoothstep(80.,26.,t)*gust(p.xz);
        // A crystal that turns catches the sun for a moment.
        float spark = pow(max(0.,sin(time*(5. + 9.*k.x) + k.y*60. + k.z*31.)),18.);
      #else
        float faint = min(1.,wide/(.52*px))*inversesqrt(1. + length_*7.)*smoothstep(90.,30.,t)*gust(p.xz);
      #endif
      float sunward = max(0.,dot(u,aerialSun));
      vec3 light = ambient + aerialWarm*2.2*sunward*sunward*sunward;
      #ifdef FLAKES
        light += (ambient + aerialWarm)*spark*(1.2 + 3.*sunward*sunward);
      #endif
      #ifdef LAMPS
        light += lamps(p)*4.2;
      #endif
      sum += light*across*along*faint*(i == 0 ? NEAR : 1.);
    }
    gl_FragColor = vec4(sum*level*thin,1.);
    #include <colorspace_fragment>
  }
`


type Beams = Pick<ReturnType<typeof makeRain>['beams'], 'front' | 'warm' | 'right' | 'forward'>
export type LensWay = { at: T.Vector3, speed: T.Vector3, axis: T.Vector3, side: T.Vector3, run: number, level: number, seat: 0 | 1 }
const corners = () => new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)

/** A drawing over the finished world: a square, or many of them. */
export function overWorld(name: string, count: number, uniforms: Record<string, T.IUniform>, vertexShader: string, fragmentShader: string, kind: 'light' | 'smoke', look: Partial<T.ShaderMaterialParameters>) {
  const geometry = count ? new T.InstancedBufferGeometry() : new T.BufferGeometry()
  if (geometry instanceof T.InstancedBufferGeometry) geometry.instanceCount = count
  geometry.setAttribute('position', corners())
  geometry.setIndex([0, 1, 2, 1, 3, 2])
  const material = new T.ShaderMaterial({ name, uniforms, vertexShader, fragmentShader, ...look, depthTest: false })
  material.forceSinglePass = true
  const mesh = new T.Mesh(geometry, material)
  mesh.name = name
  mesh.frustumCulled = false
  drawLate(mesh, kind, 'rain')
  return mesh
}

export type Falling = Readonly<{
  /** What the wind and its own weight make of it, in metres a second. */
  fall: T.Vector3
  /** The light of the sky on it, linear, how strong it is drawn, and how much of the air it fills, 0 to 1. */
  ambient: T.Color, thin: number, open: number
  /** How strong the shell at an arm's length is. */
  near: string
  flakes?: boolean
}>

/** The shells, and how each lens moves through them. */
export class AirShells {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  readonly time = { value: 0 }
  readonly pane = { value: new T.Vector4() }
  readonly level = { value: 1 }
  private readonly eyes = new WeakMap<T.Camera, LensWay>()
  private readonly view = new T.Vector4()

  constructor(name: string, readonly what: Falling, beams?: Beams) {
    const uniforms = { time: this.time, level: this.level, ...lateUniforms, axis: { value: what.fall.clone().normalize() }, side: { value: new T.Vector3(1, 0, 0) },
      pace: { value: what.fall.length() }, run: { value: 0 }, open: { value: what.open }, thin: { value: what.thin }, ambient: { value: what.ambient },
      seen: { value: new T.Matrix4() }, aerialSun: aerialUniforms.aerialSun, aerialWarm: aerialUniforms.aerialWarm,
      ...(beams && { front: beams.front, warm: beams.warm, right: beams.right, forward: beams.forward }) }
    const relative = new T.Vector3()
    const mesh = this.mesh = overWorld(name, 0, uniforms, curtainVertex, curtainFragment, 'light',
      { ...addedLight, defines: { NEAR: what.near, ...(beams && { LAMPS: 1 }), ...(what.flakes && { FLAKES: 1 }) } })
    mesh.visible = false
    mesh.onBeforeRender = (renderer, _scene, camera) => {
      const eye = this.aim(renderer, camera)
      uniforms.seen.value.copy((camera as T.PerspectiveCamera).projectionMatrix)
      if (!eye) return
      uniforms.axis.value.copy(eye.axis)
      uniforms.side.value.copy(eye.side)
      uniforms.run.value = eye.run
      uniforms.pace.value = relative.copy(what.fall).sub(eye.speed).length()
      mesh.material.uniformsNeedUpdate = true
    }
  }

  /** The lens about to be drawn, for these shells and for whatever goes with them. */
  aim(renderer: T.WebGLRenderer, camera: T.Camera) {
    const eye = this.eyes.get(camera)
    this.pane.value.copy(renderer.getCurrentViewport(this.view))
    this.level.value = eye && lateUniforms.apart.value ? eye.level : 0
    return eye
  }

  move(cam: T.PerspectiveCamera, dt: number, level: number, seat: 0 | 1) {
    const { fall } = this.what
    let eye = this.eyes.get(cam)
    if (!eye) this.eyes.set(cam, eye = { at: cam.position.clone(), speed: new T.Vector3(), axis: fall.clone().normalize(), side: new T.Vector3(1, 0, 0), run: 0, level, seat })
    eye.seat = seat
    eye.level = level
    if (!(dt > 0)) return eye
    const { speed, at, axis, side } = eye, bx = speed.x, by = speed.y, bz = speed.z, keep = Math.exp(-dt * 24)
    speed.copy(cam.position).sub(at)
    // A cut to another place is not a flight there.
    if (dt > .25 || speed.length() > 160 * dt) speed.setScalar(0)
    else {
      speed.divideScalar(dt)
      speed.set(speed.x + (bx - speed.x) * keep, speed.y + (by - speed.y) * keep, speed.z + (bz - speed.z) * keep)
    }
    at.copy(cam.position)
    axis.copy(fall).sub(speed)
    eye.run = (eye.run + axis.length() * dt) % 4000
    axis.normalize()
    // The shells turn with the way of the drops and never spin about it.
    side.addScaledVector(axis, -side.dot(axis))
    if (side.lengthSq() < .01) side.set(axis.z, 0, -axis.x)
    side.normalize()
    if (!seat) this.time.value += dt
    return eye
  }
}
