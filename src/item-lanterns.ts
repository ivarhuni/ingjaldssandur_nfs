import * as T from 'three'
import { carrierPose } from './item-mounts'
import type { MountFit } from './item-models'
import type { Pocket } from './item-rack'

// What a car still carries behind the weapon on its roof: one small lantern
// per waiting pocket, on an arm out from the rear feet of the mount rail, so
// no launcher hides it and the road ahead stays clear. It wears the prize's
// own colour. Everyone behind can count them. A reel that still turns glows
// white, so the road never tells a prize before its driver knows it.
const radius=.11
export const unknownGlow=0xfff3cf

export interface LanternCar {
  root:T.Object3D
  fit:MountFit
  carrier?:T.Object3D
}

// Rails carry the lanterns on their rear feet. A rider's side cases leave no
// rail, so they hang on the tail rack instead.
export function lanternSpot({height,z,halfSpan,tail,rider}:MountFit, side:-1|1, into=new T.Vector3()) {
  return rider ? into.set(side*.46,tail[1]+.12,tail[2]-.3) : into.set(side*(halfSpan+.36),height+.03,z+.32)
}

function lantern() {
  // A lit glass ball on a dark arm, as one unlit mesh: the instance colour
  // tints the glass and its upper half burns brighter. The arm reaches in to
  // the roof on the left of the car; the right one is mirrored.
  const ball=new T.SphereGeometry(radius,14,10).toNonIndexed()
  const foot=new T.CylinderGeometry(.028,.04,.4,8).rotateZ(-Math.PI*.5).toNonIndexed().translate(radius+.16,-.03,0)
  const position:number[]=[], color:number[]=[]
  for(const [part,lit] of [[ball,true],[foot,false]] as const) {
    const p=part.getAttribute('position')
    for(let i=0;i<p.count;i++) {
      position.push(p.getX(i),p.getY(i),p.getZ(i))
      const shade=lit ? .62+.5*Math.max(0,p.getY(i)/radius) : .07
      color.push(shade,shade,shade)
    }
    part.dispose()
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('color',new T.Float32BufferAttribute(color,3))
  return g
}

export class Lanterns {
  readonly root=new T.Group()
  private readonly balls:T.InstancedMesh
  private readonly rings:T.InstancedMesh
  private readonly spot=new T.Vector3()
  private readonly at=new T.Matrix4()
  private readonly pose=new T.Matrix4()
  private readonly bank=new T.Matrix4()
  private readonly tint=new T.Color()

  constructor(cars:number) {
    const material=new T.MeshBasicMaterial({name:'Pocket lanterns',vertexColors:true,toneMapped:false,side:T.DoubleSide})
    this.balls=new T.InstancedMesh(lantern(),material,cars*2)
    // Two rings for a level II prize, three for level III.
    const ring=new T.TorusGeometry(radius*1.42,.013,6,20).rotateX(Math.PI*.5)
    const gold=new Float32Array(ring.getAttribute('position').count*3).fill(1)
    ring.setAttribute('color',new T.BufferAttribute(gold,3))
    this.rings=new T.InstancedMesh(ring,material,cars*6)
    this.root.name='Pocket lanterns'
    this.root.visible=false
    for(const mesh of [this.balls,this.rings]) {
      mesh.frustumCulled=false
      mesh.count=0
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.setColorAt(0,this.tint)
      mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
      this.root.add(mesh)
    }
  }

  begin() {this.balls.count=this.rings.count=0}

  // Pockets two and three of one posed car, left foot first.
  carry({root,fit,carrier}:LanternCar, rack:readonly Pocket[], colour:(kind:Pocket['kind'])=>number, time:number) {
    if(rack.length<2 || !root.visible)return
    this.pose.compose(root.position,root.quaternion,root.scale)
    if(fit.rider && carrier)this.pose.multiply(carrierPose(root,carrier,this.bank))
    for(let k=1;k<3;k++) {
      const pocket=rack[k]
      if(!pocket || this.balls.count>=this.balls.instanceMatrix.count)continue
      const {x,y,z}=lanternSpot(fit,k===1 ? -1 : 1,this.spot)
      const rolling=pocket.rolling>0
      const size=rolling ? 1+.16*Math.sin(time*22) : 1
      this.at.makeScale(k===1 ? size : -size,size,size).setPosition(x,y,z).premultiply(this.pose)
      this.balls.setMatrixAt(this.balls.count,this.at)
      this.balls.setColorAt(this.balls.count++,this.tint.setHex(rolling ? unknownGlow : colour(pocket.kind)))
      if(rolling || pocket.level<2)continue
      for(let n=0;n<pocket.level;n++) {
        this.at.makeTranslation(x,y+(n-(pocket.level-1)*.5)*.07,z).premultiply(this.pose)
        this.rings.setMatrixAt(this.rings.count,this.at)
        this.rings.setColorAt(this.rings.count++,this.tint.setHex(pocket.level>2 ? 0xff83c8 : 0xffc147))
      }
    }
  }

  // prime draws one instance far below the road, to compile the program.
  end(prime:boolean) {
    for(const mesh of [this.balls,this.rings]) {
      if(prime && !mesh.count) {
        mesh.setMatrixAt(0,this.at.makeTranslation(0,-9999,0))
        mesh.count=1
      }
      mesh.visible=mesh.count>0
      if(!mesh.count)continue
      mesh.instanceMatrix.needsUpdate=true
      mesh.instanceColor!.needsUpdate=true
    }
    this.root.visible=this.balls.count>0
  }
}
