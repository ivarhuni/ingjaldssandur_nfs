import * as T from 'three'
import { coatTile } from '../../coat-tile'
import { activeGraphics } from '../../graphics'
import { volumeSky } from '../../volume-atlas'
import { doorway, hatch, lamps, lump, room, skylight, window_ } from './layout'

// The light of the sheep house. Outdoors the valley lights everything as always; past the
// threshold its sky only comes in through the door, the hatch, one window and the pane in the roof,
// and two warm lamps hang from the ridge. Balls stand in for people and machines and throw
// soft shadows. Whatever is seen inside wears this over its own finish.

const most = 24
export interface Ball { x: number, y: number, z: number, r: number }
const v3 = (...n: readonly number[]) => 'vec3(' + n.map(v => v.toFixed(4)).join() + ')'
const head = (high: boolean) => /* glsl */`
  uniform mat4 roomFrom;
  uniform vec4 roomLamps[2], roomBalls[${most}];
  uniform vec3 roomSky, roomWarm;
  uniform float roomOpen, roomOn, roomDim, roomPool;
  uniform int roomCount;
  // What a bright opening sends to a place: its middle, the way it looks, its square metres.
  float roomPane(vec3 p, vec3 n, vec3 c, vec3 f, float size, out vec3 l, out float far) {
    vec3 d = c - p; far = length(d); l = d/far;
    return size*max(dot(n,l)*.82 + .18,0.)*max(-dot(f,l),0.)/(3.1416*(far*far + size*.36));
  }
  float roomShade(vec3 p, vec3 l, float far) {
    ${high ? `float s = 1.;
    for (int i = 0; i < roomCount; i++) {
      vec4 b = roomBalls[i];
      vec3 d = b.xyz - p;
      float t = dot(d,l), r2 = dot(d,d);
      if (t <= 0. || t > far || r2 < b.w*b.w*1.5) continue;
      s *= .12 + .88*smoothstep(b.w*(.72 - .25*min(t,1.6)),b.w*(1.08 + .55*t),sqrt(max(r2 - t*t,0.)));
    }
    return s;` : 'return 1.;'}
  }
  float roomNear(vec3 p, vec3 n) {
    float s = 1.;
    for (int i = 0; i < roomCount; i++) {
      vec4 b = roomBalls[i];
      vec3 d = b.xyz - p;
      float r2 = max(dot(d,d),b.w*b.w*.9);
      s *= 1. - .62*min(1.,b.w*b.w/r2)*max(0.,dot(n,d)/sqrt(r2));
    }
    return s;
  }
`
/** wet: how much of the shine a place has, for water that does not lie everywhere. */
const body = (wet: string, more: string) => /* glsl */`
  {
    vec3 roomP = (roomFrom*vec4(cameraPosition + (vec4(-vViewPosition,0.)*viewMatrix).xyz,1.)).xyz;
    float roomIn = roomOn*(1. - smoothstep(12.02,12.34,roomP.z))*step(2.9,roomP.z)*step(-4.95,roomP.x)*step(roomP.x,1.75)*step(roomP.y,3.7);
    if (roomIn > 0.) {
      vec3 n = normalize(mat3(roomFrom)*inverseTransformDirection(normal,viewMatrix)), l, light;
      float far, near = roomNear(roomP,n), e;
      // From everywhere a little: more off the boards and the white wall than off the roof.
      light = (roomSky*(.34 + .08*n.y - .03*n.x) + vec3(.36,.295,.225)*(1. - .26*n.y))*near;
      e = roomPane(roomP,n,${v3(0, 1.05, doorway.z)},vec3(0.,0.,-1.),${(4 * doorway.half * doorway.high * .5).toFixed(2)},l,far);
      light += roomSky*3.3*roomOpen*e*roomShade(roomP,l,far);
      e = roomPane(roomP,n,${v3(hatch.x, (hatch.sill + hatch.top) / 2, hatch.z)},vec3(0.,0.,-1.),${(hatch.wide * (hatch.top - hatch.sill)).toFixed(2)},l,far);
      light += roomSky*3.0*e*roomShade(roomP,l,far);
      e = roomPane(roomP,n,${v3(skylight.x, 2.95, skylight.z)},vec3(0.,-1.,0.),${(skylight.wide * skylight.long).toFixed(2)},l,far);
      light += roomSky*4.6*e*roomShade(roomP,l,far)*near;
      e = roomPane(roomP,n,${v3(-4.69, window_.sill + window_.high / 2, window_.z)},vec3(1.,0.,0.),${(window_.wide * window_.high).toFixed(2)},l,far);
      light += roomSky*3.2*e*roomShade(roomP,l,far);
      vec3 lampTo = vec3(0.,1.,0.);
      for (int k = 0; k < 2; k++) {
        vec3 d = roomLamps[k].xyz - roomP; far = length(d); l = d/far;
        if (k == 0) lampTo = l;
        // The enamel shade keeps the roof dark.
        light += roomWarm*roomLamps[k].w*max(dot(n,l)*.80 + .20,0.)/(far*far + .30)*mix(.14,1.,smoothstep(-.10,.42,l.y))*roomShade(roomP,l,far);
      }
      light += roomWarm*.050*near;
      light *= roomDim;
      // While the last lump is alone in the world the pane in the roof throws all it has on that one corner.
      if (roomPool > 0.) {
        const vec3 mid = ${v3(lump.x, .8, lump.z)}; vec3 axis = normalize(${v3(skylight.x, 2.95, skylight.z)} - mid), d = roomP - mid;
        light += vec3(.93,.96,1.)*roomPool*max(dot(n,axis)*.80 + .20,0.)*(1. - smoothstep(.55,1.45,length(d - axis*dot(d,axis))))*near;
      }
      // Where walls, roof and floor meet it is darker.
      float corner = min(min(roomP.x + 4.69,1.5 - roomP.x) + abs(n.x)*3.,min(roomP.z - ${room.back.toFixed(2)},3.) + abs(n.z)*3.);
      light *= .66 + .34*smoothstep(-.02,.75,corner);
      vec3 wet = vec3(0.);
      #ifdef STANDARD
        // Wet boards and wet muck carry the door and the pane in the roof.
        vec3 v = normalize((roomFrom*vec4(cameraPosition,1.)).xyz - roomP), r = reflect(-v,n);
        // Dry muck is rougher than 1: the gleam of the lamp would then be the power of a negative number, a hard white spot.
        float dry = clamp(roughnessFactor,.04,1.), shine = (1. - dry)*(.04 + .96*pow(1. - clamp(dot(n,v),0.,1.),5.)), blur = .30 + dry*1.5;
        if (r.z > .02) { vec3 q = roomP + r*(12.25 - roomP.z)/r.z; wet += roomSky*2.6*roomOpen*smoothstep(-blur,blur,1.1 - abs(q.x))*smoothstep(-blur,blur,2. - q.y)*smoothstep(-blur,blur,q.y + .05); }
        { vec3 q = roomP + r*(12.12 - roomP.z)/max(r.z,.02); if (r.z > .02) wet += roomSky*1.5*smoothstep(-blur,blur,1.2 - abs(q.x + 2.55))*smoothstep(-blur,blur,${hatch.top.toFixed(2)} - q.y)*smoothstep(-blur,blur,q.y - ${hatch.sill.toFixed(2)}); }
        if (r.y > .02) { vec3 q = roomP + r*(3. - roomP.y)/r.y; wet += roomSky*3.*smoothstep(-blur,blur,.75 - abs(q.x + 1.51))*smoothstep(-blur,blur,.62 - abs(q.z - 8.575)); }
        float g = max(0.,dot(r,lampTo)); wet += roomWarm*roomLamps[0].w*pow(g,mix(260.,6.,dry))*.9;
        wet *= shine*near*(${wet});
        ${more}
      #endif
      outgoingLight = mix(outgoingLight,outgoingLight*.045 + diffuseColor.rgb*light + totalEmissiveRadiance + wet,roomIn);
    }
  }
`
export class Indoors {
  readonly balls = Array.from({ length: most }, () => new T.Vector4(0, -9, 0, .001))
  readonly from = new T.Matrix4()
  private readonly high = activeGraphics().shader === 'high'
  readonly u = {
    roomFrom: { value: this.from }, roomLamps: { value: lamps.map(l => new T.Vector4(l.x, l.y - .12, l.z, 1)) }, roomDim: { value: 1 }, roomPool: { value: 0 }, roomBalls: { value: this.balls }, roomSky: { value: volumeSky.volumeDome.value },
    roomWarm: { value: new T.Color(1.0, .66, .38).multiplyScalar(1.42) }, roomOpen: { value: 1 }, roomOn: { value: 1 }, roomCount: { value: 0 },
  }
  private readonly worn = new Set<T.Material>()
  /** Everything of a tree that belongs to this visit alone. */
  dress(root: T.Object3D) { root.traverse(o => { if (o instanceof T.Mesh || o instanceof T.InstancedMesh) for (const m of [o.material].flat() as T.Material[]) this.wear(m) }) }
  /** more: what else of the light in the room this one shows; it may add to wet, and knows light, n, v and roomP. */
  wear<M extends T.Material>(material: M, wet = '1.', more = ''): M {
    if (this.worn.has(material) || !(material instanceof T.MeshStandardMaterial || material instanceof T.MeshLambertMaterial)) return material
    this.worn.add(material)
    const before = material.onBeforeCompile, own = Object.hasOwn(material, 'customProgramCacheKey'), was = material.customProgramCacheKey, key = own ? () => was.call(material) : () => before.toString()
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer)
      Object.assign(shader.uniforms, this.u)
      shader.fragmentShader = head(this.high) + shader.fragmentShader.replace('#include <opaque_fragment>', body(wet, more) + '#include <opaque_fragment>')
    }
    material.customProgramCacheKey = () => key() + '+indoors' + +this.high + wet + more
    material.needsUpdate = true
    return material
  }
  /** The next shadow balls: begin with n = 0 and give back what comes out. */
  ball(n: number, x: number, y: number, z: number, r: number) { if (n < most) this.balls[n].set(x, y, z, r); return n + 1 }
  count(n: number) { this.u.roomCount.value = Math.min(most, n) }
}

