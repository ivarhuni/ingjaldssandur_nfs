import * as T from 'three'
import { amp, heatCap, heatColors, impactEmits, peltEmitsPerSecond, peltShakeCap, popIntensity, quieter } from './item-core'
import { BlastSurface } from './item-blasts'
import { burstTicks, gatlingReach, gatlingTime, streamLife, streamShot } from './item-gatling'
import { build, enamel, skin, type ItemModel, type MountFit } from './item-models'
import { impacts } from './impact-events'
import type { BlastView, CarView, FrameView, ItemShow, ShotView, ShowLayer } from './item-show'
import type { ItemEvent, ItemShot, ItemState } from './race-items'
import type { SmokeBalls } from './smoke-balls'

// How the Boltabyssa looks: inked balls with tracers from the drum, a small
// muzzle star, a pop where balls land, and splat stickers that ride the
// struck car for a few seconds. Snowballs and snow clumps in winter.
// Everything is drawn from the stream shot (owner, target, burst time), so
// a LAN guest draws what the host draws.

export const ballSpeed = 90
export const stickerTime = 3
export const stickerCap = {car:6, all:72} as const
// Sticker tops stay below this share of the body's height: off glass and
// clear of a driver figure.
export const stickerTop = .55
// Instances in the ball pool: balls, tracers and muzzle stars.
export const ballPool = 96
// The muzzle star: two crossed ellipsoids, metres. Where there is real air it
// is a breath of paint out of the cups instead.
export const muzzleStar = {length:.42, thickness:.07} as const
// In bumper view the own balls and tracers first show this far from the
// muzzle, past the lens, so none flies across the screen up close.
export const bumperClear = 4
const tracerLength = 1.1
// Splat colours by owner seat. None sits near the arena's gold.
export const splatColours = [0xff4eae,0x37f6ff,0xb58cff,0xff7a3c,0xc4ff6a,0x4da3ff] as const
export const snowColour = 0xf4fbff
const starColour = 0xfff6c8, inkColour = 0x0a142c
const ballRadius = .18, ballScale = 1.25
// A pop marks at most every third ball on one target.
const popEvery = 3
const popBase = 0x40000000
// Seconds after the burst starts when the last ball has landed or flown off.
const streamEnd = (heat:number,level:number) => burstTicks(heat,level)*gatlingTime.tick+.8
// Bursts drawn at once: one per car and the tails of the last ones.
const streamPool = 24
// The muzzle star's two arms, and its size over a flash's three frames.
const starArms = [0,Math.PI/2] as const
const starFlash = [1,.62,0] as const
// A sticker sits at most this far inside the body's box (a tractor's rear
// panel sits that far inside its wheels), its rim within rimDepth of its
// centre, so it lies on one panel. Stickers find the body on
// a grid of cells this wide, seen along z.
export const stickerReach = 1
export const stickerCell = .035
const rimDepth = .15, cell = stickerCell, cellStep = .08, stickerTries = 12

interface Stream {
  // The shot id, -1 for a free slot.
  id:number
  // The firing car (host seat), its aim, and the burst time at a clock.
  owner:number
  back:boolean
  elapsed:number
  clock:number
  // The flames it was fired with: more balls, larger, further.
  heat:number
  level:number
  // Each tick's target, in host seats: -1 a miss, -2 not seen yet.
  victims:Int16Array
  landed:number
  popTick:number
  popVictim:number
}
interface Sticker {car:number; start:number; x:number; y:number; z:number; front:boolean; roll:number; size:number; colour:number}
interface Scene {
  clock:number
  streams:Stream[]
  stickers:Sticker[]
  // Stickers in the list per car (host seat), live or not yet pruned.
  counts:number[]
  roots:(T.Object3D|undefined)[][]
  states:(ItemState|undefined)[]
  own:number[]
  // A firing car's last use was in a quiet zone (§2.6), by host seat.
  quiet:boolean[]
  fords?:T.Box3[]
  winter:boolean
  soundAt:number
  soundCount:number
  shake:{used:number, at:number}[]
}
const fresh = ():Omit<Scene,'streams'|'roots'|'own'|'shake'> => ({clock:0,stickers:[],counts:[],states:[],quiet:[],winter:false,
  soundAt:-Infinity,soundCount:0})
const makeScene = ():Scene => ({...fresh(),roots:[[],[]],own:[0,0],
  streams:Array.from({length:streamPool},()=>({id:-1,owner:0,back:false,elapsed:0,clock:0,heat:0,level:1,
    victims:new Int16Array(burstTicks(heatCap,3)),landed:0,popTick:0,popVictim:-1})),
  shake:[{used:0,at:-Infinity},{used:0,at:-Infinity}]})
