import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fastNormals } from './fast-normals'
import { cowling, fuselage, Loft, shell, sheet, sponson, type Region } from './rescue-hull'
import { doorway, ink, paintLivery, regions, swatch, type Ink, type Livery } from './rescue-livery'
import { Parts, pivot, tau, type Point } from './story-machinery-parts'

// TF-LÓA, the coast guard's big twin-engine rescue helicopter, called Lóan
// after the bird that brings the spring. Metres; the wheels stand on y 0 when
// they are down, forward is -Z, right is +X with the open door and the winch,
// the mast is at z 0. 15.5 m long, five blades across 15.4 m. An original
// machine: no maker's shape, an invented call sign.

const smooth=T.MathUtils.smoothstep, clamp=T.MathUtils.clamp
export const bladeReach=7.7
const mast:Point=[0,4.72,0]
/** Where the winch's cable leaves its arm, and the big hook under the belly. */
export const winchAt:Point=[2.02,3.16,-1.18], hookAt:Point=[0,.60,.1]
const tailHub:Point=[.44,4.86,9.02], tailReach=1.52
const floor=1.03
/** Where people sit and stand in the cabin; y is the floor under them. */
export const places={captain:[.52,floor+.02,-3.72],mate:[-.52,floor+.02,-3.72],sill:[1.02,floor-.02,-.62],standing:[.62,floor,-1.55]} as const satisfies Record<string,Point>

const lofts={fuselage:new Loft(fuselage),cowling:new Loft(cowling),sponson:new Loft(sponson)}
let livery:Livery|undefined
const paint=()=>livery??=paintLivery(lofts)

function plain(g:T.BufferGeometry,name:Ink) {
  const n=g.getAttribute('position').count, uv=new Float32Array(2*n), [u,v]=swatch(name)
  for(let i=0;i<n;i++) {uv[2*i]=u;uv[2*i+1]=v}
  g.setAttribute('uv',new T.BufferAttribute(uv,2))
  if(!g.index)g.setIndex(Array.from({length:n},(_,i)=>i))
  for(const key of Object.keys(g.attributes))if(!['position','normal','uv'].includes(key))g.deleteAttribute(key)
  return g
}

/** The swept fin: a true wing standing up, the flag over both faces. */
function fin() {
  const R=22,C=26, out:T.BufferGeometry[]=[]
  for(const side of [1,-1]) {
    const region:Region=regions.fin[side>0?0:1], P:number[]=[],U:number[]=[],I:number[]=[]
    for(let i=0;i<=R;i++) {
      const s=i/R, y=2.62+2.72*s, z0=7.55+1.72*s+.10*Math.sin(Math.PI*s), chord=1.86-.74*s, thick=.165-.07*s
      for(let j=0;j<=C;j++) {
        const u=(j/C)**1.35, t=thick*(2.9*Math.sqrt(u)*(1-u)**.82*(1-.35*u))
        // Rounded off at the top.
        const cap=Math.sqrt(Math.max(0,1-Math.max(0,(s-.93)/.07)**2))
        P.push(side*t*cap,y,z0+chord*u)
        U.push((region.x+u*region.w)/sheet.w,1-(region.y+(1-s)*region.h)/sheet.h)
      }
    }
    for(let i=0;i<R;i++)for(let j=0;j<C;j++) {
      const a=i*(C+1)+j,b=a+C+1
      if(side>0)I.push(a,b,a+1,a+1,b,b+1)
      else I.push(a,a+1,b,a+1,b+1,b)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(P,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(U,2))
    g.setIndex(I)
    fastNormals(g)
    out.push(g)
  }
  return out
}

function skinGeometry() {
  const list=[shell(lofts.fuselage,regions.fuselage),shell(lofts.cowling,regions.cowling,{columns:26}),...fin()]
  for(const side of [1,-1])for(const inner of [1,-1]) {
    // Each sponson is a whole body: the loft of one side, once outwards and once turned back in.
    const g=shell(lofts.sponson,regions.sponson,{sides:[side*inner],columns:18,rows:26,borrow:inner<0})
    const p=g.getAttribute('position') as T.BufferAttribute
    for(let i=0;i<p.count;i++)p.setX(i,p.getX(i)+side*1.34)
    list.push(g)
  }
  // The gearbox of the tail rotor, the mast's collar, the wing on the other side of the fin.
  list.push(plain(new T.SphereGeometry(1,20,12).scale(.24,.27,.46).translate(.10,4.86,9.02),'red'))
  list.push(plain(new T.CylinderGeometry(.30,.52,.42,24).translate(0,4.16,0),'white'))
  const wing=(from:number,to:number,name:Ink)=>{
    const g=new T.BoxGeometry(to-from,.10,1,4,2,10), p=g.getAttribute('position') as T.BufferAttribute
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i)+(from+to)/2, u=p.getZ(i)+.5, k=x/2.45, chord=.92-.28*k
      p.setXYZ(i,-x,4.74+.10*k+Math.sign(p.getY(i))*.075*(1-.3*k)*(2.6*Math.sqrt(Math.max(.0004,u))*(1-u)**.8),8.52+.24*k+chord*u)
    }
    // Mirrored in x, so the triangles are turned round again.
    const index=g.index!
    for(let i=0;i<index.count;i+=3) {const a=index.getX(i);index.setX(i,index.getX(i+1));index.setX(i+1,a)}
    fastNormals(g)
    list.push(plain(g,name))
  }
  wing(.02,1.9,'red');wing(1.9,2.12,'white');wing(2.12,2.45,'red')
  const merged=mergeGeometries(list)
  merged.name='TF-LÓA · skin'
  return merged
}

