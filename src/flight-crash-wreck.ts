import * as T from 'three'
import { corners, fixed, HeavyBody, type Height } from './flight-crash-body'
import type { FlightKind } from './flight-craft'

// The machine that was really flown, cut into the parts it can lose: wings,
// tail, propeller, a wheel, the hood. Every part keeps its own shape and paint.
// Where it tore there is a ragged lip of bare metal and a dark inside.
// Cut once behind the loading screen; a film only moves the parts.

export type PartName='body'|'wingL'|'wingR'|'tail'|'spin'|'wheel'|'glass'
type Side=readonly [axis:'x'|'y'|'z',sign:1|-1,at:number]
interface Cut { readonly part:PartName, readonly keep:readonly Side[] }
const cuts:Record<FlightKind,readonly Cut[]>={
  plane:[{part:'wingL',keep:[['x',-1,-1.5]]},{part:'wingR',keep:[['x',1,1.5]]},{part:'tail',keep:[['z',1,4.9]]}],
  heli:[{part:'wingL',keep:[['y',-1,.5],['x',-1,0]]},{part:'wingR',keep:[['y',-1,.5]]},{part:'tail',keep:[['z',1,2.5]]}],
  haywing:[{part:'wingL',keep:[['x',-1,-1.32]]},{part:'wingR',keep:[['x',1,1.32]]},{part:'tail',keep:[['z',1,1.84]]}],
}
// Whole assemblies that come off as they are.
const whole:Record<FlightKind,Partial<Record<string,PartName>>>={
  plane:{Propeller:'spin','Gear port':'wheel','Hood front':'glass','Hood rear':'glass','Windscreen and mid glazing':'glass'},
  heli:{'Main rotor':'spin',Lamp:'wheel'},
  haywing:{'Cabin glazing':'glass'},
}
const skipped=/Exhaust|puff|burst|lamps|disc|blur|streamer|locator|Gear starboard|Hook/i