const scene = (layer:ShowLayer) => layer.memory<Scene>('gatling',makeScene)

// Split view 1 swaps the two local seats; every other index is shared.
export const hostSeat = (seat:number, index:number) => seat && index>=0 && index<2 ? 1-index : index

// The splat blob: an ink rim round a white fill, facing +z, radius 1.
export function splatGeometry() {
  const lobes=9, steps=36, positions:number[]=[], colours:number[]=[]
  const ink=new T.Color(inkColour), white=new T.Color(0xffffff)
  const edge=(i:number)=>{
    const a=i/steps*Math.PI*2
    return (.82+.18*Math.sin(lobes*a)+.06*Math.sin(3*a+1))*1
  }
  const point=(i:number, r:number):[number,number,number]=>{
    const a=i/steps*Math.PI*2
    return [Math.cos(a)*r,Math.sin(a)*r,0]
  }
  const tri=(c:T.Color, ...p:[number,number,number][])=>{
    for(const v of p){positions.push(...v);colours.push(c.r,c.g,c.b)}
  }
  for(let i=0;i<steps;i++){
    const a=edge(i)*.86, b=edge(i+1)*.86
    tri(white,[0,0,0],point(i,a),point(i+1,b))
    tri(ink,point(i,a),point(i,edge(i)),point(i+1,edge(i+1)))
    tri(ink,point(i,a),point(i+1,edge(i+1)),point(i+1,b))
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  g.computeBoundingSphere()
  return g
}

// The body in the car's own frame: meshes taller than a flat decal.
export function panelBox(root:T.Object3D, into=new T.Box3()) {
  root.updateWorldMatrix(true,true)
  const inverse=new T.Matrix4().copy(root.matrixWorld).invert(), local=new T.Matrix4(), part=new T.Box3()
  into.makeEmpty()
  root.traverse(node=>{
    const mesh=node as T.Mesh
    if(!mesh.isMesh || !mesh.visible)return
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox()
    part.copy(mesh.geometry.boundingBox!).applyMatrix4(local.multiplyMatrices(inverse,mesh.matrixWorld))
    if(part.max.y-part.min.y>.05)into.union(part)
  })
  if(into.isEmpty())into.set(new T.Vector3(-.9,0,-2.2),new T.Vector3(.9,1.4,2.2))
  return into
}

const hash = (n:number) => {
  n=Math.imul(n ^ n>>>16,0x7feb352d)
  n=Math.imul(n ^ n>>>15,0x846ca68b)
  return ((n ^ n>>>16)>>>0)/4294967296
}

// What a line along z meets first in one cell: nothing, a body panel, or a
// part a splat never marks (glass, a driver or rider figure, a wheel).
export const Surface = {None:0, Body:1, Refuse:2} as const
type Surface = typeof Surface[keyof typeof Surface]
interface Face {depth:Float32Array; kind:Uint8Array}
// A car seen along z from behind (rear) and ahead (front), on a grid of
// cells over its lower body, in the car's own frame.
export interface StickerMap {box:T.Box3; x0:number; y0:number; cols:number; rows:number; rear:Face; front:Face}

const glassMaterial = /glass/i
const figureMaterial = /^(graphite leathers|rider armour|vermilion panels|reflective piping)$/i
const figureNode = /driver|rider|figure|passenger/i, wheelNode = /wheel|^tire$|tyre/i
// How a mesh's material reads to a splat. Undefined: see through it
// (hidden, or a transparent effect such as a glow or a shadow decal).
function surfaceOf(mesh:T.Object3D, material:T.Material, root:T.Object3D) {
  let wheel=false
  for(let node:T.Object3D|null=mesh;node && node!==root;node=node.parent){
    if(!node.visible)return undefined
    if(figureNode.test(node.name))return Surface.Refuse
    wheel||=wheelNode.test(node.name)
  }
  if(glassMaterial.test(material.name) || figureMaterial.test(material.name))return Surface.Refuse
  if(material.transparent || !material.visible)return undefined
  return wheel || wheelNode.test(material.name) ? Surface.Refuse : Surface.Body
}

// Renders the car's nearest surfaces along z into both faces' cells.
// Built once per car (a few milliseconds), never per frame.
export function stickerMap(root:T.Object3D):StickerMap {
  const box=panelBox(root)
  const height=box.max.y, x0=box.min.x, y0=Math.max(box.min.y,Math.min(height*.2,.3)-.3)
  const cols=Math.max(1,Math.ceil((box.max.x-x0)/cell)), rows=Math.max(1,Math.ceil((height*stickerTop-y0)/cell)+1)
  const rear={depth:new Float32Array(cols*rows).fill(-Infinity),kind:new Uint8Array(cols*rows)}
  const front={depth:new Float32Array(cols*rows).fill(Infinity),kind:new Uint8Array(cols*rows)}
  const inverse=new T.Matrix4().copy(root.matrixWorld).invert(), local=new T.Matrix4()
  const corner=new T.Vector3()
  // Every corner of a mesh once, in the car's own frame: a modelled body has
  // two hundred thousand triangles, and most of them lie between the cells.
  let spots=new Float64Array(3*4096)
  // side: the material's culling; flip: a mirrored mesh. A culled face is
  // not drawn from that side, so the view along z sees through it.
  const triangle=(kind:Surface, side:T.Side, flip:boolean, p:number, q:number, r:number)=>{
    const ax=spots[3*p], bx=spots[3*q], cx=spots[3*r]
    const i0=Math.max(0,Math.ceil((Math.min(ax,bx,cx)-x0)/cell-.5)), i1=Math.min(cols-1,Math.floor((Math.max(ax,bx,cx)-x0)/cell-.5))
    if(i0>i1)return
    const ay=spots[3*p+1], by=spots[3*q+1], cy=spots[3*r+1]
    const j0=Math.max(0,Math.ceil((Math.min(ay,by,cy)-y0)/cell-.5)), j1=Math.min(rows-1,Math.floor((Math.max(ay,by,cy)-y0)/cell-.5))
    if(j0>j1)return
    const area=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax)
    if(Math.abs(area)<1e-9)return
    const facesRear=(area>0)!==flip
    const rearSees=side===T.DoubleSide || (side===T.FrontSide)===facesRear
    const frontSees=side===T.DoubleSide || (side===T.FrontSide)!==facesRear
    const az=spots[3*p+2], bz=spots[3*q+2], cz=spots[3*r+2]
    for(let j=j0;j<=j1;j++){
      const y=y0+(j+.5)*cell
      for(let i=i0;i<=i1;i++){
        const x=x0+(i+.5)*cell
        const u=((bx-x)*(cy-y)-(by-y)*(cx-x))/area, v=((cx-x)*(ay-y)-(cy-y)*(ax-x))/area, w=1-u-v
        if(u<-1e-6 || v<-1e-6 || w<-1e-6)continue
        const z=u*az+v*bz+w*cz, k=j*cols+i
        if(rearSees && z>rear.depth[k]){rear.depth[k]=z;rear.kind[k]=kind}
        if(frontSees && z<front.depth[k]){front.depth[k]=z;front.kind[k]=kind}
      }
    }
  }
  root.traverse(node=>{
    const mesh=node as T.Mesh
    if(!mesh.isMesh || (mesh as T.InstancedMesh).isInstancedMesh)return
    const geometry=mesh.geometry, position=geometry.getAttribute('position'), index=geometry.index
    if(!position)return
    local.multiplyMatrices(inverse,mesh.matrixWorld)
    const flip=local.determinant()<0
    const length=index ? index.count : position.count
    const materials=Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    const groups=Array.isArray(mesh.material) && geometry.groups.length ? geometry.groups : [{start:0,count:length,materialIndex:0}]
    let placed=false
    for(const group of groups){
      const material=materials[group.materialIndex ?? 0]
      const kind=material && surfaceOf(mesh,material,root)
      if(kind===undefined)continue
      if(!placed){
        placed=true
        if(spots.length<3*position.count)spots=new Float64Array(3*position.count)
        for(let i=0;i<position.count;i++)corner.fromBufferAttribute(position,i).applyMatrix4(local).toArray(spots,3*i)
      }
      const end=Math.min(length,group.start+group.count), order=index?.array
      for(let i=group.start;i+2<end;i+=3){
        if(order)triangle(kind,material.side,flip,order[i],order[i+1],order[i+2])
        else triangle(kind,material.side,flip,i,i+1,i+2)
      }
    }
  })
  return {box,x0,y0,cols,rows,rear,front}
}

