import * as T from 'three'
import { coated, coatOf, creaseNormals, fineItems, flatten, forged, lathe, prism } from './coat'
import type { Forge } from './forge'
import { inArena, stock, type Paint } from './paints'
import { drawLink, drawRack, drawSupply, wayHome, type Roof } from './rack'
import { shade, unshaded, whenShaded } from './shade'
import { rest, type Act } from './stagecraft'
import { bazooka, rocket } from './bazooka'
import { homing, seeker } from './homing'
import { gatling, paintball, snowball } from './gatling'
import { mine, mineDrop } from './mine'
import { shockwave } from './shockwave'
import { shield } from './shield'
import { turbo } from './turbo'
import { ride } from './ride'
import { firework, fireworkRocket } from './firework'

const mounts = { bazooka, homing, gatling, mine, shockwave, shield, turbo, ride, firework }
const models = { ...mounts, rocket, seeker, paintball, snowball, mineDrop, fireworkRocket }
export type ModelKind = keyof typeof models
export const mountKinds = Object.keys(mounts) as (keyof typeof mounts)[]
export const modelKinds = Object.keys(models) as ModelKind[]

// Only the shared prizes live here. I9 owns the three home specials.
export { createItemBatch, MountBatch } from './batch'
export { glass } from './shield'
export type ModelPalette = 'circuit' | 'arena'
type Point = [number, number, number]
/** A turned profile: the first ring, then [distance, radius, colour of the strip before]. */
export type Cuts = [[number,number], ...[number,number,number][]]
export type Part = T.Mesh<T.BufferGeometry,T.Material>
export interface Anchors {
  left?: T.Group
  right?: T.Group
  bridge?: T.Group
  carrier?: Part
  sill?: Part
  tail?: T.Group
  underbody?: T.Group
  saddle?: T.Object3D
  emitter?: T.Object3D
  muzzle?: T.Object3D
  exhaust?: T.Object3D
  secondExhaust?: T.Object3D
  spin?: Part
  dish?: Part
  bubble?: Part
  lamp?: Part
  flames?: Part[]
  charges?: Part[]
}
export interface Link { from:Point; to:Point; r:number; paint:Paint }
export interface ItemModel {
  root: T.Group
  /** How far the machine has unfolded and what it is doing; see stagecraft.ts. */
  act?: Act
  anchors: Anchors
  /** Local matrices are relative to each part's parent. Use matrixWorld after posing. */
  parts: readonly Part[]
  /** Absolute seconds, activation/recoil 0..1, remaining charges and optional lock yaw in radians.
   * Keep time fixed on pause. A held item has fire=0. */
  animate: (seconds:number, fire?:number, charges?:number, yaw?:number) => void
  /** Bends the rack and lays the hoses to the car it stands on; fit() calls it. */
  rig?: (placement:MountFit) => void
  dispose: () => void
}

export interface MountFit {
  /** Height and fore/aft station of the rail feet in vehicle space. */
  height:number
  z:number
  halfSpan:number
  tail:Point
  /** Vehicle floor above the road during a ride, normally anchors.saddle.position.y. */
  lift?:number
  /** On tall cabs the cross-feed and bottom of the horn run inside the roof. */
  openSill?:boolean
  /** Side cases and a rear rack for an exposed rider. */
  rider?:boolean
  /** Where the Hvellur's rammer hangs: its beam in vehicle space, close behind
   * the tail and below lamps and plate. */
  hoop?:{y:number, z:number, scale:number}
  /** The body as it really is, for the rack and its hoses. */
  roof?:Roof
}

// The bike's feet straddle the rider. Keep the short seeker nose forward of
// the helmet too. I10 can tune individual feet, shell and hitch after fitting.
export const panniers:MountFit = {height:.415,z:.06,halfSpan:.81,tail:[0,.58,1.62],rider:true}

