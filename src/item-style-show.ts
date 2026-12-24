import * as T from 'three'
import { baleFlight } from './item-home-models'
import { InstancedModel } from './item-mine-show'
import { heatColors } from './item-core'
import { styleTag } from './item-style'
import { warningTime } from './item-seam'
import { casting, fineItems } from './item-models/coat'
import { arc, type Forge, type Point } from './item-models/forge'
import { stock as s } from './item-models/paints'
import { coated, skin, type MountFit } from './item-models'
import type { ItemEvent, ItemKind, ItemState } from './race-items'
import { activeGraphics } from './graphics'
import { Slipstream } from './slipstream'

const ice=0x5de8ee, mint=0x64ff99, butter=0xffce51, white=0xfff8dd
const z=new T.Vector3(0,0,1)
const body=new T.IcosahedronGeometry(1,1)
// A baked sky key gives the little streaks rounded shoulders
// without adding a light, texture or draw per racer.
const normals=body.attributes.normal
const shade=new T.BufferAttribute(new Float32Array(normals.count*3),3)
for(let i=0;i<normals.count;i++){
  const key=.26+.74*Math.max(0,-.34*normals.getX(i)+.61*normals.getY(i)+.71*normals.getZ(i))
  shade.setXYZ(i,key,key,.16+.84*key)
}
body.setAttribute('color',shade)
const lens=new T.SphereGeometry(1,8,6)
// Light on the gravel: brightest along its middle, gone at both edges.
const pool=new T.RingGeometry(.80,1.06,56,4).rotateX(-Math.PI/2)
{
  const {position}=pool.attributes, glow=new Float32Array(position.count*3)
  for(let i=0;i<position.count;i++)glow.fill(Math.max(0,1-Math.abs(Math.hypot(position.getX(i),position.getZ(i))-.93)/.13),3*i,3*i+3)
  pool.setAttribute('color',new T.BufferAttribute(glow,3))
}
/** One link of a tow chain, a metre long. */
function link(f:Forge) {
  const n=f.near ? 9 : 4, path:Point[]=[]
  for(const e of [1,-1])for(let i=0;i<=n;i++){const a=Math.PI*i/n;path.push([.23*Math.cos(a)*e,0,(.27+.12*Math.sin(a)*1.0)*e])}
  f.tube(path,.105,s.steel,{closed:true,sides:f.near ? 9 : 5})
}
/** The palm of a big work glove, its fingers up along Y: hide, a stitched pad and an enamelled cuff. */
function palm(f:Forge) {
  f.plate([[-.86,-.82],[.86,-.82],[1,.30],[.84,.86],[-.84,.86],[-1,.30]],.86,s.leather,{bevel:.24,fillet:.34})
  for(const z of [-1,1])f.at([0,-.02,z*.42],()=>f.plate([[-.52,-.48],[.52,-.48],[.60,.36],[-.60,.36]],.07,s.straw,{bevel:.03,fillet:.20}))
  if(f.near)for(const z of [-1,1])for(let i=0;i<14;i++){
    const a=i*Math.PI/7
    f.block([.50*Math.cos(a),-.05+.40*Math.sin(a),z*.462],[.075,.030,.02],s.cream,{bevel:.006})
  }
  f.at([0,-.92,0],()=>f.turn([[-.40,.40],[-.40,.78,s.guard],[-.30,.84,s.guard],[-.06,.76,s.guard],[-.06,.70,s.leather],[.16,.72,s.leather],[.16,.40,s.leather]]),[-Math.PI/2,0,0])
}
/** A finger, two long and round at both ends. */
function finger(f:Forge) {
  const r=.47, n=f.near ? 6 : 2
  f.at([0,0,0],()=>f.turn([...arc(-1+r,0,r,Math.PI,Math.PI/2,n,s.leather),[-.02,r*.96,s.leather],[.06,r*1.03,s.leather],...arc(1-r,0,r,Math.PI/2,0,n,s.leather)]),[-Math.PI/2,0,0])
  if(f.near)f.at([0,.18,0],()=>f.turn([[-.05,r*1.0],[-.02,r*1.05,s.straw],[.02,r*1.05,s.straw],[.05,r*1.0,s.straw]]),[-Math.PI/2,0,0])
}
const links=8
const enamel=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})

// Draw in the posed car's frame, including banking, stunt height and scale.
// A split view rebuilds these same bounded pools for its own camera.
export class StyleFx {
  readonly root=new T.Group()
  private readonly chain:T.InstancedMesh
  private readonly lamps:T.InstancedMesh
  private readonly ring:T.InstancedMesh
  private readonly palms:T.InstancedMesh
  private readonly fingers:T.InstancedMesh
  private readonly marks:T.InstancedMesh
  private readonly bales:T.InstancedMesh
  readonly pools:readonly T.InstancedMesh[]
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
  private readonly air?:Slipstream
  private time=0