/** Everything of rubber, black plastic, cloth and grey metal that does not move. */
function trimGeometry(p:Parts,metal:Parts,lights:Parts) {
  const dark=0x1a1f27, hull=lofts.fuselage
  // Intakes: two round mouths with bright lips before the gearbox.
  for(const s of [-1,1]) {
    metal.add(0xd8dee2,new T.TorusGeometry(.265,.035,10,28).translate(s*.43,3.48,-2.42))
    p.add(0x07090c,new T.CircleGeometry(.262,28).rotateY(Math.PI).translate(s*.43,3.48,-2.40))
    for(let i=0;i<7;i++)p.bar(0x2c333c,.013,[s*.43,3.48,-2.405],[s*.43+.25*Math.cos(i*tau/7),3.48+.25*Math.sin(i*tau/7),-2.405],5)
    p.oval(0x39424c,[.075,.075,.16],[s*.43,3.48,-2.44])
    p.add(0xf3f4f1,new T.CylinderGeometry(.30,.33,.62,28,1,true).rotateX(Math.PI/2).translate(s*.43,3.48,-2.12))
    // Exhausts, burnt blue and brown, black inside.
    metal.bar(0x8d7a68,.225,[s*.62,3.52,2.30],[s*1.02,3.58,2.86],22,.25)
    metal.bar(0x5f6a86,.252,[s*1.0,3.577,2.832],[s*1.045,3.584,2.895],22,.256)
    p.bar(0x050506,.215,[s*1.03,3.582,2.874],[s*1.0475,3.5845,2.8985],22)
    // Drip rails, grab rails, steps, wipers.
    p.pipe(dark,.018,Array.from({length:9},(_,i)=>hull.skin(-3.2+i*.7,2.93,s,.018)),22)
    metal.pipe(0xc9d0d5,.017,[hull.skin(-3.22,1.35,s,0),hull.skin(-3.22,1.40,s,.075),hull.skin(-3.22,2.05,s,.075),hull.skin(-3.22,2.10,s,0)],10)
    p.box(dark,[.34,.05,.24],[s*1.34,.82,-3.78],.02)
    p.pipe(dark,.014,[[s*.10,1.86,-5.58],[s*.34,2.10,-5.36],[s*.62,2.34,-4.98]],8)
    // Air data, aerials, static wicks.
    metal.pipe(0xb9c2c9,.013,[[s*.50,1.66,-5.72],[s*.56,1.66,-5.86],[s*.56,1.66,-6.12]],6)
    for(let i=0;i<4;i++)p.bar(0x20262e,.006,[-(1.2+.36*i),4.79+.015*i,9.32+.03*i],[-(1.2+.36*i),4.79+.015*i,9.56+.03*i],4,.003)
  }
  p.profile(0xf3f4f1,.035,0,[[3.1,.86],[3.5,.42],[3.85,.42],[3.9,1.30]],.008)
  p.profile(dark,.03,0,[[5.6,3.0],[5.8,3.34],[6.02,3.34],[6.3,2.99]],.006)
  p.bar(dark,.012,[.0,3.02,5.0],[.0,3.86,5.12],6,.004)
  metal.pipe(0xc9d0d5,.012,[[.32,3.02,4.6],[.42,3.32,4.75],[.42,3.35,6.2],[.30,2.98,6.5]],12)
  // Tail bumper, tow eye.
  metal.pipe(0xaeb8bf,.034,[[0,2.56,8.4],[0,2.12,8.9],[0,2.10,9.3]],8)
  // The post between the screens and the frames round them.
  p.pipe(0x14171c,.045,[[0,1.92,-5.62],[0,2.16,-5.46],[0,2.56,-5.05],[0,2.90,-4.44]],14)
  // Winch: an arm over the door, a yellow drum, a sheave.
  metal.bar(0x8b959d,.075,[.98,3.14,-1.18],[1.52,3.42,-1.18],12)
  metal.bar(0x8b959d,.060,[1.46,3.42,-1.18],[2.02,3.42,-1.18],12)
  p.add(0xffb51c,new T.CylinderGeometry(.215,.215,.50,24).rotateX(Math.PI/2).translate(1.60,3.50,-1.18))
  for(const s of [-1,1])p.add(0x20262e,new T.CylinderGeometry(.235,.235,.05,24).rotateX(Math.PI/2).translate(1.60,3.50,-1.18+s*.26))
  metal.add(0xc9d0d5,new T.TorusGeometry(.10,.034,8,20).translate(2.02,3.32,-1.18))
  p.bar(dark,.035,[2.02,3.42,-1.30],[2.02,3.22,-1.30],8);p.bar(dark,.035,[2.02,3.42,-1.06],[2.02,3.22,-1.06],8)
  // Rail that the door runs on, sill plate.
  metal.bar(0x7b858d,.030,hull.skin(doorway.z0-.05,2.90,1,.035),hull.skin(2.25,2.90,1,.035),8)
  metal.bar(0x7b858d,.030,hull.skin(doorway.z0-.05,.985,1,.03),hull.skin(2.25,.985,1,.03),8)
  p.box(0x2b3138,[.20,.035,2.1],[1.22,1.02,-1.18],.01)
  // Big hook in its cradle under the belly.
  metal.bar(0x8b959d,.05,[-.42,.80,.1],[0,.66,.1],8);metal.bar(0x8b959d,.05,[.42,.80,.1],[0,.66,.1],8)
  // Lamps: they are asked how bright they are by the picture itself.
  lights.oval(0xff2a1a,[.05,.06,.10],[-1.86,1.16,1.0]);lights.oval(0x3cff7a,[.05,.06,.10],[1.86,1.16,1.0])
  lights.oval(0xffffff,[.05,.05,.06],[0,5.36,10.36])
  for(const s of [-1,1])lights.add(0xfff3d8,new T.CircleGeometry(.115,20).rotateY(Math.PI).translate(s*1.52,1.02,-.33))
  for(const s of [-1,1])p.add(dark,new T.TorusGeometry(.13,.028,8,20).translate(s*1.52,1.02,-.32))
}

