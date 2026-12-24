import * as T from 'three'
import type { WebGLProgramParametersWithUniforms } from 'three'
import { fastNormals } from '../../fast-normals'
import { seaTile } from '../../sub-sea'
import { home } from '../../sub-place'
import { bulb, soak } from '../../sub-light'
import { mountains } from './mountains'
import { Halos } from '../../sub-glow'
import { dice, empty, Make, mix, paints, smooth, type Stuff } from '../../sub-make'

// Dýrafjörður on Christmas Eve, from above: smooth snow on the ice from shore to
// shore, a hole at each side, the mountains round it and one white farmhouse
// with its door open. The way over goes towards +z. The ice is at y 0.

export interface Hole {readonly x:number,readonly z:number,readonly r:number}
/** Where she goes down, and where she comes up. */
export const holeIn:Hole={x:0,z:-.4,r:3.3}, holeOut:Hole={x:0,z:270,r:3.4}
/** How far the rim is from the middle of a hole, all the way round. The ice from below (src/sub-sea.ts) has the same. */
export const rim=(h:Hole,a:number)=>h.r*(1+.07*Math.sin(a*5+h.x+home.x)+.035*Math.sin(a*11))
/** The house: its front wall, the middle of its door, and the boards before it. */
export const house={x:-5.2,z:holeOut.z+4.4,deep:6} as const
export const step={x:house.x,z:house.z,wide:3.7,deep:1.75,top:.34} as const
const snowed=.10
/** How high the submarine lies in the water before the door: her lamps are over it. */
export const afloat=.15

/** The snow, without the boards. */
export function ground(x:number,z:number) {
  const d=Math.min(Math.hypot(x-holeIn.x,z-holeIn.z),Math.hypot(x-holeOut.x,z-holeOut.z)), far=smooth(d,9,40)
  const drifts=.11*Math.sin(x*.19+z*.05)*Math.sin(z*.13-x*.04+1)+.05*Math.sin(x*.43-z*.31)
  const yard=.14*smooth(z,house.z-4.5,house.z-1.6), hill=smooth(z,house.z+7,house.z+120)*16+smooth(-z,16,130)*14
  return snowed+drifts*far+yard+hill
}
/** What one stands on. */
export const floor=(x:number,z:number)=>Math.abs(x-step.x)<step.wide/2&&z>step.z-step.deep?step.top:ground(x,z)

