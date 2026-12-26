import * as T from 'three'
import { earthOrder } from './earth-ground'

// Water that runs through a pipe and out of it: inside it lies on the floor of
// the pipe, as deep as there is much of it; over the lip it falls as thrown
// things fall, draws together into a rope, and tears into strands and foam the
// farther it gets. Every strand travels with the water.

/** How much the pipe falls on every metre. */
const slope = '.02'

export class Jet {
  readonly mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  /** Where it comes down, when somebody has asked. */
  readonly end = new T.Vector3()
  private readonly u = { seconds: { value: 0 }, from: { value: new T.Vector3() }, push: { value: new T.Vector3(0, 1, 0) }, across: { value: new T.Vector3(1, 0, 0) }, shape: { value: new T.Vector4(.3, .3, .5, 1) }, inside: { value: 2 }, mud: { value: 0 }, froth: { value: 0 }, pool: { value: -1e4 } }
  constructor() {
    const rings = 72, round = 64, at: number[] = [], index: number[] = []
    for (let j = 0; j <= rings; j++) for (let i = 0; i <= round; i++) at.push(i / round, j / rings, 0)
    for (let j = 0; j < rings; j++) for (let i = 0; i < round; i++) { const a = j * (round + 1) + i, c = a + round + 1; index.push(a, c, a + 1, c, c + 1, a + 1) }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(at, 3)); g.setIndex(index)
    const m = new T.MeshStandardMaterial({ name: 'Water jet', color: 0xffffff, roughness: .12, metalness: 0, transparent: true, envMapIntensity: .6 })
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u)
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        uniform float seconds, inside; uniform vec3 from, push, across; uniform vec4 shape; varying vec3 vRope, vRound; varying float vHigh, vBack;`)
        .replace('#include <beginnormal_vertex>', `
        // A quarter of it lies in the pipe.
        float turn_ = position.x*6.2831853, back_ = max(0.,1. - position.y*4.)*inside, out_ = max(0.,(position.y - .25)/.75), fly_ = out_*shape.z, pace_ = max(.2,length(push.xz));
        vec3 way_ = normalize(push*(out_ > 0. ? 1. : 0.) + (out_ > 0. ? vec3(0.) : vec3(push.x,0.,push.z)) - vec3(0.,9.81*fly_,0.)), over_ = cross(across,way_);
        // How high it stands in the pipe, and how wide and thick what comes out is.
        float level_ = shape.x*(2.*shape.w - 1.), chord_ = sqrt(max(.0,shape.x*shape.x - level_*level_)), half_ = shape.w < .5 ? chord_ : shape.x, thick_ = .5*(level_ + shape.x), draw_ = smoothstep(.0,.55,out_), more_ = shape.y/shape.x;
        vec2 lies_ = sin(turn_)*shape.x > level_ ? vec2(clamp(cos(turn_)*shape.x*1.5,-chord_,chord_),level_) : vec2(cos(turn_),sin(turn_))*shape.x, falls_ = vec2(cos(turn_)*half_*mix(1.,.72*more_,draw_),level_ - thick_ + sin(turn_)*thick_*mix(1.,1.15*more_,draw_));
        bool flat_ = sin(turn_)*shape.x > level_;
        vec3 ring_ = mix(flat_ ? over_ : across*cos(turn_) + over_*sin(turn_),across*cos(turn_) + over_*sin(turn_),draw_);
        vec3 objectNormal = ring_;
        // Which way round the rope the threads lie side by side.
        vRound = (modelViewMatrix*vec4(mix(flat_ ? -across : over_*cos(turn_) - across*sin(turn_),over_*cos(turn_) - across*sin(turn_),draw_),0.)).xyz;`)
        .replace('#include <begin_vertex>', `
        // What has left the mouth keeps its bulges all the way.
        float born_ = seconds - (inside - back_)/pace_ - fly_, bulge_ = sin(born_*23. + turn_*2.)*.10 + sin(born_*41. - turn_*3. + 1.)*.09 + sin(born_*9.)*.08;
        vec2 cut_ = mix(lies_,falls_,draw_);
        cut_ += vec2(cos(turn_),sin(turn_))*thick_*bulge_*(.10 + 1.1*out_);
        // From the middle of the stream it is thrown, not from the middle of the pipe.
        vec3 transformed = from - normalize(vec3(push.x,-${slope},push.z)*vec3(1./pace_,1.,1./pace_))*back_ + push*fly_ - vec3(0.,4.905*fly_*fly_,0.) + across*cut_.x + over_*(cut_.y - level_ + thick_) + vec3(0.,level_ - thick_,0.);
        vRope = vec3(position.x,out_,born_); vHigh = transformed.y; vBack = back_ - fly_*pace_;`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform float mud, froth, pool; uniform vec4 shape; varying vec3 vRope, vRound; varying float vHigh, vBack;
        float ropeToss(vec2 p, float wide) { p.x = mod(p.x,wide); vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
        // x how high, y how it rises round the rope.
        vec2 ropeRise(vec2 p, float wide) {
          p.x *= wide; vec2 i = floor(p), f = p - i, u = f*f*(3. - 2.*f);
          float a = mix(ropeToss(i,wide),ropeToss(i + vec2(0.,1.),wide),u.y), b = mix(ropeToss(i + vec2(1.,0.),wide),ropeToss(i + 1.,wide),u.y);
          return vec2(mix(a,b,u.x),(b - a)*6.*f.x*(1. - f.x));
        }`)
        .replace('#include <map_fragment>', `
        // Threads that run with the water, three sizes of them, the finest as thick as a finger.
        vec2 a_ = ropeRise(vec2(vRope.x,vRope.z*2.6),24.), b_ = ropeRise(vec2(vRope.x + .13,vRope.z*5.5),60.), c_ = ropeRise(vec2(vRope.x + .37,vRope.z*13.),150.);
        float strand = a_.x*.30 + b_.x*.34 + c_.x*.36, far_ = vRope.y, fine_ = 1. - smoothstep(.3,.9,fwidth(vRope.x)*150.);
        float crest_ = 1. - abs(2.*b_.x - 1.), net_ = .45*(1. - abs(2.*a_.x - 1.)) + .30*crest_*crest_ + .25*c_.x, much_ = clamp(froth + .18 + .74*far_*(1. - .30*mud),0.,1.);
        float foam = smoothstep(1.06 - much_,1.34 - .8*much_,net_);
        float torn_ = .12*far_ + .5*max(0.,far_ - .8), left_ = smoothstep(torn_ - .16,torn_,strand);
        // Under the water it falls into nothing of it is a rope any more; in clear water one would see its end.
        left_ *= smoothstep(pool - mix(.10,.55,mud),pool - mix(.0,.30,mud),vHigh + .06*(strand - .5));
        vec3 body_ = mix(vec3(.075,.105,.10),vec3(.112,.068,.034),mud)*(.58 + .84*strand), white_ = mix(vec3(.62,.66,.66),vec3(.235,.160,.092),mud)*(.70 + .5*c_.x);
        diffuseColor.rgb = mix(body_,white_,foam*.9);
        diffuseColor.a = mix(mix(.66,.97,mud),.96,foam)*left_*min(1.,shape.w*20.);
        if (diffuseColor.a < .3) discard;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(.08,.18,mud),.8,foam);')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectSpecular *= mix(.70,.45,mud)*(1. - .82*smoothstep(-.3,.4,vBack)); float lit_ = 1. - smoothstep(-.42,-.12,vBack); reflectedLight.directSpecular *= lit_; reflectedLight.directDiffuse *= .25 + .75*lit_;')
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal - normalize(vRound)*((a_.y*.15 + b_.y*.28 + c_.y*.32*fine_)*(.45 + .75*far_)));')
    }
    m.customProgramCacheKey = () => 'water jet'
    const mesh = this.mesh = new T.Mesh(g, m)
    mesh.name = 'Water | jet'
    mesh.frustumCulled = false
    // Before the surface it falls into: what is under that is seen through it.
    mesh.renderOrder = earthOrder.water - .1
    mesh.visible = false
  }
  /** Out of the middle of this mouth, so fast; the radius of the pipe and of the rope at its end, how full the pipe is (0 to 1), how long a drop flies, how brown and how white it is, and how many metres of it one sees in the pipe. */
  set(at: T.Vector3, vx: number, vy: number, vz: number, wide: number, wider: number, full: number, seconds: number, mud = 0, froth = 0, inside = 2) {
    const { u, mesh } = this, flat = Math.hypot(vx, vz)
    mesh.visible = full > .01
    u.inside.value = inside
    u.from.value.copy(at); u.push.value.set(vx, vy, vz); u.shape.value.set(wide, wider, seconds * 1.25 + .1 + .30 * Math.min(1, full), Math.min(1, full)); u.mud.value = mud; u.froth.value = froth
    if (flat > .05) u.across.value.set(-vz / flat, 0, vx / flat); else u.across.value.set(1, 0, 0)
    u.pool.value = this.end.y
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