/** The corners of a mesh as plain numbers, one triangle after another. */
interface Soup { readonly names:readonly string[], readonly sizes:readonly number[], readonly stride:number, data:number[] }
function soup(mesh:T.Mesh,into:T.Matrix4):Soup {
  const g=mesh.geometry, names=Object.keys(g.attributes).filter(n=>!(g.attributes[n] as T.InterleavedBufferAttribute).isInterleavedBufferAttribute)
  const sizes=names.map(n=>g.attributes[n].itemSize), stride=sizes.reduce((a,b)=>a+b,0), data:number[]=[], turned=new T.Matrix3().getNormalMatrix(into), v=new T.Vector3()
  const count=g.index?.count??g.attributes.position.count
  for(let k=0;k<count;k++) {
    const i=g.index?g.index.getX(k):k
    for(const [j,name] of names.entries()) {
      const a=g.attributes[name]
      if(name==='position'||name==='normal') {
        v.fromBufferAttribute(a,i)
        if(name==='position')v.applyMatrix4(into)
        else v.applyMatrix3(turned).normalize()
        data.push(v.x,v.y,v.z)
      } else for(let c=0;c<sizes[j];c++)data.push(a.getComponent(i,c))
    }
  }
  return {names,sizes,stride,data}
}
/** Splits every triangle at a plane. Returns what lies on the wanted side and leaves the rest; torn gets the edge of the cut. */
function split(s:Soup,[axis,sign,at]:Side,torn:number[]):number[] {
  const {stride,data}=s, off=s.sizes.slice(0,s.names.indexOf('position')).reduce((a,b)=>a+b,0)+'xyz'.indexOf(axis), base=off-'xyz'.indexOf(axis)
  const inside:number[]=[], rest:number[]=[]
  const far=(k:number)=>sign*(data[k*stride+off]-at)
  for(let t=0;t<data.length/stride;t+=3) {
    const d=[far(t),far(t+1),far(t+2)], n=d.filter(x=>x>0).length
    if(n===0||n===3) {
      const to=n?inside:rest
      for(let k=t*stride;k<(t+3)*stride;k++)to.push(data[k])
      continue
    }
    const corner=(k:number)=>data.slice((t+k)*stride,(t+k+1)*stride), one=d.findIndex(x=>(x>0)===(n===1)), a=one, b=(one+1)%3, c=(one+2)%3
    const between=(i:number,j:number)=>{const u=d[i]/(d[i]-d[j]), p=corner(i), q=corner(j);return p.map((x,k)=>x+(q[k]-x)*u)}
    const A=corner(a), B=corner(b), C=corner(c), ab=between(a,b), ac=between(a,c)
    const [mine,others]=n===1?[inside,rest]:[rest,inside]
    mine.push(...A,...ab,...ac)
    others.push(...ab,...B,...C,...ab,...C,...ac)
    torn.push(ab[base],ab[base+1],ab[base+2],ac[base],ac[base+1],ac[base+2])
  }
  s.data=rest
  return inside
}
function geometry({names,sizes,stride}:Soup,data:readonly number[]) {
  const g=new T.BufferGeometry(), n=data.length/stride
  let from=0
  for(const [j,name] of names.entries()) {
    const size=sizes[j], to=new Float32Array(n*size)
    for(let i=0;i<n;i++)for(let c=0;c<size;c++)to[i*size+c]=data[i*stride+from+c]
    g.setAttribute(name,new T.BufferAttribute(to,size))
    from+=size
  }
  return g
}
// A ragged lip along the cut and a dark wall a little way in.
function wound(torn:readonly number[],[axis,sign]:Side,out:number) {
  const n=torn.length/6
  if(!n)return
  const position:number[]=[], colour:number[]=[], k='xyz'.indexOf(axis)
  // Every tube and every spar that was cut has a wound of its own.
  const up=Array.from({length:n},(_,i)=>i), top=(i:number):number=>{while(up[i]!==i)i=up[i]=up[up[i]];return i}, met=new Map<string,number>()
  for(let i=0;i<2*n;i++) {
    const key=torn.slice(3*i,3*i+3).map(x=>Math.round(x*400)).join(), other=met.get(key)
    if(other===undefined)met.set(key,i>>1)
    else up[top(i>>1)]=top(other)
  }
  const mids=new Map<number,{mid:number[],n:number,wide:number}>()
  for(let i=0;i<n;i++) {
    let w=mids.get(top(i))
    if(!w)mids.set(top(i),w={mid:[0,0,0],n:0,wide:0})
    for(let j=0;j<6;j++)w.mid[j%3]+=torn[6*i+j]/2
    w.n++
  }
  for(const w of mids.values())w.mid=w.mid.map(x=>x/w.n)
  for(let i=0;i<n;i++){const w=mids.get(top(i))!;w.wide=Math.max(w.wide,Math.hypot(torn[6*i]-w.mid[0],torn[6*i+1]-w.mid[1],torn[6*i+2]-w.mid[2]))}
  const put=(p:readonly number[],c:readonly number[])=>{position.push(...p);colour.push(...c)}
  const bright=[.52,.55,.58], dull=[.16,.165,.18], dark=[.012,.013,.016]
  for(let i=0;i<n;i++) {
    const {mid,wide}=mids.get(top(i))!, long=Math.min(1,wide*2.2)
    const a=torn.slice(6*i,6*i+3), b=torn.slice(6*i+3,6*i+6), lot=(Math.sin(i*12.9898+a[1]*78.2)*43758.5453)%1
    const tip=a.map((v,j)=>(v+b[j])/2+(mid[j]-(v+b[j])/2)*(.05+.16*Math.abs(lot)))
    tip[k]+=out*(.05+.17*Math.abs(lot))*long
    put(a,dull);put(b,dull);put(tip,bright)
    const deep=[...mid]
    deep[k]-=out*.16*long
    put(a,dull);put(b,dull);put(deep,dark)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colour,3))
  const normal=new Float32Array(position.length)
  for(let i=0;i<normal.length;i+=3)normal[i+k]=out*sign>0?sign:-sign
  g.setAttribute('normal',new T.BufferAttribute(normal,3))
  return g
}

