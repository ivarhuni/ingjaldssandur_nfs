import * as T from 'three'
import type { SceneState } from './replay'
import type { SkyLight } from './sky'

// The sea comes up through the bones, and the river round the cod. Each spout
// is three crossed sheets; a car that goes by sets it off, and a slow swell
// keeps the low ones breathing in between. One draw for a whole place.

export interface Spout {
  /** Lap station that sets it off, or -1 for the swell alone. */
  readonly station:number
  readonly foot:T.Vector3
  /** Which way it goes, and how high. */
  readonly way:T.Vector3
  readonly high:number
  readonly wide:number
  /** Seconds into the swell, and how much of its height the swell gives it. */
  readonly swell:number
  readonly calm:number
}
export const mostSpouts = 24
const life = 1.5, steps = 9

const vertex = /* glsl */`
  attribute vec3 foot, way, across;
  attribute vec4 spout;
  uniform float age[${mostSpouts}];
  uniform float seconds;
  varying vec2 place;
  varying float power, seed;
  #include <common>
  #include <fog_pars_vertex>
  #include <logdepthbuf_pars_vertex>
  void main() {
    int i = int(spout.x + .5);
    float t = age[i], rise = smoothstep(0.,.26,t) * (1. - smoothstep(.62,1.5,t));
    float breath = .5 + .5 * sin(seconds * 1.15 + spout.z);
    power = max(rise,spout.w * breath * breath);
    seed = spout.x;
    float up = position.y, wide = position.x;
    place = vec2(wide,up);
    float reach = up * power, fall = smoothstep(.62,1.5,t) * up;
    vec3 p = foot + way * (spout.y * (reach - .35 * reach * reach))
      + across * wide * (.30 + 1.25 * up + .8 * fall);
    p.y -= fall * spout.y * .30;
    // The wind takes the top of it inland.
    p.xz += vec2(.6,-.3) * up * up * (1. + 2. * t) * power;
    vec4 mvPosition = modelViewMatrix * vec4(p,1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <logdepthbuf_vertex>
    #include <fog_vertex>
  }`
const fragment = /* glsl */`
  uniform float seconds;
  uniform vec3 bright, deep;
  varying vec2 place;
  varying float power, seed;
  #include <common>
  #include <fog_pars_fragment>
  #include <logdepthbuf_pars_fragment>
  float grain(vec2 p) { vec3 v = fract(p.xyx * vec3(.1041,.1031,.1011)); v += dot(v,v.yzx + 19.17); return fract((v.x + v.z) * v.y); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(grain(i),grain(i + vec2(1,0)),f.x),mix(grain(i + vec2(0,1)),grain(i + vec2(1,1)),f.x),f.y); }
  void main() {
    #include <logdepthbuf_fragment>
    if (power < .02) discard;
    float up = place.y, side = abs(place.x);
    vec2 run = vec2(place.x * 5. + seed * 7.3,up * 3.4 - seconds * 3.6);
    float streak = .55 * soft(run) + .30 * soft(run * vec2(2.7,2.1)) + .20 * soft(run * vec2(6.1,4.3));
    float edge = smoothstep(1.,.35,side + .5 * up * up);
    float thick = smoothstep(.22 + .42 * up,.72 + .25 * up,streak + .22) * edge * (1. - smoothstep(.72,1.,up)) * smoothstep(0.,.05,up);
    float beads = step(.86,soft(run * vec2(9.,7.))) * edge * smoothstep(.25,.6,up);
    float cover = clamp(thick * .92 + beads * .7,0.,1.) * smoothstep(.02,.22,power);
    if (cover < .02) discard;
    gl_FragColor = vec4(mix(deep,bright,clamp(streak * 1.35 + .25 * up,0.,1.)),cover);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`

const tints:Record<SkyLight,readonly [number,number]> = {
  day:[0xf4fbff,0x9fc6d2], sunset:[0xffd9b8,0x9a86a0], rain:[0xc9d6da,0x7f979e], aurora:[0x8fd8d0,0x2c5a66],
} as Record<SkyLight,readonly [number,number]>

