import * as T from 'three'
import { amp } from './item-core'
import { cranePull, magnet, magnetShot } from './item-crane'
import { defenceFx } from './item-defence-fx'
import { chickShot, eggSize } from './item-egg'
import { farmModel, type FarmKind } from './item-farm-models'
import { ironR, worldModel, type WorldPart } from './item-farm-world'
import { flightFrame, flightStill, waffleTime } from './item-flight'
import { grains } from './flames'
import { geyserTime } from './item-geyser'
import { InstancedModel } from './item-mine-show'
import { bodyBox } from './item-mounts'
import { hoverClock, hoverLife, hoverPhase, type Hover } from './item-pursuit'
import { running } from './item-seam'
import type { BlastView, CarView, FrameView, ItemShow, ShotView, ShowLayer } from './item-show'
import { fanLength, puddleShot, slurryTime } from './item-slurry'
import { iron } from './item-waffle'
import type { ItemEvent, ItemShot, ItemState } from './race-items'

// The ten farm jokes on the road. Everything here is read off the shot, the
// event or the car of this instant; what a car wears remembers only since when.

// ---- What is drawn many times over ------------------------------------------

const rooms:Readonly<Record<WorldPart,number>>={egg:8,eggCracked:8,shell:16,chick:8,puddle:14,lump:170,ironLid:4,ironBase:4,bakedCar:4,
  drone:4,blades:16,magnet:4,rope:16,ram:4,umbrella:8,balloon:6,jumper:6,jumperTall:4,sleeve:12,bobble:6,pool:6,plume:4,hiddenOne:12}
// What throws a shadow one can read on the road.
const heavy:readonly WorldPart[]=['egg','eggCracked','ironLid','ironBase','drone','ram','chick','balloon','umbrella','bakedCar','jumper','jumperTall']
const parts:Readonly<Record<FarmKind,readonly WorldPart[]>>={egg:['egg','eggCracked','shell','chick'],slurry:['puddle','lump'],waffle:['ironLid','ironBase','bakedCar'],
  crane:['drone','blades','magnet'],ram:['ram'],jumper:['jumper','jumperTall','sleeve','bobble'],umbrella:['umbrella'],balloon:['balloon','rope'],elf:['hiddenOne'],geyser:['pool','plume']}
/** All of them, in the order the shows hang them up. */
export const farmParts=():readonly WorldPart[]=>order.flatMap(kind=>[...parts[kind],...(kind==='crane' ? ['rope' as const] : [])])

class Paper {
  readonly mesh:T.InstancedMesh
  constructor(readonly room:number, parent:T.Object3D) {
    const chip=new T.PlaneGeometry(.10,.17)
    this.mesh=new T.InstancedMesh(chip,new T.MeshBasicMaterial({name:'Farm confetti',toneMapped:false,side:T.DoubleSide}),room)
    this.mesh.name='Farm confetti'
    this.mesh.frustumCulled=false
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(room*3),3).setUsage(T.DynamicDrawUsage)
    this.reset()
    parent.add(this.mesh)
  }
  reset() {this.mesh.count=0;this.mesh.visible=false}
  add(at:T.Matrix4, color:number) {
    const i=this.mesh.count
    if(i>=this.room)return
    this.mesh.setMatrixAt(i,at)
    this.mesh.setColorAt(i,tint.setHex(color))
    this.mesh.count=i+1
    this.mesh.visible=true
    this.mesh.instanceMatrix.needsUpdate=this.mesh.instanceColor!.needsUpdate=true
  }
}

const order:readonly FarmKind[]=['egg','slurry','waffle','crane','ram','jumper','umbrella','balloon','elf','geyser']
// What a car wears: since when, until when, and its last knock, by the view's clock.
interface Seen {root?:T.Object3D; on:Float64Array; off:Float64Array; knock:Float64Array; live:Uint8Array; box?:T.Box3; lag:T.Vector3; last:number}
interface Farm {pools:Map<WorldPart,InstancedModel>; paper:Paper; cars:Seen[][]; frame:number}
const farms=new WeakMap<object,Farm>()
const seats=16
const newSeen=():Seen=>({on:new Float64Array(10).fill(-99),off:new Float64Array(10).fill(-99),knock:new Float64Array(10).fill(-99),live:new Uint8Array(10),lag:new T.Vector3(),last:-99})
function farm(layer:ShowLayer) {
  let f=farms.get(layer)
  if(!f)farms.set(layer,f={pools:new Map(),paper:new Paper(150,layer.root),cars:[[],[],[],[]],frame:-1})
  return f
}
function make(layer:ShowLayer, kind:FarmKind) {
  const {pools}=farm(layer)
  for(const part of [...parts[kind],...(kind==='crane' ? ['rope' as const] : [])])if(!pools.has(part))
    pools.set(part,new InstancedModel(()=>worldModel(part),rooms[part],'Farm',layer.root,heavy.includes(part)))
  defenceFx(layer)
}
function clear(view:FrameView, kind:FarmKind) {
  const f=farm(view.layer)
  for(const part of parts[kind])f.pools.get(part)?.reset()
  if(kind==='egg'){f.paper.reset();f.pools.get('rope')?.reset()}
  defenceFx(view.layer).begin()
}
const seen=(view:{layer:ShowLayer,seat:number}, index:number)=>{
  const row=farm(view.layer).cars[view.seat] ?? farm(view.layer).cars[0]
  return row[index] ??= newSeen()
}
const pool=(view:FrameView, part:WorldPart)=>farm(view.layer).pools.get(part)!

// ---- Sums ---------------------------------------------------------------------

const at=new T.Matrix4(), place=new T.Vector3(), size=new T.Vector3(), turn=new T.Quaternion(), spin=new T.Quaternion(), way=new T.Vector3(), side=new T.Vector3(), up=new T.Vector3()
const from=new T.Vector3(), to=new T.Vector3(), tint=new T.Color(), euler=new T.Euler(), inner=new T.Matrix4()
const X=new T.Vector3(1,0,0), Y=new T.Vector3(0,1,0), Z=new T.Vector3(0,0,1)
const mod=(x:number)=>x-Math.floor(x), lot=(i:number)=>mod(Math.sin(i*127.1+11.7)*43758.5453)
const clamp=(x:number)=>x<0 ? 0 : x>1 ? 1 : x
const smooth=(x:number)=>{x=clamp(x);return x*x*(3-2*x)}
/** Out past its size and back: how everything on a farm opens. */
const pop=(x:number)=>{x=clamp(x);const y=x-1;return 1+2.9*y*y*y+1.9*y*y}
/** Nothing small goes into the lens: 1 out there, 0 right in front of it. */
const clearOf=(view:FrameView, p:T.Vector3, reach:number)=>{const eye=view.layer.blasts.lensOf(view.seat);return eye ? smooth((eye.distanceTo(p)/reach-.4)/.6) : 1}
/** Leaves the drawing where the road has the shot. */
const stand=(view:{origin:T.Vector3,normal:T.Vector3}, lift:number)=>place.copy(view.origin).addScaledVector(view.normal,lift)
const put=(view:FrameView, part:WorldPart, scale:number|T.Vector3)=>pool(view,part).add(at.compose(place,turn,typeof scale==='number' ? size.setScalar(scale) : scale))