/** Cockpit and cabin: warm, crammed, lived in. The coffee machine is the best kept thing on board. */
function insideGeometry(p:Parts) {
  const grey=0x39424c, quilt=0xb9a582, red=0xc8352b
  p.box(0x2b2f35,[2.36,.06,6.4],[0,floor-.03,-1.6])
  for(let i=0;i<16;i++)p.box(0x3b4149,[2.2,.012,.03],[0,floor+.004,-3.0+i*.27])
  p.box(quilt,[2.34,1.98,.08],[0,2.0,1.62]);p.box(0x8d7c60,[1.9,.06,.10],[0,2.05,1.58])
  for(let i=-2;i<=2;i++)p.box(0x9d8b6a,[.03,1.9,.10],[i*.45,2.0,1.585])
  p.box(quilt,[1.9,.05,4.6],[0,3.04,-.7])
  p.box(0xfff2cf,[.16,.03,.9],[-.35,3.0,-1.1]);p.box(0xfff2cf,[.16,.03,.9],[.35,3.0,-1.1])
  // Bench along the far side with red webbing.
  p.box(red,[.46,.10,2.7],[-.98,1.50,.05],.03);p.box(red,[.09,.66,2.7],[-1.19,1.95,.05],.03)
  for(let i=0;i<4;i++) {p.box(0x1b2027,[.10,.70,.05],[-1.13,1.95,-1.0+i*.68]);p.bar(0x8b959d,.02,[-.80,1.46,-1.0+i*.68],[-.80,floor,-1.0+i*.68],6)}
  // Stretcher, life rings, coils of rope, a chest of tools, a fire bottle.
  p.box(0xff7a1f,[.5,.09,1.7],[.25,1.32,.72],.04);p.bar(0x8b959d,.02,[0,1.30,-.12],[0,1.30,1.55],6);p.bar(0x8b959d,.02,[.5,1.30,-.12],[.5,1.30,1.55],6)
  p.add(0xff5a1a,new T.TorusGeometry(.26,.075,10,24).translate(.62,2.28,1.52));p.add(0xffffff,new T.TorusGeometry(.262,.076,10,8,.5).translate(.62,2.28,1.52))
  p.add(0x3f86c9,new T.TorusGeometry(.17,.05,8,20).translate(-.62,2.35,1.50));p.add(0x3f86c9,new T.TorusGeometry(.17,.045,8,20).translate(-.60,2.33,1.44))
  p.box(0xffb51c,[.56,.34,.40],[-.2,1.22,1.32],.03);p.bar(0xd3182b,.075,[1.02,1.25,1.42],[1.02,1.75,1.42],12)
  // The coffee machine with its red light, and four mugs on hooks.
  p.box(0xc9cfd4,[.34,.42,.28],[.04,2.18,1.44],.03);p.box(0x15181d,[.22,.18,.05],[.04,2.12,1.29]);p.oval(0x5a2f16,[.075,.085,.075],[.04,2.09,1.28])
  p.oval(0xff3a22,[.018,.018,.018],[.14,2.32,1.29])
  for(let i=0;i<4;i++)p.bar([0xffffff,0x0b3f8f,0xd3182b,0xffc21a][i],.042,[-.20+i*.13,2.48,1.46],[-.20+i*.13,2.57,1.46],12)
  // Bulkhead behind the pilots, their seats, the panel with its screens, sticks.
  for(const s of [-1,1]) {
    p.box(grey,[.42,1.9,.05],[s*.98,2.05,-3.02])
    p.box(0x23282f,[.50,.14,.52],[s*.52,1.48,-3.72],.05);p.box(0x23282f,[.50,.80,.13],[s*.52,1.93,-3.42],.05,-.12);p.box(0x23282f,[.26,.22,.11],[s*.52,2.42,-3.35],.04,-.12)
    p.box(grey,[.40,.42,.44],[s*.52,1.22,-3.70])
    p.bar(0x15181d,.018,[s*.52,1.05,-4.20],[s*.52,1.62,-4.14],8);p.bar(0x15181d,.028,[s*.52,1.60,-4.14],[s*.52,1.72,-4.13],8)
  }
  p.box(0x15181d,[1.72,.46,.30],[0,1.72,-4.82],.05,-.35);p.box(0x15181d,[.36,.50,.90],[0,1.38,-4.30],.04)
  p.box(0x15181d,[1.0,.22,.7],[0,2.86,-3.85],.04)
  for(let i=0;i<24;i++)p.box([0xffc65a,0x7dffb0,0xff5a4a][i%3],[.022,.012,.022],[-.42+(i%8)*.12,2.745,-4.05+Math.floor(i/8)*.18])
  for(const [i,x] of [-.62,-.28,.28,.62].entries()) {
    p.box(0x0a2c3a,[.29,.23,.02],[x,1.80,-4.655],0,-.35)
    p.box(i%2?0x64ffc8:0x5fd2ff,[.22,.02,.024],[x,1.78+.03*(i%3),-4.65],0,-.35)
    p.box(i%2?0xffc65a:0x9fe8ff,[.05,.13,.024],[x+.08,1.80,-4.65],0,-.35)
  }
}