/** Set datums at equip time, then animate the posed item. */
export function fit({anchors:a,animate,rig}:ItemModel, placement:MountFit) {
  const { height, z, halfSpan, tail }=placement
  a.left?.position.set(-halfSpan,height,z)
  a.right?.position.set(halfSpan,height,z)
  const scale=placement.rider ? .8 : 1
  a.left?.scale.setScalar(scale)
  a.right?.scale.setScalar(scale)
  if (a.sill) a.sill.visible=!placement.openSill
  if (a.bridge && a.emitter) {
    const {y,z:behind,scale:size}=placement.hoop ?? {y:.3,z:tail[2]-.27,scale:.8}
    a.bridge.position.set(0,y,behind)
    a.bridge.scale.setScalar(size)
  } else if (a.bridge) {
    a.bridge.position.set(0,height,placement.rider ? .672 : z)
    a.bridge.scale.set(halfSpan/.64,1,1)
  }
  rig?.(placement)
  if (a.carrier) {
    a.carrier.visible=!!placement.rider
    a.carrier.position.x=halfSpan/scale
    a.carrier.scale.set(halfSpan/(.64*scale),1,1/scale)
  }
  a.tail?.position.set(...tail)
  if (a.underbody && a.saddle) {
    a.underbody.position.y=-(placement.lift ?? a.saddle.position.y)
    animate(0)
  }
}

/** Folded on his own car a machine stands small and low, out of the driver's way.
 * It grows to its full size as it throws itself open. */
export const stowed=.7
export function stow({anchors:a,act}:ItemModel, placement:MountFit, own:boolean) {
  if (placement.rider) return
  const size=own && act ? stowed+(1-stowed)*Math.min(1,Math.max(0,act.open)) : 1
  a.left?.scale.setScalar(size)
  a.right?.scale.setScalar(size)
}

// Geometry keys denote identical local shapes, including in flight. Every
// live part owns a lease. A batch leases its own materials and dome geometry.
export const enamel = new T.MeshBasicMaterial({ name:'Item enamel', vertexColors:true, toneMapped:false })
/** The paint of geometry built under the graphics in force: lit metal on High, flat enamel below it. */
export const skin = ():T.MeshBasicMaterial|T.MeshStandardMaterial => fineItems() ? coated : enamel
export { coated }
const geometries = new Map<string,T.BufferGeometry>()
const users = new Map<T.BufferGeometry|T.Material,number>()
export function retain(asset:T.BufferGeometry|T.Material) {
  users.set(asset,(users.get(asset) ?? 0)+1)
  return () => {
    const left=users.get(asset)!-1
    if (left) users.set(asset,left)
    else {
      users.delete(asset)
      // A shape is kept for the next race. A rack belongs to one car.
      if (asset.name.includes('/rack/')) geometries.delete(asset.name)
      asset.dispose()
    }
  }
}

/** Metres, +Y up, -Z forward. Socket +Z points out. The default datum is
 * the rail surface. Use fit() for a vehicle-local root. The show layer sets
 * bubble position and scale. Projectiles are centred except the seated mine. */
export function build(kind:ModelKind, palette:ModelPalette='circuit'):ItemModel {
  const kit = new Kit(palette)
  kit.root.name = kind
  models[kind](kit)
  kit.settle()
  if (kit.anchors.left) {
    const carrier=kit.anchors.carrier=kit.make('Pannier frame',kit.anchors.left,f=>{
      // Bent tube round the tail, with a plate under each case.
      f.tube([[-.64,-.040,-.13],[-.64,-.040,.44],[-.60,-.040,.53],[-.50,-.040,.560],[.50,-.040,.560],[.60,-.040,.53],[.64,-.040,.44],[.64,-.040,-.13]],.0145,stock.zinc)
      for (const side of [-1,1]) {
        f.block([side*.64,-.018,.10],[.20,.012,.50],stock.ink,{bevel:.003})
        if (f.near) for (const z of [-.08,.28]) f.at([side*.64,-.040,z],()=>f.clip(.0145,stock.bright,.020))
      }
    },[0,0,0],true)
    kit.settle()
    carrier.visible=false
  }
  const { root, anchors, animate, parts } = kit
  root.updateMatrixWorld()
  return { root, act:kit.act, anchors, animate, parts, rig:p=>kit.rig(p), dispose:()=>kit.dispose() }
}

