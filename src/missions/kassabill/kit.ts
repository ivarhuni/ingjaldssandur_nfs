import * as T from 'three'
import { fastNormals } from '../../fast-normals'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { libraryMaterial, metreUV } from '../../material-library'

// What everything here is nailed together from: a handful of materials that all
// take a colour from the shape, and one mesh for each material of each moving
// part, so a cart of forty things costs four draws.

export type V=readonly [x:number,y:number,z:number]
export type Stuff='coat'|'paint'|'metal'|'cloth'|'planks'|'driftwood'|'hay'|'zinc'|'iron'|'chipped'
export const ink=0x1c2530, bone=0xfff3d9, enamel=0xf4f1ea, rust=0x9a5a34, redPaint=0xd51c29, sky=0x4aa3d8, sun=0xffb51c, leaf=0x5b9e4b, timber=0xb98a58, pale=0xe2c79a

export class Shelf {
  private readonly made=new Map<Stuff,T.MeshStandardMaterial>()
  private flag?:T.MeshStandardMaterial
  /** A material that somebody else keeps, under a name of the shelf. */
  lend(id:Stuff,m:T.MeshStandardMaterial) {this.made.set(id,m)}
  /** Bunting that flutters. One cloth for every string on every way. */
  flags(time:{value:number}) {
    if(this.flag)return this.flag
    const m=this.flag=new T.MeshStandardMaterial({roughness:.85,side:T.DoubleSide})
    m.name='Kassabill flags'
    m.onBeforeCompile=shader=>{
      shader.uniforms.flagTime=time
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float flagTime;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\n{ vec4 o=instanceMatrix[3]; float h=-position.y; transformed.z+=h*(.5*sin(flagTime*6.+o.x*1.7+o.z*1.3+h*5.)+.35*sin(flagTime*2.1+o.x*.3)); }')
    }
    return m
  }
  /** The materials of the race, each made once. */
  get(id:Stuff) {
    let m=this.made.get(id)
    if(!m) {
      const own={vertexColors:true} as const
      m=id==='paint'||id==='coat'?new T.MeshStandardMaterial({...own,roughness:.46,metalness:.06})
        :id==='metal'?new T.MeshStandardMaterial({...own,roughness:.3,metalness:.82})
        :id==='cloth'?new T.MeshStandardMaterial({...own,roughness:.9,side:T.DoubleSide})
        :id==='zinc'?libraryMaterial('galvanised',own)
        :id==='iron'?libraryMaterial('corrugated',own)
        :id==='driftwood'?new T.MeshStandardMaterial({...own,roughness:.88,color:0xd9c4a2,map:grain()})
        :id==='hay'?libraryMaterial('hay',{...own,color:new T.Color(1.62,1.30,.78)})
        :libraryMaterial(id,own)
      m.name='Kassabill '+id
      this.made.set(id,m)
    }
    return m
  }
  dispose() {this.flag?.dispose();for(const m of this.made.values())m.dispose();wood?.dispose();wood=undefined}
}

let wood:T.Texture|undefined
/** Sawn wood, silvered by the weather: streaks along v, a knot here and there. It takes any colour. */
function grain() {
  if(wood)return wood
  const canvas=document.createElement('canvas'), n=canvas.width=canvas.height=256, p=canvas.getContext('2d')!, roll=dice(88)
  p.fillStyle='#d8d2c8';p.fillRect(0,0,n,n)
  for(let i=0;i<420;i++) {
    const x=roll()*n, w=.4+roll()*2.2, y=roll()*n, l=40+roll()*200, k=roll()
    p.strokeStyle=k<.6?'rgba(92,72,52,'+(.06+.2*roll())+')':'rgba(255,250,238,'+(.08+.2*roll())+')';p.lineWidth=w
    for(const o of [0,-n]){p.beginPath();p.moveTo(x,y+o);p.bezierCurveTo(x+3*roll()-1.5,y+o+l*.3,x+3*roll()-1.5,y+o+l*.6,x+2*roll()-1,y+o+l);p.stroke()}
  }
  for(let i=0;i<5;i++){const x=20+roll()*216, y=20+roll()*216;for(let r=7;r>1;r-=1.6){p.strokeStyle='rgba(74,54,38,'+(.16+.05*(7-r))+')';p.beginPath();p.ellipse(x,y,r*.6,r,0,0,7);p.stroke()}}
  wood=new T.CanvasTexture(canvas)
  wood.name='Kassabill grain';wood.wrapS=wood.wrapT=T.RepeatWrapping;wood.colorSpace=T.SRGBColorSpace;wood.anisotropy=8;wood.repeat.set(1.6,.8)
  return wood
}
const c=new T.Color(), up=new T.Vector3(0,1,0), e=new T.Euler(), q=new T.Quaternion(), m4=new T.Matrix4(), one=new T.Vector3(1,1,1)
export interface Put {at?:V, turn?:V, tint?:number, shade?:number}