const bladeShape=/* glsl */`
  uniform vec4 flex; // how far the tips hang, how far they are lifted, the clock, the tilt of the disc
  vec3 bent(vec3 p) {
    float r = length(p.xz)/${bladeReach.toFixed(2)}, a = atan(p.z,p.x);
    float own = floor(mod(a/6.2831853*5.+.5,5.));
    p.y += r*r*(flex.y - flex.x*(1. + .10*sin(own*2.4))) + r*r*r*.05*sin(flex.z*9.+own*1.7)*(.3+flex.y);
    return p;
  }
`
function blades() {
  const p=new Parts(), at=(x:number)=>x<1.0?.30:x<1.6?.30+(x-1.0)/.6*.24:.54
  for(let i=0;i<5;i++) {
    const angle=i*tau/5
    const piece=(from:number,to:number,hex:number,thin=1)=>{
      const g=new T.BoxGeometry(to-from,1,1,Math.max(1,Math.round((to-from)*2.4)),1,4), a=g.getAttribute('position') as T.BufferAttribute
      for(let k=0;k<a.count;k++) {
        const x=a.getX(k)+(from+to)/2, u=a.getZ(k)+.5, tip=smooth(x,7.1,bladeReach), chord=at(x)*(1-.42*tip)
        a.setXYZ(k,x,Math.sign(a.getY(k))*.038*thin*(1.2-u)+(.5-u)*.05,(u-.30)*chord+.34*tip*tip)
      }
      fastNormals(g)
      p.add(hex,g.rotateY(angle))
    }
    piece(.34,1.05,0x9aa5ad,1.8);piece(1.05,6.35,0x23282f);piece(6.35,6.75,0xf3f4f1);piece(6.75,7.15,0xd3182b);piece(7.15,bladeReach,0xffc21a)
    const c=Math.cos(angle), s=-Math.sin(angle)
    p.bar(0xaeb8bf,.026,[.30*c-.16*s,-.28,.30*s+.16*c],[.62*c-.16*s,.0,.62*s+.16*c],6)
    p.bar(0x7b858d,.085,[.24*c,0,.24*s],[.66*c,0,.66*s],10,.07)
    p.bar(0x20262e,.032,[.52*c,.02,.52*s],[.52*Math.cos(angle+tau/5),.02,-.52*Math.sin(angle+tau/5)],6)
  }
  p.add(0x9aa5ad,new T.CylinderGeometry(.30,.34,.20,24));p.add(0x7b858d,new T.CylinderGeometry(.13,.15,.80,16).translate(0,-.42,0))
  p.add(0xd3182b,new T.SphereGeometry(.21,18,9,0,tau,0,Math.PI/2).translate(0,.09,0))
  p.add(0x8b959d,new T.TorusGeometry(.30,.045,8,24).rotateX(Math.PI/2).translate(0,-.30,0))
  return p
}