export class TrickWater {
  readonly mesh:T.Mesh<T.BufferGeometry,T.ShaderMaterial>
  private readonly age = new Float32Array(mostSpouts).fill(9)
  private readonly last = new Map<number,number>()
  private readonly seconds = {value:0}

  constructor(private readonly spouts:readonly Spout[], private readonly length:number, light:SkyLight) {
    const n = Math.min(mostSpouts,spouts.length), sheets = 3, per = 2*(steps+1)
    const place = new Float32Array(n*sheets*per*3), foot = new Float32Array(n*sheets*per*3), way = new Float32Array(n*sheets*per*3)
    const across = new Float32Array(n*sheets*per*3), spout = new Float32Array(n*sheets*per*4), index:number[] = []
    const side = new T.Vector3(), other = new T.Vector3(), ref = new T.Vector3()
    let v = 0
    for(let i=0;i<n;i++) {
      const s = spouts[i], w = s.way.clone().normalize()
      ref.set(Math.abs(w.y)>.9 ? 1 : 0,Math.abs(w.y)>.9 ? 0 : 1,0)
      side.crossVectors(w,ref).normalize(); other.crossVectors(w,side).normalize()
      for(let k=0;k<sheets;k++) {
        const a = Math.PI*k/sheets, first = v
        const c = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(other,Math.sin(a)).multiplyScalar(s.wide)
        for(let j=0;j<=steps;j++) for(const x of [-1,1]) {
          place.set([x,j/steps,0],3*v); foot.set([s.foot.x,s.foot.y,s.foot.z],3*v); way.set([w.x,w.y,w.z],3*v)
          across.set([c.x,c.y,c.z],3*v); spout.set([i,s.high,s.swell,s.calm],4*v)
          v++
        }
        for(let j=0;j<steps;j++) { const p = first+2*j; index.push(p,p+1,p+3,p,p+3,p+2) }
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(place,3))
    g.setAttribute('foot',new T.BufferAttribute(foot,3))
    g.setAttribute('way',new T.BufferAttribute(way,3))
    g.setAttribute('across',new T.BufferAttribute(across,3))
    g.setAttribute('spout',new T.BufferAttribute(spout,4))
    g.setIndex(index)
    const box = new T.Box3()
    for(const s of spouts) box.expandByPoint(s.foot).expandByPoint(s.foot.clone().addScaledVector(s.way,s.high))
    g.boundingSphere = box.expandByScalar(6).getBoundingSphere(new T.Sphere())
    const [bright,deep] = tints[light] ?? tints.day
    const material = new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,transparent:true,depthWrite:false,side:T.DoubleSide,fog:true,
      uniforms:T.UniformsUtils.merge([T.UniformsLib.fog,{bright:{value:new T.Color(bright)},deep:{value:new T.Color(deep)}}])})
    material.uniforms.age = {value:this.age}
    material.uniforms.seconds = this.seconds
    material.name = 'Trick water'
    this.mesh = new T.Mesh(g,material)
    this.mesh.name = 'Sea through the bones'
    this.mesh.renderOrder = 3
  }

  update(dt:number, scene:SceneState, motion:boolean) {
    this.seconds.value = (this.seconds.value+dt)%600
    for(let i=0;i<this.age.length;i++) if(this.age[i]<life*2) this.age[i] += dt
    if(!motion) return
    for(let r=0;r<scene.racers.length;r++) {
      const d = scene.racers[r].distance, was = this.last.get(r)
      this.last.set(r,d)
      if(was===undefined || d<=was || d-was>12) continue
      const lap = Math.floor(was/this.length)*this.length
      for(let i=0;i<this.spouts.length && i<mostSpouts;i++) {
        const {station} = this.spouts[i]
        if(station>=0 && lap+station>was && lap+station<=d && this.age[i]>.8) this.age[i] = 0
      }
    }
  }
  reset() { this.age.fill(9); this.last.clear(); this.seconds.value = 0 }
}