const linear = (hex: number) => { const c = new T.Color(hex); return v3(c.r, c.g, c.b) }
const raised = /* glsl */`
  vec3 raisedBy(vec3 p, vec3 n, float h) { vec3 x = dFdx(p), y = dFdy(p), a = cross(y,n), b = cross(n,x); float det = dot(x,a); return normalize(abs(det)*n - sign(det)*(dFdx(h)*a + dFdy(h)*b)); }
`
interface Paint { key: string, attribute: string, colour: string, rough?: string, lift?: string, more?: T.MeshStandardMaterialParameters }
function paint({ key, attribute, colour, rough = '', lift, more }: Paint) {
  const m = new T.MeshStandardMaterial({ roughness: .8, metalness: 0, ...more })
  m.name = 'Moka · ' + key
  m.onBeforeCompile = shader => {
    shader.uniforms.mokaTile = { value: coatTile.map }
    shader.vertexShader = (attribute === 'position' ? '' : 'attribute vec3 ' + attribute + ';\n') + 'varying vec3 vLie, vFace;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLie = ' + attribute + '; vFace = normal;')
    shader.fragmentShader = 'uniform sampler2D mokaTile;\nvarying vec3 vLie, vFace;\n' + raised + 'vec4 tile(vec2 q) { return texture2D(mokaTile,q); }\n' + shader.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat high = 0., dull = roughness;\n' + colour)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = dull;' + rough)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (lift ?? 'normal = raisedBy(-vViewPosition,normal,high);'))
  }
  m.customProgramCacheKey = () => 'moka-' + key
  return m
}
/** A winter of it: chocolate mousse with hay in it (direction.md, part M). On top it is trodden and glossy; where it was cut one sees its layers, like a cake. grain.y is the height over the boards. */
export const muckPaint = () => paint({ key: 'muck3', attribute: 'grain', colour: /* glsl */`
  vec2 q = vLie.xz + vLie.y*vec2(.7,-.6);
  vec4 a = tile(q*.42), b = tile(q*1.9 + .3), c = tile(q*6.1);
  vec3 dark = ${linear(0x5b4124)}, body = ${linear(0x8f683a)}, lit = ${linear(0xbd8f4e)}, straw = ${linear(0xf0d88c)};
  float cut = 1. - smoothstep(.34,.70,abs(vFace.y));
  vec3 c0 = mix(dark,body,clamp(a.r*.7 + b.g*.7 - .10,0.,1.));
  c0 = mix(c0,lit,smoothstep(.55,.95,a.g*.6 + b.b*.5)*.55);
  // Stalks lie in every direction.
  float s1 = tile(vec2(q.x*7.7 + q.y*2.1,q.y*.55 - q.x*.1)).b, s2 = tile(vec2(q.y*6.9 - q.x*3.1,q.x*.5 + q.y*.2) + .4).b, s3 = tile(vec2((q.x + q.y)*5.3,(q.x - q.y)*.42) + .7).b;
  float stalk = max(smoothstep(.77,.90,s1),max(smoothstep(.79,.92,s2),smoothstep(.80,.93,s3)))*smoothstep(.24,.56,a.g*.6 + c.a*.5);
  c0 = mix(c0,straw,stalk*.80)*(.82 + .36*c.a);
  // The cut: a dark base, thin mats of straw, soft brown between them.
  float y = vLie.y + .012*(b.r - .5) + .010*sin(vLie.x*9. + vLie.z*7.);
  float mat = max(1. - smoothstep(.004,.013,abs(y - .085)),max(1. - smoothstep(.003,.010,abs(y - .150)),1. - smoothstep(.003,.010,abs(y - .215))));
  vec3 cake = mix(mix(dark,body,smoothstep(.03,.10,y)),mix(body,lit,.55),smoothstep(.10,.24,y));
  cake = mix(cake,${linear(0xa9823e)},mat*(.55 + .45*c.g))*(.86 + .28*b.g);
  c0 = mix(c0,cake,cut);
  diffuseColor.rgb = c0;
  dull = mix(mix(.62 + .18*b.g,.90,stalk),.86,cut);
  float finer = clamp(1. - fwidth(q.x)*90.,0.,1.);
  high = (.009*b.g + .0028*c.g*finer + .0018*stalk*finer + .014*a.g)*(1. - .6*cut) + .004*mat*cut;
  // Far away it is finer than a point of the picture and would only glitter.
  high *= 1. - smoothstep(.003,.016,max(fwidth(vLie.x),fwidth(vLie.z)));` })
