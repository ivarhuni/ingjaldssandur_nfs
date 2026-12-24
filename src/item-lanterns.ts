import * as T from 'three'
import { activeGraphics } from './graphics'
import { carrierPose } from './item-mounts'
import { skin, type MountFit } from './item-models'
import { casting } from './item-models/coat'
import type { Forge } from './item-models/forge'
import { stock as s } from './item-models/paints'
import type { Pocket } from './item-rack'

// What a car still carries behind the weapon on its roof: one small harbour
// lamp per waiting pocket, hung by its ring from an arm of its own beside the
// rack, so no launcher hides it and the road ahead stays clear. Its glass burns in the
// prize's own colour. Everyone behind can count them. A reel that still turns
// glows white, so the road never tells a prize before its driver knows it.
const radius=.044, tall=.047, hook=.110
export const unknownGlow=0xfff3cf

export interface LanternCar {
  root:T.Object3D
  fit:MountFit
  carrier?:T.Object3D
}

// They hang from the ends of the rear bar (item-models/rack.ts), outside every
// launcher. A rider's side cases leave no bar, so there they hang on the tail rack.
export function lanternSpot({height,z,halfSpan,tail,rider}:MountFit, side:-1|1, into=new T.Vector3()) {
  return rider ? into.set(side*.46,tail[1]+.12,tail[2]-.3) : into.set(side*(halfSpan+.155),height-.022-hook,z+.21)
}

/** Foot, cap, ring and the wires round the glass: a lamp for the end of a pier. */
function cage(f:Forge) {
  f.at([0,0,0],()=>{
    f.turn([[-.074,0],[-.074,.034,s.ink],[-.066,.042,s.ink],[-.052,.042,s.ink],[-tall,.036,s.brass],[-tall,0,s.brass]])
    f.turn([[tall,0],[tall,.037,s.brass],[.054,.049,s.ink],[.060,.049,s.ink],[.072,.026,s.ink],[.084,.022,s.ink],[.086,0,s.ink]])
    f.around(f.near ? 6 : 4,()=>f.tube([[.040,0,-.052],[.052,0,-.030],[.055,0,0],[.052,0,.030],[.044,0,.055]],.0030,s.steel,{sides:f.near ? 5 : 3,smooth:f.near}))
    if(f.near)f.tube(Array.from({length:16},(_,i)=>[.0555*Math.cos(i*Math.PI/8),.0555*Math.sin(i*Math.PI/8),0] as const),.0028,s.steel,{closed:true,sides:5})
  },[-Math.PI/2,0,0])
  f.tube(Array.from({length:f.near ? 14 : 6},(_,i,)=>{const a=i*2*Math.PI/(f.near ? 14 : 6);return [0,hook-.004+.020*Math.sin(a),.020*Math.cos(a)] as const}),.0034,s.brass,{closed:true,sides:f.near ? 6 : 3})
}
/** Its own arm, bent from a hay fork's tine: a post out of the roof and a hook over the gutter.
 * The hook is the origin; the post stands towards the middle of the car, whichever side it is on. */
export const reachIn=.255
function arm(f:Forge) {
  f.tube([[-reachIn,-.115,0],[-reachIn,-.030,0],[-reachIn+.035,.022,0],[-.120,.034,0],[-.030,.026,0],[.004,.006,0],[0,-.010,0],[-.014,-.006,0]],.0068,s.ink,{smooth:f.near,steps:f.near ? 26 : 7,sides:f.near ? 8 : 4})
  if(f.near)f.at([-reachIn,-.030,0],()=>f.turn([[-.012,.0135,s.zinc],[.012,.0135,s.zinc]]),[-Math.PI/2,0,0])
}
/** The glass, unlit: the instance colour tints it, and it burns brighter in the middle. */
function glass() {
  const g=new T.SphereGeometry(radius,12,10).scale(1,tall/radius,1), p=g.getAttribute('position'), color:number[]=[]
  for(let i=0;i<p.count;i++){
    const shade=.55+.6*(1-Math.min(1,Math.abs(p.getY(i))/tall))
    color.push(shade,shade,shade)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(color,3))
  g.deleteAttribute('uv')
  return g
}