export class Kit {
  readonly root = new T.Group()
  readonly anchors: Anchors = {}
  readonly parts: Part[] = []
  readonly act: Act = rest()
  /** Hoses and cables over the roof, from the left unit's space to the right one's; the rack lays them. */
  readonly links: Link[] = []
  private readonly leases = new Map<Part,(()=>void)[]>()
  private rigged?:string
  private rack:Part[] = []
  private fresh:{mesh:Part, alone:boolean}[] = []
  animate:ItemModel['animate'] = () => {}
  readonly ink = 0x0a142c
  readonly steel = 0x364c70
  readonly ice = 0x97b9dd
  readonly white = 0xfffbe5
  readonly trim:number
  readonly lemon:number
  readonly red = 0xff3726
  readonly blue = 0x1262d5
  readonly cyan = 0x37f6ff
  /** Rounded, lit castings for High. Set once: a kit never mixes both kinds. */
  readonly fine = fineItems()
  private hot = false
  private positions:number[] = []
  private colors:number[] = []
  private normals:number[] = []
  private coats:number[] = []

  constructor(private palette:ModelPalette) {
    // Circuit brass stays on the circuit. Arena tape owns the entire yellow band.
    this.trim = palette==='arena' ? 0xff7a3c : 0xffb21a
    this.lemon = palette==='arena' ? 0xfff2c2 : 0xffed65
  }

  unit(name:'left'|'right'|'bridge'|'tail'|'underbody') {
    const unit = new T.Group()
    unit.name = name
    unit.position.x = name==='left' ? -.64 : name==='right' ? .64 : 0
    this.root.add(unit)
    this.anchors[name]=unit
    return unit
  }

  mark(parent:T.Object3D, name:'muzzle'|'exhaust'|'secondExhaust'|'saddle'|'emitter', ...at:Point) {
    const point = new T.Object3D()
    point.name = name
    point.position.set(...at)
    if (name==='muzzle') point.rotation.y = Math.PI
    parent.add(point)
    this.anchors[name] = point
    return point
  }

  add(name:string, parent:T.Object3D, make:()=>T.BufferGeometry, material:T.Material) {
    const key=this.palette+'/'+name+(this.fine ? '/fine' : '')
    const own=unshaded()
    let geometry=geometries.get(key) ?? own?.get(key)
    if (!geometry) {
      const made=geometry=make()
      made.name=key
      own?.set(key,made)
      // Somebody who could not wait may have made it whole meanwhile.
      whenShaded(()=>{ if (!geometries.has(key)) geometries.set(key,made) })
    }
    const mesh = new T.Mesh(geometry,material)
    mesh.name = name
    parent.add(mesh)
    this.parts.push(mesh)
    this.leases.set(mesh,[retain(geometry),retain(material)])
    return mesh
  }
  private drop(part:Part) {
    for (const release of this.leases.get(part) ?? []) release()
    this.leases.delete(part)
    part.removeFromParent()
  }
  dispose() {
    this.root.removeFromParent()
    for (const part of this.parts) this.drop(part)
    this.parts.length = 0
    this.root.clear()
  }

  rig(placement:MountFit) {
    const { roof } = placement
    if (this.rigged===roof?.id) return
    for (const part of this.rack) {
      this.drop(part)
      this.parts.splice(this.parts.indexOf(part),1)
    }
    this.rack=[]
    this.rigged=roof?.id
    if (!roof || placement.rider || this.anchors.emitter) return
    const lay=(name:string, key:string, draw:(f:Forge)=>void)=>this.rack.push(this.plain(name,'rack/'+roof.id+key,draw))
    lay('Roof rack','',f=>drawRack(f,placement))
    if (!this.links.length) return
    const home=wayHome(placement)
    if (home) lay('Supply hose','/supply',f=>drawSupply(f,home))
    lay('Hoses','/'+this.root.name.replace(' mount',''),f=>{ for (const link of this.links) drawLink(f,link,placement) })
  }
  /** A part made to measure: no baked shade, only a little less sky than open air. */
  private plain(name:string, key:string, draw:(f:Forge)=>void) {
    const swap=this.palette==='arena' ? inArena : undefined
    const finish=(g:T.BufferGeometry)=>{
      const {coat}=g.attributes
      for (let i=0;i<coat.count;i++) coat.setW(i,.8)
      if (!this.fine) flatten(g)
      return g
    }
    const mesh=this.add(key,this.root,()=>{
      const g=finish(forged(draw,this.fine,swap))
      if (this.fine) {
        const light:T.BufferGeometry=g.userData.light=finish(forged(draw,false,swap))
        g.addEventListener('dispose',()=>light.dispose())
      }
      return g
    },skin())
    mesh.name=name
    return mesh
  }