const discVertex=/* glsl */`
  ${bladeShape}
  varying vec2 at; varying vec3 toLens; varying vec3 up;
  void main() {
    at = position.xz/${bladeReach.toFixed(2)};
    vec4 p = modelViewMatrix*vec4(bent(position),1.);
    toLens = -p.xyz; up = normalMatrix*vec3(0.,1.,0.);
    gl_Position = projectionMatrix*p;
  }`
const discFragment=/* glsl */`
  uniform float level, turn, five, sunny; uniform vec3 sun;
  varying vec2 at; varying vec3 toLens; varying vec3 up;
  void main() {
    float r = length(at), a = atan(at.y,at.x) + turn;
    if (r > 1. || r < .10) discard;
    // Each blade as the shutter sees it: a sharp front edge and a long soft tail.
    float k = fract(a/6.2831853*five), blade = pow(1.-k,2.6)*smoothstep(0.,.05,k) , thin = .075/max(.12,r);
    float mark = smoothstep(.925,.935,r), white = smoothstep(.82,.828,r)*(1.-smoothstep(.872,.88,r)), red = smoothstep(.872,.88,r)*(1.-mark);
    vec3 paint = mix(mix(mix(vec3(.018,.021,.026),vec3(.80),white),vec3(.55,.012,.03),red),vec3(1.,.42,.01),mark);
    float bands = white + red + mark;
    float a0 = (.10 + .55*blade + thin*.35)*(1. + .7*bands)*smoothstep(1.,.985,r)*smoothstep(.10,.16,r);
    // Seen edge-on there is more of it in the way.
    float edge = 1. - abs(dot(normalize(toLens),normalize(up)));
    a0 = clamp(a0*(.62 + .75*edge*edge*edge),0.,.85)*level;
    vec3 half_ = normalize(normalize(toLens)+sun);
    float glint = pow(max(0.,abs(dot(half_,normalize(up)))),60.)*sunny;
    gl_FragColor = vec4(paint*(.35+1.1*sunny*.6) + glint*vec3(1.,.93,.8)*(.4+.6*blade), a0 + glint*.25*level);
  }`

function skinMaterial() {
  const {map,matter}=paint()
  const m=new T.MeshPhysicalMaterial({name:'TF-LÓA paint',map,roughnessMap:matter,metalnessMap:matter,bumpMap:matter,bumpScale:2.2,
    roughness:1,metalness:1,clearcoat:.85,clearcoatRoughness:.09,alphaTest:map?.5:0})
  if(!map)Object.assign(m,{roughness:.3,metalness:0})
  return m
}
/** The far side of the skin, seen through doors and windows: lining, not paint. */
function liningMaterial(warm:{value:T.Color}) {
  const {map}=paint(), m=new T.MeshLambertMaterial({name:'TF-LÓA lining',color:0x8f8a7e,map,side:T.BackSide,alphaTest:map?.5:0})
  m.userData.castShadow=false
  m.onBeforeCompile=shader=>{
    shader.uniforms.cabinWarm=warm
    shader.fragmentShader='uniform vec3 cabinWarm;\n'+shader.fragmentShader
      .replace('#include <map_fragment>','#ifdef USE_MAP\n diffuseColor.a *= texture2D(map,vMapUv).a;\n#endif')
      .replace('#include <opaque_fragment>','outgoingLight += diffuseColor.rgb*cabinWarm*.55;\n#include <opaque_fragment>')
  }
  m.customProgramCacheKey=()=>'rescue-lining'
  return m
}
function warmMaterial(warm:{value:T.Color}) {
  const m=new T.MeshLambertMaterial({name:'TF-LÓA cabin',vertexColors:true})
  m.onBeforeCompile=shader=>{
    shader.uniforms.cabinWarm=warm
    shader.fragmentShader='uniform vec3 cabinWarm;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>','outgoingLight += diffuseColor.rgb*cabinWarm;\n#include <opaque_fragment>')
  }
  m.customProgramCacheKey=()=>'rescue-cabin'
  return m
}

export interface CraftState {
  /** 0 stands, 1 flies. */
  rotor:number
  /** 0 folded, 1 down. */
  gear:number
  /** 0 shut, 1 wide open. */
  door:number
  /** 0 to 1. */
  lamp:number
  /** How hard she pulls: lifts the blades. 1 hovers. */
  pull:number
  /** What the round eye under the nose looks at, and the lamp shines on (world). */
  eye?:T.Vector3
}