const colours=[0xe01f26,0xffc533,0x2f6fa8,0xfff6e2,0x3aa657,0xff7a3c] as const
/** A handful of paper thrown up at an event: follows from its number and its age. */
function confetti(view:BlastView, id:number, age:number, count:number, power:number, tones:readonly number[], lift=1.2, shape=1) {
  const {paper}=farm(view.layer)
  if(!view.motion)return
  for(let i=0;i<count;i++){
    const k=id*7+i, a=6.283*lot(k), out=(1.2+4.6*lot(k+99))*power, rise=(2.6+4.4*lot(k+31))*power, slow=(1-Math.exp(-2.4*age))/2.4
    place.copy(view.origin).addScaledVector(view.normal,lift+rise*slow-1.9*age*age*(.5+.7*lot(k+7)))
    if(place.y<view.origin.y+.03)place.y=view.origin.y+.03
    place.x+=Math.cos(a)*out*slow+.14*Math.sin(9*age+k);place.z+=Math.sin(a)*out*slow
    turn.setFromEuler(euler.set(6.3*lot(k+3)+9*age*(lot(k+5)-.3),6.3*lot(k+4)+7*age,5*age*lot(k+6)))
    paper.add(at.compose(place,turn,size.setScalar(shape*(.7+.7*lot(k+8))*Math.min(1,(.95-age)*5)*clearOf(view,place,5))),tones[i%tones.length])
  }
}
/** What it was made of stays lying in the road (item-wreckage.ts). */
const left={id:0,kind:'',age:0}
function litter(view:BlastView, event:ItemEvent, high=0) {
  if(view.prime || !view.motion)return
  left.id=event.id;left.kind=event.item ?? '';left.age=event.age
  view.layer.blasts.scatter(left,view.origin.x,view.origin.y,view.origin.z,high)
}
/** Round heaps of smoke that open from a point. High only. */
function cloud(view:BlastView, id:number, age:number, life:number, count:number, wide:number, color:number, lift=.4, cover=.8) {
  const {smoke}=view.layer, u=age/life
  if(!smoke || u>=1)return
  const open=1-(1-u)**3
  for(let i=0;i<count;i++){
    const a=i*2.39996+id, r=wide*open*(.35+.65*lot(i+id*3))
    smoke.puff(view.origin.x+Math.cos(a)*r,view.origin.y+lift+wide*.45*open*lot(i+id*3+50),view.origin.z+Math.sin(a)*r,wide*(.22+.34*open)*(.7+.6*lot(i+9)),i*3+id,a+u,cover*(1-u)**1.3,color)
  }
}

/** How far on a car wears it: 0 gone, 1 worn, a little over as it opens. */
function worn(view:CarView, state:ItemState, kind:FarmKind, opens=.38, closes=.22) {
  const c=seen(view,view.index), k=order.indexOf(kind), run=running(state,kind), live=!!run && run.left>0
  c.root=view.root
  if(view.time<c.on[k] || view.time<c.off[k]){c.on[k]=c.off[k]=c.knock[k]=-99;c.live[k]=0}
  if(live && !c.live[k])c.on[k]=view.time
  if(!live && c.live[k])c.off[k]=view.time
  c.live[k]=live ? 1 : 0
  if(live)return view.motion ? Math.max(.05,pop((view.time-c.on[k])/opens)) : 1
  const u=(view.time-c.off[k])/closes
  return u>=0 && u<1 && view.motion ? (1-u)*(1+.8*u) : 0
}
const since=(view:{layer:ShowLayer,seat:number,time:number}, index:number, kind:FarmKind)=>view.time-seen(view,index).knock[order.indexOf(kind)]
const knocked=(event:ItemEvent, view:BlastView, kind:FarmKind)=>{
  if(event.racer>=0 && event.racer<seats)seen(view,event.racer).knock[order.indexOf(kind)]=view.time-event.age
}
/** Somewhere on a car, from its own right, up and back. */
const onCar=(root:T.Object3D, x:number, y:number, z:number)=>place.set(x,y,z).applyQuaternion(root.quaternion).add(root.position)
const boxOf=(view:CarView)=>seen(view,view.index).box ??= bodyBox(view.root)
/** The car a shot is after, as this seat sees it. */
const quarry=(view:ShotView, shot:ItemShot)=>shot.target>=0 && shot.target<seats ? seen(view,shot.target).root : undefined
const still=flightStill()
const lost=new WeakSet<ItemShot>()
/** What hangs over cars and has nobody to hang over is out of the sky a second and a half after it was thrown, and stays out: 1 there, 0 gone. */
function astray(shot:ItemShot, h:Hover) {
  const way=hoverPhase(h,shot.life)==='way'
  if(way && shot.target<0)lost.add(shot)
  else if(way)lost.delete(shot)
  return lost.has(shot) ? way ? 1-smooth((hoverLife(h)-shot.life-1)/.5) : 0 : 1
}

// ---- Traktorsegg ----------------------------------------------------------------