// The blades of a running propeller are drawn as noise that thins out; a wreck wants them solid.
const solid=new Map<T.Material,T.Material>()
function opaque(material:T.Material) {
  if(!material.alphaHash)return material
  let own=solid.get(material)
  if(!own){own=material.clone();own.alphaHash=false;own.opacity=1;own.transparent=false;solid.set(material,own)}
  return own
}
const v=new T.Vector3(), m=new T.Matrix4(), swing=new T.Euler(0,0,0,'YXZ')
export class LoosePart {
  /** Its own middle is the middle of the group. */
  readonly group=new T.Group()
  readonly home=new T.Vector3()
  readonly half=new T.Vector3()
  body?:HeavyBody
  private left=0
  /** 1 upright and spinning as a propeller does, for whoever draws it. */
  turning=0
  settled=0
  /** Left behind in another place altogether. */
  away=false
  constructor(readonly name:PartName){this.group.name='Crash | '+name}
  /** Live, on its own way, until it lies still. Calls hit for every real blow. */
  step(dt:number,ground:Height,hit?:(part:LoosePart,hard:number)=>void,more?:Parameters<HeavyBody['step']>[1]) {
    const {body}=this
    if(!body)return
    this.left=Math.min(.12,this.left+dt)
    let worst=0
    for(;this.left>=fixed;this.left-=fixed) {
      if(this.settled>.7)continue
      body.step(ground,more)
      worst=Math.max(worst,body.hardest)
      this.settled=body.touching>2&&body.v.lengthSq()<.03&&body.w.lengthSq()<.05?this.settled+fixed:0
    }
    if(worst>1.6)hit?.(this,worst)
    this.group.position.copy(body.p)
    this.group.quaternion.copy(body.q)
  }
}

