import * as T from 'three'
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
export { createItemBatch } from './batch'
export { glass } from './shield'
export type ModelPalette = 'circuit' | 'arena'
type Point = [number, number, number]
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
export interface ItemModel {
  root: T.Group
  anchors: Anchors
  /** Local matrices are relative to each part's parent. Use matrixWorld after posing. */
  parts: readonly Part[]
  /** Absolute seconds, activation/recoil 0..1, remaining charges and optional lock yaw in radians.
   * Keep time fixed on pause. A held item has fire=0. */
  animate: (seconds:number, fire?:number, charges?:number, yaw?:number) => void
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
  /** Where the Hvellur's hoop stands when not on the rails: its foot in
   * vehicle space and its height against the built hoop. Behind the tail
   * it stays under every lens's view of the road and of the car ahead. */
  hoop?:{y:number, z:number, scale:number}
}

// The bike's feet straddle the rider. Keep the short seeker nose forward of
// the helmet too. I10 can tune individual feet, shell and hitch after fitting.
export const panniers:MountFit = {height:.415,z:.06,halfSpan:.81,tail:[0,.58,1.62],rider:true}

/** Set datums at equip time, then animate the posed item. */
export function fit({anchors:a,animate}:ItemModel, placement:MountFit) {
  const { height, z, halfSpan, tail }=placement
  a.left?.position.set(-halfSpan,height,z)
  a.right?.position.set(halfSpan,height,z)
  const scale=placement.rider ? .8 : 1
  a.left?.scale.setScalar(scale)
  a.right?.scale.setScalar(scale)
  const hoop=a.emitter ? placement.hoop : undefined
  // A hoop off the rails keeps its emitter: nothing looks through it there.
  if (a.sill) a.sill.visible=!placement.openSill || !!hoop
  if (a.bridge) {
    const rearHoop=placement.rider && a.emitter
    if (hoop) a.bridge.position.set(0,hoop.y,hoop.z)
    else if (rearHoop) a.bridge.position.set(0,.988,1.1)
    else a.bridge.position.set(0,height,placement.rider ? .672 : z)
    a.bridge.scale.set(halfSpan/.64,hoop ? hoop.scale : rearHoop ? 1.14 : 1,1)
  }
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

// Geometry keys denote identical local shapes, including in flight. Every
// live part owns a lease. A batch leases its own materials and dome geometry.
export const enamel = new T.MeshBasicMaterial({ name:'Item enamel', vertexColors:true, toneMapped:false })
const geometries = new Map<string,T.BufferGeometry>()
const users = new Map<T.BufferGeometry|T.Material,number>()
export function retain(asset:T.BufferGeometry|T.Material) {
  users.set(asset,(users.get(asset) ?? 0)+1)
  return () => {
    const left=users.get(asset)!-1
    if (left) users.set(asset,left)
    else {
      users.delete(asset)
      if (asset instanceof T.BufferGeometry) geometries.delete(asset.name)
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
  if (kit.anchors.left) {
    const carrier=kit.anchors.carrier=kit.part('Pannier frame',kit.anchors.left,()=>{
      kit.box(kit.steel,[0,-.045,.556],[1.4,.09,.132])
      for (const side of [-1,1]) kit.box(kit.ink,[side*.64,-.045,.228],[.12,.093,.78])
    },0,0,0)
    carrier.visible=false
  }
  const { root, anchors, animate, parts } = kit
  root.updateMatrixWorld()
  const releases=parts.flatMap(p=>[retain(p.geometry),retain(p.material)])
  return { root, anchors, animate, parts, dispose() {
    root.removeFromParent()
    for (const release of releases) release()
    releases.length = parts.length = 0
    root.clear()
  } }
}

export class Kit {
  readonly root = new T.Group()
  readonly anchors: Anchors = {}
  readonly parts: Part[] = []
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
  private positions:number[] = []
  private colors:number[] = []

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
    const key=this.palette+'/'+name
    let geometry=geometries.get(key)
    if (!geometry) {
      geometry=make()
      geometry.name=key
      geometries.set(key,geometry)
    }
    const mesh = new T.Mesh(geometry,material)
    mesh.name = name
    parent.add(mesh)
    this.parts.push(mesh)
    return mesh
  }

  geometry(draw:()=>void) {
    draw()
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    this.positions.length = this.colors.length = 0
    return g
  }

  part(name:string, parent:T.Object3D, draw:()=>void, ...at:Point) {
    const mesh=this.add(name,parent,()=>this.geometry(draw),enamel)
    mesh.position.set(...at)
    return mesh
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
       cuts:[[number,number], ...[number,number,number][]], phase=Math.PI/sides) {
    const [x,y,z] = at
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

  foot(width=.54) {
    this.box(this.ink,[0,.052,0],[width,.104,.52])
    this.box(this.steel,[0,.133,0],[width*.79,.106,.405])
    for (const side of [-1,1]) this.box(this.trim,[side*width*.38,.059,0],[.075,.079,.54])
  }
}