/** Slats of pale spruce, side by side along z, with dark gaps between them. */
export const boardPaint = () => paint({ key: 'boards2', attribute: 'position', colour: /* glsl */`
  float slat = vLie.x/.118, id = floor(slat), f = fract(slat), lot = fract(sin(id*12.9898)*43758.5453);
  float end = fract(vLie.z/2.4 + lot*3.7), across = min(f,1. - f)*.118, wide = fwidth(vLie.x) + .0012;
  float gap = 1. - smoothstep(.0065 - wide,.0065 + wide,across), butt = 1. - smoothstep(.0014,.0014 + fwidth(vLie.z),min(end,1. - end)*2.4);
  vec4 g = tile(vec2(vLie.x*3.1 + lot*5.,vLie.z*.21 + lot)), h = tile(vec2(vLie.x*9.7,vLie.z*.60 + lot*3.)), k = tile(vLie.xz*.9);
  vec3 wood = mix(${linear(0xeed9a8)},${linear(0xcfb078)},clamp(g.b*.85 + .22*(lot - .5),0.,1.));
  wood = mix(wood,${linear(0x9c7a49)},smoothstep(.72,.96,h.b)*.55);
  // Here and there a knot.
  vec2 kn = vec2((f - .5)*.118,(fract(vLie.z*.83 + lot*7.) - .5)/.83); float knot = 1. - smoothstep(.006,.014,length(kn*vec2(1.,.62)) - .004*lot);
  wood = mix(wood,${linear(0x7a5429)},knot*step(.45,lot)*.8);
  diffuseColor.rgb = mix(wood*(.90 + .16*k.r),${linear(0x1b130b)},max(gap,butt*.8));
  dull = mix(.62,.95,gap);
  high = -.0052*gap - .0012*butt + .0007*h.b;` })