export class Wreck {
  readonly root=new T.Group()
  /** The machine while it hangs together: its middle is the middle of this group. */
  readonly frame=new T.Group()
  readonly middle=new T.Vector3()
  /** Half its size without wings and tail. */
  readonly half=new T.Vector3()
  readonly parts=new Map<PartName,LoosePart>()
  /** Where the two heads were, seen from the middle: who flies first. */
  readonly heads:T.Vector3[]=[]
  private readonly torn:[PartName,T.Mesh][]=[]
  private spinning=0
  constructor(model:T.Object3D,readonly kind:FlightKind) {
    this.root.name='Crash | the machine'
    this.root.visible=false
    this.root.add(this.frame)
    const airframe=model.getObjectByName('Airframe'), kept=airframe&&{q:airframe.quaternion.clone(),y:airframe.position.y}
    airframe?.rotation.set(0,0,0)
    model.updateMatrixWorld(true)
    const into=new T.Matrix4().copy(model.matrixWorld).invert(), pieces=new Map<PartName,{g:T.BufferGeometry,m:T.Material,of?:PartName}[]>()
    const add=(part:PartName,g:T.BufferGeometry,material:T.Material,of?:PartName)=>{pieces.set(part,[...pieces.get(part)??[],{g,m:material,of}])}
    const lip=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.48,metalness:.55})
    const visit=(o:T.Object3D,as?:PartName)=>{
      if(o.name==='Flight deck'||o.name==='Pilot head') {
        o.traverse(h=>{if(h.name==='Pilot head')this.heads.push(v.setFromMatrixPosition(h.matrixWorld).applyMatrix4(into).clone().add(new T.Vector3(0,.2,0)))})
        return
      }
      as=whole[kind][o.name]??as
      if(o instanceof T.Mesh&&!(o instanceof T.InstancedMesh)&&!skipped.test(o.name)&&!Array.isArray(o.material)) {
        const s=soup(o,m.multiplyMatrices(into,o.matrixWorld)), material=opaque(o.material as T.Material)
        if(as)add(as,geometry(s,s.data),material)
        else {
          const solid=!material.transparent
          for(const {part,keep} of cuts[kind]) {
            const torn:number[]=[]
            let got=split(s,keep[0],torn)
            for(const side of keep.slice(1)) {
              const more:Soup={...s,data:got}
              got=split(more,side,[])
              s.data=s.data.concat(more.data)
            }
            if(got.length)add(part,geometry(s,got),material)
            if(solid&&torn.length>12) {
              const mine=wound(torn,keep[0],-keep[0][1]), other=wound(torn,keep[0],keep[0][1])
              if(mine)add(part,mine,lip,part)
              if(other)add('body',other,lip,part)
            }
          }
          if(s.data.length)add('body',geometry(s,s.data),material)
        }
      }
      for(const child of o.children)if(!skipped.test(child.name)||child.name==='')visit(child,as)
    }
    visit(model)
    if(airframe&&kept){airframe.quaternion.copy(kept.q);airframe.position.y=kept.y;airframe.updateMatrixWorld(true)}
    const box=new T.Box3(), total=new T.Box3()
    for(const {g} of pieces.get('body')??[]){g.computeBoundingBox();total.union(g.boundingBox!)}
    total.getCenter(this.middle)
    total.getSize(this.half).multiplyScalar(.5)
    this.middle.x=0
    for(const [name,list] of pieces) {
      const part=new LoosePart(name)
      box.makeEmpty()
      for(const {g} of list){g.computeBoundingBox();box.union(g.boundingBox!)}
      box.getCenter(part.home)
      box.getSize(part.half).multiplyScalar(.5)
      if(name==='body')part.home.copy(this.middle)
      if(name==='spin'){part.home.x=0;if(kind==='plane')part.home.y=2.41}
      for(const {g,m:material,of} of list) {
        g.translate(-part.home.x,-part.home.y,-part.home.z)
        g.computeBoundingSphere()
        const mesh=new T.Mesh(g,material)
        mesh.name='Crash | '+name
        mesh.castShadow=!material.transparent
        mesh.receiveShadow=true
        // The torn edge shows once the part has gone.
        if(of){mesh.visible=false;this.torn.push([of,mesh])}
        part.group.add(mesh)
      }
      part.home.sub(this.middle)
      this.parts.set(name,part)
      this.frame.add(part.group)
    }
    for(const head of this.heads)head.sub(this.middle)
    this.heads.sort((a,b)=>a.z-b.z||a.x-b.x)
    this.whole()
  }
  part(name:PartName){return this.parts.get(name)}
  /** Everything back in its place. */
  whole() {
    for(const part of this.parts.values()) {
      part.body=undefined
      part.away=false
      part.settled=part.turning=0
      part.group.visible=part.name!=='wheel'||this.kind==='heli'
      part.group.scale.setScalar(1)
      this.frame.add(part.group)
      part.group.position.copy(part.home)
      part.group.quaternion.identity()
    }
    this.spinning=0
    for(const [,mesh] of this.torn)mesh.visible=false
  }
  /** It comes off and goes its own way, with the speed it had there and some of its own. */
  lose(name:PartName,velocity:T.Vector3,extra:T.Vector3,spin:T.Vector3,ways:{air?:number,calm?:number,grip?:number}={}) {
    const part=this.parts.get(name)
    if(!part||part.body||part.away)return
    this.frame.updateMatrixWorld(true)
    part.group.visible=true
    for(const [of,mesh] of this.torn)if(of===name)mesh.visible=true
    part.group.matrixWorld.decompose(part.group.position,part.group.quaternion,part.group.scale)
    this.root.updateMatrixWorld(true)
    this.root.add(part.group)
    const round=name==='wheel'||name==='spin'&&this.kind==='plane'
    const half={x:Math.max(.12,part.half.x),y:Math.max(.12,part.half.y),z:Math.max(.12,part.half.z)}
    const touches=round?Array.from({length:10},(_,i)=>{const a=i*Math.PI/5,r=Math.max(half.y,name==='wheel'?half.z:half.x);return {at:name==='wheel'?new T.Vector3(0,Math.cos(a)*r,Math.sin(a)*r):new T.Vector3(Math.sin(a)*r,Math.cos(a)*r,0),grip:.35}}):corners(half,ways.grip??.6)
    const body=part.body=new HeavyBody(touches,half,{stiff:420,damp:13,air:ways.air??.12,calm:ways.calm??.5})
    body.p.copy(part.group.position)
    body.q.copy(part.group.quaternion)
    body.v.copy(velocity).add(extra)
    body.w.copy(spin)
    return part
  }
  /** A part that still hangs on by its joint swings there: tail and wings. */
  wag(name:PartName,side:number,up=0) {
    const part=this.parts.get(name)
    if(!part||part.body)return
    const {home,half,group}=part
    v.set(name==='wingL'?half.x:name==='wingR'?-half.x:0,0,name==='tail'?-half.z:0)
    group.quaternion.setFromEuler(swing.set(up,side,0))
    group.position.copy(home).add(v).sub(v.applyQuaternion(group.quaternion))
  }
  lost(name:PartName){return !!this.parts.get(name)?.body}
  /** It came off somewhere else, some time ago. */
  without(name:PartName) {
    const part=this.parts.get(name)
    if(!part)return
    part.away=true
    part.group.visible=false
    for(const [of,mesh] of this.torn)if(of===name)mesh.visible=mesh.parent!==part.group
  }
  /** The lever has stopped the rotor: nobody leaps out under blades that turn. */
  braked=false
  /** Propeller or rotor, turns a second. The four blades of the rotor only so fast that the eye follows them. */
  spin(dt:number,rate:number) {
    this.spinning+=(this.kind==='heli'?this.braked?0:Math.min(2.3,rate):rate)*dt*Math.PI*2
    const part=this.parts.get('spin')
    if(!part||part.body)return
    if(this.kind==='heli')part.group.rotation.set(0,this.spinning,0)
    else part.group.rotation.set(0,0,this.spinning)
  }
}