export class Lanterns {
  readonly root=new T.Group()
  private readonly balls:T.InstancedMesh
  private readonly rings:T.InstancedMesh
  private readonly cages:T.InstancedMesh
  private readonly arms:T.InstancedMesh
  readonly meshes:readonly T.InstancedMesh[]
  private readonly spot=new T.Vector3()
  private readonly at=new T.Matrix4()
  private readonly pose=new T.Matrix4()
  private readonly bank=new T.Matrix4()
  private readonly swing=new T.Matrix4()
  private readonly tint=new T.Color()

  constructor(cars:number) {
    const material=new T.MeshBasicMaterial({name:'Pocket lanterns',vertexColors:true,toneMapped:false})
    // High holds more light than white, so there a lamp burns instead of looking painted.
    if(activeGraphics().shader==='high')material.color.setScalar(3.2)
    this.balls=new T.InstancedMesh(glass(),material,cars*2)
    this.cages=new T.InstancedMesh(casting(cage),skin(),cars*2)
    this.cages.name='Pocket lamp cages'
    this.arms=new T.InstancedMesh(casting(arm),skin(),cars*2)
    this.arms.name='Pocket lamp arms'
    // Two rings for a level II prize, three for level III.
    const ring=new T.TorusGeometry(radius*1.52,.0055,6,20).rotateX(Math.PI*.5)
    const gold=new Float32Array(ring.getAttribute('position').count*3).fill(1)
    ring.setAttribute('color',new T.BufferAttribute(gold,3))
    this.rings=new T.InstancedMesh(ring,material,cars*6)
    this.root.name='Pocket lanterns'
    this.root.visible=false
    this.meshes=[this.balls,this.rings,this.cages,this.arms]
    for(const mesh of this.meshes) {
      mesh.frustumCulled=false
      mesh.count=0
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      if(mesh!==this.cages && mesh!==this.arms){
        mesh.setColorAt(0,this.tint)
        mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
      }
      this.root.add(mesh)
    }
  }

  begin() {for(const mesh of this.meshes)mesh.count=0}

  // Pockets two and three of one posed car, left end first.
  carry({root,fit,carrier}:LanternCar, rack:readonly Pocket[], colour:(kind:Pocket['kind'])=>number, time:number) {
    if(rack.length<2 || !root.visible)return
    this.pose.compose(root.position,root.quaternion,root.scale)
    if(fit.rider && carrier)this.pose.multiply(carrierPose(root,carrier,this.bank))
    for(let k=1;k<3;k++) {
      const pocket=rack[k]
      if(!pocket || this.balls.count>=this.balls.instanceMatrix.count)continue
      const {x,y,z}=lanternSpot(fit,k===1 ? -1 : 1,this.spot)
      const rolling=pocket.rolling>0
      // It swings from its ring.
      const lean=.13*Math.sin(time*(k===1 ? 5.3 : 6.1))
      this.swing.makeRotationX(lean).setPosition(x,y+hook*(1-Math.cos(lean)),z-hook*Math.sin(lean)).premultiply(this.pose)
      this.cages.setMatrixAt(this.cages.count++,this.swing)
      if(!fit.rider)this.arms.setMatrixAt(this.arms.count++,this.at.makeRotationY(k===1 ? Math.PI : 0).setPosition(x,y+hook,z).premultiply(this.pose))
      const size=rolling ? 1-.18*(.5+.5*Math.sin(time*22)) : 1
      this.at.makeScale(size,size,size).premultiply(this.swing)
      this.balls.setMatrixAt(this.balls.count,this.at)
      this.balls.setColorAt(this.balls.count++,this.tint.setHex(rolling ? unknownGlow : colour(pocket.kind)))
      if(rolling || pocket.level<2)continue
      for(let n=0;n<pocket.level;n++) {
        this.at.makeTranslation(0,(n-(pocket.level-1)*.5)*.032,0).premultiply(this.swing)
        this.rings.setMatrixAt(this.rings.count,this.at)
        this.rings.setColorAt(this.rings.count++,this.tint.setHex(pocket.level>2 ? 0xff83c8 : 0xffc147))
      }
    }
  }

  // prime draws one instance far below the road, to compile the program.
  end(prime:boolean) {
    for(const mesh of this.meshes) {
      if(prime && !mesh.count) {
        mesh.setMatrixAt(0,this.at.makeTranslation(0,-9999,0))
        mesh.count=1
      }
      mesh.visible=mesh.count>0
      if(!mesh.count)continue
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    }
    this.root.visible=this.balls.count>0
  }
}
