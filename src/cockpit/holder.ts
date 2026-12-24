import * as T from 'three'
import { itemKinds, type ItemKind } from '../item-core'
import { farmKinds, farmModel, type FarmKind } from '../item-farm-models'
import { homeModel, type HomeModel } from '../item-home-models'
import { build, type ItemModel, type ModelKind } from '../item-models'
import type { Bench } from './bench'
import { onDash } from './daylight'
import { signOf, type Pockets } from './signals'
import { alloy, enamel, gloss, mix, shell, through, Trim, type P, type Stuff } from './trim'

// The thing one holds stands on the dash as a toy of itself, in a sprung cup
// with a ring of light: blue guards, red attacks, yellow makes fast. What
// comes after it waits beside it. Nobody has to look away from the road.

const home:readonly ItemKind[]=['balebomb','wave','jet'], farm:readonly string[]=farmKinds
const about:Partial<Record<ItemKind,'guard'|'attack'|'speed'>>={ shield:'guard', turbo:'speed', ride:'speed', wave:'speed', jet:'speed', jumper:'guard', umbrella:'guard', balloon:'guard', elf:'guard', geyser:'guard' }
/** Which part of a mount says what it is, and how it is turned. The others are its rails. */
const poses:Partial<Record<ItemKind,{turn?:P, tall?:number}>>={ bazooka:{turn:[.12,.62,0]}, homing:{turn:[.12,.62,0]}, gatling:{turn:[.12,.62,0]}, turbo:{turn:[.10,2.5,0]}, ride:{turn:[.2,.7,.25]}, firework:{turn:[.1,.6,.2]}, jet:{turn:[.12,2.5,0]}, mine:{turn:[.35,.4,0]}, shield:{turn:[.05,.35,0]}, shockwave:{turn:[.1,.4,0]}, balebomb:{turn:[.2,.6,0]}, wave:{turn:[.1,.7,0]} }