const eggWhite=0xf6f4ea, tractorRed=0xc4161c
export const eggShow:ItemShow={
  kind:'egg', color:tractorRed, mount:()=>farmModel('egg'), launch:true,
  icon:`<path d="M50 8C70 8 86 40 86 60A36 34 0 0 1 14 60C14 40 30 8 50 8Z" fill="#fffaf0" stroke="#0a142c" stroke-width="4"/>
    <path d="M27 40Q34 20 48 17" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>
    <path d="M15 57 28 48 38 58 50 46 62 58 73 48 85 57" fill="none" stroke="#0a142c" stroke-width="4" stroke-linejoin="round"/>
    <path d="M34 77H63V68H56L52 61H42V68H34Z" fill="#e01f26" stroke="#0a142c" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="40" cy="80" r="8" fill="#0a142c"/><circle cx="40" cy="80" r="3.4" fill="#ffed65"/><circle cx="61" cy="81" r="5.6" fill="#0a142c"/><circle cx="61" cy="81" r="2.4" fill="#ffed65"/>`,
  attach(layer) {make(layer,'egg')},
  frame:view=>clear(view,'egg'),
  projectile(shot,view) {
    if(shot.kind===chickShot){
      // Hardly out, and already in a hurry: it hops over every stone.
      const run=view.motion ? shot.distance*.9 : 0, hop=Math.abs(Math.sin(run))
      turn.copy(view.basis).multiply(spin.setFromAxisAngle(Y,view.motion ? .16*Math.sin(run*.5) : 0)).multiply(spin.setFromAxisAngle(X,view.motion ? .16*Math.cos(run*2) : 0))
      stand(view,.30*hop)
      put(view,'chick',1.75*amp(shot.heat))
      view.at?.copy(place).addScaledVector(view.normal,.8)
      const {smoke}=view.layer
      if(smoke && view.motion)for(let i=0;i<4;i++){
        const u=mod(view.time*2.2+i/4)
        side.set(.26,1.7+u*.9,.1+u*2.2).applyQuaternion(view.basis).add(view.origin)
        smoke.puff(side.x,side.y,side.z,.10+.34*u,i*5,u*2+i,.6*(1-u),0xd8d4cc)
      }
      return
    }
    const k=eggSize(shot), laid=shot.speed===0, left=shot.life, crack=laid ? left<1.4 : left<1.1
    turn.copy(view.basis)
    if(laid){
      // It stands on its blunt end and rocks, harder when something wants out.
      const rock=view.motion ? (crack ? .24 : .10)*Math.sin(view.time*(crack ? 19 : 5)+(shot.id ?? 0)) : 0
      turn.multiply(spin.setFromAxisAngle(Z,rock)).multiply(spin.setFromAxisAngle(X,-Math.PI/2))
      stand(view,k*1.16)
      const ring=defenceFx(view.layer)
      at.compose(from.copy(view.origin).addScaledVector(view.normal,.06),view.basis,size.set(k*1.35,.001,k*1.35))
      ring.ring('hazard',at,tractorRed,.5+(view.motion ? .3*Math.sin(view.time*6) : 0))
    }else{
      const roll=view.motion ? shot.distance/k : 0, hop=view.motion ? .16*k*Math.abs(Math.sin(roll)) : 0
      turn.multiply(spin.setFromAxisAngle(Y,Math.PI/2+(view.motion ? .22*Math.sin(roll*.5) : 0))).multiply(spin.setFromAxisAngle(Z,roll))
      stand(view,k+hop)
    }
    view.at?.copy(place)
    put(view,crack ? 'eggCracked' : 'egg',k)
    if(!laid && view.motion && view.layer.smoke){
      for(let i=0;i<5;i++){
        const u=mod(view.time*2.6+i/5)
        side.set((lot(i)-.5)*k*1.6,.15+.5*u,k*.4+2.6*u).applyQuaternion(view.basis).add(view.origin)
        view.layer.smoke.puff(side.x,side.y,side.z,.25+.7*u,i*3,u+i,.4*(1-u),0xb5a88e)
      }
    }
  },
  blast(event,view) {
    if(event.kind!=='blast')return false
    if(event.tags===1){confetti(view,event.id,event.age,10,.6,[eggWhite,tractorRed],.8);cloud(view,event.id,event.age,.6,5,1.1,0xcfc6b2);return !!view.layer.smoke}
    litter(view,event,.5)
    // Two halves of shell go their own ways.
    const age=event.age, k=1.1
    if(view.motion)for(let i=0;i<2;i++){
      const s=i ? 1 : -1
      stand(view,Math.max(.12,1.0+5.2*age-8*age*age))
      // Out to the sides and on ahead, hollow side up, so that one sees what they were.
      place.addScaledVector(side.set(s,0,-.35).applyQuaternion(view.basis),1.0+5.4*age)
      turn.copy(view.basis).multiply(spin.setFromAxisAngle(Y,s*(.45-1.5*age))).multiply(spin.setFromAxisAngle(X,-1.35+2.4*age)).multiply(spin.setFromAxisAngle(Y,s*3*age))
      put(view,'shell',k*Math.min(1,(.9-age)*6)*clearOf(view,place,5.5))
    }
    confetti(view,event.id,age,26,1.1,[eggWhite,0xe6e2d2,eggWhite,0xf2c24a],1,1.7)
    cloud(view,event.id,age,.85,12,2.6,0xefe8d6)
    if(view.layer.sparks && age===0 && !view.prime)grains(view.layer.sparks,.03,900,stand(view,.8),way.set(0,.4,0),1,6,5,.8,0xffe0a8,.05,1.2)
    return !!view.layer.smoke
  },
}

// ---- Mykjudreifari ----------------------------------------------------------------

const muck=0x2f2614
export const slurryShow:ItemShow={
  kind:'slurry', color:0x8a5a2a, mount:()=>farmModel('slurry'),
  icon:`<path d="M30 60Q10 66 6 90 24 78 38 80Z" fill="#7a4d22" stroke="#0a142c" stroke-width="3"/><circle cx="16" cy="64" r="5" fill="#7a4d22"/><circle cx="7" cy="74" r="3.5" fill="#7a4d22"/><circle cx="25" cy="90" r="5.5" fill="#7a4d22"/>
    <rect x="28" y="30" width="60" height="38" rx="19" fill="#2f7d4a" stroke="#0a142c" stroke-width="4"/><path d="M39 40Q47 35 74 36" stroke="#8fd3a2" stroke-width="6" stroke-linecap="round" fill="none"/>
    <path d="M46 31V67M71 31V67" stroke="#0a142c" stroke-width="3"/><rect x="51" y="19" width="16" height="12" rx="3" fill="#c9d2d8" stroke="#0a142c" stroke-width="3"/>
    <circle cx="60" cy="75" r="14" fill="#0a142c"/><circle cx="60" cy="75" r="6" fill="#ffed65"/>`,
  attach(layer) {make(layer,'slurry')},
  frame:view=>clear(view,'slurry'),
  projectile(shot,view) {
    if(shot.kind!==puddleShot)return
    const age=slurryTime.puddle-shot.life, k=1.5*pop(age/.4)*Math.min(1,shot.life/.8)
    turn.copy(view.basis).multiply(spin.setFromAxisAngle(Y,(shot.id ?? 0)*2.1))
    stand(view,.012)
    put(view,'puddle',size.set(k,Math.min(1,k),k*1.12))
    view.at?.copy(place)
  },
  car(state,view) {
    const run=running(state,'slurry')
    if(!run || run.left<=0 || !view.motion)return
    // Out of the pipe in an arc, wider and wider: lumps for the eye, mist for the smell.
    const {root,time}=view, reach=fanLength(run.heat,run.level), age=slurryTime.spray-Math.min(slurryTime.spray,run.left), drops=pool(view,'lump'), {smoke}=view.layer
    const grown=Math.min(1,age/.3), n=view.own ? 78 : 40
    for(let i=0;i<n;i++){
      const u=mod(time*1.35+i*.618), g=Math.floor(time*1.35+i*.618)*13+i, across=2*lot(g)-1, far=(.45+.55*lot(g+5))*reach*grown, tall=(1.2+2.2*lot(g+9))*4
      const back=2.1+far*u, high=1.25+tall*u*(1-u)-1.2*u
      onCar(root,across*(.25+u*far*.20),Math.max(.05,high),back)
      // Strings and drops, drawn out along their way; a few real clods among them.
      turn.copy(root.quaternion).multiply(spin.setFromAxisAngle(X,-Math.atan2(tall*(1-2*u)-1.2,far))).multiply(spin.setFromAxisAngle(Z,i))
      const big=lot(g+3)**3, s=(big*.95+.24)*(u>.9 ? (1-u)*10 : 1)*clearOf(view,place,5)
      if(s>.01)drops.add(at.compose(place,turn,size.set(s*.62,s*.62,s*(3.4-1.9*big))))
    }
    if(smoke)for(let i=0;i<40;i++){
      const u=mod(time*1.15+i/40), g=Math.floor(time*1.15+i/40)*17+i, across=2*lot(g)-1, far=.92*reach*grown
      onCar(root,across*(.15+u*far*.17),1.2+4.6*u*(1-u)*(.6+.6*lot(g+2))-.75*u,2.1+far*u)
      smoke.puff(place.x,place.y,place.z,.24+2.5*u,i*7,i+u*2,.95*(1-u)**.7*Math.min(1,u*14),lot(g+4)>.7 ? 0x4b3e26 : muck,.9)
    }
  },
  use(event,view) {cloud(view,event.id,event.age,.5,6,1.4,muck,.9)},
}

