import * as T from 'three'
import { coatTile } from './coat-tile'
import { Spring } from './hands-worker'
import { volumeSky } from './volume-atlas'

// One enormous soap bubble, large enough for a calf: thin as nothing, with colours that run
// down it, the sun in it twice, and a skin that wobbles when a jet pushes it.

export class Bubble {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  /** Metres from the middle to the skin. */
  readonly r = new Spring(0, 60, 7)
  readonly wobble = new Spring(0, 90, 2.2)
  size = 0
  private readonly u
  constructor() {
    const u = this.u = { ...volumeSky, clock: { value: 0 }, wob: { value: 0 }, coatTile: { value: coatTile.map } }
    const material = new T.ShaderMaterial({ name: 'Soap bubble', uniforms: u, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
      vertexShader: /* glsl */`
        uniform float clock, wob;
        varying vec3 out3, at3, own;
        vec3 skin(vec3 d) { return d*(1. + (.012 + wob*.09)*sin(d.y*3.2 + clock*5.1) + (.010 + wob*.06)*sin(d.x*4.1 - clock*6.3 + d.z*2.) + (.006 + wob*.04)*sin(d.z*6.7 + clock*8.)); }
        void main() {
          vec3 d = normalize(position), s = normalize(cross(d,abs(d.y) < .9 ? vec3(0.,1.,0.) : vec3(1.,0.,0.))), t = cross(d,s), p = skin(d);
          vec3 n = normalize(cross(skin(normalize(d + s*.04)) - p,skin(normalize(d + t*.04)) - p));
          if (dot(n,d) < 0.) n = -n;
          own = d; out3 = normalize(mat3(modelMatrix)*n);
          vec4 w = modelMatrix*vec4(p,1.);
          at3 = w.xyz;
          gl_Position = projectionMatrix*viewMatrix*w;
        }`,
      fragmentShader: /* glsl */`
        uniform float clock, wob;
        uniform sampler2D coatTile;
        uniform vec3 volumeSun, volumeKey, volumeDome, volumeGround;
        varying vec3 out3, at3, own;
        void main() {
          vec3 n = normalize(out3), v = normalize(cameraPosition - at3);
          bool inner = dot(n,v) < 0.;
          if (inner) n = -n;
          float c = clamp(dot(n,v),0.,1.), rim = pow(1. - c,3.);
          // The film: thin at the top and thick below, stirred by the air.
          vec2 q = vec2(atan(own.z,own.x)*.32,own.y*.45);
          float stir = texture2D(coatTile,q*.8 + vec2(clock*.021,clock*.035)).r + .5*texture2D(coatTile,q*2.1 - vec2(clock*.03,clock*.02)).r;
          float film = .55 - .42*own.y + .62*(stir - .75) + .10*wob*sin(clock*9.);
          float path = film*2.5*sqrt(1. - (1. - c*c)*.57);
          vec3 hue = .5 + .5*cos(6.2831853*(path*vec3(1.,1.21,1.42) + .5));
          hue *= mix(1.,.55,smoothstep(2.4,4.,path));
          vec3 r = reflect(-v,n), sky = mix(volumeGround,volumeDome*1.5,smoothstep(-.15,.45,r.y));
          float sun = max(0.,dot(r,volumeSun));
          vec3 light = sky*(.35 + 1.9*hue) + volumeKey*(9.*pow(sun,900.) + .9*pow(sun,60.)*hue + .35*hue*rim);
          float cover = clamp(.075 + .62*rim + .10*dot(hue,vec3(.33)) + .85*pow(sun,700.),0.,.92)*(inner ? .55 : 1.);
          gl_FragColor = linearToOutputTexel(vec4(max(light,0.),1.)); gl_FragColor = vec4(gl_FragColor.rgb*cover,cover);
        }` })
    this.mesh = new T.Mesh(new T.SphereGeometry(1, 72, 48), material)
    this.mesh.name = 'Soap bubble'
    this.mesh.renderOrder = 4
    this.mesh.visible = false
  }
  update(dt: number) {
    this.u.clock.value += dt
    this.u.wob.value = Math.max(-1, Math.min(1, this.wobble.to(0, dt)))
    const r = this.r.to(this.size, dt)
    this.mesh.visible = r > .03
    this.mesh.scale.setScalar(Math.max(.001, r))
  }
  /** It is gone at once. */
  burst() { this.size = this.r.x = this.r.v = 0; this.mesh.visible = false }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent() }
}
