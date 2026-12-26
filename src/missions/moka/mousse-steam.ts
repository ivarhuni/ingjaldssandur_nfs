import * as T from 'three'
import { activeGraphics } from '../../graphics'
import { volumeSky } from '../../volume-atlas'
import { dice } from './mousse-shape'

// Soft white puffs where it was just cut or has just landed. Warm bread, nothing else: white, round, gone in a second and a half.

const most = 40, life = 1.6
export class Steam {
  readonly root = new T.Group()
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private readonly seconds = { value: 0 }
  private readonly birth = new T.InstancedBufferAttribute(new Float32Array(4 * most), 4)
  private readonly look = new T.InstancedBufferAttribute(new Float32Array(4 * most), 4)
  private readonly roll = dice(12)
  private next = 0
  private last = -9
  private owed = 0
  /** How bright the light is that it stands in: outdoors the valley's own sky and sun; indoors set it to a colour of the room. */
  readonly light = { value: new T.Color(0, 0, 0) }
  constructor() {
    const g = new T.InstancedBufferGeometry(), high = activeGraphics().particles !== 'low'
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3])
    this.birth.array.fill(-99); this.birth.setUsage(T.DynamicDrawUsage); this.look.setUsage(T.DynamicDrawUsage)
    g.setAttribute('birth', this.birth); g.setAttribute('look', this.look); g.instanceCount = most
    const m = new T.ShaderMaterial({ name: 'Moka · steam', transparent: true, depthWrite: false, uniforms: { ...volumeSky, seconds: this.seconds, steamLight: this.light }, vertexShader: /* glsl */`
      uniform float seconds;
      attribute vec4 birth, look; // where and when; half its size, how thick, its lot, how fast it rises
      varying vec2 vAt; varying float vThick, vLot, vAge;
      void main() {
        float age = seconds - birth.w, f = age/${life.toFixed(2)};
        if (age < 0. || f >= 1.) { gl_Position = vec4(2.,2.,2.,1.); return; }
        float r = look.x*(.70 + 1.45*sqrt(f)), a = look.z*6.28 + f*.5, slow = (1. - exp(-1.6*age))/1.6;
        vec3 p = birth.xyz + vec3(cos(look.z*40.)*.10*age,look.w*(age*.55 + slow*.75),sin(look.z*40.)*.10*age);
        vec4 view = modelViewMatrix*vec4(p,1.);
        view.xy += mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy*r;
        vAt = position.xy; vLot = look.z; vAge = f;
        vThick = look.y*smoothstep(0.,.12,f)*(1. - smoothstep(.35,1.,f))*smoothstep(.3,1.2,-view.z);
        gl_Position = projectionMatrix*view;
      }`, fragmentShader: /* glsl */`
      uniform vec3 volumeKey, volumeDome, steamLight;
      varying vec2 vAt; varying float vThick, vLot, vAge;
      void main() {
        float d = length(vAt);
        if (d > 1.) discard;
        // Four round heaps that melt into each other.
        float sum = 0.;
        for (int i = 0; i < ${high ? 5 : 3}; i++) { float a = vLot*50. + float(i)*2.4; vec2 c = vec2(cos(a),sin(a))*(.30 + .14*sin(a*3.)); vec2 o = (vAt - c)/(.31 + .10*sin(a*1.7)); sum += exp(-dot(o,o)*1.3); }
        // No rim anywhere: it thins out all the way from its middle.
        float soft1 = 1. - d*d, cover = (1. - exp(-sum*.8))*soft1*soft1*vThick*1.25;
        if (cover < .004) discard;
        vec3 lit = dot(steamLight,vec3(1.)) > 0. ? steamLight : volumeKey*.42 + volumeDome*.75;
        gl_FragColor = vec4(vec3(1.,.985,.95)*lit*(.92 + .14*vAt.y),cover);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })
    this.mesh = new T.Mesh(g, m); this.mesh.name = 'Moka · steam'; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 3
    this.root.add(this.mesh)
  }
  /** strength 1: four soft puffs over a shovelful; 2.5 over the giant. */
  puff(at: T.Vector3, strength: number) {
    const n = Math.min(6, Math.max(1, Math.round(4 + strength)))
    for (let i = 0; i < n; i++) this.one(at, strength, i * .07)
  }
  private one(at: T.Vector3, strength: number, later: number) {
    const { roll } = this, k = 4 * this.next, wide = .24 * Math.sqrt(strength); this.next = (this.next + 1) % most
    this.birth.array.set([at.x + (roll() - .5) * wide * 2.4, at.y + .05 + roll() * .08, at.z + (roll() - .5) * wide * 2.4, this.seconds.value + later], k)
    this.look.array.set([wide * (.9 + .6 * roll()), .17 + .09 * roll(), roll(), .4 * (.85 + .4 * roll())], k)
    this.birth.needsUpdate = this.look.needsUpdate = true; this.last = this.seconds.value + later + life
  }
  /** A load that stands and breathes: call it every frame with the middle of its top; one puff every second and a half. */
  breathe(dt: number, at: T.Vector3, wide: number, long: number) {
    this.owed += dt / 1.5
    if (this.owed < 1) return
    this.owed -= 1
    p.set(at.x + (this.roll() - .5) * wide * .5, at.y, at.z + (this.roll() - .5) * long * .5); this.one(p, 5, 0); this.one(p.setX(p.x + .2), 3.5, .25)
  }
  update(dt: number) { this.seconds.value += dt; this.mesh.visible = this.seconds.value < this.last }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}
const p = new T.Vector3()