/** Shapes for one moving part. done() welds them. */
export class Make {
  private readonly heaps=new Map<Stuff,T.BufferGeometry[]>()
  constructor(private readonly shelf:Shelf) {}
  add(stuff:Stuff,shape:T.BufferGeometry,{at=[0,0,0],turn=[0,0,0],tint=0xffffff,shade=.1}:Put={}) {
    shape.applyMatrix4(m4.compose(new T.Vector3(...at),q.setFromEuler(e.set(...(turn as [number,number,number]),'YXZ')),one))
    for(const name of Object.keys(shape.attributes))if(name!=='position'&&name!=='normal')shape.deleteAttribute(name)
    const g=metreUV(shape), n=g.getAttribute('normal'), colour=new Float32Array(n.count*3)
    c.set(tint)
    for(let i=0;i<n.count;i++) {
      const light=1-shade+shade*n.getY(i)
      colour[3*i]=c.r*light;colour[3*i+1]=c.g*light;colour[3*i+2]=c.b*light
    }
    g.setAttribute('color',new T.BufferAttribute(colour,3))
    const heap=this.heaps.get(stuff)
    if(heap)heap.push(g)
    else this.heaps.set(stuff,[g])
    return this
  }
  box(stuff:Stuff,size:V,at:V,tint=0xffffff,turn:V=[0,0,0],round=0) {
    return this.add(stuff,round?new RoundedBoxGeometry(...(size as [number,number,number]),2,round):new T.BoxGeometry(...(size as [number,number,number])),{at,turn,tint})
  }
  ball(stuff:Stuff,size:V,at:V,tint=0xffffff,turn:V=[0,0,0]) {
    return this.add(stuff,new T.SphereGeometry(1,18,12).scale(...(size as [number,number,number])),{at,turn,tint})
  }
  bar(stuff:Stuff,r:number,a:V,b:V,tint=0xffffff,end=r,sides=10) {
    const from=new T.Vector3(...a), to=new T.Vector3(...b), way=to.clone().sub(from), g=new T.CylinderGeometry(end,r,way.length(),sides)
    g.applyQuaternion(q.setFromUnitVectors(up,way.normalize()))
    return this.add(stuff,g.translate(...from.lerp(to,.5).toArray()),{tint})
  }
  pipe(stuff:Stuff,r:number,points:readonly V[],tint=0xffffff,steps=points.length*4,closed=false,sides=7) {
    return this.add(stuff,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),closed),steps,r,sides,closed),{tint})
  }
  /** Turned on a lathe round y: radius and height, from the bottom up. */
  turned(stuff:Stuff,profile:readonly (readonly [r:number,y:number])[],put:Put={},sides=24) {
    return this.add(stuff,new T.LatheGeometry(profile.map(p=>new T.Vector2(...(p as [number,number]))),sides),put)
  }
  ring(stuff:Stuff,r:number,thick:number,at:V,tint=0xffffff,turn:V=[0,0,0],sides=28) {
    return this.add(stuff,new T.TorusGeometry(r,thick,8,sides),{at,turn,tint})
  }
  /** Any sheet: u and v from 0 to 1 give a place. */
  sheet(stuff:Stuff,nu:number,nv:number,f:(u:number,v:number)=>V,tint=0xffffff) {
    const p:number[]=[], index:number[]=[]
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++)p.push(...f(i/nu,j/nv))
    for(let j=0;j<nv;j++)for(let i=0;i<nu;i++) {const a=j*(nu+1)+i;index.push(a,a+1,a+nu+1,a+1,a+nu+2,a+nu+1)}
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(index);fastNormals(g)
    return this.add(stuff,g,{tint})
  }
  done(name:string,into?:T.Object3D,shadow=true) {
    const group=new T.Group()
    group.name=name
    for(const [stuff,heap] of this.heaps) {
      const g=mergeGeometries(heap)
      for(const h of heap)h.dispose()
      const mesh=new T.Mesh(g,this.shelf.get(stuff))
      mesh.name=name+', '+stuff
      mesh.castShadow=shadow;mesh.receiveShadow=true
      group.add(mesh)
    }
    this.heaps.clear()
    into?.add(group)
    return group
  }
}
export const empty=(name:string,into:T.Object3D,x=0,y=0,z=0)=>{const g=new T.Group();g.name=name;g.position.set(x,y,z);into.add(g);return g}

/** A thing on a soft joint: it lags behind, swings past and comes to rest. */
export class Wobble {
  at=0
  speed=0
  constructor(private readonly stiff=180,private readonly damp=6) {}
  step(dt:number,push:number,rest=0) {
    const n=dt>.02?3:1, h=dt/n
    for(let i=0;i<n;i++) {
      this.speed+=((rest-this.at)*this.stiff-this.speed*this.damp+push)*h
      this.at+=this.speed*h
    }
    return this.at
  }
  kick(v:number) {this.speed+=v}
  still() {this.at=this.speed=0}
}
/** The same numbers every time for the same seed. */
export const dice=(seed:number)=>()=>{seed=Math.imul(seed^seed>>>15,0x2c1b3c6d)+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>12,0x297a2d39);t^=t>>>15;return (t>>>0)/4294967296}