// The body's depth under a point of a face, between the four nearest cell
// centres, or NaN where any of them is off the body.
function bodyAt(map:StickerMap, face:Face, x:number, y:number) {
  const u=(x-map.x0)/cell-.5, v=(y-map.y0)/cell-.5
  const i=Math.floor(u), j=Math.floor(v), s=u-i, t=v-j
  if(i<0 || j<0 || i+1>=map.cols || j+1>=map.rows)return NaN
  const k=j*map.cols+i, {kind,depth}=face, cols=map.cols
  if(kind[k]!==Surface.Body || kind[k+1]!==Surface.Body || kind[k+cols]!==Surface.Body || kind[k+cols+1]!==Surface.Body)return NaN
  // A step between the cells (a rod, a panel edge) is no place for a disc.
  const a=depth[k], b=depth[k+1], c=depth[k+cols], d=depth[k+cols+1]
  if(Math.max(a,b,c,d)-Math.min(a,b,c,d)>cellStep)return NaN
  return (depth[k]*(1-s)+depth[k+1]*s)*(1-t)+(depth[k+cols]*(1-s)+depth[k+cols+1]*s)*t
}

// Where one ball's splat sits on a struck car: on a body panel facing the
// shooter, below the glass line, its whole disc on that panel. Undefined
// when no try finds one: the ball pops without a sticker.
export function stickerSpot(map:StickerMap, front:boolean, seed:number) {
  const {box}=map, face=front ? map.front : map.rear, outer=front ? box.min.z : box.max.z
  const height=box.max.y, width=Math.max(.2,(box.max.x-box.min.x)*.5)
  for(let t=0;t<stickerTries;t++){
    // Later tries take smaller discs nearer the middle, for narrow tails.
    const n=seed*stickerTries+t, size=(.16+.08*hash(n*3+1))*(1-.05*t), spread=1-t/stickerTries
    const low=Math.max(box.min.y+size,Math.min(height*.2,.3)), high=Math.max(low,height*stickerTop-size)
    // Anchor the centre on a measured point. Between samples the ray can
    // miss a narrow diffuser fin even when both neighbours hit it.
    const aim=(box.min.x+box.max.x)*.5+(hash(n*3+2)*2-1)*width*.7*spread
    const i=Math.floor((aim-map.x0)/cell)
    const j=Math.floor((low+(high-low)*hash(n*3+3)-map.y0)/cell)
    const x=map.x0+(i+.5)*cell, y=map.y0+(j+.5)*cell
    if(y+size>height*stickerTop || y-size<box.min.y || !Number.isFinite(bodyAt(map,face,x,y)))continue
    const depth=face.depth[j*map.cols+i]
    if(!(Math.abs(outer-depth)<=stickerReach))continue
    let flat=true
    for(let r=0;r<8 && flat;r++){
      const rim=bodyAt(map,face,x+Math.cos(r*Math.PI/4)*size*.8,y+Math.sin(r*Math.PI/4)*size*.8)
      flat=Math.abs(rim-depth)<=rimDepth
    }
    if(flat)return {x,y,z:depth+(front ? -.02 : .02),size,roll:hash(n*5+7)*Math.PI*2}
  }
  return undefined
}
const maps = new WeakMap<T.Object3D,StickerMap>()
const mapOf = (root:T.Object3D) => {
  let map=maps.get(root)
  if(!map)maps.set(root,map=stickerMap(root))
  return map
}