// ---- Vöfflujárn ------------------------------------------------------------------

const butter=0xffc86a, steam=0xf4f2ec
/** The two halves about their hinge, which is in front; open in radians. */
function halves(view:ShotView, y:number, lidY:number, open:number, k:number) {
  const hinge=-ironR*.98*k
  turn.copy(view.basis)
  stand(view,y)
  put(view,'ironBase',k)
  // The lid turns about the hinge at the front.
  spin.setFromAxisAngle(X,open)
  turn.multiply(spin)
  side.set(0,0,hinge).applyQuaternion(view.basis)
  to.set(0,0,-hinge).applyQuaternion(turn)
  stand(view,lidY).add(side).add(to)
  put(view,'ironLid',k)
}
export const waffleShow:ItemShow={
  kind:'waffle', color:butter, mount:()=>farmModel('waffle'), launch:true,
  icon:`<g stroke="#8a4c14" stroke-width="3" stroke-linejoin="round"><path id="h" d="M50 50C38 44 34 28 42 22 47 18 50 23 50 26 50 23 53 18 58 22 66 28 62 44 50 50Z" fill="#e2a648"/>
    <path d="M50 50C52 37 67 28 74 34 80 38 76 43 73 44 76 43 82 45 80 52 77 61 60 59 50 50Z" fill="#edb75c"/><path d="M50 50C63 53 71 67 65 74 61 79 56 75 55 72 56 75 53 81 47 79 38 75 41 60 50 50Z" fill="#e2a648"/>
    <path d="M50 50C46 62 32 70 24 65 19 61 22 56 25 55 22 56 16 53 18 47 22 38 38 41 50 50Z" fill="#edb75c"/><path d="M50 50C37 49 27 37 32 29 35 24 40 26 42 29 40 26 42 20 48 22Z" fill="#f2c273"/></g>
    <path d="M38 50Q38 41 46 42 48 34 56 40 65 41 61 50 60 58 50 57 40 58 38 50Z" fill="#fffaf0" stroke="#0a142c" stroke-width="3"/><circle cx="50" cy="44" r="6" fill="#e01f3a" stroke="#0a142c" stroke-width="2"/>
    <circle cx="50" cy="50" r="42" fill="none" stroke="#364c70" stroke-width="6"/><path d="M50 92V99" stroke="#8b4a0d" stroke-width="10" stroke-linecap="round"/>`,
  attach(layer) {make(layer,'waffle')},
  frame:view=>clear(view,'waffle'),
  projectile(shot,view) {
    const phase=hoverPhase(iron,shot.life), t=hoverClock(iron,shot.life), k=.92*amp(shot.heat)**.5*astray(shot,iron)
    if(k<.02)return
    // On its way and over him it snaps like a mouth; then it opens wide, and falls.
    const hang=5.6, chew=view.motion ? .30+.24*Math.sin(view.time*13) : .3
    if(phase==='after'){
      const off=smooth((t-.42)/.33), open=view.motion ? off*1.25 : 0
      halves(view,.05+off*off*7,.62+off*off*7,open,k)
      if(view.layer.smoke && view.motion)for(let i=0;i<16;i++){
        const a=i*2.39996, u=clamp((t+.02)/.75), r=ironR*(.7+1.1*u)
        view.layer.smoke.puff(view.origin.x+Math.cos(a)*r,view.origin.y+.35+1.9*u*lot(i),view.origin.z+Math.sin(a)*r,.45+1.5*u,i*3,a+u,.85*(1-u),steam)
      }
      view.at?.copy(view.origin).addScaledVector(view.normal,.6)
      return
    }
    const locked=phase==='lock' ? clamp(1+t/iron.lock) : 0, over=phase==='way' ? 0 : 1
    // A breath up, then down like a shed door.
    const y=hang+(view.motion ? .25*Math.sin(view.time*4) : 0)*(1-locked)+1.1*smooth(locked/.45)-(hang+1.1)*smooth((locked-.45)/.55)**2
    halves(view,phase==='lock' && locked>.45 ? Math.min(.05+(y),y) : y,y+.62*k+.1,phase==='lock' ? .85*(1-smooth((locked-.6)/.4)) : chew,k)
    view.at?.copy(place)
    if(over){
      const near=1-clamp((shot.life-iron.after)/iron.over), pulse=view.motion ? .75+.25*Math.sin(view.time*(9+22*near)) : 1, r=ironR*k*(1.35-.35*near)
      at.compose(from.copy(view.origin).addScaledVector(view.normal,.07),view.basis,size.set(r,.001,r))
      defenceFx(view.layer).ring('hazard',at,phase==='lock' ? 0xff3726 : butter,(.5+.5*near)*pulse)
    }
  },
  blast(event,view) {
    if(event.kind!=='blast')return false
    litter(view,event)
    confetti(view,event.id,event.age,14,.9,[0xd99a3e,0xf2c273,0xfffaf0],.5,1.2)
    cloud(view,event.id,event.age,.8,10,3.2,steam,.3,.6)
    return !!view.layer.smoke
  },
  car(state,view) {
    seen(view,view.index).root=view.root
    const mark=state.reaction
    if(mark?.pose!=='waffle' || view.hidden && !view.own)return
    // He is a waffle now, cream and all; as he pops up it flies off him.
    const flat=mark.soft ? waffleTime.soft : waffleTime.flat, off=state.react-flat
    if(off>.8)return
    const box=boxOf(view), root=view.root, k=(box.max.x-box.min.x+.5)/3.84, long=(box.max.z-box.min.z+.3)/4.45, f=flightFrame(mark,state.react,still)
    turn.copy(root.quaternion)
    if(off<0)onCar(root,0,(1-f.squash)*box.max.y*.62-.06,(box.min.z+box.max.z)/2)
    else{
      onCar(root,(mark.side ?? 1)*3.4*off,box.max.y*.7+7.5*off-8*off*off,1+3*off)
      turn.multiply(spin.setFromAxisAngle(Z,-(mark.side ?? 1)*9*off)).multiply(spin.setFromAxisAngle(X,5*off))
    }
    const thick=off<0 ? 1+.2*Math.sin(21*state.react)*Math.exp(-4*state.react) : 1
    put(view,'bakedCar',size.set(k,thick,long).multiplyScalar(off>.5 ? (.8-off)/.3 : 1))
    const {smoke}=view.layer
    if(smoke && view.motion && off<0)for(let i=0;i<8;i++){
      const u=mod(view.time*.9+i/8)
      onCar(root,(lot(i)-.5)*2.2,.4+1.8*u,(lot(i+5)-.5)*3.4+3*u)
      smoke.puff(place.x,place.y,place.z,.25+.6*u,i*5,i+u,.42*(1-u)*Math.min(1,u*5),steam)
    }
  },
}

// ---- Segulkrani -------------------------------------------------------------------