const merged=new Map<string,T.BufferGeometry>()
/** A thing without a model of its own comes as a parcel. */
function parcel() {
  const t=new Trim(), red=enamel(0xe0263c), gold=enamel(0xffc42e)
  t.block(red,[0,.40,0],[.78,.70,.78],.05)
  t.block(red,[0,.80,0],[.86,.16,.86],.04)
  for (const [x,z] of [[.18,.80],[.80,.18]] as const) t.block(gold,[0,.42,0],[x,.84,z],.02)
  for (const s of [-1,1]) t.tube(gold,through([[0,.88,0],[s*.16,1.06,0],[s*.30,.98,0],[s*.16,.88,.02],[0,.88,0]]),.035,20,8,[0,0,1])
  const g=t.geometry(), place=g.attributes.place as T.BufferAttribute
  for (let i=0;i<place.count;i++) place.setX(i,onDash)
  return g
}
/** The model of an item as one piece of trim, a hand high, its foot at the origin. Made once and kept for all races. */
export function toyOf(name:string):T.BufferGeometry {
  const known=merged.get(name)
  if (known) return known
  const kind=itemKinds.find(k=>k===name)
  if (!kind) { const g=parcel(); merged.set(name,g); return g }
  const model:ItemModel=home.includes(kind) ? homeModel(kind as HomeModel) : farm.includes(kind) ? farmModel(kind as FarmKind) : build(kind as ModelKind)
  // The guard lies flat on the roof until it is needed: its toy shows it open, or nobody would know it.
  model.animate(0,kind==='shield' ? 1 : 0,3)
  model.root.updateMatrixWorld(true)
  const at:number[]=[], facing:number[]=[], paint:number[]=[], trim:number[]=[], index:number[]=[], p=new T.Vector3(), n=new T.Vector3(), turn=new T.Matrix3()
  const pose=new T.Matrix4().makeRotationFromEuler(new T.Euler(...(poses[kind]?.turn ?? [.1,.5,0]) as [number,number,number],'XYZ')), place=new T.Matrix4()
  // A pair would only make each of them smaller: one is enough to know it by.
  const one=kind==='turbo' || kind==='jet' || kind==='gatling' ? model.anchors.right : farm.includes(kind) || kind==='shield' ? model.anchors.left : undefined
  ;(one ?? model.root).traverseVisible(o=>{
    if (!(o instanceof T.Mesh) || (o.material as T.Material).transparent) return
    const g=o.geometry as T.BufferGeometry, {position,normal,color,coat}=g.attributes, first=at.length/3
    if (!position || !color) return
    place.multiplyMatrices(pose,o.matrixWorld)
    turn.getNormalMatrix(place)
    for (let i=0;i<position.count;i++) {
      p.fromBufferAttribute(position,i).applyMatrix4(place); at.push(p.x,p.y,p.z)
      if (normal) n.fromBufferAttribute(normal,i).applyMatrix3(turn).normalize(); else n.set(0,1,0)
      facing.push(n.x,n.y,n.z)
      paint.push(color.getX(i),color.getY(i),color.getZ(i))
      // Flat enamel has its light painted in, so on the smaller settings it shines a little by itself.
      if (coat) trim.push(coat.getX(i),coat.getY(i),coat.getZ(i),0); else trim.push(.45,0,.35,0)
    }
    if (g.index) for (let i=0;i<g.index.count;i++) index.push(first+g.index.getX(i))
    else for (let i=0;i<position.count;i++) index.push(first+i)
    if (place.determinant()<0) for (let i=index.length-(g.index?.count ?? position.count);i<index.length;i+=3) { const swap=index[i]; index[i]=index[i+1]; index[i+1]=swap }
  })
  model.dispose()
  const box=new T.Box3().setFromArray(at), size=box.getSize(p), k=1/Math.max(size.x*.92,size.y,size.z*.60), mx=(box.min.x+box.max.x)/2, mz=(box.min.z+box.max.z)/2, y0=box.min.y
  for (let i=0;i<at.length;i+=3) { at[i]=(at[i]-mx)*k; at[i+1]=(at[i+1]-y0)*k; at[i+2]=(at[i+2]-mz)*k }
  const g=new T.BufferGeometry(), count=at.length/3, skin=new Float32Array(4*count), where=new Float32Array(2*count)
  for (let i=0;i<count;i++) { where[2*i]=onDash; where[2*i+1]=mix(.55,1,Math.min(1,at[3*i+1]*2.2)) }
  g.setAttribute('position',new T.Float32BufferAttribute(at,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(facing,3))
  g.setAttribute('color',new T.Float32BufferAttribute(paint,3))
  g.setAttribute('trim',new T.Float32BufferAttribute(trim,4))
  g.setAttribute('skin',new T.BufferAttribute(skin,4))
  g.setAttribute('place',new T.BufferAttribute(where,2))
  g.setIndex(index)
  g.computeBoundingSphere()
  merged.set(kind,g)
  return g
}

const seats=[{x:0,y:.020,z:0,s:1},{x:.068,y:.006,z:-.052,s:.46},{x:.090,y:.006,z:.012,s:.40}] as const

export class Holder {
  readonly root=new T.Group()
  private readonly toys:T.Mesh[]=[]
  private readonly pops:{at:number,v:number,kind:string|null}[]=[]
  private spin=0
  private flip=0

  /** at is the foot of the cup, high the height of the toy. side: on which side the waiting ones stand, 1 right or -1 left. */
  constructor(private readonly bench:Bench, at:P, private readonly high=.085, side=1, lean=0, parent:T.Object3D=bench.root) {
    const {root}=this
    root.name='Item holder'
    root.position.set(...at)
    root.rotation.y=lean
    parent.add(root)
    bench.add('Item holder',t=>{
      const up=new T.Matrix4().makeRotationX(-Math.PI/2), black=shell(0x121316,.45), ring:Stuff[]=(['guard','attack','speed'] as const).map((n,i)=>({paint:[0x2fb8ff,0xff3020,0xffc21e][i],rough:.3,glow:10+signOf(n)}))
      t.turn(up,48,[[-.004,.038],[.002,.038,black],[.005,.0355,black],[.0052,.034,alloy(0xb9bfc7,.25)],[.0075,.0325,alloy(0xb9bfc7,.25)],[.0075,.020,gloss(0x0a0b0d)],[.0060,0,gloss(0x0a0b0d)]])
      // Three rings, one for what each kind of thing does.
      ring.forEach((s,i)=>t.turn(up,48,[[.0076,.0318-i*.0034],[.0088,.0312-i*.0034,s],[.0088,.0298-i*.0034,s],[.0076,.0292-i*.0034,s]]))
      // The spring it stands on.
      t.tube(alloy(0xd9dee4,.2),k=>[Math.cos(k*22)*.0125,.0075+.0125*k,Math.sin(k*22)*.0125],.0012,60,6,[0,1,0])
      for (const [i,s] of seats.entries()) if (i) t.turn(new T.Matrix4().makeRotationX(-Math.PI/2).setPosition(s.x*side,0,s.z),28,[[-.004,.021-.003*i],[.002,.021-.003*i,black],[.0035,.019-.003*i,black],[.0035,0,gloss(0x0a0b0d)]])
      for (const s of seats.slice(1)) t.tube(black,through([[0,.000,0],[s.x*side*.5,-.001,s.z*.5],[s.x*side,-.001,s.z]]),.0045,8,8,[0,1,0])
    },root,'free')
    for (const s of seats) {
      const mesh=new T.Mesh(bench.own(new T.BufferGeometry()),bench.trim)
      mesh.name='Item on the dash'
      mesh.frustumCulled=false
      mesh.visible=false
      mesh.position.set(s.x*side,s.y,s.z)
      root.add(mesh)
      this.toys.push(mesh)
      this.pops.push({at:0,v:0,kind:null})
    }
  }

  /** Everything the deck of a track can deal, ready before the start. */
  stock(kinds:readonly ItemKind[]) { this.deck=kinds; for (const k of kinds) toyOf(k) }
  private deck:readonly ItemKind[]=[]

  update(dt:number, p:Pockets, clock:number) {
    this.spin+=dt
    const {signs}=this.bench.light, {deck}=this, rolling=p.rolling>0 && deck.length>0
    if (rolling) this.flip+=dt*(p.rolling>.5 ? 14 : 7)
    const lit=[0,0,0]
    this.toys.forEach((mesh,i)=>{
      const pop=this.pops[i]
      let kind:string|null=p.kinds[i] ?? null
      if (i===0 && rolling) kind=deck[Math.floor(this.flip)%deck.length]
      if (kind!==pop.kind) {
        if (kind) { mesh.geometry=toyOf(kind); if (!pop.kind || !(i===0 && rolling)) pop.v+=kind && !pop.kind ? 0 : 3.2 }
        pop.kind=kind
      }
      // It springs up into its cup and drops away once it is used.
      const step=Math.min(dt,1/20)/2
      for (let k=0;k<2;k++) { pop.v+=(((kind ? 1 : 0)-pop.at)*260-pop.v*(kind ? 15 : 34))*step; pop.at+=pop.v*step }
      if (!kind && pop.at<.02) { pop.at=0; pop.v=0 }
      mesh.visible=pop.at>.02
      const s=seats[i].s*this.high*Math.max(.001,pop.at)
      mesh.scale.set(s*(2-Math.min(1.25,Math.max(.75,pop.at))),s,s*(2-Math.min(1.25,Math.max(.75,pop.at))))
      mesh.rotation.y=i===0 ? (rolling ? this.flip*1.1 : .22*Math.sin(this.spin*1.3)) : .3
      mesh.position.y=seats[i].y+(i===0 ? .0035*Math.sin(this.spin*2.6)*Math.min(1,pop.at) : 0)
      if (i===0 && kind) lit[['guard','attack','speed'].indexOf(about[kind as ItemKind] ?? 'attack')]=rolling ? .5+.5*Math.sin(clock*40+this.flip) : .82+.18*Math.sin(clock*5)
    })
    lit.forEach((v,i)=>{ const o=signOf('guard')+i; signs.value[o]+=(v-signs.value[o])*(1-Math.exp(-dt*18)) })
  }
  reset() { for (const p of this.pops) { p.at=p.v=0; p.kind=null } for (const t of this.toys) t.visible=false; }
}