export class RescueCraft {
  readonly root=new T.Group()
  readonly cabin:T.Group
  readonly state:CraftState={rotor:1,gear:0,door:1,lamp:0,pull:1}
  readonly winch=new T.Vector3(...winchAt)
  readonly hook=new T.Vector3(...hookAt)
  readonly lampAt=new T.Object3D()
  private readonly flex={value:new T.Vector4(0,.4,0,0)}
  private readonly warm={value:new T.Color(.55,.40,.24)}
  private readonly main:T.Group
  private readonly tail:T.Group
  private readonly bladeMesh:T.Mesh
  private readonly tailMesh:T.Mesh
  private readonly discs:T.ShaderMaterial[]=[]
  private readonly door:T.Group
  private readonly eye:T.Group
  private readonly lamp:T.Group
  private readonly legs:{pivot:T.Group,fold:number,axis:'x'|'z'}[]=[]
  private readonly beacons:T.Group
  private readonly strobe:T.Group
  private readonly lens:T.MeshBasicMaterial
  private readonly aim=new T.Vector3()
  private readonly q=new T.Quaternion()
  private readonly m=new T.Matrix4()
  private clock=0
  private turn=0

  constructor({night=false,sun=new T.Vector3(.4,.7,-.5),sunny=1}:{night?:boolean,sun?:T.Vector3,sunny?:number}={}) {
    const {root}=this
    root.name='TF-LÓA'
    root.rotation.order='YXZ'
    this.cabin=pivot(root,'TF-LÓA · cabin')
    this.warm.value.setRGB(night?.95:.42,night?.68:.32,night?.38:.20)
    const skin=skinMaterial(), body=new T.Mesh(skinGeometry(),skin)
    body.name='TF-LÓA · skin'
    const lining=new T.Mesh(shell(lofts.fuselage,regions.fuselage,{zs:[-5.6,3.0],out:-.03,columns:28,rows:60}),liningMaterial(this.warm))
    lining.name='TF-LÓA · lining'
    const glass=new T.Mesh(mergeGeometries([shell(lofts.fuselage,regions.fuselage,{zs:[-5.62,-3.2],vs:[.02,.985],out:-.014,columns:30,rows:26}),
      shell(lofts.fuselage,regions.fuselage,{zs:[.3,2.45],vs:[.42,.80],out:-.014,columns:8,rows:10}),
      shell(lofts.fuselage,regions.fuselage,{zs:[-2.0,-.35],vs:[.38,.78],out:-.014,columns:8,rows:8,sides:[-1]})]),
      new T.MeshPhysicalMaterial({name:'TF-LÓA glass',color:0x16303a,roughness:.05,metalness:0,transparent:true,opacity:.34,depthWrite:false,clearcoat:1,clearcoatRoughness:.02}))
    glass.name='TF-LÓA · glass'
    glass.renderOrder=2
    root.add(body,lining,glass)

    const trim=new Parts(), metal=new Parts(), lights=new Parts(), inside=new Parts()
    trimGeometry(trim,metal,lights)
    insideGeometry(inside)
    const trimPaint=new T.MeshStandardMaterial({name:'TF-LÓA trim',vertexColors:true,roughness:.58,metalness:.1})
    const steel=new T.MeshStandardMaterial({name:'TF-LÓA steel',vertexColors:true,roughness:.30,metalness:.82})
    const lit=new T.MeshBasicMaterial({name:'TF-LÓA lamps',vertexColors:true,toneMapped:false,color:new T.Color(3,3,3)})
    trim.finish(root,'TF-LÓA · trim',trimPaint)
    metal.finish(root,'TF-LÓA · steel',steel)
    lights.finish(root,'TF-LÓA · lamps',lit)
    inside.finish(this.cabin,'TF-LÓA · inside',warmMaterial(this.warm))
    this.beacons=pivot(root,'TF-LÓA · beacons')
    const red=new Parts()
    red.oval(0xff2414,[.09,.11,.09],[0,3.22,4.35]);red.oval(0xff2414,[.09,.09,.09],[0,.72,-1.6])
    red.finish(this.beacons,'Red beacons',lit)
    this.strobe=pivot(root,'TF-LÓA · strobe')
    const white=new Parts()
    white.oval(0xf4fbff,[.07,.07,.07],[-1.88,1.16,1.22]);white.oval(0xf4fbff,[.07,.07,.07],[1.88,1.16,1.22])
    white.finish(this.strobe,'White flash',lit)

    // The sliding door: the skin of the other side's door, on the rail.
    this.door=pivot(root,'TF-LÓA · door')
    const {z0,z1,y0,y1}=doorway, v0=lofts.fuselage.v(-1.2,y0), v1=lofts.fuselage.v(-1.2,y1)
    const panel=new T.Mesh(shell(lofts.fuselage,regions.fuselage,{zs:[z0,z1],vs:[v0,v1],sides:[1],out:.055,borrow:true,columns:16,rows:10}),skin)
    panel.name='TF-LÓA · door skin'
    const back=new Parts()
    for(const y of [y0+.02,y1-.02])back.bar(0x1a1f27,.032,lofts.fuselage.skin(z0,y,1,.03),lofts.fuselage.skin(z1,y,1,.03),6)
    for(const z of [z0+.02,z1-.02])back.pipe(0x1a1f27,.032,[y0,1.5,2.1,y1].map(y=>lofts.fuselage.skin(z,y,1,.03)),8)
    back.box(0xc9d0d5,[.05,.05,.26],[1.40,1.42,z0+.24],.015)
    this.door.add(panel)
    back.finish(this.door,'TF-LÓA · door frame',trimPaint)

    // Wheels: two big ones out of the sponsons, a pair under the nose.
    const leg=(name:string,at:Point,axis:'x'|'z',fold:number,build:(p:Parts)=>void)=>{
      const g=pivot(root,name,...at), p=new Parts()
      build(p)
      p.finish(g,name+' and wheel',trimPaint)
      this.legs.push({pivot:g,fold,axis})
    }
    const wheel=(p:Parts,x:number,y:number,z:number,r:number,w:number)=>{
      p.add(0x14161b,new T.TorusGeometry(r-w*.45,w*.5,12,28).rotateY(Math.PI/2).translate(x,y,z))
      p.bar(0xdfe4e6,r*.56,[x-w*.42,y,z],[x+w*.42,y,z],18);p.bar(0x7b858d,r*.2,[x-w*.55,y,z],[x+w*.55,y,z],12)
    }
    for(const s of [-1,1])leg('TF-LÓA · leg '+(s>0?'right':'left'),[s*1.48,1.0,1.35],'x',-1.45,p=>{
      p.bar(0xdfe4e6,.055,[0,.05,0],[0,-.42,.05],10);p.bar(0xaeb8bf,.04,[0,-.36,.04],[s*.02,-.66,.06],10)
      p.bar(0x8b959d,.03,[0,-.1,.42],[0,-.46,.06],8);wheel(p,s*.02,-.66,.06,.34,.24)
    })
    leg('TF-LÓA · nose leg',[0,.98,-4.35],'x',1.5,p=>{
      p.bar(0xdfe4e6,.05,[0,.05,0],[0,-.48,0],10);p.bar(0xaeb8bf,.036,[0,-.44,0],[0,-.74,.03],10);p.bar(0xaeb8bf,.03,[-.16,-.74,.03],[.16,-.74,.03],8)
      for(const s of [-1,1])wheel(p,s*.15,-.74,.03,.24,.15)
    })

    // The round eye under the nose: it turns to whoever is in trouble.
    this.eye=pivot(root,'TF-LÓA · eye',0,.86,-5.28)
    const ball=new Parts()
    ball.oval(0x2a3038,[.25,.25,.25],[0,-.10,0]);ball.add(0x15181d,new T.CylinderGeometry(.19,.23,.16,20).translate(0,.10,0))
    for(const [x,r] of [[-.095,.085],[.105,.062]] as const) {
      ball.bar(0x0c0e12,r+.018,[x,-.10,-.17],[x,-.10,-.252],18);ball.add(0x4aa8ff,new T.CircleGeometry(r,18).rotateY(Math.PI).translate(x,-.10,-.256))
      ball.add(0xffffff,new T.CircleGeometry(r*.28,10).rotateY(Math.PI).translate(x-.3*r,-.10+.32*r,-.259))
    }
    ball.finish(this.eye,'TF-LÓA · eye ball',new T.MeshStandardMaterial({name:'TF-LÓA eye',vertexColors:true,roughness:.12,metalness:.3}))

    // The searchlight on the left of the belly.
    this.lamp=pivot(root,'TF-LÓA · searchlight',-.72,.62,-3.2)
    const can=new Parts()
    can.add(0x20262e,new T.CylinderGeometry(.20,.15,.36,20).rotateX(-Math.PI/2).translate(0,0,-.04));can.bar(0x8b959d,.03,[0,.02,.05],[0,.26,.05],8)
    can.add(0xaeb8bf,new T.TorusGeometry(.20,.022,8,24).translate(0,0,-.22))
    can.finish(this.lamp,'TF-LÓA · searchlight can',trimPaint)
    this.lens=new T.MeshBasicMaterial({name:'TF-LÓA searchlight',color:0xbfd0dc,toneMapped:false})
    const glassy=new T.Mesh(new T.CircleGeometry(.185,24).rotateY(Math.PI).translate(0,0,-.225),this.lens)
    glassy.name='TF-LÓA · searchlight glass'
    this.lamp.add(glassy,this.lampAt)
    this.lampAt.position.set(0,0,-.24)

    // Rotors: blades that hang and flex, and what the eye makes of them at speed.
    const bend=(m:T.Material)=>{
      m.onBeforeCompile=shader=>{
        shader.uniforms.flex=this.flex
        shader.vertexShader=bladeShape+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed = bent(transformed);')
      }
      m.customProgramCacheKey=()=>'rescue-blades'
      return m
    }
    this.main=pivot(root,'TF-LÓA · rotor',...mast)
    this.main.rotation.order='ZXY'
    this.bladeMesh=blades().finish(this.main,'TF-LÓA · blades',bend(new T.MeshStandardMaterial({name:'TF-LÓA blades',vertexColors:true,roughness:.46,metalness:.25})))
    const disc=(parent:T.Group,g:T.BufferGeometry,five:number)=>{
      const m=new T.ShaderMaterial({name:'TF-LÓA disc '+five,vertexShader:discVertex,fragmentShader:discFragment,transparent:true,depthWrite:false,side:T.DoubleSide,
        uniforms:{flex:this.flex,level:{value:1},turn:{value:0},five:{value:five},sun:{value:sun.clone().normalize()},sunny:{value:sunny}}})
      const mesh=new T.Mesh(g,m)
      mesh.name='TF-LÓA · disc'
      mesh.renderOrder=3
      parent.add(mesh)
      this.discs.push(m)
      return mesh
    }
    disc(this.main,new T.RingGeometry(.7,bladeReach,72,10).rotateX(-Math.PI/2),5)
    this.tail=pivot(root,'TF-LÓA · tail rotor',...tailHub)
    const small=new Parts()
    for(let i=0;i<4;i++) {
      const a=i*tau/4
      for(const [from,to,hex] of [[.12,1.12,0x23282f],[1.12,1.32,0xf3f4f1],[1.32,tailReach,0xd3182b]] as const)
        small.add(hex,new T.BoxGeometry(.028,to-from,.17).rotateY(.16).translate(0,(from+to)/2,0).rotateX(a))
    }
    small.bar(0x8b959d,.10,[-.20,0,0],[.06,0,0],14);small.oval(0xaeb8bf,[.09,.10,.10],[.06,0,0])
    this.tailMesh=small.finish(this.tail,'TF-LÓA · tail blades',trimPaint)
    const spun=new T.Group()
    spun.rotation.z=Math.PI/2
    spun.scale.setScalar(tailReach/bladeReach)
    this.tail.add(spun)
    disc(spun,new T.RingGeometry(.7,bladeReach,40,2).rotateX(-Math.PI/2),4)
    this.update(0)
  }

