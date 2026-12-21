import * as T from 'three'
import { baleFlight } from './item-home-models'
import { InstancedModel } from './item-mine-show'
import { heatColors } from './item-core'
import { styleTag } from './item-style'
import { warningTime } from './item-seam'
import type { MountFit } from './item-models'
import type { ItemEvent, ItemKind, ItemState } from './race-items'

const ice=0x5de8ee, mint=0x64ff99, butter=0xffce51, white=0xfff8dd
const z=new T.Vector3(0,0,1)
const body=new T.IcosahedronGeometry(1,1)
// A baked sky key gives the little pads and streaks rounded shoulders
// without adding a light, texture or draw per racer.
const normals=body.attributes.normal
const shade=new T.BufferAttribute(new Float32Array(normals.count*3),3)
for(let i=0;i<normals.count;i++){
  const key=.26+.74*Math.max(0,-.34*normals.getX(i)+.61*normals.getY(i)+.71*normals.getZ(i))
  shade.setXYZ(i,key,key,.16+.84*key)
}
body.setAttribute('color',shade)
const hoop=new T.TorusGeometry(1,.076,6,32)
const shiny=new T.MeshBasicMaterial({toneMapped:false})
const enamel=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})

// Draw in the posed car's frame, including banking, stunt height and scale.
// A split view rebuilds these same bounded pools for its own camera.
export class StyleFx {
  readonly root=new T.Group()
  private readonly loops:T.InstancedMesh
  private readonly marks:T.InstancedMesh
  private readonly bales:T.InstancedMesh
  private readonly mine:InstancedModel
  private readonly rocket:InstancedModel
  private readonly seeker:InstancedModel
  private readonly pose=new T.Matrix4()
  private readonly matrix=new T.Matrix4()
  private readonly at=new T.Vector3()
  private readonly dir=new T.Vector3()
  private readonly scale=new T.Vector3()
  private readonly angles=new T.Euler()
  private readonly turn=new T.Quaternion()
  private readonly tint=new T.Color()

  constructor(cars:number) {
    this.root.name='Hitch, glove and slipstream'
    this.mine=new InstancedModel('mineDrop',cars,'Hitch mine',this.root)
    this.rocket=new InstancedModel('rocket',cars*2,'Hitch rocket',this.root)
    this.seeker=new InstancedModel('seeker',cars*2,'Hitch seeker',this.root)
    this.loops=new T.InstancedMesh(hoop,shiny,cars*12)
    this.marks=new T.InstancedMesh(body,enamel,cars*36)
    this.bales=new T.InstancedMesh(baleFlight().roll,enamel,cars*2)
    this.loops.name='Chain links and catch rings'
    this.marks.name='Gloves and wake streaks'
    this.bales.name='Hitch bales'
    for(const mesh of [this.loops,this.marks,this.bales]){
      mesh.frustumCulled=false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.setColorAt(0,this.tint)
      mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
      this.root.add(mesh)
    }
    this.begin()
  }

  begin() {
    this.rocket.reset(); this.mine.reset(); this.seeker.reset()
    this.loops.count=this.marks.count=this.bales.count=0
    this.root.visible=false
  }

  private put(mesh:T.InstancedMesh,color:number) {
    if(mesh.count>=mesh.instanceMatrix.count)return
    mesh.setMatrixAt(mesh.count,this.matrix)
    mesh.setColorAt(mesh.count++,this.tint.setHex(color))
    this.root.visible=true
  }

  private place(x:number,y:number,z:number,sx:number,sy=sx,sz=sx,rx=0,ry=0,rz=0) {
    this.turn.setFromEuler(this.angles.set(rx,ry,rz))
    return this.matrix.compose(this.at.set(x,y,z),this.turn,this.scale.set(sx,sy,sz)).premultiply(this.pose)
  }

  private prize(kind:ItemKind|null,x:number,y:number,z:number,yaw:number,k:number,pitch=0) {
    this.root.visible=true
    if(kind==='balebomb'){
      this.place(x,y,z,.62*k)
      this.put(this.bales,0xffffff)
    }else if(kind==='mine')this.mine.add(this.place(x,y-.32*k,z,k))
    else (kind==='homing'?this.seeker:this.rocket).add(this.place(x,y,z,k,k,k,pitch,yaw))
  }