const craneRed=0xff3726, cable=3.1
export const craneShow:ItemShow={
  kind:'crane', color:craneRed, mount:()=>farmModel('crane'), launch:true,
  icon:`<path d="M50 4V34" stroke="#c9d2d8" stroke-width="5"/><path d="M14 9H86" stroke="#0a142c" stroke-width="5" stroke-linecap="round"/><path d="M8 9H30M70 9H92" stroke="#97b9dd" stroke-width="4" stroke-linecap="round"/>
    <rect x="38" y="4" width="24" height="14" rx="5" fill="#ffb21a" stroke="#0a142c" stroke-width="3"/>
    <path d="M22 72V56A28 26 0 0 1 78 56V72H60V57A10 10 0 0 0 40 57V72Z" fill="#e01f26" stroke="#0a142c" stroke-width="4" stroke-linejoin="round"/>
    <path d="M22 72V60H40V72ZM60 72V60H78V72Z" fill="#fffbe5" stroke="#0a142c" stroke-width="4" stroke-linejoin="round"/><path d="M34 45Q38 38 45 36" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none"/>
    <path d="M24 80 28 88 23 95M50 82 54 89 49 97M76 80 72 88 77 95" fill="none" stroke="#ffed65" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
  attach(layer) {make(layer,'crane')},
  frame:view=>clear(view,'crane'),
  projectile(shot,view) {
    if(shot.kind!==magnetShot)return
    const there=astray(shot,magnet)
    if(there<.02)return
    const phase=hoverPhase(magnet,shot.life), t=hoverClock(magnet,shot.life), near=1-clamp((shot.life-magnet.after)/magnet.over), root=quarry(view,shot)
    const held=phase==='after' && shot.target>=0 && t<cranePull && root
    let y=5.4
    if(phase==='over')y=5.4-2.4*smooth(near*1.1)
    else if(phase==='lock')y=2.2
    else if(phase==='after')y=held ? 0 : 3.4+9*Math.max(0,t-cranePull*.9)
    turn.copy(view.basis)
    if(held){
      // It holds him by the roof, and swings as he kicks.
      const top=boxTop(view,shot.target)
      place.copy(root.position).addScaledVector(up.copy(Y).applyQuaternion(root.quaternion),top+1.02)
    }else stand(view,y)
    const sway=view.motion ? .13*Math.sin(view.time*5.1+(shot.id ?? 0)) : 0
    turn.multiply(spin.setFromAxisAngle(Z,sway))
    put(view,'magnet',1.25*there)
    view.at?.copy(place)
    from.copy(place).addScaledVector(view.normal,.2)
    // The rope, up to the drone that leans into its way.
    stand(view,0)
    const high=side.copy(from).sub(place).dot(view.normal)+cable
    to.copy(held ? from : place.addScaledVector(view.normal,high)).addScaledVector(view.normal,held ? cable : 0)
    if(!held)to.addScaledVector(side.set(-sway*3,0,0).applyQuaternion(view.basis),1)
    way.subVectors(to,from)
    const long=way.length()
    turn.setFromUnitVectors(Y,way.normalize())
    place.copy(from)
    put(view,'rope',size.set(there,long,there))
    turn.copy(view.basis).multiply(spin.setFromAxisAngle(X,phase==='way' ? -.30 : held ? .06*Math.sin(view.time*31) : 0)).multiply(spin.setFromAxisAngle(Z,sway*.7))
    place.copy(to).addScaledVector(view.normal,.35)
    put(view,'drone',1.5*there)
    inner.copy(at)
    pool(view,'blades').add(at)
    // Its pull: rings that close in on the roof below.
    if(phase==='over' || phase==='lock' || held){
      const fx=defenceFx(view.layer)
      if(!held)for(let i=0;i<3;i++){
        const u=mod((view.motion ? view.time*1.6 : .3)+i/3)
        at.compose(from.copy(view.origin).addScaledVector(view.normal,.1+(y-1.4)*u),view.basis,size.set(2.1-1.1*u,.001,2.1-1.1*u))
        fx.ring('hazard',at,phase==='lock' ? 0xffffff : craneRed,.7*near*Math.sin(Math.PI*u))
      }
      if(held && view.layer.sparks && view.dt && t<.7)grains(view.layer.sparks,view.dt,320,from.copy(root.position).addScaledVector(Y,1.7),way.set(0,0,0),0,1,5,.5,0xbfe4ff,3,1)
    }
  },
  blast(event,view) {
    if(event.kind!=='blast')return false
    cloud(view,event.id,event.age,.5,6,1.6,0xc9d6de,1.2,.5)
    return !!view.layer.smoke
  },
  car(_state,view) {seen(view,view.index).root=view.root;boxOf(view)},
}
const boxTop=(view:ShotView, index:number)=>seen(view,index).box?.max.y ?? 1.5

// ---- Vélhrútur --------------------------------------------------------------------

export const ramShow:ItemShow={
  kind:'ram', color:0xff7a3c, mount:()=>farmModel('ram'), launch:true,
  icon:`<path d="M30 46C6 46 4 14 27 14 43 14 44 36 30 36 22 36 21 26 28 25" fill="none" stroke="#0a142c" stroke-width="15" stroke-linecap="round"/><path d="M70 46C94 46 96 14 73 14 57 14 56 36 70 36 78 36 79 26 72 25" fill="none" stroke="#0a142c" stroke-width="15" stroke-linecap="round"/>
    <path d="M30 46C6 46 4 14 27 14 43 14 44 36 30 36 22 36 21 26 28 25" fill="none" stroke="#d9a965" stroke-width="9" stroke-linecap="round"/><path d="M70 46C94 46 96 14 73 14 57 14 56 36 70 36 78 36 79 26 72 25" fill="none" stroke="#d9a965" stroke-width="9" stroke-linecap="round"/>
    <path d="M30 38Q50 20 70 38L64 76Q50 94 36 76Z" fill="#fffaf0" stroke="#0a142c" stroke-width="4"/><path d="M35 42Q50 32 65 42L61 60Q50 70 39 60Z" fill="#e01f26" stroke="#0a142c" stroke-width="3"/>
    <circle cx="41" cy="67" r="4" fill="#0a142c"/><circle cx="59" cy="67" r="4" fill="#0a142c"/><path d="M43 80Q50 86 57 80" stroke="#0a142c" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  attach(layer) {make(layer,'ram')},
  frame:view=>clear(view,'ram'),
  projectile(shot,view) {
    const target=quarry(view,shot), run=view.motion ? shot.distance*.62 : 0
    turn.copy(view.basis)
    way.set(0,0,-1).applyQuaternion(view.basis)
    let gap=99
    if(target){
      gap=side.copy(target.position).sub(view.origin).dot(way)
      if(gap<-1)turn.multiply(spin.setFromAxisAngle(Y,Math.PI))
    }else turn.multiply(spin.setFromAxisAngle(Y,shot.sideSpeed<0 ? .8 : -.8))
    // A gallop in two beats; close behind him it draws back its head and leaps.
    const leap=target ? 1-clamp((Math.abs(gap)-4)/9) : 0, beat=Math.sin(run)
    turn.multiply(spin.setFromAxisAngle(X,(.20*Math.cos(run)*(1-leap))+.30*leap*(leap<.6 ? 1 : -1.3)))
    stand(view,.42*Math.max(0,beat)*(1-leap)+.8*Math.sin(Math.PI*leap))
    const k=amp(shot.heat)
    put(view,'ram',size.set(k*(1-.05*beat),k*(1+.09*beat),k*(1+.06*Math.cos(run))))
    view.at?.copy(place).addScaledVector(view.normal,1)
    const {smoke,sparks}=view.layer
    if(smoke && view.motion)for(let i=0;i<6;i++){
      const u=mod(view.time*2.4+i/6)
      side.set((i%2 ? .5 : -.5)*k,.12+.5*u,.9+3*u).applyQuaternion(view.basis).add(view.origin)
      smoke.puff(side.x,side.y,side.z,.2+.75*u,i*3,i+u,.55*(1-u),0xbfb197)
    }
    if(sparks && view.dt && beat<-.7)grains(sparks,view.dt,160,stand(view,.1),way,3,9,2.4,.5,0xffc070,.08,1)
  },
  blast(event,view) {
    if(event.kind!=='blast')return false
    litter(view,event,.3)
    confetti(view,event.id,event.age,22,1.1,[0xfffaf0,0xe01f26,0xffc533],1,1.1)
    cloud(view,event.id,event.age,.6,9,2.1,0xe9e0cc,.7)
    return !!view.layer.smoke
  },
  car(_state,view) {seen(view,view.index).root=view.root},
}