export class GatlingShow implements ItemShow {
  readonly kind = 'gatling' as const
  // The world's hit swirl and fragments take this: snow in winter.
  get color() {return this.snow ? snowColour : splatColours[0]}
  private snow = false
  readonly mount = 'gatling' as const
  readonly icon = gatlingIcon
  balls?:T.InstancedMesh
  splats?:T.InstancedMesh
  private readonly matrix = new T.Matrix4()
  private readonly pose = new T.Matrix4()
  private readonly local = new T.Matrix4()
  private readonly turn = new T.Quaternion()
  private readonly roll = new T.Quaternion()
  private readonly at = new T.Vector3()
  private readonly to = new T.Vector3()
  private readonly muzzle = new T.Vector3()
  private readonly aim = new T.Vector3()
  private readonly size = new T.Vector3()
  private readonly tint = new T.Color()
  private readonly white = new T.Color(0xffffff)
  private readonly z = new T.Vector3(0,0,1)
  private readonly meshes:T.InstancedMesh[] = []

  attach(layer:ShowLayer) {
    const ball=build('snowball')
    this.balls=new T.InstancedMesh(ball.parts[0].geometry,skin(),ballPool)
    this.balls.name='Gatling balls, tracers and stars'
    this.splats=new T.InstancedMesh(splatGeometry(),enamel,stickerCap.all)
    this.splats.name='Gatling splat stickers'
    this.meshes.length=0
    this.meshes.push(this.balls,this.splats)
    for(const mesh of this.meshes){
      mesh.setColorAt(0,this.tint.set(0xffffff))
      mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.frustumCulled=false
      mesh.count=0
      mesh.visible=false
      layer.root.add(mesh)
    }
  }