/** Finer where somebody looks closely, coarse out on the ice. */
function lines(from:number,to:number,fine:readonly (readonly [number,number])[]) {
  const out=[from]
  for(let v=from;v<to;) {let d=99;for(const [a,b] of fine)d=Math.min(d,Math.max(0,a-v,v-b));v+=Math.min(26,.55+d*.16);out.push(Math.min(v,to))}
  return out
}
function snowSkin() {
  const holes={value:[holeIn,holeOut].map(h=>new T.Vector4(h.x+home.x,0,h.z+home.z,h.r))}
  return soak(new T.MeshStandardMaterial({name:'Snow on the ice',color:0xe9f1f8,roughness:.86}),{key:'snow-1',uniforms:{bedTile:{value:seaTile()},holes},head:'uniform sampler2D bedTile; uniform vec4 holes[2];',code:/* glsl */`
    {
      for (int i = 0; i < 2; i++) { vec2 o = subAt.xz - holes[i].xz; float a = atan(o.y,o.x); if (length(o) < holes[i].w*(1. + .07*sin(a*5. + holes[i].x) + .035*sin(a*11.))) discard; }
    }`})
}
/** Bumps and grains in the snow, before the light falls on it. */
function grain<M extends T.MeshStandardMaterial>(material:M):M {
  const before=material.onBeforeCompile, key=material.customProgramCacheKey.bind(material)
  material.onBeforeCompile=function(shader:WebGLProgramParametersWithUniforms,renderer) {
    before.call(material,shader,renderer)
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',()=>/* glsl */`#include <normal_fragment_maps>
      { vec3 w = (vec4(-vViewPosition,0.)*viewMatrix).xyz; vec2 q = (w + cameraPosition - subHome).xz; float near = 1. - smoothstep(8.,60.,length(w)), fine = 1. - smoothstep(2.,14.,length(w));
        vec4 a = texture2D(bedTile,q*.045) - .5, b = texture2D(bedTile,q*.31) - .5, c = texture2D(bedTile,q*1.7) - .5;
        vec3 up = vec3(a.r*.34 + b.r*.20*near + c.b*.16*fine,0.,a.g*.34 + b.g*.20*near + c.r*.16*fine);
        normal = normalize(normal + (viewMatrix*vec4(up,0.)).xyz*.55); }`)
  }
  material.customProgramCacheKey=()=>key()+'|grain-1'
  return material
}

export class Shore {
  readonly halos=new Halos(6)
  /** Dark water in the two holes. */
  private readonly water:T.Mesh
  constructor(readonly root:T.Group,of:Stuff) {
    this.snow();this.rims(of);root.add(mountains((holeIn.z+holeOut.z)/2));this.farm(of)
    this.water=new T.Mesh(new T.CircleGeometry(4.2,48).rotateX(-Math.PI/2),soak(new T.MeshStandardMaterial({name:'Water in the hole',color:0x06242e,roughness:.95}),{key:'hole-1',code:'{ float n = subThreads(subP.xz*.9,subSea.y*.6); subAlbedo += vec3(.02,.05,.055)*n; }'}))
    this.water.name='Water in the hole';this.water.position.set(holeIn.x,-.16,holeIn.z);root.add(this.water)
    const other=this.water.clone();other.position.set(holeOut.x,-.16,holeOut.z);root.add(other)
    root.add(this.halos.points)
  }
  private snow() {
    const xs=lines(-830,830,[[-13,8]]), zs=lines(-700,970,[[-10,6],[holeOut.z-10,holeOut.z+12]]), at:number[]=[], index:number[]=[], n=xs.length
    for(const z of zs)for(const x of xs)at.push(x,ground(x,z),z)
    for(let j=0;j<zs.length-1;j++)for(let i=0;i<n-1;i++) {const a=j*n+i;index.push(a,a+n,a+1,a+1,a+n,a+n+1)}
    const g=fastNormals(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(at,3)).setIndex(index))
    const mesh=new T.Mesh(g,grain(snowSkin()));mesh.name='Snow on the ice';mesh.receiveShadow=true;this.root.add(mesh)
  }
  /** The ice is half a metre thick, and one sees it in the holes. */
  private rims(of:Stuff) {
    for(const h of [holeIn,holeOut]) {
      const m=new Make(of), sides=88, profile=[[.55,snowed+.004],[.20,snowed+.055],[.06,snowed+.045],[0,snowed-.02],[-.03,-.05],[.02,-.34],[.10,-.62]] as const, white=new T.Color(0xeef5fb), ice=new T.Color(0x8fd3e0), deep=new T.Color(0x1d6474)
      m.sheet(sides,profile.length-1,(u,v)=>{const a=u*Math.PI*2, [out,y]=profile[Math.round(v*(profile.length-1))], r=rim(h,a)+out*(1+.25*Math.sin(a*9));return [h.x+Math.cos(a)*r,y,h.z+Math.sin(a)*r]},
        {finish:{rough:.35,metal:0},shade:(_x,y,_z,c)=>{if(y>snowed-.01)c.copy(white);else c.copy(ice).lerp(deep,smooth(-y,.0,.6))}},true)
      m.done('Edge of the ice',this.root,false)
    }
  }
  /** White walls, a red roof under snow, a candle in the window and light in the hall. */
  private farm(of:Stuff) {
    const root=empty('Farmhouse',this.root,house.x,step.top,house.z), m=new Make(of), {deep}=house, left=-4.7, right=3.6, wall={tint:0xf1f2ee,finish:{rough:.8,metal:0}} as const, trim={tint:0xffffff,finish:'enamel'} as const, red={tint:0xa8242a,finish:'paint'} as const, high=2.72, ridge=4.7, door={half:.60,high:2.12} as const
    // The front stands at z 0, +z is into the house. Holes are left where the door and the windows are.
    const windows=[{x:-2.3,w:1.16,y:.88,h:1.16},{x:2.25,w:1.16,y:.88,h:1.16}] as const, cuts=[left,windows[0].x-windows[0].w/2,windows[0].x+windows[0].w/2,-door.half,door.half,windows[1].x-windows[1].w/2,windows[1].x+windows[1].w/2,right]
    for(let i=0;i<cuts.length-1;i++) {
      const a=cuts[i], b=cuts[i+1], x=(a+b)/2, w=b-a
      if(i===3)m.box([w,high-door.high,.16],[x,(high+door.high)/2,.08],wall,0)
      else if(i===1||i===5) {const {y,h}=windows[i===1?0:1];m.box([w,y+.4,.16],[x,y/2-.2,.08],wall,0).box([w,high-y-h,.16],[x,(high+y+h)/2,.08],wall,0)}
      else m.box([w,high+.4,.16],[x,high/2-.2,.08],wall,0)
    }
    for(const [x,s] of [[left,-1],[right,1]] as const) {
      m.box([.16,high+.4,deep],[x-s*.08,high/2-.2,deep/2],wall,0)
      m.plate([[0,high],[deep,high],[deep/2,ridge]],.16,{...wall,at:[x-s*.08,0,0],turn:[0,-Math.PI/2,0]},0)
    }
    m.box([right-left,high+.4,.16],[(left+right)/2,high/2-.2,deep-.08],wall,0)
    // Cladding: one soft line for each board, and a dark stone foot.
    for(let y=.30;y<high;y+=.21)for(const [a,b] of [[left,-door.half-.10],[door.half+.10,right]] as const)for(const [c,d] of split(a,b,windows.filter(w=>y>w.y-.08&&y<w.y+w.h+.08)))m.box([d-c,.012,.012],[(c+d)/2,y,-.004],{tint:0xcfd4d3,finish:{rough:.8,metal:0}},0)
    m.box([right-left+.06,.30,.08],[(left+right)/2,-.12,-.01],{tint:0x4b5157,finish:'iron'},.01)
    // The roof, with a pillow of snow on it.
    const slope=Math.hypot(deep/2+.35,ridge-high+.24), tilt=Math.atan2(ridge-high,deep/2), over=.35, roofX=(left+right)/2, long=right-left+.7
    for(const s of [-1,1]) {
      const z=deep/2+s*(deep/4+over/2), y=(high+ridge)/2-.10
      m.box([long,.07,slope],[roofX,y+.06,z],{...red,turn:[s*tilt,0,0]},.01).box([long-.10,.20,slope-.10],[roofX,y+.18,z+s*.02],{tint:0xf3f8fd,finish:'snow',turn:[s*tilt,0,0]},.09)
    }
    m.box([long,.16,.05],[roofX,high-.13,-over+.02],red,.01)
    // Frames, bars, sills.
    const frame=(x:number,y:number,w:number,h:number,z=-.02)=>{for(const s of [-1,1])m.box([.09,h+.18,.06],[x+s*(w/2+.045),y+h/2,z],trim,.01).box([w+.18,.09,.06],[x,y+h/2+s*(h/2+.045),z],trim,.01)}
    for(const {x,y,w,h} of windows) {
      frame(x,y,w,h);m.box([.045,h,.04],[x,y+h/2,.03],trim,.01).box([w,.045,.04],[x,y+h*.62,.03],trim,.01).box([w+.30,.05,.15],[x,y-.085,-.06],trim,.012).box([w+.26,.05,.13],[x,y-.045,-.06],{tint:0xf5fafe,finish:'snow'},.022)
      // A warm room behind it: a curtain at each side and a wall with light on it.
      m.sheet(8,8,(u,v)=>[x+(u-.5)*(w+.5),y-.2+v*(h+.4),.62],{tint:0xffc777,finish:{rough:.9,metal:0,glow:.50},shade:(px,py,_z,c)=>c.multiplyScalar(.45+.75*Math.exp(-((px-x)**2*2.2+(py-y-.42)**2*2.6)))},true)
      for(const s of [-1,1])m.sheet(14,3,(u,v)=>[x+s*(w/2-.17+(u-.5)*.36+.03*v),y-.02+v*(h+.02),.20+.022*Math.sin(u*26)],{tint:0xc4352f,finish:{rough:.9,metal:0,glow:.10}},s>0).sheet(14,3,(u,v)=>[x+s*(w/2-.17+(u-.5)*.36+.03*v),y-.02+v*(h+.02),.20+.022*Math.sin(u*26)],{tint:0xc4352f,finish:{rough:.9,metal:0,glow:.10}},s<0)
      m.box([w,.03,.34],[x,y+.0,.20],trim,0)
    }
    frame(0,-.05,door.half*2,door.high+.05)
    // The hall: boards, warm walls, coats on their hooks, and the door itself open against the wall.
    const h=2.6, warm={tint:0xe9bd82,finish:{rough:.9,metal:0,glow:.10}} as const
    m.box([1.9,.04,h],[0,-.02,.16+h/2],{tint:0xb4783f,finish:'wood'},0).box([1.9,.04,h],[0,2.42,.16+h/2],{tint:0xfff0d8,finish:{rough:.9,metal:0,glow:.12}},0).box([1.9,2.44,.04],[0,1.2,.16+h],warm,0)
    for(const s of [-1,1])m.box([.04,2.44,h],[s*.95,1.2,.16+h/2],warm,0)
    m.box([.05,2.08,1.12],[-.88,1.05,.80],{tint:0x7c2a24,finish:'paint'},.01).ball(.035,[-.83,1.02,1.26],{tint:paints.brass,finish:'brass'},12)
    m.box([1.2,.06,.03],[0,1.62,h+.12],{tint:0x7a4e2a,finish:'wood'},.01)
    for(const [x,tint,long] of [[-.40,0x2f5f8f,.62],[-.06,0xc4352f,.50],[.32,0x3f7a55,.80]] as const){
      // A coat hangs by its collar: narrow shoulders, a wide hem, two empty sleeves and a hood.
      const put={tint,finish:'cloth'} as const, y=1.57-long, z=h+.03, k=long/.62
      m.turned([[0,0],[.135*k,0],[.145*k,.02],[.125*k,long*.45],[.105*k,long*.78],[.050,long*.95],[.030,long],[0,long]],{...put,at:[x,y,z],size:[1,1,.55]},22).ball([.062,.055,.045],[x,y+long*.97,z-.03],put,14)
      for(const s of [-1,1])m.pipe(.034*k,[[x+s*.075*k,y+long*.84,z-.01],[x+s*.130*k,y+long*.62,z-.03],[x+s*.142*k,y+long*.28,z-.045]],put).ball(.034*k,[x+s*.142*k,y+long*.28,z-.045],put,12)
      m.bar(.008,[x,y+long*.4,z-.082*k],[x,y+long*.88,z-.050*k],{tint:0xfff4e0,finish:'cloth'},.006,8)
    }
    m.box([.95,.012,.60],[0,.008,.62],{tint:0x9a3a34,finish:'cloth'},.004)
    m.done('House',root)
    // The boards before the door, swept clean, on two beams.
    const s=new Make(of), roll=dice(9), plank=step.wide/19
    for(let i=0;i<19;i++)s.box([plank-.010,.045,step.deep],[-step.wide/2+(i+.5)*plank,-.0225,-step.deep/2],{tint:new T.Color(0xd2a269).multiplyScalar(mix(1,.74,roll())),finish:'wood'},.008)
    for(const z of [-.14,-step.deep+.05])s.box([step.wide-.06,.18,.09],[0,-.135,z],{tint:0x6a4424,finish:'wood'},.012)
    s.done('Boards before the door',root)
    // The candle: a brass stick, white wax and a flame that stands still.
    const c=new Make(of), {x,y}=windows[0];c.turned([[0,0],[.055,0],[.058,.012],[.016,.022],[.014,.07],[.030,.082],[.026,.095],[0,.095]],{tint:paints.brass,finish:'brass',at:[x-.02,y+.015,.13]},20).bar(.013,[x-.02,y+.10,.13],[x-.02,y+.30,.13],{tint:0xfffbef,finish:{rough:.5,metal:0,glow:.35}},.013,12).ball([.0125,.032,.0125],[x-.02,y+.345,.13],{tint:0xffd27a,finish:'lamp'},12);c.done('Candle in the window',root,false)
    this.candle.set(house.x+x-.02,step.top+y+.345,house.z+.13)
    // A small lamp over the door.
    const l=new Make(of);l.box([.10,.05,.09],[0,2.44,-.06],{tint:0x33383d,finish:'iron'},.01).turned([[0,0],[.10,0],[.085,.05],[.03,.09],[0,.09]],{tint:0x33383d,finish:'iron',at:[0,2.38,-.17]},18).ball(.045,[0,2.365,-.17],{tint:0xfff0cc,finish:'lamp'},14);l.done('Lamp over the door',root,false)
    this.lamp.set(house.x,step.top+2.33,house.z-.17)
  }
  readonly candle=new T.Vector3()
  readonly lamp=new T.Vector3()
  /** The light from the house. The candle and the lamp can be seen from the other shore. */
  light() {
    const {x:hx,y:hy,z:hz}=home, {candle:c,lamp:l,halos}=this
    bulb(hx+house.x,hy+step.top+1.95,hz+house.z+1.25,7.5,0xffc27a,9)
    bulb(hx+l.x,hy+l.y-.12,hz+l.z-.55,8.5,0xffdfae,7.5)
    bulb(hx+c.x,hy+c.y+.25,hz+c.z-.7,3.4,0xffb45c,2.2)
    halos.set(0,c.x,c.y,c.z-.16,.62,1.1,.62,.24);halos.set(1,l.x,l.y,l.z-.02,.75,.75,.55,.32)
    // From far away the lit door is one warm star.
    halos.set(2,house.x,step.top+1.15,house.z-.1,0,0,0,0)
    halos.done()
  }
  /** How the house looks from the other side, 0 to 1. */
  far(k:number) {if(k>0) {this.halos.set(2,house.x,step.top+1.2,house.z-.3,9*k,1.5,.80,.32);this.halos.done()}}
}
/** The pieces of a row of boards between windows. */
function split(a:number,b:number,gaps:readonly {readonly x:number,readonly w:number}[]):(readonly [number,number])[] {
  let at=a;const out:(readonly [number,number])[]=[]
  for(const g of [...gaps].sort((p,q)=>p.x-q.x)) {const l=g.x-g.w/2-.09, r=g.x+g.w/2+.09;if(r<a||l>b)continue;if(l>at)out.push([at,l]);at=Math.max(at,r)}
  if(b>at)out.push([at,b])
  return out
}
