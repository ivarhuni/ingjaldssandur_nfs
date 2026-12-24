import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fastNormals } from './fast-normals'
import { soak, type Soak } from './sub-light'

// What the submarine, its cargo and its places are built of. One material for
// all of it: colour stands in the corners of the shapes, and so does the finish
// (how rough, how much metal, how much it glows, how worn). A machine of two
// hundred parts costs one draw for each piece that moves by itself.

export type V=readonly [x:number,y:number,z:number]
export interface Finish {readonly rough:number, readonly metal:number, readonly glow?:number, /** 0 new, 1 chipped and salty. */ readonly worn?:number}
export const finishes={
  paint:{rough:.26,metal:0,worn:.55},enamel:{rough:.16,metal:0,worn:.1},brass:{rough:.24,metal:1,worn:.3},steel:{rough:.32,metal:1,worn:.4},iron:{rough:.62,metal:.8,worn:1},
  rubber:{rough:.78,metal:0},cloth:{rough:.95,metal:0},wood:{rough:.7,metal:0,worn:.35},matt:{rough:.85,metal:0},paper:{rough:.55,metal:0},snow:{rough:.8,metal:0},skin:{rough:.34,metal:0},
  lamp:{rough:.3,metal:0,glow:3.4},glow:{rough:.4,metal:0,glow:1.5},ember:{rough:.6,metal:0,glow:.55},glassy:{rough:.06,metal:0},gold:{rough:.18,metal:1},
} as const satisfies Record<string,Finish>
export type FinishId=keyof typeof finishes
export const paints={yellow:0xffb511,deepYellow:0xe88d00,red:0xc8171f,darkRed:0x7d0d14,cream:0xfff1d2,ink:0x141c28,brass:0xe0a848,copper:0xd0784a,steel:0xaeb9c0,iron:0x4a4f55,rubber:0x1b1f24,white:0xf4f6f7,blue:0x1f5fae,green:0x1f7a45,wood:0xa8713c,darkWood:0x6a4424,gold:0xffc65a,pink:0xff7f9e} as const

/** The one material, with a light or two in it that can be turned: x flickers all glow, 0 is out. */
export interface Stuff {readonly material:T.MeshStandardMaterial, readonly glow:{value:number}}
export function stuff(name='Made',options:{glow?:number,side?:T.Side,/** More for soak(), with a key. */ more?:Soak}={}):Stuff {
  const glow={value:options.glow??1}
  const material=new T.MeshStandardMaterial({name,vertexColors:true,side:options.side??T.FrontSide})
  material.onBeforeCompile=shader=>{
    shader.uniforms.madeGlow=glow
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 fin; varying vec4 vFin; varying vec3 vMade;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\n  vFin = fin; vMade = position;')
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',()=>'#include <common>\nuniform float madeGlow; varying vec4 vFin; varying vec3 vMade;\n'+grainGLSL)
      .replace('#include <roughnessmap_fragment>',()=>/* glsl */`
        float roughnessFactor = vFin.x;
        float madeMetal = vFin.y;
        {
          // Wear: salt and scratches in the paint, dull patches on brass, nothing on what is new.
          float a = madeGrain(vMade*3.1), b = madeGrain(vMade*11.), w = vFin.w;
          float chip = smoothstep(.70,.76,a*.62 + b*.42)*w;
          roughnessFactor = clamp(roughnessFactor + (b - .45)*.34*w + chip*.25,.04,1.);
          diffuseColor.rgb *= 1. - .22*w*smoothstep(.45,.9,a);
          diffuseColor.rgb = mix(diffuseColor.rgb,diffuseColor.rgb*.32 + vec3(.05,.045,.04),chip*.7);
        }`)
      .replace('#include <metalnessmap_fragment>','float metalnessFactor = madeMetal;')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor.rgb*vFin.z*madeGlow;')
  }
  material.customProgramCacheKey=()=>'sub-made-3'
  return {material:soak(material,options.more),glow}
}
export const grainGLSL=/* glsl */`
  float madeHash(vec3 p) { p = fract(p*.3183099 + .1); p *= 17.; return fract(p.x*p.y*p.z*(p.x + p.y + p.z)); }
  float madeGrain(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f*f*(3. - 2.*f);
    return mix(mix(mix(madeHash(i),madeHash(i + vec3(1.,0.,0.)),f.x),mix(madeHash(i + vec3(0.,1.,0.)),madeHash(i + vec3(1.,1.,0.)),f.x),f.y),
      mix(mix(madeHash(i + vec3(0.,0.,1.)),madeHash(i + vec3(1.,0.,1.)),f.x),mix(madeHash(i + vec3(0.,1.,1.)),madeHash(i + vec3(1.,1.,1.)),f.x),f.y),f.z);
  }`

