import * as T from 'three'
import { cars, hasTallCab, makeTune } from './cars'
import { exposedSeat } from './item-core'
import type { ItemModel, MountFit } from './item-models'
import type { Roof } from './item-models/rack'
import type { Car } from './types'
import { makeVehicle } from './vehicle'

// Where each vehicle carries a weapon mount, in its sprung frame (y up,
// +z to the rear). The table says where along the car the rack stands and how
// wide; how high the roof is there, and where the tail ends, is measured on
// the body itself (settle below), whatever kit, wing or cab it wears. The
// heights in the table are for a caller without a body, and a check on the
// measure. The Hvellur's rammer hangs close behind the tail, below lamps and
// plate. Every sill stays open: from the low lens of a boost tunnel a cross-feed
// would hide the car ahead. test/item-mounts.test.ts holds every rule.
const tow=.3
const handSet:Record<Car['id'],MountFit>={
  // The road cars' forks reach .575 m forward from the tail anchor. Leave
  // room for the return of the rear valance under the bumper.
  // Feet on the roof skin, just ahead of the hatch spoiler.
  cx30:{height:1.481, z:.3, halfSpan:.64, tail:[0,tow,2.92], openSill:true, hoop:{y:tow, z:2.57, scale:.9}},
  // Feet on the estate's own roof rails.
  volvo:{height:1.483, z:.16, halfSpan:.64, tail:[0,tow,3.07], openSill:true, hoop:{y:tow, z:2.72, scale:.9}},
  lancer:{height:1.332, z:.1, halfSpan:.64, tail:[0,tow,2.86], openSill:true, hoop:{y:tow, z:2.5, scale:.9}},
  // Feet on the wagon's roof rails.
  legacy01:{height:1.458, z:.16, halfSpan:.64, tail:[0,tow,3.06], openSill:true, hoop:{y:tow, z:2.71, scale:.9}},
  legacy03:{height:1.362, z:.16, halfSpan:.64, tail:[0,tow,3.04], openSill:true, hoop:{y:tow, z:2.69, scale:.9}},
  corolla:{height:1.382, z:.2, halfSpan:.64, tail:[0,tow,2.86], openSill:true, hoop:{y:tow, z:2.51, scale:.9}},
  // Feet on the roof rails, clear of the hatch spoiler.
  cx3:{height:1.47, z:.2, halfSpan:.64, tail:[0,tow,2.86], openSill:true, hoop:{y:tow, z:2.51, scale:.9}},
  // Over the front seats, ahead of the raised rear roof.
  rover:{height:1.959, z:-.2, halfSpan:.64, tail:[0,.45,2.52], openSill:true, hoop:{y:tow, z:2.31, scale:1}},
  // Every Massey: on the cab roof between the post and the rear rail, clear
  // of the stack, beacon and wing.
  massey:{height:2.612, z:.78, halfSpan:.675, tail:[0,.55,2.8], openSill:true, hoop:{y:tow, z:2.55, scale:1}},
  // Feet on the Fjall's roof rails, above its beacon and lamp bar.
  'massey-rally':{height:2.941, z:.7, halfSpan:.675, tail:[0,.55,2.8], openSill:true, hoop:{y:tow, z:2.55, scale:1}},
  'massey-rod':{height:2.187, z:.8, halfSpan:.675, tail:[0,.55,2.8], openSill:true, hoop:{y:tow, z:2.61, scale:1}},
  'massey-super':{height:2.543, z:.8, halfSpan:.675, tail:[0,.55,2.75], openSill:true, hoop:{y:tow, z:2.53, scale:1}},
  // Forward on the cab, so the launcher's bell clears the raised air brake.
  'massey-max':{height:2.346, z:.48, halfSpan:.675, tail:[0,.55,2.85], openSill:true, hoop:{y:tow, z:2.5, scale:1}},
  // Side cases at the rider's hips; their frame crosses over the tail cowl,
  // behind the rider. Cases and hitch bank with the bike (mountCarrier), so
  // at full lean the lowest case still clears the road by 0.1 m.
  motorbike:{height:1.14, z:.2, halfSpan:.87, tail:[0,.55,1.57], rider:true, openSill:true, hoop:{y:.3, z:1.28, scale:.8}},
  // Behind the canopy's crest, ahead of the air brake.
  lundi:{height:1.49, z:.3, halfSpan:.64, tail:[0,.4,2.45], openSill:true, hoop:{y:tow, z:2.11, scale:.9}},
  // Feet on the cab's lamp rack, well ahead of the recovery boom.
  toggi:{height:2.416, z:-.9, halfSpan:.72, tail:[0,.44,2.79], openSill:true, hoop:{y:tow, z:2.48, scale:1}},
}