  frame(view:FrameView) {
    const s=scene(view.layer)
    const clock=view.layer.blasts.time
    // A new race on this scene: its clock starts again.
    if(clock<s.clock-.25){
      Object.assign(s,fresh())
      this.snow=false
      for(const shake of s.shake){shake.used=0;shake.at=-Infinity}
      for(const stream of s.streams)stream.id=-1
    }
    s.clock=clock
    for(let m=0;m<this.meshes.length;m++){
      // The stage's scene compile links these hidden meshes too, so the
      // prime frame leaves them hidden like every other frame.
      this.meshes[m].count=0
      this.meshes[m].visible=false
    }
    // A burst whose balls have all landed or flown off leaves the memory.
    for(let i=0;i<s.streams.length;i++){
      const stream=s.streams[i]
      if(stream.id>=0 && this.burstTime(s,stream)>streamEnd(stream.heat,stream.level))stream.id=-1
    }
    // Stickers past their time leave the list.
    let kept=0
    for(let i=0;i<s.stickers.length;i++){
      const sticker=s.stickers[i]
      if(clock-sticker.start<stickerTime && clock>=sticker.start)s.stickers[kept++]=sticker
      else s.counts[sticker.car]--
    }
    s.stickers.length=kept
  }

  // Burst seconds now: the shot's own time while it lives, then on by the clock.
  private burstTime(s:Scene, stream:Stream) {return stream.elapsed+Math.max(0,s.clock-stream.clock)}

  projectile(shot:ItemShot, view:ShotView) {
    if(shot.kind!==streamShot || shot.id===undefined || view.prime)return
    const s=scene(view.layer)
    const elapsed=streamLife(shot.heat,shot.level)-shot.life
    let stream:Stream|undefined, free:Stream|undefined
    for(let i=0;i<s.streams.length && !stream;i++){
      const slot=s.streams[i]
      if(slot.id===shot.id)stream=slot
      // A free slot, else the burst that started longest ago.
      else if(!free || free.id>=0 && (slot.id<0 || this.burstTime(s,slot)>this.burstTime(s,free)))free=slot
    }
    if(!stream){
      stream=free!
      stream.id=shot.id
      stream.owner=hostSeat(view.seat,shot.owner)
      stream.back=shot.speed<0
      stream.victims.fill(-2)
      stream.landed=0
      stream.popTick=-popEvery
      stream.popVictim=-1
    }
    stream.heat=shot.heat ?? 0
    stream.level=shot.level ?? 1
    stream.elapsed=elapsed
    stream.clock=s.clock
    const fired=Math.min(burstTicks(stream.heat,stream.level),Math.floor(elapsed/gatlingTime.tick+1e-6)+1)
    for(let k=0;k<fired;k++)if(stream.victims[k]===-2)stream.victims[k]=hostSeat(view.seat,shot.target)
  }

  // The use event sits at the firing car: its quiet zone quiets the pops.
  use(event:ItemEvent, view:BlastView) {
    this.season(view)
    scene(view.layer).quiet[hostSeat(view.seat,event.racer)]=view.quiet
  }
  blast(_event:ItemEvent, view:BlastView) {this.season(view);return false}
  // The road surface under an event tells the season; a ford tells nothing.
  private season(view:BlastView) {
    const s=scene(view.layer)
    if(view.surface===BlastSurface.Snow)s.winter=true
    else if(view.surface===BlastSurface.Dust)s.winter=false
    this.snow=s.winter
  }

  car(state:ItemState, view:CarView) {
    // The warm-up maps each car's body for its stickers.
    if(view.prime){mapOf(view.root);return}
    const s=scene(view.layer)
    const car=hostSeat(view.seat,view.index)
    s.roots[view.seat][view.index]=view.root
    s.states[car]=state
    if(view.own)s.own[view.seat]=view.index
    this.washInFord(s,view,car)
    for(let i=0;i<s.streams.length;i++){
      const stream=s.streams[i]
      if(stream.id>=0 && stream.owner===car)this.stream(s,stream,view)
    }
    if(!view.hidden)this.drawStickers(s,view,car)
  }