// ---- Lopapeysa --------------------------------------------------------------------

export const jumperShow:ItemShow={
  kind:'jumper', color:0xefe9da, mount:()=>farmModel('jumper'),
  icon:`<path d="M34 16Q50 28 66 16L82 26 97 62 80 69 73 50V90H27V50L20 69 3 62 18 26Z" fill="#fffaf0" stroke="#0a142c" stroke-width="4" stroke-linejoin="round"/>
    <path d="M21 33 26 40 31 33 36 40 41 33 46 40 50 33 54 40 59 33 64 40 69 33 74 40 79 33" fill="none" stroke="#e01f26" stroke-width="4"/><path d="M27 47H73" stroke="#0a142c" stroke-width="3" stroke-dasharray="4 4"/>
    <path d="M27 55 33 61 39 55 45 61 50 55 55 61 61 55 67 61 73 55" fill="none" stroke="#2f6fa8" stroke-width="4"/><path d="M27 82H73M7 57 23 63M93 57 77 63" stroke="#0a142c" stroke-width="5" stroke-dasharray="5 3"/>
    <path d="M34 16Q50 28 66 16L63 25Q50 34 37 25Z" fill="#2c2a2b"/>`,
  attach(layer) {make(layer,'jumper')},
  frame:view=>clear(view,'jumper'),
  blast(event,view) {
    knocked(event,view,'jumper')
    confetti(view,event.id,event.age,16,.8,[0xefe9da,0xefe9da,0x2f6fa8,0xb8322c],1,.7)
    cloud(view,event.id,event.age,.5,5,1.3,0xf2ecdf,.7,.6)
    return !!view.layer.smoke
  },
  car(state,view) {
    const on=worn(view,state,'jumper'), root=view.root
    if(!on || view.hidden)return
    const box=boxOf(view), bike=!!view.fit.rider, w=box.max.x-box.min.x, h=(box.max.y-box.min.y)*(bike ? .62 : 1), l=box.max.z-box.min.z, z=(box.min.z+box.max.z)/2, x=(box.min.x+box.max.x)/2
    const tall=!bike && h>1.75, hit=since(view,view.index,'jumper'), wob=view.motion && hit>=0 && hit<1 ? .17*Math.sin(27*hit)*Math.exp(-5*hit) : 0
    const breath=view.motion ? .012*Math.sin(view.time*7) : 0, wide=(1.13+wob+breath)*on, high=(1.10-wob*1.2+breath)*(.4+.6*on)
    turn.copy(root.quaternion)
    onCar(root,x*root.scale.x,.10,z*root.scale.z)
    put(view,tall ? 'jumperTall' : 'jumper',size.set(w*wide,h*high,l*(1.07+wob*.4)*on).multiply(root.scale))
    // Two empty sleeves that wave at everybody it passes.
    for(const s of [-1,1]){
      const flap=view.motion ? .55*Math.sin(view.time*11+s)+.30*Math.sin(view.time*17.3+s*2) : .2
      onCar(root,(x+s*w*.53*on)*root.scale.x,h*.62*high*root.scale.y,(z-l*.10)*root.scale.z)
      turn.copy(root.quaternion).multiply(spin.setFromAxisAngle(Y,s*(-.55+.12*flap))).multiply(spin.setFromAxisAngle(Z,s*(.15+flap)))
      if(s<0)turn.multiply(spin.setFromAxisAngle(Y,Math.PI))
      put(view,'sleeve',on)
    }
    if(bike)return
    const nod=view.motion ? .22*Math.sin(view.time*8)+2*wob : 0
    onCar(root,x*root.scale.x,h*(tall ? 1.00 : .985)*high*root.scale.y,(z+l*(tall ? .18 : .07))*root.scale.z)
    turn.copy(root.quaternion).multiply(spin.setFromAxisAngle(X,-.12+nod*.6)).multiply(spin.setFromAxisAngle(Z,nod*.5))
    put(view,'bobble',(view.own ? .85 : 1.05)*on)
  },
}

// ---- Regnhlíf ---------------------------------------------------------------------