/** Lime on old walls, planks, posts: the colour is the point's own, the years are drawn here. */
export const wallPaint = () => paint({ key: 'walls', attribute: 'position', more: { vertexColors: true, roughness: .92 }, colour: /* glsl */`
  vec3 face = abs(vFace);
  vec2 q = face.x > .6 ? vLie.zy : face.z > .6 ? vLie.xy : vLie.zx;
  vec4 a = tile(q*.27), b = tile(q*1.1 + .2), run = tile(vec2(q.x*.8,q.y*.16));
  diffuseColor.rgb *= .80 + .26*a.r + .10*b.a;
  // What a winter splashed on it: thick at the floor, gone at the height of a sheep's back.
  float splash = face.y > .7 ? 0. : smoothstep(.95,.02,vLie.y - .10 + .45*(run.b - .5) + .20*(a.g - .5));
  diffuseColor.rgb = mix(diffuseColor.rgb,${linear(0x57452c)}*(.7 + .5*b.g),splash*.62);
  high = .0025*b.g + .0015*b.a;` })
/** What is carried and thrown: its top catches the light, and against the hatch it has a cream-coloured rim, so that it is never brown on brown. */
export const carried = `light *= 1. + .55*max(0.,n.y);
        { vec3 q = ${v3(hatch.x, 1.45, hatch.z)} - roomP; float against = smoothstep(.15,.85,dot(normalize(q),-v)), edge = pow(1. - clamp(dot(n,v),0.,1.),4.); wet += vec3(1.,.86,.62)*edge*against*.17*roomDim; }`
/** Tools, barrows, tubs. */
export const gearPaint = () => { const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .08, side: T.DoubleSide }); m.name = 'Moka · gear'; m.customProgramCacheKey = () => 'moka-gear'; return m }
