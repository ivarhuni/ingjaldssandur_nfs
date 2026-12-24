import * as T from 'three'
import { fastNormals } from './fast-normals'
import type { FlightKind } from './flight-craft'
import type { Height } from './flight-crash-body'
import { canvasTexture } from './flight-crash-cloth'
import { dressGround, libraryMaterial, metreUV } from './material-library'
import { ivory, Parts, pivot, steel, tau, type Point } from './story-machinery-parts'

// What a film needs to stand in the valley while it lasts: a barn that can be
// flown through, its hens, its washing and its weathercock, a tongue of old
// snow down a mountainside, a haystack at the foot of it, and the cloud that
// the lens flies through from one place to the next. All of it is built once
// behind the loading screen and waits, hidden.

const {clamp,lerp,smoothstep}=T.MathUtils
const wood=0x8a6a48, old=0x6d5138, gold=0xf2b632, comb=0xe2262c, beak=0xf5a21c
const plain=(roughness=.7,metalness=0)=>new T.MeshStandardMaterial({vertexColors:true,roughness,metalness})

/** Cloth on a line or over a nose: hangs at 0, stands straight out behind at 1. */
export class Cloth {
  readonly mesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  private readonly rest:Float32Array
  constructor(readonly name:string,shape:T.Shape,readonly long:number,paint:(c:CanvasRenderingContext2D,size:number)=>void,private readonly lot:number,private readonly least=0) {
    // Fine enough to ripple: the outline is cut out of a grid of small cells.
    const box=new T.Box2().setFromPoints(shape.getPoints(6)), points=shape.getPoints(10), step=.11, position:number[]=[]
    const inside=(x:number,y:number)=>{
      let on=false
      for(let i=0,j=points.length-1;i<points.length;j=i++) {
        const a=points[i], b=points[j]
        if(a.y>y!==b.y>y&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)on=!on
      }
      return on
    }
    for(let y=box.min.y;y<box.max.y;y+=step)for(let x=box.min.x;x<box.max.x;x+=step)if(inside(x+step/2,y+step/2))
      position.push(x,y,0,x+step,y,0,x+step,y+step,0,x,y,0,x+step,y+step,0,x,y+step,0)
    const g=new T.BufferGeometry(), uv=new Float32Array(position.length/3*2), wide=box.max.x-box.min.x, high=box.max.y-box.min.y
    this.rest=Float32Array.from(position)
    for(let i=0;i<uv.length/2;i++){uv[2*i]=(position[3*i]-box.min.x)/wide;uv[2*i+1]=(position[3*i+1]-box.min.y)/high}
    g.setAttribute('position',new T.BufferAttribute(Float32Array.from(position),3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('uv',new T.BufferAttribute(uv,2))
    g.setAttribute('normal',new T.BufferAttribute(new Float32Array(position.length),3).setUsage(T.DynamicDrawUsage))
    const map=canvasTexture(256,paint)
    this.mesh=new T.Mesh(g,new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.9,emissive:0xffffff,emissiveIntensity:.08,...(map?{map,emissiveMap:map}:{})}))
    this.mesh.name='Crash | '+name
    this.mesh.castShadow=true
    this.mesh.frustumCulled=false
  }
  /** The line runs along x, the wind goes towards +z. */
  wave(t:number,out:number) {
    // On the back of an aeroplane there is nowhere to hang down to.
    if(out>.3||this.mesh.parent?.name!=='Crash | washing')out=Math.max(this.least,out)
    const p=this.mesh.geometry.attributes.position as T.BufferAttribute, {rest,long,lot}=this
    for(let i=0;i<p.count;i++) {
      const x=rest[3*i], down=-rest[3*i+1], u=down/long, up=out*(1.5-.25*u), ripple=(.05+.13*out)*u*Math.sin(t*(5+9*out)-u*6+x*2.1+lot)
      // Every bit of it hangs from the one above, so it bends and does not tip.
      const a=up*(.55+.45*u)
      p.setXYZ(i,x+.04*u*Math.sin(t*4+lot),-down*Math.cos(a)+ripple*Math.sin(a),down*Math.sin(a)+ripple*Math.cos(a))
    }
    p.needsUpdate=true
    fastNormals(this.mesh.geometry)
  }
}
const outline=(...p:[number,number][])=>new T.Shape(p.map(([x,y])=>new T.Vector2(x,y)))
const cloth=(base:string,more:(c:CanvasRenderingContext2D,size:number)=>void)=>(c:CanvasRenderingContext2D,size:number)=>{
  c.fillStyle=base;c.fillRect(0,0,size,size)
  more(c,size)
  // The weave, and a fold or two.
  c.globalAlpha=.05;c.fillStyle='#000'
  for(let i=0;i<size;i+=3)c.fillRect(0,i,size,1)
  c.globalAlpha=.10
  for(const x of [.22,.55,.81])c.fillRect(x*size,0,size*.035,size)
  c.globalAlpha=1
}
const dots=(ink:string,n:number,r:number)=>(c:CanvasRenderingContext2D,size:number)=>{c.fillStyle=ink;for(let j=0;j<n;j++)for(let i=0;i<n;i++){c.beginPath();c.arc((i+.5+(j%2)*.5-.25)*size/n,(j+.5)*size/n,r*size/n,0,7);c.fill()}}
const bars=(ink:string,n:number)=>(c:CanvasRenderingContext2D,size:number)=>{c.fillStyle=ink;for(let i=0;i<n;i++)c.fillRect(0,(i+.25)*size/n,size,size/n*.5)}
/** Afi's long red underwear, his striped shirt, a sheet and one sock. */
export function washing() {
  const johns=outline([-.62,0],[.62,0],[.66,-.3],[.42,-.34],[.40,-.75],[.44,-1.75],[.12,-1.75],[.02,-.95],[-.02,-.95],[-.12,-1.75],[-.44,-1.75],[-.40,-.75],[-.42,-.34],[-.66,-.3])
  const shirt=outline([-.85,-.05],[-.2,0],[0,-.1],[.2,0],[.85,-.05],[.85,-.38],[.45,-.36],[.45,-1.05],[-.45,-1.05],[-.45,-.36],[-.85,-.38])
  const sheet=outline([-1.1,0],[1.1,0],[1.1,-1.7],[-1.1,-1.7])
  const sock=outline([-.14,0],[.14,0],[.14,-.55],[.38,-.62],[.36,-.8],[-.14,-.78])
  return [
    new Cloth('long red johns',johns,1.75,cloth('#c9202c',(c,s)=>{c.fillStyle='#fff3d9';for(let i=0;i<5;i++){c.beginPath();c.arc(s*.5,s*(.05+i*.085),s*.018,0,7);c.fill()}c.strokeStyle='#8e1019';c.lineWidth=s*.012;c.strokeRect(s*.40,s*.02,s*.2,s*.42)}),0),
    new Cloth('striped shirt',shirt,1.05,cloth('#f6f3ea',bars('#215a9c',7)),2,.55),
    new Cloth('spotted sheet',sheet,1.7,cloth('#f7f5ee',dots('#ff6fa5',6,.27)),4,.96),
    new Cloth('one sock',sock,.8,cloth('#f0a51e',bars('#7a4ed0',6)),5),
  ]
}