  // Leaves stickers on a car only while it stays out of the water.
  private washInFord(s:Scene, view:CarView, car:number) {
    if(!(s.counts[car]>0))return
    s.fords??=fords(view.layer.root)
    const {x,z}=view.root.position
    let wet=false
    for(let i=0;i<s.fords.length && !wet;i++){
      const box=s.fords[i]
      wet=x>=box.min.x-.5 && x<=box.max.x+.5 && z>=box.min.z-.5 && z<=box.max.z+.5
    }
    if(!wet)return
    let kept=0
    for(let i=0;i<s.stickers.length;i++)if(s.stickers[i].car!==car)s.stickers[kept++]=s.stickers[i]
    s.stickers.length=kept
    s.counts[car]=0
  }

  private poseOf(root:T.Object3D, into:T.Matrix4) {
    return into.compose(root.position,root.quaternion,root.scale)
  }

  // One burst from this car: the star, the balls in flight and their landings.
  private stream(s:Scene, stream:Stream, view:CarView) {
    const elapsed=this.burstTime(s,stream), back=stream.back
    const ticks=burstTicks(stream.heat,stream.level), firing=elapsed<ticks*gatlingTime.tick
    const pose=this.poseOf(view.root,this.pose)
    this.muzzlePoint(view.model,view.fit,back,pose,this.muzzle)
    this.aim.set(0,0,back ? 1 : -1).applyQuaternion(view.root.quaternion).normalize()
    if(firing){
      view.model?.animate(view.time,1)
    }
    const colour=s.winter ? snowColour : splatColours[stream.owner%splatColours.length]
    if(firing && !view.hidden){
      if(view.layer.smoke && view.motion)this.mist(view.layer.smoke,elapsed,stream.heat,colour)
      else this.star(elapsed,view.motion,stream.heat)
    }
    const clear=view.hidden ? bumperClear : 0
    const fired=Math.min(ticks,Math.floor(elapsed/gatlingTime.tick+1e-6)+1)
    for(let k=0;k<fired;k++){
      if(stream.landed>>k&1)continue
      const age=elapsed-k*gatlingTime.tick
      const victim=stream.victims[k]
      const root=victim>=0 ? s.roots[view.seat][hostSeat(view.seat,victim)] : undefined
      if(root){
        const box=mapOf(root).box
        this.to.set(0,box.max.y*.4,back ? box.min.z : box.max.z).applyMatrix4(this.poseOf(root,this.matrix))
        const flight=Math.max(.04,this.to.distanceTo(this.muzzle)/ballSpeed)
        if(age<flight){
          const u=age/flight
          this.at.lerpVectors(this.muzzle,this.to,u)
          this.at.y+=Math.sin(u*Math.PI)*.35
          this.ball(this.at,colour,view.motion,clear,stream.heat)
          continue
        }
        stream.landed|=1<<k
        this.land(s,stream,k,victim,root,colour,view)
        continue
      }
      // A miss flies on along the muzzle line and drops out of sight.
      const travel=age*ballSpeed
      if(travel>gatlingReach.ahead*(back ? gatlingReach.back : 1)*amp(stream.heat)+6)continue
      this.at.copy(this.muzzle).addScaledVector(this.aim,travel)
      this.at.y-=2*age*age
      this.ball(this.at,colour,view.motion,clear,stream.heat)
    }
  }

  // The muzzle anchor of the mounted drum, or the roof when none is drawn.
  // Back fire leaves from the tail.
  private muzzlePoint(model:ItemModel|undefined, fit:MountFit, back:boolean, pose:T.Matrix4, into:T.Vector3) {
    if(back)return into.set(fit.tail[0],fit.tail[1],fit.tail[2]+.3).applyMatrix4(pose)
    if(!model?.anchors.muzzle)return into.set(0,fit.height+.45,fit.z-1).applyMatrix4(pose)
    this.local.identity()
    for(let node:T.Object3D|null=model.anchors.muzzle;node && node!==model.root.parent;node=node.parent){
      node.updateMatrix()
      this.local.premultiply(node.matrix)
    }
    return into.setFromMatrixPosition(this.matrix.multiplyMatrices(pose,this.local))
  }

  private instance(mesh:T.InstancedMesh|undefined, matrix:T.Matrix4, colour:number) {
    if(!mesh || mesh.count>=mesh.instanceMatrix.count)return false
    mesh.setMatrixAt(mesh.count,matrix)
    mesh.setColorAt(mesh.count,this.tint.set(colour))
    mesh.count++
    mesh.visible=true
    mesh.instanceMatrix.needsUpdate=true
    mesh.instanceColor!.needsUpdate=true
    return true
  }