  /** World place of the winch, the big hook or any other point of the machine. */
  spot(local:T.Vector3,out:T.Vector3) {return out.copy(local).applyMatrix4(this.root.matrixWorld)}

  update(dt:number) {
    const {state,flex}=this
    this.clock+=dt
    const spin=smooth(state.rotor,.30,.75)
    // At rest the tips hang almost a metre; pulling hard bends them up.
    flex.value.set(.95*(1-smooth(state.rotor,.05,.55)),.22+.38*state.pull*state.rotor,this.clock%600,0)
    this.turn=(this.turn+dt*(3+7*state.rotor)*state.rotor)%tau
    this.main.children[0].rotation.y=this.turn*(1-spin)+this.turn*1.7*spin
    this.bladeMesh.visible=spin<.97
    this.discs.forEach((m,i)=>{m.uniforms.level.value=spin;m.uniforms.turn.value=(i?-1.9:1)*this.clock*2.3%tau;m.visible=spin>.02})
    this.tailMesh.visible=spin<.97
    this.tailMesh.rotation.x=this.turn*5.1
    const slide=smooth(state.door,.12,1)*2.18
    this.door.position.set(.06*smooth(state.door,0,.12),0,slide)
    for(const {pivot:leg,fold,axis} of this.legs)leg.rotation[axis]=fold*(1-smooth(state.gear,0,1))
    this.beacons.visible=this.clock%1.1<.16
    this.strobe.visible=this.clock%1.3<.05||Math.abs(this.clock%1.3-.16)<.025
    this.lens.color.setRGB(.6+9*state.lamp,.7+8.4*state.lamp,.8+7*state.lamp)
    if(state.eye)for(const part of [this.eye,this.lamp]) {
      this.root.updateMatrixWorld()
      this.aim.copy(state.eye).applyMatrix4(this.m.copy(this.root.matrixWorld).invert()).sub(part.position)
      if(this.aim.lengthSq()<.01)continue
      this.q.setFromUnitVectors(ahead,this.aim.normalize())
      part.quaternion.slerp(this.q,dt?1-Math.exp(-dt*7):1)
    }
  }
  /** Leans the disc of the rotor against the body, radians: forward and to the right. */
  tilt(pitch:number,roll:number) {this.main.rotation.set(clamp(pitch,-.2,.2),0,clamp(roll,-.2,.2))}
}
const ahead=new T.Vector3(0,0,-1)