export class Hen {
  readonly root=new T.Group()
  private readonly wings:T.Group[]
  private readonly head:T.Group
  constructor(parent:T.Object3D,material:T.Material,colour:number) {
    this.root.name='Crash | hen'
    parent.add(this.root)
    const p=new Parts()
    p.oval(colour,[.155,.15,.21],[0,.27,.02],-.22)
    p.oval(colour,[.09,.14,.10],[0,.40,-.15],.35)
    p.profile(colour,.10,0,[[.10,.30],[.34,.56],[.27,.40],[.20,.24]],.03)
    for(const s of [-1,1]) {
      p.bar(beak,.012,[s*.06,.14,.02],[s*.07,.015,.02],6)
      for(const a of [-.5,0,.5])p.bar(beak,.009,[s*.07,.012,.02],[s*.07+Math.sin(a)*.07,.008,-.05],5)
    }
    p.finish(this.root,'Crash | hen',material).castShadow=true
    this.head=pivot(this.root,'Head',0,.50,-.18)
    const h=new Parts()
    h.oval(colour,[.062,.07,.07],[0,0,0])
    h.oval(comb,[.016,.05,.055],[0,.075,-.005])
    h.oval(comb,[.018,.04,.018],[0,-.06,-.06])
    h.bar(beak,.022,[0,0,-.06],[0,-.012,-.125],6,.003)
    for(const s of [-1,1])h.oval(0x101010,[.012,.014,.014],[s*.054,.018,-.028])
    h.finish(this.head,'Crash | hen head',material)
    this.wings=[-1,1].map(s=>{
      const w=pivot(this.root,'Wing',s*.12,.34,.0), f=new Parts()
      f.oval(colour,[.17,.022,.115],[s*.15,0,.03])
      f.oval(colour,[.10,.018,.075],[s*.29,0,.07])
      f.finish(w,'Crash | hen wing',material)
      return w
    })
  }
  /** flap 0 folded, 1 as if her life depended on it. */
  pose(t:number,flap:number,peck=0) {
    for(const [i,w] of this.wings.entries()) {
      const s=i?1:-1
      w.rotation.z=s*lerp(-1.25,.35+.95*Math.sin(t*31),flap)
      w.rotation.y=s*lerp(-1.0,0,flap)
    }
    this.head.position.z=-.18-.045*Math.max(0,Math.sin(t*7))*(1-flap)
    this.head.rotation.x=-1.2*peck
    this.head.position.y=.50-.24*peck
  }
}