  geometry(draw:()=>void) {
    draw()
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    g.setIndex(Array.from({length:this.positions.length/3},(_,i)=>i))
    if (this.fine) {
      creaseNormals(this.positions,this.normals)
      g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3))
      g.setAttribute('coat',new T.Float32BufferAttribute(this.coats,4))
      g.setAttribute('grain',new T.Float32BufferAttribute(new Float32Array(this.coats.length),4))
    }
    this.positions.length = this.colors.length = this.normals.length = this.coats.length = 0
    return g
  }

  part(name:string, parent:T.Object3D, draw:()=>void, ...at:Point) {
    const mesh=this.add(name,parent,()=>this.geometry(draw),skin())
    mesh.position.set(...at)
    return mesh
  }

  /** A part from the workshop (forge.ts). alone: it spins or flies, so it takes no shade from its neighbours. */
  make(name:string, parent:T.Object3D, draw:(f:Forge)=>void, at:Point=[0,0,0], alone=false) {
    const swap=this.palette==='arena' ? inArena : undefined
    let made=false
    const mesh=this.add(name,parent,()=>{
      made=true
      const g=forged(draw,this.fine,swap)
      if (this.fine) {
        const light:T.BufferGeometry=g.userData.light=forged(draw,false,swap)
        g.addEventListener('dispose',()=>light.dispose())
      }
      return g
    },skin())
    mesh.position.set(...at)
    if (made) this.fresh.push({mesh,alone})
    else mesh.userData.alone=alone
    return mesh
  }
  /** Everything stands where it is carried: give the new parts their shade. */
  settle() {
    const {fresh}=this
    if (!fresh.length) return
    this.root.updateMatrixWorld(true)
    const inside=new T.Matrix4().copy(this.root.matrixWorld).invert()
    const entry=(mesh:Part,isNew:boolean)=>({geometry:mesh.geometry,matrix:new T.Matrix4().multiplyMatrices(inside,mesh.matrixWorld),fresh:isNew,light:mesh.geometry.userData.light})
    const together=fresh.filter(f=>!f.alone).map(f=>f.mesh)
    if (together.length) {
      const others=this.parts.filter(p=>p.visible && !p.userData.alone && !together.includes(p) && !fresh.some(f=>f.mesh===p) && !p.material.transparent)
      shade([...together.map(m=>entry(m,true)),...others.map(m=>entry(m,false))],this.anchors.left || this.anchors.bridge ? 0 : undefined)
    }
    for (const {mesh,alone} of fresh) {
      if (alone) shade([{...entry(mesh,true),matrix:new T.Matrix4()}])
      mesh.userData.alone=alone
      if (!this.fine) whenShaded(()=>{flatten(mesh.geometry)})
    }
    fresh.length=0
  }

  /** Fire, sparks and lamps: their own light, never the sun's. */
  lit(draw:()=>void) {
    return () => {
      this.hot=true
      draw()
      this.hot=false
    }
  }

  private dress(hex:number, corners:number, worn=false) {
    const [paint,rough,metal,glow] = this.hot ? [hex,1,0,1] : coatOf(hex)
    const tint = new T.Color(paint)
    // Handling polishes the rolled edges first.
    if (worn && !glow) tint.lerp(new T.Color(0xe9edf2),metal>.8 ? .3 : .16)
    for (let i=0;i<corners;i++) {
      this.colors.push(tint.r,tint.g,tint.b)
      this.coats.push(worn ? rough*.86 : rough,metal,glow,1)
    }
  }

  private readonly emit = (hex:number, worn:boolean, ...corners:(readonly [T.Vector3,T.Vector3])[]) => {
    for (const i of corners.length===4 ? [0,1,2,0,2,3] : [0,1,2]) {
      const [p,n]=corners[i]
      this.positions.push(p.x,p.y,p.z)
      this.normals.push(n.x,n.y,n.z)
    }
    this.dress(hex,corners.length===4 ? 6 : 3,worn)
  }

  // The prop pitches, the simulation socket stays level.
  rake(parent:T.Group, y:number, degrees:number, nose:number) {
    const frame = new T.Group()
    frame.rotation.x = degrees*Math.PI/180
    frame.position.y = y
    parent.add(frame)
    this.mark(parent,'muzzle',0,y+nose*Math.sin(frame.rotation.x),-nose*Math.cos(frame.rotation.x))
    return frame
  }

  face(hex:number, a:Point, b:Point, c:Point, d?:Point) {
    if (this.fine) {
      this.positions.push(...a,...b,...c)
      if (d) this.positions.push(...a,...c,...d)
      const corners=d ? 6 : 3
      for (let i=0;i<corners*3;i++) this.normals.push(NaN)
      return this.dress(hex,corners)
    }
    const u = new T.Vector3(...b).sub(new T.Vector3(...a))
    const v = new T.Vector3(...c).sub(new T.Vector3(...a))
    const normal = u.cross(v).normalize()
    const key = normal.y*.84-normal.x*.49+normal.z*.21
    const tint = new T.Color(hex).multiplyScalar(
      key < -.45 ? .42 : key < -.05 ? .68 : key < .65 ? .94 : 1.12)
    if (key > .92 && hex !== this.ink) tint.lerp(new T.Color(0xfffbe5),.26)
    this.positions.push(...a,...b,...c)
    if (d) this.positions.push(...a,...c,...d)
    for (let i=0;i<(d?6:3);i++) this.colors.push(tint.r,tint.g,tint.b)
  }

  // Each [distance, radius, colour] paints the strip from the preceding
  // section. Fold the profile back inwards for a recessed lip or open ring.
  turn(at:Point, axis:'y'|'z', sides:number,
       cuts:Cuts, phase=Math.PI/sides) {
    const [x,y,z] = at
    if (this.fine) {
      const reach=Math.max(...cuts.map(c=>c[1]))
      const frame=new T.Matrix4().makeTranslation(x,y,z)
      // About Y the angle runs from +X towards -Z, as below.
      if (axis==='y') frame.multiply(new T.Matrix4().makeRotationX(-Math.PI/2))
      // A lit nozzle burns white in the middle and orange at its rim.
      const turned:Cuts=[...cuts], [end,shut,paint]=cuts[cuts.length-1]
      if (shut===0 && paint===this.lemon) {
        const burn=cuts[cuts.length-2][1]
        turned.pop()
        turned.push([end,burn*.8,0xff6214],[end-burn*.05,burn*.5,this.lemon],[end-burn*.08,0,0xfff8e6])
      }
      return lathe(this.emit,frame,Math.max(sides*2,reach<.05 ? 14 : reach<.13 ? 22 : reach<.36 ? 36 : 56),turned,phase)
    }
    const point = (i:number, j:number):Point => {
      const [d,r] = cuts[j]
      const a = phase+i*2*Math.PI/sides
      const u = r*Math.cos(a), v = r*Math.sin(a)
      return axis==='z' ? [x+u,y+v,z+d] : [x+u,y+d,z-v]
    }
    for (let j=1;j<cuts.length;j++) for (let i=0;i<sides;i++) {
      const hex = cuts[j][2]!
      const a=point(i,j-1), b=point(i+1,j-1), c=point(i+1,j), d=point(i,j)
      if (!cuts[j-1][1]) this.face(hex,a,c,d)
      else if (!cuts[j][1]) this.face(hex,a,b,c)
      else this.face(hex,a,b,c,d)
    }
  }

  box(hex:number, at:Point, size:Point, roll=0) {
    if (this.fine) {
      const [w,h,d]=size, turn=new T.Matrix4().makeRotationZ(roll).setPosition(...at)
      const outline=[[-w,-h],[w,-h],[w,h],[-w,h]].map(([x,y])=>new T.Vector3(x/2,y/2,0).applyMatrix4(turn))
      return prism(this.emit,outline,new T.Vector3(0,0,1),d/2,Math.min(.014,.2*Math.min(w,h,d)),()=>hex,hex)
    }
    const shape = new T.BoxGeometry(...size).rotateZ(roll).translate(...at)
    const p = shape.getAttribute('position')
    const corner = (i:number):Point => [p.getX(i),p.getY(i),p.getZ(i)]
    for (let i=0;i<24;i+=4) this.face(hex,corner(i),corner(i+2),corner(i+3),corner(i+1))
    shape.dispose()
  }

  // Swept vanes with a bright leading edge and a dark return.
  fin(at:Point, angle:number, inner:number, outer:number, length:number, width:number, hex:number, tip=this.ink) {
    const [x,y,z] = at, u=Math.cos(angle), v=Math.sin(angle)
    const edge = (s:number):Point[] => [[inner,0],[outer,length*.65],[outer,length],[inner,length*.84]]
      .map(([r,d])=>[x+u*r-v*s,y+v*r+u*s,z+d])
    if (this.fine) return prism(this.emit,edge(0).map(p=>new T.Vector3(...p)),new T.Vector3(-v,u,0),width/2,
      Math.min(.012,width*.3),i=>i===0 ? this.lemon : i===1 ? tip : hex,hex)
    const a=edge(-width/2), b=edge(width/2)
    this.face(hex,a[0],a[1],a[2],a[3])
    this.face(hex,b[3],b[2],b[1],b[0])
    for (let i=0;i<4;i++) {
      const j=(i+1)%4
      this.face(i===0 ? this.lemon : i===1 ? tip : hex,a[i],b[i],b[j],a[j])
    }
  }

  // Twin racing arrows on the flat side facets of the casting.
  chevrons(x:number,y:number,z:number,height:number,paint:number,sides=[-1,1]) {
    if (this.fine) {
      // On the round casting the arrows follow its skin, a hair above the paint.
      const reach=x*1.0475+.0012
      for (const s of sides) for (const offset of [0,1.62]) for (const half of [-1,1]) {
        this.patch(paint,(u,v)=>{
          const i=(s*half>0 ? u : 1-u)*half, a=i*height/reach
          return [s*reach*Math.cos(a),y+reach*Math.sin(a),z+(offset+Math.abs(i)*.78+.84*v)*height]
        },4,1)
      }
      return
    }
    for (const s of sides) for (const offset of [0,1.62]) {
      const point=(i:number,d:number):Point => [
        x*s,y+i*height,z+(offset+Math.abs(i)*.78+d)*height,
      ]
      for (const i of [-1,0]) {
        const a=s>0?i:i+1, b=s>0?i+1:i
        this.face(paint,point(a,0),point(b,0),point(b,.84),point(a,.84))
      }
    }
  }

  /** A skin over (0..1, 0..1): one face on the lower presets, a fine grid on High. */
  patch(hex:number, at:(u:number,v:number)=>Point, cols=4, rows=4) {
    if (!this.fine) return this.face(hex,at(0,0),at(1,0),at(1,1),at(0,1))
    for (let i=0;i<cols;i++) for (let j=0;j<rows;j++) {
      this.face(hex,at(i/cols,j/rows),at((i+1)/cols,j/rows),at((i+1)/cols,(j+1)/rows),at(i/cols,(j+1)/rows))
    }
  }

  /** A turned spike from its base to its tip. High only: the lower presets draw four flat sides. */
  spike(hex:number, base:Point, tip:Point, radius:number) {
    const from=new T.Vector3(...base), along=new T.Vector3(...tip).sub(from), length=along.length()
    const frame=new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),along.normalize())).setPosition(from)
    lathe(this.emit,frame,18,[[0,radius],[length*.12,radius,this.ink],[length*.16,radius*.86,this.steel],
      [length*.88,radius*.15,hex],[length*.96,radius*.08,hex],[length,0,hex]])
  }

  foot(width=.54) {
    this.box(this.ink,[0,.052,0],[width,.104,.52])
    this.box(this.steel,[0,.133,0],[width*.79,.106,.405])
    for (const side of [-1,1]) this.box(this.trim,[side*width*.38,.059,0],[.075,.079,.54])
  }
}