export const umbrellaShow:ItemShow={
  kind:'umbrella', color:0xe0483c, mount:()=>farmModel('umbrella'),
  icon:`<path d="M50 40V82Q50 93 60 93 69 93 69 84" fill="none" stroke="#0a142c" stroke-width="11" stroke-linecap="round"/><path d="M50 40V82Q50 93 60 93 69 93 69 84" fill="none" stroke="#b8894a" stroke-width="5" stroke-linecap="round"/>
    <path d="M6 54Q10 12 50 10 90 12 94 54 84 44 73 54 62 43 50 54 38 43 27 54 16 44 6 54Z" fill="#e01f26" stroke="#0a142c" stroke-width="4" stroke-linejoin="round"/>
    <path d="M27 54Q30 22 50 10 70 22 73 54 62 43 50 54 38 43 27 54Z" fill="#fffaf0" stroke="#0a142c" stroke-width="3" stroke-linejoin="round"/><path d="M50 3V11" stroke="#0a142c" stroke-width="5" stroke-linecap="round"/><path d="M18 36Q22 22 33 18" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none"/>`,
  attach(layer) {make(layer,'umbrella')},
  frame:view=>clear(view,'umbrella'),
  projectile(shot,view) {
    // Home it goes, spinning, stick first.
    turn.copy(view.basis).multiply(spin.setFromAxisAngle(X,Math.PI/2)).multiply(spin.setFromAxisAngle(Y,view.motion ? view.time*15 : 0))
    stand(view,1.1)
    put(view,'umbrella',.62)
    view.at?.copy(place)
    const {smoke}=view.layer
    if(smoke && view.motion)for(let i=0;i<5;i++){
      const u=mod(view.time*3+i/5)
      side.set(0,1.1,-.6-2.6*u).applyQuaternion(view.basis).add(view.origin)
      smoke.puff(side.x,side.y,side.z,.15+.4*u,i*3,i+u,.5*(1-u),0xf4e6e0)
    }
  },
  blast(event,view) {
    if(event.kind==='block'){
      knocked(event,view,'umbrella')
      confetti(view,event.id,event.age,10,.7,[0xd12f2a,0xf3ead2],1.8)
      return false
    }
    confetti(view,event.id,event.age,18,1,[0xd12f2a,0xf3ead2,0xffc533],1)
    cloud(view,event.id,event.age,.6,8,1.9,0xefe4da)
    return !!view.layer.smoke
  },
  car(state,view) {
    const on=worn(view,state,'umbrella',.30,.25), root=view.root
    if(!on || view.hidden)return
    const box=boxOf(view), hit=since(view,view.index,'umbrella'), wob=view.motion && hit>=0 && hit<.7 ? Math.sin(31*hit)*Math.exp(-6*hit) : 0
    // Over the tail and tipped back at whoever follows; behind the bumper for his own eyes, so that the road stays free.
    const k=(view.own ? .74 : 1.18)*on, tilt=view.own ? .80 : .92
    onCar(root,0,(box.max.y*(view.own ? .42 : 1.02)+.55*k)*root.scale.y,(box.max.z+(view.own ? .30 : -.1))*root.scale.z)
    turn.copy(root.quaternion).multiply(spin.setFromAxisAngle(X,tilt+.10*(view.motion ? Math.sin(view.time*9) : 0)+.28*wob)).multiply(spin.setFromAxisAngle(Y,view.motion ? view.time*(.5+8*Math.max(0,.5-hit)) : 0))
    put(view,'umbrella',size.set(k*(1+.12*wob),k*(on>1 ? 2.2-on : .3+.7*on)*(1-.2*wob),k*(1+.12*wob)))
  },
}

// ---- Blöðrutraktor -----------------------------------------------------------------

// Metres it runs in front of the car.
const balloonAhead=5.2
/** Seconds it is up there. Then it is let down again, and the small one on the roof says who still has it. */
export const balloonUp=2
const aloft=(c:Seen, time:number)=>1-smooth((time-c.on[order.indexOf('balloon')]-balloonUp+.35)/.35)
export const balloonShow:ItemShow={
  kind:'balloon', color:0xe01f26, mount:()=>farmModel('balloon'),
  icon:`<path d="M47 71Q40 82 48 88 55 93 50 99" fill="none" stroke="#c9d2d8" stroke-width="4" stroke-linecap="round"/>
    <path d="M20 40Q20 22 38 24L44 12Q56 6 66 12L70 28Q90 26 90 44 90 58 74 58H32Q20 56 20 40Z" fill="#e01f26" stroke="#0a142c" stroke-width="4" stroke-linejoin="round"/>
    <path d="M49 25 52 17Q58 14 62 17L64 26Z" fill="#bfeaf7" stroke="#0a142c" stroke-width="3"/><circle cx="36" cy="55" r="13" fill="#20242a" stroke="#0a142c" stroke-width="3"/><circle cx="36" cy="55" r="5.5" fill="#fffbe5"/>
    <circle cx="73" cy="52" r="17" fill="#20242a" stroke="#0a142c" stroke-width="3"/><circle cx="73" cy="52" r="7" fill="#fffbe5"/><path d="M27 36Q29 30 37 30" stroke="#ffb9b4" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M62 45Q66 40 73 40" stroke="#6d7683" stroke-width="4" stroke-linecap="round" fill="none"/>`,
  attach(layer) {make(layer,'balloon');make(layer,'crane')},
  frame:view=>clear(view,'balloon'),
  blast(event,view) {
    if(event.kind==='block'){knocked(event,view,'balloon');return true}
    // Where it hung, not where the wheels are.
    const age=event.age, up=event.racer>=0 && event.racer<seats ? aloft(seen(view,event.racer),view.time-age) : 0, lift=1.7+(view.own ? 1.2 : 1.8)*up
    view.origin.addScaledVector(side.set(view.own ? 2.1 : 0,0,-balloonAhead).applyQuaternion(view.basis),up)
    litter(view,event,lift)
    confetti(view,event.id,age,64,1.7,colours,lift,1.5)
    if(view.layer.smoke){
      const u=age/.45
      if(u<1)for(let i=0;i<9;i++){const a=i*2.4;view.layer.smoke.puff(view.origin.x+Math.cos(a)*2.6*u,view.origin.y+lift+1.4*(lot(i)-.4)*u,view.origin.z+Math.sin(a)*2.6*u,.5+1.2*u,i*3,a,.7*(1-u),0xffece8)}
      return true
    }
    return false
  },
  car(state,view) {
    const c=seen(view,view.index), on=worn(view,state,'balloon',.7,.05)*aloft(c,view.time), root=view.root
    if(on<.02)return
    const box=boxOf(view), hit=since(view,view.index,'balloon'), wob=view.motion && hit>=0 && hit<1 ? .16*Math.sin(23*hit)*Math.exp(-4*hit) : 0
    const own=view.own, k=(own ? .78 : 1.05)*on, high=box.max.y+(own ? 1.55 : 2.2)
    // It is in more of a hurry than he is: up in front, pulling at its string, and it swings out in the bends.
    const t=view.motion ? view.time : 0, pull=Math.min(1,(view.speed ?? 0)/45)
    way.set(0,0,-1).applyQuaternion(root.quaternion).setY(0)
    if(way.lengthSq()<.04)way.copy(c.lag);else way.normalize()
    if(view.motion && view.time-c.last<.25 && view.time>=c.last && c.lag.lengthSq()>.1)c.lag.lerp(way,1-Math.exp(-3.2*Math.max(0,view.time-c.last)));else c.lag.copy(way)
    c.last=view.time
    const ahead=balloonAhead*(.35+.65*Math.min(1,on))*(.62+.38*pull)+.3*Math.sin(t*1.3)
    // Beside his line of sight for him, so that it hides neither the bend nor the arrow.
    const off=(own ? 2.1 : 0)+.45*Math.sin(t*1.9+view.index)
    place.copy(root.position).addScaledVector(c.lag,ahead)
    place.x-=c.lag.z*off;place.z+=c.lag.x*off
    place.y=root.position.y+high*(.35+.65*Math.min(1,on))+.18*Math.sin(t*2.6)
    to.copy(place)
    turn.setFromUnitVectors(from.set(0,0,-1),side.copy(c.lag).normalize()).multiply(spin.setFromAxisAngle(X,-.14*pull+.10*Math.sin(t*2.1))).multiply(spin.setFromAxisAngle(Z,.17*Math.sin(t*1.9+view.index)+wob))
    put(view,'balloon',size.set(k*(1+wob),k*(1-wob),k*(1+wob)))
    if(view.hidden)return
    from.copy(onCar(root,0,box.max.y*.98*root.scale.y,-.3))
    way.subVectors(to,from)
    const long=way.length()
    turn.setFromUnitVectors(Y,way.normalize())
    place.copy(from)
    put(view,'rope',size.set(.42,long,.42))
  },
}

// ---- Álfasteinn -------------------------------------------------------------------