function silhouette(kind:FlightKind):[number,number][] {
  if(kind==='plane')return [[-.55,.35],[.55,.35],[.95,1.05],[2.3,1.25],[2.3,1.5],[.9,1.6],[.62,2.35],[.42,2.95],[.14,3.0],[.12,4.0],[-.12,4.0],[-.14,3.0],[-.42,2.95],[-.62,2.35],[-.9,1.6],[-2.3,1.5],[-2.3,1.25],[-.95,1.05]]
  if(kind==='heli')return [[-.8,.2],[.8,.2],[1.35,.9],[1.4,1.9],[1.0,2.7],[.35,3.1],[.3,3.9],[-.3,3.9],[-.35,3.1],[-1.0,2.7],[-1.4,1.9],[-1.35,.9]]
  return [[-1.75,.12],[-.85,.12],[-.8,.6],[.8,.6],[.85,.12],[1.75,.12],[1.75,1.55],[1.3,1.7],[1.25,3.1],[.7,3.15],[.6,3.9],[-.6,3.9],[-.7,3.15],[-1.25,3.1],[-1.3,1.7],[-1.75,1.55]]
}

export const barn={wide:10,long:15,eave:4.7,ridge:8.0,door:6.4,lintel:4.3} as const
/** High up in the front, and wide enough for two who stand close together. */
export const hatch={from:4.95,to:6.72,wide:2.05,middle:5.84} as const
/** Flown through from +z to -z. */
export class CrashBarn {
  readonly root=new T.Group()
  readonly plug:T.Mesh
  readonly cock=new T.Group()
  readonly line=new T.Group()
  readonly cloths=washing()
  readonly hens:Hen[]=[]
  readonly roof=new T.Group()
  /** The whole front, hinged at its foot: it can come down in one piece, and has a hatch in it. */
  readonly front=new T.Group()
  constructor(kind:FlightKind) {
    const {wide,long,eave,ridge,door,lintel}=barn, w=wide/2
    this.line.name='Crash | washing'
    this.root.name='Crash | barn'
    const wall=libraryMaterial('corrugated',{paint:'#e6e0d0',side:T.DoubleSide}), roof=libraryMaterial('corrugated',{paint:'#a63428',side:T.DoubleSide}), planks=libraryMaterial('planks',{side:T.DoubleSide,color:0xb9a184})
    this.front.position.z=long/2
    this.front.name='Crash | front'
    this.root.add(this.front)
    const gable=(holes:T.Path[],z:number,material:T.Material,into:T.Group)=>{
      const s=outline([-w,0],[w,0],[w,eave],[0,ridge],[-w,eave])
      s.holes=holes
      const m=new T.Mesh(metreUV(new T.ExtrudeGeometry(s,{depth:.14,bevelEnabled:false}).translate(0,-.25,z-.07)),material)
      m.castShadow=m.receiveShadow=true
      m.name='Crash | gable'
      into.add(m)
      return m
    }
    const path=(p:[number,number][])=>new T.Path(p.map(([x,y])=>new T.Vector2(x,y+.25)))
    const d=door/2
    gable([path([[-d,.02],[d,.02],[d,lintel],[-d,lintel]]),path([[-hatch.wide/2,hatch.from],[hatch.wide/2,hatch.from],[hatch.wide/2,hatch.to],[-hatch.wide/2,hatch.to]])],0,wall,this.front)
    const hole=silhouette(kind)
    gable([path(hole)],-long/2,planks,this.root)
    // The bit of the back wall that the machine takes with it.
    this.plug=new T.Mesh(metreUV(new T.ExtrudeGeometry(outline(...hole),{depth:.12,bevelEnabled:false}).translate(0,0,-long/2-.06)),planks)
    this.plug.name='Crash | the shape in the wall'
    this.plug.castShadow=true
    this.root.add(this.plug)
    for(const s of [-1,1]) {
      const side=new T.Mesh(metreUV(new T.BoxGeometry(.14,eave+.25,long).translate(s*w,eave/2-.12,0)),wall)
      const slope=Math.hypot(w+.5,(ridge-eave)*(w+.5)/w), a=Math.atan2(ridge-eave,w)
      const slab=new T.Mesh(metreUV(new T.BoxGeometry(slope,.09,long+1)).translate(s*slope/2,0,0).rotateZ(-s*a).translate(0,ridge+.06,0),roof)
      side.castShadow=side.receiveShadow=slab.castShadow=slab.receiveShadow=true
      side.name=slab.name='Crash | barn sheet'
      this.root.add(side)
      this.roof.add(slab)
      // The leaves of the front door stand wide open.
      const leaf=new T.Mesh(metreUV(new T.BoxGeometry(door/2,lintel,.09)).translate(s*(door/2+door/4+.05),lintel/2,.16),libraryMaterial('planks',{color:0x7d9c8a}))
      leaf.castShadow=leaf.receiveShadow=true
      leaf.name='Crash | barn door'
      this.front.add(leaf)
    }
    this.root.add(this.roof)
    const p=new Parts()
    for(const s of [-1,1])for(let i=0;i<5;i++) {
      const z=-long/2+.6+i*(long-1.2)/4
      p.box(wood,[.2,eave,.2],[s*(w-.22),eave/2,z])
      p.bar(old,.10,[s*(w-.2),eave-.05,z],[0,ridge-.18,z],6)
      if(s>0)p.box(wood,[wide-.4,.2,.18],[0,eave,z])
    }
    p.box(old,[.2,.22,long],[0,ridge-.2,0])
    p.finish(this.root,'Crash | timber',plain(.86)).castShadow=true
    // Battens and cross on the open leaves, the frame of the opening and of the hatch above it.
    for(const s of [-1,1]) {
      const c=s*(door/2+door/4+.05), z=.23
      for(const y of [.3,lintel-.3])p.box(ivory,[door/2-.1,.16,.05],[c,y,z])
      p.bar(ivory,.075,[c-door/4+.15,.35,z],[c+door/4-.15,lintel-.35,z],4)
      p.box(ivory,[.16,lintel+.16,.24],[s*(door/2+.02),lintel/2,0])
      p.box(ivory,[.14,hatch.to-hatch.from+.1,.22],[s*(hatch.wide/2+.05),(hatch.from+hatch.to)/2,0])
    }
    p.box(ivory,[door+.3,.18,.24],[0,lintel+.02,0])
    for(const y of [hatch.from-.05,hatch.to+.05])p.box(ivory,[hatch.wide+.3,.14,.22],[0,y,0])
    p.finish(this.front,'Crash | front timber',plain(.86)).castShadow=true
    // The line, across the way of whoever comes in.
    const rope=new Parts()
    rope.pipe(0xd8d0bd,.018,Array.from({length:9},(_,i)=>{const u=i/8;return [lerp(-w+.3,w-.3,u),2.95-.5*Math.sin(u*Math.PI),0] as Point}))
    rope.finish(this.line,'Crash | washing line',plain(.9))
    this.line.position.z=-1.2
    this.root.add(this.line)
    this.cloths.forEach((c,i)=>{c.mesh.position.set([-1.5,.55,2.7,-3.1][i],2.5+.1*Math.abs(i-1),0);this.line.add(c.mesh)})
    this.weathercock()
    const material=plain(.8)
    for(let i=0;i<7;i++)this.hens.push(new Hen(this.root,material,[0xf6f1e4,0xb86a34,0xf6f1e4,0x2b2a2f,0xd99a55,0xf6f1e4,0xb86a34][i]))
  }
  private weathercock() {
    const p=new Parts()
    p.bar(steel,.03,[0,-.1,0],[0,1.0,0])
    p.box(steel,[.02,.03,1.0],[0,.42,0]);p.box(steel,[1.0,.03,.02],[0,.42,0])
    p.profile(gold,.05,0,[[.62,1.02],[.95,1.75],[.60,1.62],[.42,1.40],[.05,1.32],[-.22,1.62],[-.30,1.86],[-.42,1.84],[-.62,1.66],[-.44,1.60],[-.42,1.22],[-.20,1.0],[.18,.95]],.012)
    p.profile(comb,.06,0,[[-.22,1.82],[-.24,2.02],[-.32,1.92],[-.38,2.02],[-.44,1.90],[-.40,1.80]],.01)
    p.oval(0x111111,[.045,.03,.03],[0,1.73,-.36])
    p.finish(this.cock,'Crash | weathercock',plain(.35,.65)).castShadow=true
    this.cock.name='Crash | weathercock'
    this.root.add(this.cock)
    this.reset()
  }
  /** 0 it stands, 1 it lies before the barn as flat as the ground there allows. */
  fall(u:number,flat=Math.PI/2){this.front.rotation.x=u*flat}
  reset() {
    this.fall(0)
    this.plug.visible=true
    this.root.add(this.cock)
    this.cock.position.set(0,barn.ridge+.1,-barn.long/2+1.2)
    this.cock.rotation.set(0,.6,0)
    this.cock.scale.setScalar(1)
    this.root.add(this.line)
    this.cloths.forEach((c,i)=>{this.line.add(c.mesh);c.mesh.position.set([-1.5,.55,2.7,-3.1][i],2.5+.1*Math.abs(i-1),0);c.mesh.rotation.set(0,0,0);c.mesh.scale.setScalar(1);c.mesh.visible=true;c.wave(0,0)})
    this.roof.rotation.set(0,0,0)
    this.roof.position.set(0,0,0)
    this.hens.forEach((h,i)=>{h.root.position.set(-3.4+1.15*i,0,2.6-(i%3)*1.9);h.root.rotation.set(0,i*1.7,0);h.root.visible=true;h.pose(i,0);this.root.add(h.root)})
  }
}

