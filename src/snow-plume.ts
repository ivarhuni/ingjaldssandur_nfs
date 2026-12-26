import * as T from 'three'
import { lampMap, lampUniforms, paintedGLSL } from './lamp-light'
import { drawLate, laidSmoke, lateUniforms, smokeGLSL } from './late-light'
import { puffTiles, volumeGLSL, volumes, volumeSky } from './volume-atlas'

// Powder that a wheel throws up off the road: a low fan behind it, back and to
// its side, round soft grains that fall again within a second. They go with
// the car for most of the way, so nothing is drawn out behind it. Born here,
// flown by the graphics card.

const grains = 220
/** Seconds a grain is in the air. */
const life = .8
const stride = 8

const vertexShader = /* glsl */`
  uniform float seconds;
  uniform vec3 volumeSun;
  attribute vec4 birth, motion;
  varying vec2 at;
  varying float away, big, which, cover;
  varying vec3 sunward, skyward;
  #ifdef LAMPS
    varying vec3 lamps;
    ${paintedGLSL}
  #endif
  vec3 turned(vec3 v, float c, float s) { return vec3(c*v.x + s*v.y,c*v.y - s*v.x,v.z); }
  void main() {
    float age = seconds - birth.w, f = age * ${(1 / life).toFixed(4)};
    if (age < 0. || f >= 1.) { gl_Position = vec4(2.,2.,2.,1.); return; }
    float lot = fract(motion.w), other = fract(lot * 17.3), radius = floor(motion.w) * .01 * (.55 + .75 * f);
    vec3 p = birth.xyz + motion.xyz * age;
    p.y = max(birth.y + radius * .3,p.y - 5.6 * age * age);
    vec4 view = viewMatrix * vec4(p,1.);
    vec3 back = normalize(-view.xyz), above = mat3(viewMatrix) * vec3(0.,1.,0.);
    vec3 right = normalize(cross(above,back)), up = cross(back,right);
    float turn = 6.2832 * other, c = cos(turn), s = sin(turn);
    view.xyz += (right * (c*position.x - s*position.y) + up * (s*position.x + c*position.y)) * radius;
    float depth = -view.z;
    cover = smoothstep(0.,.05,age) * (1. - f) * (.62 + .3 * other) * smoothstep(.6,1.8,depth);
    vec3 sun = mat3(viewMatrix) * volumeSun;
    sunward = turned(vec3(dot(sun,right),dot(sun,up),dot(sun,back)),c,s);
    skyward = turned(vec3(0.,dot(above,up),dot(above,back)),c,s);
    at = position.xy * .5 + .5;
    away = depth;
    big = radius;
    which = floor(other * 16.);
    #ifdef LAMPS
      vec3 toward;
      lamps = (lampData[6].rgb * ownLamps(p) + otherLamps(lampMap,p,toward)) * .6;
    #endif
    gl_Position = projectionMatrix * view;
  }
`
const fragmentShader = /* glsl */`
  ${volumeGLSL}
  ${smokeGLSL}
  uniform vec3 volumeKey, volumeDome;
  varying vec2 at;
  varying float away, big, which, cover;
  varying vec3 sunward, skyward;
  #ifdef LAMPS
    varying vec3 lamps;
  #endif
  void main() {
    vec4 n, f;
    #ifdef BAKED
      vec2 u = volumeTile(at,which,vec2(${puffTiles.cols.toFixed(1)},${puffTiles.rows.toFixed(1)}));
      n = texture2D(volumeNear,u); f = texture2D(volumeFar,u);
    #else
      vec2 q = at*2. - 1.;
      float ball = max(0.,1. - dot(q,q));
      n = vec4(vec3(.5 + .4*q.x,.5 + .4*q.y,.62)*ball,ball);
      f = vec4(vec3(.5 - .4*q.x,.5 - .4*q.y,.3)*ball,ball);
    #endif
    float share = n.a * cover;
    if (share < .004) discard;
    #ifdef MOON
      // Seen against snow in a headlamp a thick cloud would be a dark one.
      share *= .7;
    #endif
    share *= room(away,big);
    if (share < .004) discard;
    // A cloud of snow is as light as the snow: the light goes on from grain to grain, and only its shade is blue.
    const vec3 luma = vec3(.2126,.7152,.0722);
    float sunny = volumeLight(n,f,normalize(sunward)) / max(n.a,.001), open = .6 + .5 * volumeLight(n,f,normalize(skyward)) / max(n.a,.001);
    #ifdef MOON
      // The volumes keep a third of the moon and half of its sky for smoke (volume-atlas.ts). Snow has all of it.
      vec3 lit = vec3(.79,.985,1.31) * (3.3 * dot(volumeKey,luma) * (.42 + .45 * sunny) + 4.6 * dot(volumeDome,luma) * open);
    #else
      float key = dot(volumeKey,luma);
      vec3 lit = mix(vec3(key),volumeKey,.2) * .75 * sunny + vec3(.76,.97,1.32) * (.38 * key + dot(volumeDome,luma) * open);
    #endif
    #ifdef LAMPS
      lit += lamps;
    #endif
    LAY_SMOKE(vec3(.80,.83,.87)*lit,share)
  }
`