  constructor(cars:number) {
    if(activeGraphics().particles==='high'){
      this.air=new Slipstream(cars)
      this.root.add(this.air.mesh)
    }
    this.root.name='Hitch, glove and slipstream'
    this.mine=new InstancedModel('mineDrop',cars,'Hitch mine',this.root)
    this.rocket=new InstancedModel('rocket',cars*2,'Hitch rocket',this.root)
    this.seeker=new InstancedModel('seeker',cars*2,'Hitch seeker',this.root)
    const bright=new T.MeshBasicMaterial({name:'Rack lamps',toneMapped:false})
    // High holds more light than white: there a lamp burns.
    if(activeGraphics().shader==='high')bright.color.setScalar(2.6)
    const onRoad=new T.MeshBasicMaterial({name:'Catch light',vertexColors:true,toneMapped:false,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
    this.chain=new T.InstancedMesh(casting(link),skin(),cars*(links+3))
    this.lamps=new T.InstancedMesh(lens,bright,cars*6)
    this.ring=new T.InstancedMesh(pool,onRoad,cars*2)
    this.palms=new T.InstancedMesh(casting(palm),skin(),cars*2)
    this.fingers=new T.InstancedMesh(casting(finger),skin(),cars*10)
    this.marks=new T.InstancedMesh(body,enamel,cars*20)
    this.bales=new T.InstancedMesh(baleFlight().roll,fineItems() ? coated : enamel,cars*2)
    this.chain.name='Tow chain'
    this.lamps.name='Level lamps on the rack'
    this.ring.name='Catch ring on the gravel'
    this.palms.name='Catching glove'
    this.fingers.name='Catching glove fingers'
    this.marks.name='Wake streaks'
    this.bales.name='Hitch bales'
    this.pools=[this.chain,this.lamps,this.ring,this.palms,this.fingers,this.marks,this.bales]
    for(const mesh of this.pools){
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
    for(const mesh of this.pools)mesh.count=0
    this.air?.begin()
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
    this.time=time
    if(!root.visible)return
    this.pose.compose(root.position,root.quaternion,root.scale)
    const [,h,tail]=fit.tail, front=state.rack[0]
    if(front && !front.rolling && front.level>1 && !fit.rider){
      // One small lamp per copy along the outer rail of the rack, on both sides.
      for(let n=0;n<front.level;n++)for(const side of [-1,1]){
        this.place(side*(fit.halfSpan+.139),fit.height-.014,fit.z+(n-(front.level-1)*.5)*.13,.0165)
        this.put(this.lamps,heatColors[front.level])
      }
    }
    if(state.trail){
      // Offset from the tow eye so we can see the links from chase view.
      const rocket=state.held==='homing' || state.held==='bazooka'
      const sway=(.55+.64*steer+.13*Math.sin(6*time))*(rocket?.65:1)
      const bounce=Math.abs(Math.sin(10*time))
      const length=Math.max(.9,3.55-tail), high=(rocket?.9:.79)+.14*bounce
      // A real chain, every other link on edge, hanging a little between its ends.
      const point=(u:number)=>this.at.set(sway*u,h+(high-h)*u-.11*Math.sin(u*Math.PI)+.012*Math.sin(u*19+time*31),tail+u*length)
      for(let i=0;i<links;i++){
        const {x:x0,y:y0,z:z0}=point(i/links), {x:x1,y:y1,z:z1}=point((i+1)/links)
        const dx=x1-x0, dy=y1-y0, dz=z1-z0, span=Math.hypot(dx,dy,dz)
        this.place((x0+x1)*.5,(y0+y1)*.5,(z0+z1)*.5,span*1.42,span*1.42,span*1.42,-Math.asin(dy/span),Math.atan2(dx,dz),(i%2)*Math.PI/2+.2)
        this.put(this.chain,white)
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
      if(gap>4 && gap<40 && this.air){
        this.air.add(leader,root,Math.min(1,.35+.75*state.sog))
        this.root.visible=true
      }else if(gap>4 && gap<40){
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
      // The light lies on the road behind the bumper, and turns green when it is time.
      const r=1.05+1.35*glove.eta/warningTime
      this.place(0,.05,tail+1.1,r,1,r)
      this.put(this.ring,glove.ready?mint:butter)
    }
    for(const event of events){
      if(event.racer!==index || event.age>.4)continue
      const u=event.age/.4
      if(event.tags===styleTag.block){
        for(let i=-1;i<=1;i++){
          // The chain flies apart, link by link.
          this.place(i*(.2+2*u),h+4*u*(1-u)*(i?1.1:1.8),tail+.6+u,.24*(1-u*u*u),.24*(1-u*u*u),.24*(1-u*u*u),u*17,i*9*u,u*13)
          this.put(this.chain,white)
        }
      }
      if(event.tags!==styleTag.catch && event.tags!==styleTag.fumble)continue
      const caught=event.tags===styleTag.catch, lift=Math.min(1,u*1.5)
      if(caught && u<.9)this.prize(event.item,Math.sin(u*Math.PI)*1.28,h+.36+Math.sin(u*2.2)*(fit.height+.35),tail+.7-3*u,u*6,1-u*.55)
      if(lift===1)continue
      const k=.79*Math.sin(Math.PI*Math.sqrt(lift)), y=h+.57
      this.place(0,y,tail+.49,.46*k,.46*k,.40*k)
      this.put(this.palms,white)
      for(let i=0;i<5;i++){
        const a=(i-2)*(.42+.25*lift), curl=caught?lift:.1
        this.place(.56*k*Math.sin(a),y+.52*k*Math.cos(a),tail+.49+curl*.29,.33*k,.33*k,.36*k,curl*2,0,-a)
        this.put(this.fingers,white)
      }
    }
  }

  end(prime:boolean) {
    this.air?.end(this.time,prime)
    for(const mesh of this.pools){
      if(prime && !mesh.count){
        this.matrix.makeTranslation(0,-9999,0)
        this.put(mesh,white)
      }
      mesh.visible=mesh.count>0
      if(mesh.visible)mesh.instanceMatrix.needsUpdate=mesh.instanceColor!.needsUpdate=true
    }
  }
}