/** A dome of loose hay. */
export function haystack(wide:number,high:number) {
  const dome=new T.SphereGeometry(1,44,20,0,tau,0,Math.PI*.55), p=dome.attributes.position
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i), a=Math.atan2(z,x), bump=1+.05*Math.sin(a*7+y*9)+.04*Math.sin(a*13-y*17)
    p.setXYZ(i,x*wide*bump,Math.max(-.2,y)*high*bump,z*wide*bump)
  }
  const mesh=new T.Mesh(metreUV(fastNormals(dome)),libraryMaterial('hay',{side:T.DoubleSide,color:new T.Color(1.02,.84,.50)}))
  mesh.name='Crash | haystack'
  mesh.castShadow=mesh.receiveShadow=true
  mesh.add(thatch(p,dome.attributes.normal,dome.index!,wide,high))
  return mesh
}
/** Straw that hangs down the outside, sticks out where it likes and lies about at the foot: no heap of hay has an edge. */
function thatch(p:T.BufferAttribute|T.InterleavedBufferAttribute,n:T.BufferAttribute|T.InterleavedBufferAttribute,index:T.BufferAttribute,wide:number,high:number) {
  const many=Math.round(1500*Math.sqrt(wide*high)), foot=Math.round(many*.16), total=many+foot, at=new Float32Array(total*9), way=new Float32Array(total*9), dye=new Float32Array(total*9)
  const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3(), up=new T.Vector3(), long=new T.Vector3(), side=new T.Vector3()
  let lot=.37
  const next=()=>lot=(lot*9301+.49297)%1
  const size=Math.pow(wide*high/4.4,.22)
  for(let i=0;i<total;i++) {
    if(i<many) {
      const f=3*Math.floor(next()*index.count/3), [i0,i1,i2]=[0,1,2].map(k=>index.getX(f+k)), u=Math.sqrt(next()), v=next()
      a.fromBufferAttribute(p,i0).multiplyScalar(1-u).addScaledVector(b.fromBufferAttribute(p,i1),u*(1-v)).addScaledVector(c.fromBufferAttribute(p,i2),u*v)
      up.fromBufferAttribute(n,i0).normalize()
      // Down the slope, more or less, and a few that never lay down.
      long.set(next()-.5,-.55-.6*next(),next()-.5).addScaledVector(up,-long.dot(up)).normalize().addScaledVector(up,next()<.14?.5+.7*next():.10+.20*next()).normalize()
    } else {
      const an=next()*tau, r=wide*(.96+.34*next()**2)
      a.set(Math.cos(an)*r,.03+.05*next(),Math.sin(an)*r);up.set(0,1,0)
      const turn=an+(next()-.5)*2.4
      long.set(Math.cos(turn),.05+.12*next(),Math.sin(turn)).normalize()
    }
    const l=(.22+.42*next())*size, w=(.011+.016*next())*size, tone=.62+.62*next(), green=next()<.12?.84:1
    side.crossVectors(long,up).normalize().multiplyScalar(w)
    b.copy(a).addScaledVector(long,l).addScaledVector(up,-l*.12*next())
    at.set([a.x-side.x,a.y-side.y,a.z-side.z,a.x+side.x,a.y+side.y,a.z+side.z,b.x,b.y,b.z],i*9)
    // Lit as the heap is where they lie, with a little of their own.
    up.addScaledVector(side,(next()-.5)*26).normalize()
    for(let k=0;k<3;k++){way.set([up.x,up.y,up.z],i*9+k*3);const t=tone*(k===2?1.18:.72);dye.set([.86*t*green,.66*t,.30*t],i*9+k*3)}
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(at,3));g.setAttribute('normal',new T.BufferAttribute(way,3));g.setAttribute('color',new T.BufferAttribute(dye,3))
  const straws=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.82,side:T.DoubleSide}))
  straws.name='Crash | straws'
  straws.receiveShadow=true
  return straws
}