export const elfShow:ItemShow={
  kind:'elf', color:0x8fd3a2, mount:()=>farmModel('elf'),
  icon:`<path d="M10 90Q6 44 30 24 52 6 74 26 96 48 90 90Z" fill="#6b6d73" stroke="#0a142c" stroke-width="4"/><path d="M14 50Q24 20 50 15 76 18 87 52 76 44 68 50 58 40 48 48 36 40 28 52 20 46 14 50Z" fill="#7fae3a" stroke="#0a142c" stroke-width="3"/>
    <path d="M38 90V68A13 13 0 0 1 64 68V90Z" fill="#2b63a8" stroke="#0a142c" stroke-width="4"/><circle cx="58" cy="78" r="2.6" fill="#ffed65"/><path d="M51 56V90" stroke="#0a142c" stroke-width="2"/>
    <circle cx="25" cy="67" r="7" fill="#ffd27a" stroke="#0a142c" stroke-width="3"/><circle cx="77" cy="67" r="7" fill="#ffd27a" stroke="#0a142c" stroke-width="3"/><path d="M25 60V74M18 67H32M77 60V74M70 67H84" stroke="#0a142c" stroke-width="2"/>`,
  attach(layer) {make(layer,'elf')},
  frame:view=>clear(view,'elf'),
  use(event,view) {cloud(view,event.id,event.age,.6,8,1.8,0xcfe9c8,.5,.7);confetti(view,event.id,event.age,18,.8,[0xffed65,0x8fd3a2,0xfffaf0],.7,.5)},
  car(state,view) {
    const on=worn(view,state,'elf',.45,.3), root=view.root
    if(!on || view.hidden)return
    // Three of them on the roof of the borrowed car, holding on to their caps.
    const box=boxOf(view), s=root.scale
    for(let i=0;i<3;i++){
      const hop=view.motion ? Math.abs(Math.sin(view.time*(6+i)+i*2)) : 0
      onCar(root,(i-1)*.52*s.x,(box.max.y+.02+.5*hop*(1-.3*i%2))*s.y,(.25+(i%2)*.35)*s.z)
      // Every so often one of them turns round to see who comes after them, and waves.
      const back=i===1 ? 1 : view.motion ? smooth(1.6*Math.sin(view.time*1.3+i*2.1)) : 0
      turn.copy(root.quaternion).multiply(spin.setFromAxisAngle(Y,(i-1)*.5+Math.PI*back+(view.motion ? .4*Math.sin(view.time*3+i) : 0))).multiply(spin.setFromAxisAngle(Z,view.motion ? .22*Math.sin(view.time*7+i*1.9) : 0))
      put(view,'hiddenOne',.98*on)
    }
  },
}

// ---- Goshver ------------------------------------------------------------------------

const waterWhite=0xf2f8fb
/** A column of water and steam, u from 0 to 1 over its life. */
function column(view:{layer:ShowLayer,origin:T.Vector3,normal:T.Vector3}, seed:number, age:number, high:number, life:number) {
  const {smoke}=view.layer, rise=Math.min(1,age/.22), u=age/life
  if(!smoke || u>=1)return
  for(let i=0;i<34;i++){
    const h=(i+.5)/34, top=h*high*rise, a=i*2.39996+seed, r=(.25+.85*h*h)*(.6+.8*lot(i+seed)), late=smooth((u-.35-.35*(1-h))/.35)
    smoke.puff(view.origin.x+Math.cos(a)*r*(1+u),view.origin.y+top-2.4*u*u*h,view.origin.z+Math.sin(a)*r*(1+u),.42+1.25*h*rise+.8*u,i*3+seed,a+age*2,.95*(1-late)*(1-u*.5),waterWhite)
  }
}
export const geyserShow:ItemShow={
  kind:'geyser', color:0x35c3cf, mount:()=>farmModel('geyser'),
  icon:`<path d="M42 78Q30 50 38 30 24 34 20 24 19 14 32 14 34 4 48 5 60 2 66 12 82 10 82 24 80 34 64 31 71 50 59 78Z" fill="#eafcff" stroke="#0a142c" stroke-width="4" stroke-linejoin="round"/>
    <path d="M47 74Q42 50 48 28M55 74Q60 52 55 34" stroke="#35c3cf" stroke-width="5" fill="none" stroke-linecap="round"/><ellipse cx="50" cy="82" rx="40" ry="12" fill="#dfe6e2" stroke="#0a142c" stroke-width="4"/><ellipse cx="50" cy="80" rx="25" ry="6" fill="#35c3cf" stroke="#0a142c" stroke-width="2"/>
    <circle cx="15" cy="48" r="5" fill="#8fe6ee" stroke="#0a142c" stroke-width="2"/><circle cx="86" cy="50" r="6" fill="#8fe6ee" stroke="#0a142c" stroke-width="2"/>`,
  attach(layer) {make(layer,'geyser')},
  frame:view=>clear(view,'geyser'),
  projectile(shot,view) {
    const age=geyserTime.hole-shot.life, k=1.08*pop(age/.35)*Math.min(1,shot.life/.5)
    turn.copy(view.basis).multiply(spin.setFromAxisAngle(Y,(shot.id ?? 0)*1.7))
    stand(view,.01)
    put(view,'pool',size.set(k,Math.max(.05,k),k))
    view.at?.copy(place)
    const r=2.25*k, boil=view.motion ? .6+.4*Math.sin(view.time*8) : 1
    at.compose(from.copy(view.origin).addScaledVector(view.normal,.09),view.basis,size.set(r,.001,r))
    defenceFx(view.layer).ring('hazard',at,0x35c3cf,.75*boil*Math.min(1,shot.life))
    const {smoke}=view.layer
    if(smoke && view.motion)for(let i=0;i<9;i++){
      const u=mod(view.time*.75+i/9), a=i*2.4
      smoke.puff(view.origin.x+Math.cos(a)*(.3+.6*u),view.origin.y+.2+2.6*u,view.origin.z+Math.sin(a)*(.3+.6*u),.3+.85*u,i*5,a+u,.5*(1-u)*Math.min(1,u*6),waterWhite)
    }
  },
  blast(event,view) {
    if(event.kind!=='blast')return false
    if(!view.layer.smoke){
      const u=event.age/.9, k=2.6*(1-.4*u)
      turn.copy(view.basis);stand(view,0)
      if(u<1)put(view,'plume',size.set(k,(event.tags===1 ? 7 : 10)*Math.min(1,event.age/.18)*(1-smooth((u-.4)/.6)),k))
    }
    column(view,event.id%97,event.age,event.tags===1 ? 8 : 11,.9)
    confetti(view,event.id,event.age,40,1.9,[0xeafcff,0xbfeef4,0xffffff],.6,.55)
    if(view.layer.sparks && view.dt && event.age<.35)grains(view.layer.sparks,view.dt,700,stand(view,.4),way.copy(view.normal),6,17,3.5,1.1,0xdff6ff,.05,1.6)
    return !!view.layer.smoke
  },
}

export const farmShows:readonly ItemShow[]=[eggShow,slurryShow,waffleShow,craneShow,ramShow,jumperShow,umbrellaShow,balloonShow,elfShow,geyserShow]