const e=new T.Euler(), q=new T.Quaternion(), m4=new T.Matrix4(), one=new T.Vector3(1,1,1), up=new T.Vector3(0,1,0), c=new T.Color(), own=new T.Color()
export interface Put {readonly at?:V, readonly turn?:V, readonly size?:V, readonly tint?:T.ColorRepresentation, readonly finish?:FinishId|Finish, /** A colour of its own for a place in the shape, after it was put. */ readonly shade?:(x:number,y:number,z:number,c:T.Color,nx:number,ny:number,nz:number)=>void}

/** Shapes for one moving piece. done() welds them. */
export class Make {
  private readonly heap:T.BufferGeometry[]=[]
  constructor(private readonly of:Stuff,private readonly base:Pick<Put,'finish'|'tint'>={}) {}
  add(shape:T.BufferGeometry,{at=[0,0,0],turn=[0,0,0],size=[1,1,1],tint=this.base.tint??0xffffff,finish=this.base.finish??'paint',shade}:Put={}) {
    let g=shape
    if(size[0]!==1||size[1]!==1||size[2]!==1)g.scale(size[0],size[1],size[2])
    g.applyMatrix4(m4.compose(new T.Vector3(...at),q.setFromEuler(e.set(turn[0],turn[1],turn[2],'YXZ')),one))
    if(!g.getAttribute('normal'))fastNormals(g)
    for(const name of Object.keys(g.attributes))if(name!=='position'&&name!=='normal')g.deleteAttribute(name)
    if(!g.index)g.setIndex(Array.from({length:g.getAttribute('position').count},(_,i)=>i))
    g.clearGroups()
    const p=g.getAttribute('position'), nn=g.getAttribute('normal'), n=p.count, colour=new Float32Array(n*3), fin=new Float32Array(n*4)
    const f:Finish=typeof finish==='string'?finishes[finish]:finish
    own.set(tint)
    for(let i=0;i<n;i++) {
      c.copy(own)
      shade?.(p.getX(i),p.getY(i),p.getZ(i),c,nn.getX(i),nn.getY(i),nn.getZ(i))
      colour[3*i]=c.r;colour[3*i+1]=c.g;colour[3*i+2]=c.b
      fin[4*i]=f.rough;fin[4*i+1]=f.metal;fin[4*i+2]=f.glow??0;fin[4*i+3]=f.worn??0
    }
    g.setAttribute('color',new T.BufferAttribute(colour,3));g.setAttribute('fin',new T.BufferAttribute(fin,4))
    this.heap.push(g)
    return this
  }
  box(size:V,at:V,put:Put={},round=.03) {return this.add(round?new RoundedBoxGeometry(size[0],size[1],size[2],3,Math.min(round,size[0]/2.01,size[1]/2.01,size[2]/2.01)):new T.BoxGeometry(size[0],size[1],size[2]),{...put,at})}
  ball(r:number|V,at:V,put:Put={},steps=24) {const [x,y,z]=typeof r==='number'?[r,r,r]:r;return this.add(new T.SphereGeometry(1,steps,Math.ceil(steps*.66)).scale(x,y,z),{...put,at})}
  /** From one place to another, r at the start, end at the end. */
  bar(r:number,a:V,b:V,put:Put={},end=r,sides=14) {
    const from=new T.Vector3(...a), to=new T.Vector3(...b), way=to.clone().sub(from), g=new T.CylinderGeometry(end,r,way.length(),sides)
    g.applyQuaternion(q.setFromUnitVectors(up,way.normalize()))
    return this.add(g.translate(...from.lerp(to,.5).toArray()),put)
  }
  pipe(r:number,points:readonly V[],put:Put={},closed=false,sides=9) {
    return this.add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),closed),points.length*7,r,sides,closed),put)
  }
  /** Turned round y: radius and height, from the bottom up. */
  turned(profile:readonly (readonly [r:number,y:number])[],put:Put={},sides=36) {return this.add(new T.LatheGeometry(profile.map(p=>new T.Vector2(p[0],p[1])),sides),put)}
  ring(r:number,thick:number,at:V,put:Put={},sides=48,arc=Math.PI*2) {return this.add(new T.TorusGeometry(r,thick,10,sides,arc),{...put,at})}
  /** Any sheet: u and v from 0 to 1 give a place. */
  sheet(nu:number,nv:number,f:(u:number,v:number)=>V,put:Put={},flip=false) {
    const p:number[]=[], index:number[]=[]
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++)p.push(...f(i/nu,j/nv))
    for(let j=0;j<nv;j++)for(let i=0;i<nu;i++) {const a=j*(nu+1)+i, t=flip?[a,a+nu+1,a+1,a+1,a+nu+1,a+nu+2]:[a,a+1,a+nu+1,a+1,a+nu+2,a+nu+1];index.push(...t)}
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(index);fastNormals(g)
    return this.add(g,put)
  }
  /** A flat outline with a thickness and a soft edge, in x and y. */
  plate(points:readonly (readonly [number,number])[],thick:number,put:Put={},soft=.02) {
    const s=new T.Shape(points.map(p=>new T.Vector2(p[0],p[1])))
    return this.add(new T.ExtrudeGeometry(s,{depth:thick,bevelEnabled:soft>0,bevelSize:soft,bevelThickness:soft,bevelSegments:2,curveSegments:16}).translate(0,0,-thick/2),put)
  }
  /** Rivets, bolts, bulbs: the same small thing at many places. */
  many(shape:()=>T.BufferGeometry,places:readonly {readonly at:V,readonly way?:V}[],put:Put={}) {
    for(const {at,way} of places) {
      const g=shape()
      if(way)g.applyQuaternion(q.setFromUnitVectors(up,new T.Vector3(...way).normalize()))
      this.add(g,{...put,at})
    }
    return this
  }
  geometry() {
    const g=mergeGeometries(this.heap)
    for(const h of this.heap)h.dispose()
    this.heap.length=0
    return g
  }
  done(name:string,into?:T.Object3D,shadow=true) {
    const mesh=new T.Mesh(this.geometry(),this.of.material)
    mesh.name=name;mesh.castShadow=shadow;mesh.receiveShadow=true
    into?.add(mesh)
    return mesh
  }
}
export const rivet=(r=.022)=>()=>new T.SphereGeometry(r,7,4,0,Math.PI*2,0,Math.PI/2)
export const empty=(name:string,into?:T.Object3D,x=0,y=0,z=0)=>{const g=new T.Group();g.name=name;g.position.set(x,y,z);into?.add(g);return g}

/** A thing on a soft joint: it lags behind, swings past and comes to rest. */
export class Spring {
  at=0
  speed=0
  constructor(private readonly stiff=180,private readonly damp=6) {}
  step(dt:number,rest=0,push=0) {
    const n=dt>.02?3:1, h=dt/n
    for(let i=0;i<n;i++) {this.speed+=((rest-this.at)*this.stiff-this.speed*this.damp+push)*h;this.at+=this.speed*h}
    return this.at
  }
  set(v=0) {this.at=v;this.speed=0}
}
/** The same numbers every time for the same seed. */
export const dice=(seed:number)=>()=>{seed=Math.imul(seed^seed>>>15,0x2c1b3c6d)+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>12,0x297a2d39);t^=t>>>15;return (t>>>0)/4294967296}
export const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v))
export const mix=(a:number,b:number,k:number)=>a+(b-a)*k
export const smooth=(x:number,a=0,b=1)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u)}
/** Towards a value at a rate that does not depend on the frame. */
export const ease=(from:number,to:number,rate:number,dt:number)=>to+(from-to)*Math.exp(-rate*dt)