  car(root:T.Object3D,fit:MountFit,state:ItemState,leader:T.Object3D|undefined,glove:{ready:boolean,eta:number}|undefined,
    steer:number,events:readonly ItemEvent[],index:number,time:number) {
    if(!root.visible)return
    this.pose.compose(root.position,root.quaternion,root.scale)
    const [,h,tail]=fit.tail, front=state.rack[0]
    if(front && !front.rolling && front.level>1){
      // One bright collar per copy. The crest reads even behind a tall cab.
      for(let n=0;n<front.level;n++){
        const x=(n-(front.level-1)*.5)*.28
        this.place(x,fit.height+.34,fit.z+.8,.13)
        this.put(this.loops,heatColors[front.level])
        this.place(x,fit.height+.34,fit.z+.81,.075)
        this.put(this.marks,white)
      }
    }
    if(state.trail){
      // Offset from the tow eye so we can see the links from chase view.
      const rocket=state.held==='homing' || state.held==='bazooka'
      const sway=(.55+.64*steer+.13*Math.sin(6*time))*(rocket?.65:1)
      const bounce=Math.abs(Math.sin(10*time))
      const length=Math.max(.9,3.55-tail), high=(rocket?.9:.79)+.14*bounce
      for(let i=0;i<3;i++){
        const u=(i+.5)/3
        this.place(sway*u,h+(high-h)*u-.09*Math.sin(u*Math.PI),tail+u*length,.115,length*.235,.175,
          Math.PI*.5,i===1?1.18:0,-sway*.45)
        this.put(this.loops,i===1?0xffbf38:0xcceaff)
      }
      // Cant the longer rocket up and out. Its nose stays above the
      // lower edge of both the wide and stacked chase lenses.
      if(rocket)this.prize(state.held,sway,high,tail+length,Math.PI+.64+sway*.12,.55,-.4)
      else this.prize(state.held,sway,high,tail+length,Math.PI+sway*.43,.78)
      if(bounce<.43)for(let i=0;i<5;i++){
        const u=(time*6+i*.273)%1
        this.place(sway+Math.sin(i*4)*u,.08+.28*Math.sin(Math.PI*u),tail+length+u*.9,.03,.025,.22*(1-u))
        this.put(this.marks,i%2?butter:white)
      }
    }
    if(leader && state.sog>0){
      // Six lines made from moving dashes, from the leader's rear to our
      // front wings. Run in world space so they follow a corner.
      this.dir.subVectors(root.position,leader.position)
      const gap=this.dir.length()
      if(gap>4 && gap<40){
        this.dir.divideScalar(gap)
        this.turn.setFromUnitVectors(z,this.dir)
        for(let i=0;i<6;i++){
          const u=(time*1.85+i*.351)%1, side=i%2?1:-1
          this.at.set(side*(1.08+u+.18*(i>>1)),.49+.33*(i>>1),0).applyQuaternion(root.quaternion)
            .add(leader.position).addScaledVector(this.dir,2+(gap-1.5)*u)
          const r=(.042+.055*state.sog)*(.55+.45*Math.sin(u*Math.PI))
          const span=Math.min(1.9,(gap-3)*.18)*(.62+.5*state.sog)
          this.matrix.compose(this.at,this.turn,this.scale.set(r,r,span))
          this.put(this.marks,ice)
          this.at.addScaledVector(this.dir,span*.72)
          this.matrix.compose(this.at,this.turn,this.scale.set(r*.92,r*.92,span*.35))
          this.put(this.marks,white)
        }
      }
    }
    if(glove) {
      // Close with the incoming projectile, even when the driver pulls away.
      const r=.59+.53*glove.eta/warningTime
      this.place(0,h+.49,tail+.16,r)
      this.put(this.loops,glove.ready?mint:butter)
    }
    for(const event of events){
      if(event.racer!==index || event.age>.4)continue
      const u=event.age/.4
      if(event.tags===styleTag.block){
        for(let i=-1;i<=1;i++){
          this.place(i*(.2+2*u),h+4*u*(1-u)*(i?1.1:1.8),tail+.6+u,.13*(1-u),.23*(1-u),.16*(1-u),u*7,i*4*u,u*6)
          this.put(this.loops,i?white:butter)
        }
      }
      if(event.tags!==styleTag.catch && event.tags!==styleTag.fumble)continue
      const caught=event.tags===styleTag.catch, lift=Math.min(1,u*1.5), color=caught?mint:butter
      if(caught && u<.9)this.prize(event.item,Math.sin(u*Math.PI)*1.28,h+.36+Math.sin(u*2.2)*(fit.height+.35),tail+.7-3*u,u*6,1-u*.55)
      if(lift===1)continue
      const k=.79*Math.sin(Math.PI*Math.sqrt(lift)), y=h+.57
      this.place(0,y,tail+.49,.46*k,.44*k,.21*k)
      this.put(this.marks,color)
      for(let i=0;i<5;i++){
        const a=(i-2)*(.42+.25*lift), curl=caught?lift:.1
        this.place(.56*k*Math.sin(a),y+.52*k*Math.cos(a),tail+.49+curl*.29,.155*k,.33*k,.19*k,curl*2,0,-a)
        this.put(this.marks,i===0?white:color)
      }
      this.place(0,y-.37*k,tail+.49,.39*k,.14*k,.23*k)
      this.put(this.marks,white)
      this.place(0,y-.34*k,tail+.52,.4*k,.055*k,.24*k)
      this.put(this.marks,0x14406b)
      this.place(0,y-.06*k,tail+.49+.19*k,.17*k,.16*k,.06*k)
      this.put(this.marks,white)
    }
  }

  end(prime:boolean) {
    for(const mesh of [this.loops,this.marks,this.bales]){
      if(prime && !mesh.count){
        this.matrix.makeTranslation(0,-9999,0)
        this.put(mesh,white)
      }
      mesh.visible=mesh.count>0
      if(mesh.visible)mesh.instanceMatrix.needsUpdate=mesh.instanceColor!.needsUpdate=true
    }
  }
}