  // clear: no part of the ball or its tracer nearer the muzzle than this.
  // A hot burst's balls are larger and streak in the colour of its flames.
  private ball(at:T.Vector3, colour:number, motion:boolean, clear:number, heat:number) {
    if(clear && at.distanceTo(this.muzzle)<clear+(motion ? tracerLength : 0))return
    this.instance(this.balls,this.matrix.makeScale(ballScale*amp(heat),ballScale*amp(heat),ballScale*amp(heat)).setPosition(at),colour)
    if(!motion)return
    // A white tracer streak behind the ball, along its flight.
    this.turn.setFromUnitVectors(this.z,this.aim)
    const thick=heat ? .2 : .09
    this.size.set(thick/(2*ballRadius),thick/(2*ballRadius),tracerLength*amp(heat)/(2*ballRadius))
    this.at.addScaledVector(this.aim,-tracerLength*.5)
    this.instance(this.balls,this.matrix.compose(this.at,this.turn,this.size),heat ? heatColors[heat] : 0xffffff)
  }

  // Every shot leaves a small cloud of what it threw; it hangs and thins as the car runs into it.
  private mist(smoke:SmokeBalls, elapsed:number, heat:number, colour:number) {
    const beat=elapsed/gatlingTime.tick
    this.tint.setHex(colour).lerp(this.white,.35)
    const tint=this.tint.getHex()
    for(let i=0;i<3;i++){
      const shot=Math.floor(beat)-i, u=(beat-shot)/3
      if(shot<0)continue
      const spread=.10+.16*u, a=shot*2.4
      this.at.copy(this.muzzle).addScaledVector(this.aim,.12+.55*Math.sqrt(u))
      smoke.puff(this.at.x+spread*Math.cos(a)*.6,this.at.y+spread*Math.sin(a)*.6,this.at.z,(.16+.46*u)*amp(heat),shot*5,a,.62*(1-u)**1.5,tint)
    }
  }

  // Twenty flashes a second over three frames; a steady glint with Motion off.
  private star(elapsed:number, motion:boolean, heat:number) {
    const phase=motion ? Math.floor(elapsed*60)%3 : 1
    const scale=starFlash[phase]*amp(heat)*(heat ? 1.25 : 1)
    if(!scale)return
    this.at.copy(this.muzzle).addScaledVector(this.aim,.25)
    this.turn.setFromUnitVectors(this.z,this.aim)
    for(let arm=0;arm<starArms.length;arm++){
      this.roll.setFromAxisAngle(this.z,starArms[arm])
      this.size.set(muzzleStar.length*scale/(2*ballRadius),muzzleStar.thickness*scale/(2*ballRadius),muzzleStar.thickness*scale/(2*ballRadius))
      this.instance(this.balls,this.matrix.compose(this.at,this.roll.premultiply(this.turn),this.size),heat ? heatColors[heat] : starColour)
    }
  }

  // A ball lands: a splat sticker, a pop on every third, the sound and the
  // seat's own shake.
  private land(s:Scene, stream:Stream, k:number, victim:number, root:T.Object3D, colour:number, view:CarView) {
    const state=s.states[victim], id=stream.id
    // A guard or a fresh spin soaks the ball: the block's own pop shows it.
    // A ball with no body panel under it (a rider, glass, a gap) leaves none.
    if(!(state && (state.shield>0 || state.immune>0))){
      const spot=stickerSpot(mapOf(root),stream.back,id*16+k)
      if(spot)this.addSticker(s,{car:victim,start:s.clock,...spot,front:stream.back,colour})
    }
    const point=this.to, quiet=!!s.quiet[stream.owner]
    if(k-stream.popTick>=popEvery || victim!==stream.popVictim || k===burstTicks(stream.heat,stream.level)-1){
      stream.popTick=k
      stream.popVictim=victim
      view.layer.blasts.blast(popBase+(id&0xffff)*32+k,'S','gatling',point.x,point.y,point.z,.9,'circuit',quiet,0,
        s.winter ? BlastSurface.Snow : BlastSurface.Dust)
    }
    // Pops are batched to at most ten emits a second.
    s.soundCount++
    if(s.clock-s.soundAt>=1/peltEmitsPerSecond-1e-9){
      const pop=impactEmits.pop, intensity=Math.min(popIntensity.max,popIntensity.min+.05*(s.soundCount-1))
      impacts.emit({kind:pop.kind,intensity:quiet ? quieter(intensity) : intensity,
        x:point.x,y:point.y,z:point.z,cause:'blast'})
      s.soundAt=s.clock
      s.soundCount=0
    }
    // Each pelt on a local driver's own car shakes that seat's camera.
    for(let seat=0;seat<2;seat++){
      if((seat && !s.roots[1].length) || hostSeat(seat,s.own[seat])!==victim)continue
      const shake=s.shake[seat]
      if(s.clock-shake.at>streamLife(stream.heat,stream.level))shake.used=0
      shake.at=s.clock
      const amount=Math.min(impactEmits.pelt.shake!,peltShakeCap-shake.used)
      if(amount<=0)continue
      shake.used+=amount
      impacts.emit({kind:impactEmits.pelt.kind,intensity:impactEmits.pelt.intensity,audio:false,seat,shake:amount,
        x:point.x,y:point.y,z:point.z,cause:'item'})
    }
  }

