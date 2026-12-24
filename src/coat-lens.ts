import * as T from 'three'
import { drawLate, laidSmoke, lateUniforms } from './late-light'
import { volumeSky } from './volume-atlas'

// What lands on the lens itself: drops with the world upside down in them, clods of mud
// that stick until water comes, and foam that slides down slowly. splat() is all there is.

export type LensKind = 'water' | 'mud' | 'foam'
const room = 72
const kinds: Record<LensKind, number> = { water: 0, mud: 1, foam: 2 }
export class LensSpray {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private readonly a = new Float32Array(4 * room)
  private readonly b = new Float32Array(4 * room)
  private readonly pa: T.InstancedBufferAttribute
  private readonly pb: T.InstancedBufferAttribute
  private readonly slide = new Float32Array(room)
  private next = 0
  private t = 0
  private readonly u = { ...lateUniforms, ...volumeSky, now: { value: 0 }, pane: { value: new T.Vector4(0, 0, 1, 1) }, whole: { value: new T.Vector4(1, 1, 1, 1) } }
  constructor() {
    const g = new T.InstancedBufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2])
    this.b.fill(-1)
    for (let i = 0; i < room; i++) this.a[4 * i + 3] = -1
    g.setAttribute('spot', this.pa = new T.InstancedBufferAttribute(this.a, 4).setUsage(T.DynamicDrawUsage)) // x, y, size, life left as a share
    g.setAttribute('make', this.pb = new T.InstancedBufferAttribute(this.b, 4).setUsage(T.DynamicDrawUsage)) // kind, a lot, how far it has run, age
    g.instanceCount = room
    const material = new T.ShaderMaterial({ name: 'Spray on the lens', ...laidSmoke, depthTest: false, uniforms: this.u,
      vertexShader: /* glsl */`
        attribute vec4 spot, make;
        uniform vec4 pane;
        varying vec2 q;
        varying vec4 how;
        varying vec3 mid;
        void main() {
          q = position.xy; how = make; mid = spot.xyw;
          if (spot.w <= 0.) { gl_Position = vec4(2.,2.,2.,1.); return; }
          float aspect = pane.z/pane.w, size = spot.z*mix(1.35,1.,smoothstep(0.,.07,make.w));
          vec2 at = spot.xy + position.xy*vec2(size/aspect,size*(1. + min(1.6,make.z*2.2)*(make.x < .5 ? 1. : .35)));
          gl_Position = vec4(at,0.,1.);
        }`,
      fragmentShader: /* glsl */`
        varying vec2 q;
        varying vec4 how;
        varying vec3 mid;
        uniform sampler2D blurred;
        uniform vec4 pane, whole, divide;
        uniform vec3 volumeDome, volumeKey;
        float dice(vec2 p) { p = fract(p*vec2(.1031,.1137)); p += dot(p,p.yx + 33.33); return fract((p.x + p.y)*p.x); }
        float soft(vec2 p) { vec2 i = floor(p), f = p - i; f = f*f*(3. - 2.*f); return mix(mix(dice(i),dice(i + vec2(1.,0.)),f.x),mix(dice(i + vec2(0.,1.)),dice(i + vec2(1.,1.)),f.x),f.y); }
        void main() {
          if ((dot(gl_FragCoord.xy*2.,divide.xy) + divide.z)*divide.w < 0.) discard;
          float lot = how.y*61., angle = atan(q.y,q.x), r = length(q), fade = smoothstep(0.,.22,mid.z);
          vec3 light; float cover;
          vec2 low = pane.xy + 2., high = pane.xy + pane.zw - 2., here = gl_FragCoord.xy;
          if (how.x < .5) {
            r *= 1.12*(1. + .10*sin(angle*2. + lot) + .06*sin(angle*3. + lot*2.));
            float edge = 1. - smoothstep(.76,1.,r);
            if (edge <= 0.) discard;
            vec2 at = pane.xy + (mid.xy*.5 + .5 - q*(.45 + .55*r*r)*vec2(.13,.26))*pane.zw;
            light = min(textureLod(blurred,clamp(at,low,high)*whole.zw,0.).rgb*1.35,vec3(2.));
            float rim = smoothstep(.45,.98,r);
            light *= 1.10 - .55*rim*(.60 - .40*q.y);
            light += volumeKey*.10*smoothstep(.24,.0,length(q - vec2(-.26,.42)));
            cover = edge*.72*fade;
          } else if (how.x < 1.5) {
            // A clod: ragged, thick in the middle, with crumbs round it.
            float n = soft(q*2.2 + lot) + .5*soft(q*4.3 + lot*3.) + .12*soft(q*9. + lot), ray = soft(vec2(cos(angle),sin(angle))*1.7 + lot*7.);
            float d = r*(1.36 - .62*ray) - .26*n, body = 1. - smoothstep(.26,.58,d);
            if (body <= .01) discard;
            light = mix(vec3(.050,.034,.020),vec3(.16,.115,.075),smoothstep(.3,1.3,n))*(volumeDome*1.2 + volumeKey*(.25 + .5*smoothstep(-.6,.8,q.y + (n - .8))));
            cover = body*.90*fade;
          } else {
            float n = 0.;
            for (int i = 0; i < 7; i++) { float k = float(i); vec2 o = vec2(sin(k*2.4 + lot),cos(k*2.4 + lot)*.8 - .1)*(.10 + .09*k*fract(lot*3.7 + k*.61)), d = q - o; float s = .26 + .30*fract(k*.37 + lot); n = max(n,1. - length(d)/s); }
            if (n <= 0.) discard;
            // So near the glass nothing is sharp: a bright soft heap with the picture shining through its rim.
            vec2 at = pane.xy + (mid.xy*.5 + .5 - q*.05)*pane.zw;
            float thick = smoothstep(0.,.62,n);
            light = mix(textureLod(blurred,clamp(at,low,high)*whole.zw,0.).rgb*1.25,(volumeDome*.80 + volumeKey*.40)*(.84 + .22*n),thick*.85);
            cover = smoothstep(0.,.42,n)*(.50 + .34*thick)*fade;
          }
          gl_FragColor = vec4(light*cover,cover);
        }` })
    this.mesh = new T.Mesh(g, material)
    this.mesh.name = 'Spray on the lens'
    this.mesh.frustumCulled = false
    drawLate(this.mesh, 'smoke', 'lens spray')
    this.mesh.onBeforeRender = renderer => {
      const target = renderer.getRenderTarget(), w = target?.width ?? 1, h = target?.height ?? 1
      this.u.pane.value.copy(renderer.getCurrentViewport(this.view)); this.u.whole.value.set(w, h, 1 / w, 1 / h)
      material.uniformsNeedUpdate = true
    }
  }
  private readonly view = new T.Vector4()
  /** So many of them at once. big 1 is a drop, 3 a good clod. They keep to the edges: in the middle is the game. */
  splat(kind: LensKind, many = 6, big = 1) {
    if (!lateUniforms.blurred.value && kind === 'water') return
    for (let k = 0; k < many; k++) {
      const i = this.next, r = .45 + .55 * Math.sqrt(Math.random()), g = Math.random() * Math.PI * 2, s = Math.random()
      this.next = (this.next + 1) % room
      this.a.set([Math.cos(g) * r, Math.sin(g) * r * .95, (kind === 'water' ? .012 + .045 * s * s * s : kind === 'mud' ? .05 + .09 * s * s : .06 + .08 * s) * big, 1], 4 * i)
      this.b.set([kinds[kind], Math.random(), 0, 0], 4 * i)
      this.slide[i] = 0
    }
  }
  /** Water over the whole lens: whatever sticks lets go. */
  rinse(strength = 1) { for (let i = 0; i < room; i++) if (this.a[4 * i + 3] > 0) this.slide[i] += strength * (.5 + this.b[4 * i + 1]) }
  update(dt: number) {
    const { a, b, slide } = this
    this.t += dt
    this.u.now.value = this.t
    let any = false
    for (let i = 0; i < room; i++) {
      const o = 4 * i
      if (a[o + 3] <= 0) continue
      any = true
      b[o + 3] += dt
      const kind = b[o], heavy = kind === 0 ? +(a[o + 2] > .024) : 1, wait = kind === 0 ? .25 + b[o + 1] : kind === 1 ? 1.4 + 1.6 * b[o + 1] : .5
      if (b[o + 3] > wait) slide[i] += dt * heavy * (kind === 0 ? 1.4 : kind === 1 ? .22 : .16)
      const run = Math.min(1.8, slide[i]) * dt
      a[o + 1] -= run; b[o + 2] = Math.min(1, b[o + 2] + run)
      a[o + 3] -= dt / (kind === 0 ? 1.5 + 1.8 * b[o + 1] : kind === 1 ? 5.5 : 4)
      if (a[o + 1] < -1.4) a[o + 3] = 0
    }
    this.mesh.visible = any
    this.pa.needsUpdate = this.pb.needsUpdate = true
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent() }
}