const box=new T.Box3(), part=new T.Box3()
const inverse=new T.Matrix4(), local=new T.Matrix4()

// The visible body: flat decals such as tyre shadows and hidden effects
// do not count.
export function bodyBox(root:T.Object3D, into=new T.Box3()) {
  root.updateWorldMatrix(true,true)
  inverse.copy(root.matrixWorld).invert()
  into.makeEmpty()
  root.traverse(node=>{
    const mesh=node as T.Mesh
    if(!mesh.isMesh || !mesh.visible)return
    const geometry=mesh.geometry
    if(!geometry.boundingBox)geometry.computeBoundingBox()
    part.copy(geometry.boundingBox!).applyMatrix4(local.multiplyMatrices(inverse,mesh.matrixWorld))
    if(part.max.y-part.min.y>.05)into.union(part)
  })
  return into
}

// A vehicle with no hand-set fit: rails on the roof and a hitch on the
// tail from its body box; an exposed rider takes side cases instead.
export function measureMount(car:Car, root:T.Object3D):MountFit {
  const {min,max}=bodyBox(root,box)
  const top=max.y, halfWidth=Math.max(-min.x,max.x)
  if(exposedSeat(car.id) && !car.id.startsWith('massey')) {
    return {height:top*.25, z:(min.z+max.z)*.5, halfSpan:halfWidth+.34, tail:[0,top*.35,max.z+.5], rider:true}
  }
  return {
    height:top, z:(min.z+max.z)*.5+(max.z-min.z)*.05,
    halfSpan:T.MathUtils.clamp(halfWidth*.62,.42,.8),
    tail:[0,top*.55,max.z+.05],
    openSill:hasTallCab(car) || undefined,
  }
}

// A rider's mounts ride the bike's sprung frame, which banks on the Lean
// pivot through a corner, as real panniers ride the subframe. The hoop on
// the tow hitch stays upright on the road behind the tail.
export function mountCarrier(root:T.Object3D, placement:MountFit) {
  return placement.rider ? root.getObjectByName('Sprung frame') : undefined
}
export const banksWithRider=({anchors}:ItemModel, placement:MountFit)=>
  !!placement.rider && !(anchors.emitter && placement.hoop)
// The carrier's pose in its vehicle's root frame: the identity at rest.
export function carrierPose(root:T.Object3D, carrier:T.Object3D, into:T.Matrix4) {
  into.identity()
  for(let node:T.Object3D|null=carrier;node && node!==root;node=node.parent){
    node.updateMatrix()
    into.premultiply(node.matrix)
  }
  return into
}

// ---- The body as it stands ----------------------------------------------------

const cell=.03, wide=1.29
class Relief implements Roof {
  private static made=0
  readonly id='roof-'+(++Relief.made)
  private readonly nx=Math.ceil(2*wide/cell)
  private readonly nz:number
  private readonly top:Float32Array
  /** The rearmost metal between the wheels at bumper height, and the lowest of it. */
  end=-Infinity
  under=Infinity
  found=false