/** Old snow in a gully, from the top of a path to its foot, with a lip at the end to jump off. */
export class SnowTongue {
  readonly root=new T.Group()
  readonly stack:T.Mesh
  private readonly geometry=new T.BufferGeometry()
  private static readonly rows=150
  private static readonly across=14
  constructor() {
    this.root.name='Crash | snow'
    const {rows,across}=SnowTongue, n=(rows+1)*(across+1), index:number[]=[]
    for(const name of ['position','normal'])this.geometry.setAttribute(name,new T.BufferAttribute(new Float32Array(3*n),3))
    for(let r=0;r<rows;r++)for(let c=0;c<across;c++) {
      const a=r*(across+1)+c, b=a+across+1
      index.push(a,a+1,b,b,a+1,b+1)
    }
    this.geometry.setIndex(index)
    const m=new T.Mesh(this.geometry,dressGround(new T.MeshStandardMaterial({color:0xffffff,roughness:.9,side:T.DoubleSide}),'snow'))
    m.name='Crash | old snow'
    m.frustumCulled=false
    m.receiveShadow=true
    this.root.add(m)
    this.stack=haystack(5.2,4.4)
    this.root.add(this.stack)
  }
  /** path: x and z from top to foot, evenly spaced. */
  lay(path:readonly {x:number,z:number}[],ground:Height,lip:number) {
    const {rows,across}=SnowTongue, p=this.geometry.attributes.position as T.BufferAttribute, last=path.length-1
    for(let r=0;r<=rows;r++) {
      const f=Math.min(1,r/(rows-1))*last, i=Math.min(last-1,Math.floor(f)), k=f-i, a=path[i], b=path[i+1], x=lerp(a.x,b.x,k), z=lerp(a.z,b.z,k), long=Math.hypot(b.x-a.x,b.z-a.z)||1
      const nx=-(b.z-a.z)/long, nz=(b.x-a.x)/long, u=Math.min(1,r/(rows-1)), grow=smoothstep(u,-.02,.10)
      // The two edges go their own ways, in long soft bays.
      const left=(8.5+4*u+2.1*Math.sin(r*.13)+1.1*Math.sin(r*.31+1))*grow, right=(8.5+4*u+2.0*Math.sin(r*.11+2)+1.2*Math.sin(r*.27+4))*grow, face=r===rows
      for(let c=0;c<=across;c++) {
        const s=c/across*2-1, out=s<0?s*left:s*right, px=x+nx*out, pz=z+nz*out, high=ground(px,pz)
        p.setXYZ(r*(across+1)+c,px,face?high-.5:high+this.deep(s)*smoothstep(u,0,.05)+this.lift(u,lip,last*long)*(1-s**4),pz)
      }
    }
    p.needsUpdate=true
    fastNormals(this.geometry)
    this.geometry.attributes.normal.needsUpdate=true
  }
  private deep(s:number){return .74*(1-s*s)*(1+.4*s*s)-.55*s**10}
  /** The jump at the end: how much higher the snow lies there. */
  lift(u:number,lip:number,long:number){const from=1-16/long;return u<from?0:lip*((u-from)/(1-from))**2}
  /** How high its middle lies over the ground. */
  over(u:number,lip:number,long:number){return this.deep(0)*smoothstep(u,0,.05)+this.lift(u,lip,long)}
}