  addSticker(s:Scene, sticker:Sticker) {
    s.counts??=[]
    const car=sticker.car
    if((s.counts[car] ?? 0)>=stickerCap.car){
      // The car's oldest sticker makes room.
      for(let i=0;i<s.stickers.length;i++)if(s.stickers[i].car===car){s.stickers.splice(i,1);s.counts[car]--;break}
    } else if(s.stickers.length>=stickerCap.all)s.counts[s.stickers.shift()!.car]--
    s.stickers.push(sticker)
    s.counts[car]=(s.counts[car] ?? 0)+1
  }

  private drawStickers(s:Scene, view:CarView, car:number) {
    if(!(s.counts[car]>0))return
    const pose=this.poseOf(view.root,this.pose)
    for(let i=0;i<s.stickers.length;i++){
      const sticker=s.stickers[i]
      if(sticker.car!==car)continue
      const age=s.clock-sticker.start
      if(age>=stickerTime || age<0)continue
      const size=sticker.size*Math.min(1,(stickerTime-age)/.2,view.motion ? .4+age*12 : 1)
      this.turn.setFromAxisAngle(this.z,sticker.roll)
      if(sticker.front)this.turn.premultiply(this.roll.setFromAxisAngle(T.Object3D.DEFAULT_UP,Math.PI))
      this.local.compose(this.at.set(sticker.x,sticker.y,sticker.z),this.turn,this.size.setScalar(size))
      this.instance(this.splats,this.matrix.multiplyMatrices(pose,this.local),sticker.colour)
    }
  }

  /** For the tests: the stickers alive on a car (host seat). */
  stickersOn(layer:ShowLayer, car:number) {
    const s=scene(layer)
    return s.stickers.filter(sticker=>sticker.car===car && s.clock-sticker.start<stickerTime)
  }
}

// Every ford's water in the scene this layer hangs in, in world space.
function fords(root:T.Object3D) {
  let top=root
  while(top.parent)top=top.parent
  const boxes:T.Box3[]=[]
  top.updateWorldMatrix(true,true)
  top.traverse(node=>{if(node.name==='Ford | cross current')boxes.push(new T.Box3().setFromObject(node))})
  return boxes
}

// HUD art: a six-barrel drum gun on its stand, firing a pink ball.
export const gatlingIcon = `<g transform="rotate(-8 50 50)">
  <path d="M14 66H52L56 80H18Z" fill="#0a142c" stroke="#fffbe5" stroke-width="4" stroke-linejoin="round"/>
  <circle cx="30" cy="52" r="17" fill="#1262d5" stroke="#fffbe5" stroke-width="4"/>
  <circle cx="30" cy="52" r="9" fill="#37f6ff"/>
  <path d="M40 40H78V64H40Z" fill="#364c70" stroke="#fffbe5" stroke-width="4" stroke-linejoin="round"/>
  <path d="M42 45H80M42 52H82M42 59H80" stroke="#97b9dd" stroke-width="4" stroke-linecap="round"/>
  <path d="M76 38V66" stroke="#ffb21a" stroke-width="6"/>
  <circle cx="30" cy="52" r="3" fill="#0a142c"/>
</g>
<circle cx="86" cy="26" r="11" fill="#ff4eae" stroke="#fffbe5" stroke-width="4"/>
<path d="M82 22Q85 19 89 21" fill="none" stroke="#fffbe5" stroke-width="3" stroke-linecap="round"/>
<path d="M66 33 74 30M70 40 77 38" stroke="#fffbe5" stroke-width="3" stroke-linecap="round"/>`

export const gatlingShow = new GatlingShow()