export class SnowPlume {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private readonly data = new Float32Array(grains * stride)
  private readonly buffer = new T.InstancedInterleavedBuffer(this.data, stride).setUsage(T.DynamicDrawUsage)
  private readonly seconds = { value: 0 }
  private next = 0
  private until = -1
  private lots = 1

  /** baked: its grains are the volumes of High. lamps: lamps may light it. moon: nothing else does. */
  constructor(baked: boolean, lamps: boolean, moon = false) {
    const plane = new T.PlaneGeometry(2, 2), geometry = new T.InstancedBufferGeometry()
    geometry.setIndex(plane.index)
    geometry.setAttribute('position', plane.getAttribute('position'))
    geometry.setAttribute('birth', new T.InterleavedBufferAttribute(this.buffer, 4, 0))
    geometry.setAttribute('motion', new T.InterleavedBufferAttribute(this.buffer, 4, 4))
    geometry.instanceCount = grains
    this.mesh = new T.Mesh(geometry, new T.ShaderMaterial({ ...laidSmoke, name: 'Snow powder', vertexShader, fragmentShader, defines: { ...(baked && { BAKED: '' }), ...(lamps && { LAMPS: '' }), ...(moon && { MOON: '' }) },
      uniforms: { ...lateUniforms, ...volumeSky, ...(lamps && { ...lampUniforms, lampMap }), seconds: this.seconds, volumeNear: { value: volumes.puff.textures[0] }, volumeFar: { value: volumes.puff.textures[1] } } }))
    this.mesh.name = 'Snow · powder'
    this.mesh.frustumCulled = false
    drawLate(this.mesh, 'smoke', 'dust')
    this.reset()
  }

  private lot() {
    this.lots = Math.imul(this.lots, 48271) % 2147483647
    if (this.lots <= 0) this.lots += 2147483646
    return this.lots / 2147483647
  }

  /** A wheel at x y z that rolls along nx nz, so many metres a second; side is where it throws: -1 left, 1 right, 0 both ways. owed keeps the part of a grain left over. */
  throw(x: number, y: number, z: number, nx: number, nz: number, side: number, speed: number, dt: number, owed: { grains: number }, share = 1) {
    // None below 8 km/h, the most at 70.
    const fast = T.MathUtils.smoothstep(speed, 2.2, 19)
    if (!fast) return
    owed.grains += dt * (40 + 95 * fast) * (side ? 1 : 1.6) * share
    const many = Math.floor(owed.grains), { data } = this
    owed.grains -= many
    for (let i = 0; i < many; i++) {
      const t = i / many, a = this.lot(), b = this.lot(), c = this.lot(), way = side || (this.lot() < .5 ? -1 : 1), k = this.next * stride
      // Half a metre high and a metre and a half long at 30 km/h, a metre and three metres at 70.
      const up = (2.0 + 2.3 * fast) * (.45 + .55 * a), back = (1.4 + .13 * speed) * (.45 + .75 * b), out = back * .7 * (.15 + .9 * c), on = speed - back
      data[k] = x - nx * speed * dt * t - nz * way * .08 * c
      data[k + 1] = y + .03
      data[k + 2] = z - nz * speed * dt * t + nx * way * .08 * c
      // The clock moves on by dt before this is drawn.
      data[k + 3] = this.seconds.value + dt * (1 - t)
      data[k + 4] = nx * on - nz * way * out
      data[k + 5] = up
      data[k + 6] = nz * on + nx * way * out
      data[k + 7] = Math.round((.10 + .14 * fast) * (.6 + .8 * b) * 100) + this.lot() * .999
      this.next = (this.next + 1) % grains
    }
    if (many) { this.until = this.seconds.value + dt + life; this.buffer.needsUpdate = true }
  }

  update(dt: number) {
    this.seconds.value += dt
    this.mesh.visible = this.seconds.value < this.until
  }

  reset() {
    for (let i = 0; i < grains; i++) this.data[i * stride + 3] = -9
    this.buffer.needsUpdate = true
    this.until = -1
    this.mesh.visible = false
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