/** The cloud between two places. A single picture before the lens, never a cut. */
export class CloudWipe {
  readonly mesh:T.Mesh<T.BufferGeometry,T.ShaderMaterial>
  constructor(light:string) {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
    const [bright,dark]=light==='sunset'?[[1.0,.70,.52],[.46,.34,.46]]:light==='aurora'?[[.16,.20,.30],[.04,.06,.11]]:light==='rain'?[[.55,.60,.65],[.30,.34,.39]]:[[.92,.95,.99],[.52,.62,.74]]
    this.mesh=new T.Mesh(g,new T.ShaderMaterial({name:'Crash | cloud',transparent:true,depthTest:false,depthWrite:false,toneMapped:false,
      uniforms:{much:{value:0},run:{value:0},shape:{value:1.78},bright:{value:new T.Vector3(...bright)},dark:{value:new T.Vector3(...dark)}},
      vertexShader:'varying vec2 at; void main(){at=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:/* glsl */`
        varying vec2 at;
        uniform float much, run, shape;
        uniform vec3 bright, dark;
        float toss(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
        float soft(vec2 p){vec2 i=floor(p),f=p-i;f*=f*(3.-2.*f);return mix(mix(toss(i),toss(i+vec2(1.,0.)),f.x),mix(toss(i+vec2(0.,1.)),toss(i+vec2(1.)),f.x),f.y);}
        float heap(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*soft(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.7;a*=.5;}return s;}
        void main(){
          vec2 p=vec2(at.x*shape,at.y);
          // Billows come out of the middle and go by on every side.
          float r=length(p), far=log(r+.12);
          vec2 q=p/max(r,.001)*1.7+vec2(1.1,.8)*(far*1.5-run*2.);
          float a=heap(q*1.3+7.), b=heap(p*1.4/(1.+run)+a*1.8+run*.7), n=mix(b,a,smoothstep(.15,.9,r));
          float dense=smoothstep(1.02-much*1.35,1.42-much*1.35,n+.16*r+.12);
          vec3 c=mix(dark,bright,smoothstep(.25,.78,n+.18*at.y));
          gl_FragColor=vec4(c,dense);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`}))
    this.mesh.name='Crash | cloud before the lens'
    this.mesh.frustumCulled=false
    this.mesh.renderOrder=9000
    this.mesh.visible=false
  }
  show(much:number,run:number,shape=1.78) {
    this.mesh.visible=much>.001
    const u=this.mesh.material.uniforms
    u.much.value=clamp(much,0,1);u.run.value=run;u.shape.value=shape
  }
}