  constructor(root:T.Object3D, private readonly z0:number, z1:number, floor:number) {
    this.nz=Math.ceil((z1-z0)/cell)
    this.top=new Float32Array(this.nx*this.nz).fill(-Infinity)
    root.updateWorldMatrix(true,true)
    inverse.copy(root.matrixWorld).invert()
    const rear:number[]=[]
    root.traverseVisible(node=>{
      const mesh=node as T.Mesh
      if(!mesh.isMesh)return
      const paints=Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      if(paints.every(m=>m.transparent && !m.depthWrite))return
      const {geometry}=mesh, position=geometry.attributes.position, index=geometry.index
      if(!geometry.boundingBox)geometry.computeBoundingBox()
      part.copy(geometry.boundingBox!).applyMatrix4(local.multiplyMatrices(inverse,mesh.matrixWorld))
      // A flat sheet low down is a shadow; up here it is the roof.
      const high=part.max.y>floor, back=part.max.z>.9 && part.min.y<.8
      if(!high && !(part.max.y-part.min.y>.05))return
      if(!high && !back)return
      const e=local.elements, n=index ? index.count : position.count
      // Every corner once, then only the triangles that reach the roof.
      const at=new Float32Array(position.count*3)
      for(let i=0;i<position.count;i++){
        const x=position.getX(i), y=position.getY(i), z=position.getZ(i)
        at[3*i]=e[0]*x+e[4]*y+e[8]*z+e[12]
        const h=at[3*i+1]=e[1]*x+e[5]*y+e[9]*z+e[13], d=at[3*i+2]=e[2]*x+e[6]*y+e[10]*z+e[14]
        if(back && d>.9 && h<.78 && h>.12 && Math.abs(at[3*i])<.52)rear.push(h,d)
      }
      if(!high)return
      for(let t=0;t+2<n;t+=3){
        const a=3*(index ? index.getX(t) : t), b=3*(index ? index.getX(t+1) : t+1), c=3*(index ? index.getX(t+2) : t+2)
        if(at[a+1]<floor && at[b+1]<floor && at[c+1]<floor)continue
        const ux=at[b]-at[a], uy=at[b+1]-at[a+1], uz=at[b+2]-at[a+2], vx=at[c]-at[a], vy=at[c+1]-at[a+1], vz=at[c+2]-at[a+2]
        const steps=Math.min(200,Math.max(1,Math.ceil(Math.max(Math.hypot(ux,uz),Math.hypot(vx,vz),Math.hypot(ux-vx,uz-vz))/(cell*.8))))
        for(let i=0;i<=steps;i++)for(let j=0;j<=steps-i;j++){
          const s=i/steps, r=j/steps, col=Math.floor((at[a]+ux*s+vx*r+wide)/cell), row=Math.floor((at[a+2]+uz*s+vz*r-z0)/cell)
          if(col<0 || row<0 || col>=this.nx || row>=this.nz)continue
          const k=row*this.nx+col, y=at[a+1]+uy*s+vy*r
          if(y>this.top[k])this.top[k]=y
          this.found=true
        }
      }
    })
    for(let i=0;i<rear.length;i+=2)if(rear[i]>.2 && rear[i]<.75)this.end=Math.max(this.end,rear[i+1])
    for(let i=0;i<rear.length;i+=2)if(rear[i+1]>this.end-.34)this.under=Math.min(this.under,rear[i])
    this.rear=rear
  }
  private readonly rear:number[]
  /** Where the body ends between two heights. */
  back(low:number, high:number) {
    let end=-Infinity
    for(let i=0;i<this.rear.length;i+=2)if(this.rear[i]>=low && this.rear[i]<=high)end=Math.max(end,this.rear[i+1])
    return end
  }
  at(x:number, z:number) {
    const i=Math.floor((x+wide)/cell), j=Math.floor((z-this.z0)/cell)
    return i<0 || j<0 || i>=this.nx || j>=this.nz ? -Infinity : this.top[j*this.nx+i]
  }
  peak(x0:number, x1:number, z0:number, z1:number) {
    let best=-Infinity
    for(let x=x0;x<=x1+1e-6;x+=cell*.9)for(let z=z0;z<=z1+1e-6;z+=cell*.9)best=Math.max(best,this.at(x,z))
    return best
  }
}
/** Room between the roof and a shoe for the bar it stands on. */
export const barRoom=.028

function settle(table:MountFit, root:T.Object3D):MountFit {
  if(table.rider)return table
  const {z,halfSpan:s}=table, relief=new Relief(root,z-1.1,3.6,table.height-.75)
  if(!relief.found)return table
  let feet=-Infinity, belly=-Infinity
  for(const e of [-s,s]){
    feet=Math.max(feet,relief.peak(e-.26,e+.26,z-.26,z+.26))
    belly=Math.max(belly,relief.peak(e-.19,e+.19,z-.80,z+.56))
  }
  const height=Math.max(feet+barRoom,belly+.004)
  // A body that has not come yet, or a pose nobody foresaw: trust the table.
  const {hoop}=table, beam=T.MathUtils.clamp(relief.under-.055,.225,.42)
  // Its sole reaches .16 forward of the beam, and it never tucks in deeper than the bumper hides it.
  const behind=Math.max(relief.back(beam-.13,beam+.13)+.175,relief.end+.04)
  return {...table,
    height:Math.abs(height-table.height)<.45 ? height : table.height,
    hoop:hoop && relief.end>.9 && Math.abs(relief.end-hoop.z)<.8 ? {y:beam,z:behind,scale:1} : hoop,
    roof:relief}
}

const fits=new Map<string,MountFit>(), settled=new WeakMap<T.Object3D,MountFit>()
/** The place for a mount on this vehicle: measured where there is a body to measure. */
export function mountFor(id:Car['id'], root?:T.Object3D):MountFit {
  let table=fits.get(id) ?? handSet[id]
  if(!table){
    const car=cars.find(c=>c.id===id)
    if(!car)throw new Error('No vehicle '+id)
    table=measureMount(car,root ?? makeVehicle(car,makeTune(car)).root)
    fits.set(id,table)
  }
  if(!root)return table
  let own=settled.get(root)
  if(!own)settled.set(root,own=settle(table,root))
  return own
}
