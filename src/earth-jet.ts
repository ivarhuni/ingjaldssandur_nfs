import * as T from 'three'
import { earthOrder } from './earth-ground'

// Water that shoots out of something: a thick rope of it out of a pipe, a column
// out of the ground. It flies as thrown things fly, comes out smooth, tears into
// strands and foam the farther it gets, and every strand travels with the water.

export class Jet {
  readonly mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  /** Where it comes down, when somebody has asked. */
  readonly end = new T.Vector3()
  private readonly u = { seconds: { value: 0 }, from: { value: new T.Vector3() }, push: { value: new T.Vector3(0, 1, 0) }, across: { value: new T.Vector3(1, 0, 0) }, shape: { value: new T.Vector4(.3, .3, .5, 1) }, mud: { value: 0 }, froth: { value: 0 } }
  constructor() {
    const rings = 34, round = 18, at: number[] = [], index: number[] = []
    for (let j = 0; j <= rings; j++) for (let i = 0; i <= round; i++) at.push(i / round, j / rings, 0)
    for (let j = 0; j < rings; j++) for (let i = 0; i < round; i++) { const a = j * (round + 1) + i, c = a + round + 1; index.push(a, a + 1, c, c, a + 1, c + 1) }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(at, 3)); g.setIndex(index)
    const m = new T.MeshStandardMaterial({ name: 'Water jet', color: 0xffffff, roughness: .12, metalness: 0, transparent: true, depthWrite: false, side: T.DoubleSide })
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u)
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        uniform float seconds; uniform vec3 from, push, across; uniform vec4 shape; varying vec3 vRope;`)
        .replace('#include <beginnormal_vertex>', `
        float turn_ = position.x*6.2831853, fly_ = position.y*shape.z;
        vec3 way_ = normalize(push - vec3(0.,9.81*fly_,0.)), over_ = cross(across,way_);
        vec3 ring_ = across*cos(turn_) + over_*sin(turn_);
        vec3 objectNormal = ring_;`)
        .replace('#include <begin_vertex>', `
        // What has left the mouth keeps its bulges all the way.
        float born_ = seconds - fly_, bulge_ = sin(born_*23. + turn_*2.)*.10 + sin(born_*41. - turn_*3. + 1.)*.09 + sin(born_*9.)*.08;
        float fat_ = mix(shape.x,shape.y,position.y*sqrt(position.y))*(1. + bulge_*(.35 + 1.5*position.y));
        vec3 transformed = from + push*fly_ - vec3(0.,4.905*fly_*fly_,0.) + (across*cos(turn_) + over_*sin(turn_)*mix(.45 + .55*shape.w,1.,position.y))*fat_;
        vRope = vec3(position.x,position.y,born_);`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform float mud, froth; uniform vec4 shape; varying vec3 vRope;
        float ropeToss(vec2 p) { p.x = mod(p.x,24.); vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
        float ropeNoise(vec2 p) { vec2 i = floor(p), f = p - i; f *= f*(3. - 2.*f); return mix(mix(ropeToss(i),ropeToss(i + vec2(1.,0.)),f.x),mix(ropeToss(i + vec2(0.,1.)),ropeToss(i + 1.),f.x),f.y); }`)
        .replace('#include <map_fragment>', `
        float a_ = ropeNoise(vec2(vRope.x*24.,vRope.z*5.5)), b_ = ropeNoise(vec2(vRope.x*12. + 5.,vRope.z*13.)), c_ = ropeNoise(vec2(vRope.x*6.,vRope.z*27.));
        float strand = a_*.5 + b_*.3 + c_*.2, far_ = vRope.y;
        float foam = smoothstep(.62,.30,strand - .42*far_ + .08 - .34*froth);
        float left_ = smoothstep(.30*far_ + .55*max(0.,far_ - .55),.30*far_ + .55*max(0.,far_ - .55) + .16,strand);
        vec3 body_ = mix(vec3(.16,.23,.235),vec3(.20,.145,.09),mud), white_ = mix(vec3(.84,.88,.89),vec3(.66,.57,.46),mud);
        diffuseColor.rgb = mix(body_,white_,foam*.92);
        diffuseColor.a = mix(.58,.94,foam)*left_*smoothstep(1.,.86,far_)*min(1.,shape.w*3.);
        if (diffuseColor.a < .01) discard;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.08,.7,foam);')
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + vec3(a_ - .5,b_ - .5,0.)*.9);')
    }
    m.customProgramCacheKey = () => 'water jet'
    const mesh = this.mesh = new T.Mesh(g, m)
    mesh.name = 'Water | jet'
    mesh.frustumCulled = false
    mesh.renderOrder = earthOrder.water + .3
    mesh.visible = false
  }
  /** From here, so fast; radius at the mouth and at the end, how full the mouth is (0 to 1), how long a drop flies, how brown and how white it is. */
  set(at: T.Vector3, vx: number, vy: number, vz: number, wide: number, wider: number, full: number, seconds: number, mud = 0, froth = 0) {
    const { u, mesh } = this, flat = Math.hypot(vx, vz)
    mesh.visible = full > .01
    u.from.value.copy(at); u.push.value.set(vx, vy, vz); u.shape.value.set(wide, wider, seconds, Math.min(1, full)); u.mud.value = mud; u.froth.value = froth
    if (flat > .05) u.across.value.set(-vz / flat, 0, vx / flat); else u.across.value.set(1, 0, 0)
  }
  /** Seconds until it comes down on something, and where. */
  lands(at: T.Vector3, vx: number, vy: number, vz: number, ground: (x: number, z: number) => number, most = 1.6) {
    let t = .06
    for (; t < most; t += .03) if (at.y + vy * t - 4.905 * t * t < ground(at.x + vx * t, at.z + vz * t)) break
    this.end.set(at.x + vx * t, at.y + vy * t - 4.905 * t * t, at.z + vz * t)
    return t
  }
  off() { this.mesh.visible = false }
  update(dt: number) { this.u.seconds.value = (this.u.seconds.value + dt) % 600 }
}
