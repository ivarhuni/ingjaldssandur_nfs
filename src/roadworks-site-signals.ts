import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { holeLanes, holeStations, tapeStation } from './roadworks-play'
import type { SiteContext } from './roadworks-site'

const cyan=0x54eeff, white=0xfff7df, orange=0xff5826, gold=0xffc126, navy=0x092437
const reward=[cyan,white,orange,gold]
export type SignalView={target?:{station:number,lateral:number},ticks:readonly boolean[],celebrate:number}

// Pennants at the three holes, the stop box with its bouncing arrow and a
// short burst of paper when a hole is done. All in one draw.
export function roadSignals(ctx:SiteContext) {
  const lights=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({toneMapped:false}),160)
  lights.name='624 · work signals'
  lights.instanceMatrix.setUsage(T.DynamicDrawUsage)
  lights.frustumCulled=false
  ctx.root.add(lights)
  const origin=new T.Vector3(), pose=new T.Matrix4(), size=new T.Vector3()
  const tint=new T.Color(), spin=new T.Euler()
  const flags=holeStations.map((s,i)=>{
    const {position,right,forward}=ctx.track.at(s)
    const pairs=[-1,1].map(side=>{
      const {x,z}=position.clone().addScaledVector(right,side*3.27)
      return {x,z,y:ctx.ground(x,z)}
    })
    return {centre:position.addScaledVector(right,holeLanes[i]),right,forward,pairs}
  })
  let used=0,time=0,age=1,celebration=-1
  function block(x:number,y:number,z:number,w:number,h:number,d:number,hex:number,yaw:number,tilt=0,pitch=0) {
    pose.makeRotationFromEuler(spin.set(pitch,yaw,tilt,'YXZ'))
    pose.scale(size.set(w,h,d))
    lights.setMatrixAt(used,pose.setPosition(x,y,z))
    lights.setColorAt(used++,tint.setHex(hex))
  }
  return (dt:number,view:SignalView)=>{
    used=0
    time+=dt
    if(view.celebrate>=0){celebration=view.celebrate;age=0}
    age+=dt
    const pulse=.5+.5*Math.sin(time*5)
    for(const [i,p] of flags.entries()) {
      const {forward}=p, yaw=Math.atan2(-forward.x,-forward.z)
      const done=view.ticks[i]
      const lit=done?gold:orange
      for(const [j,post] of p.pairs.entries()) {
        const {x,y,z}=post,side=j?1:-1
        // A pennant on a sprung orange marker; a tick once the hole is done.
        block(x,y+.79,z,.047,1.36,.047,navy,yaw)
        const length=done?.59:.51
        origin.set(x,y+1.31,z).addScaledVector(p.right,side*length*.5)
        block(origin.x,origin.y,origin.z,length,.318,.045,lit,yaw,side*.07*Math.sin(time*3+i))
        block(x,y+1.5,z,.128,.13,.128,lit,yaw)
        if(!done)continue
        for(const [dx,dy,width,tilt] of [[-.082,-.01,.11,-.94],[.027,.005,.215,.84]]) {
          origin.set(x,y+1.31+dy,z).addScaledVector(p.right,side*length*.5+dx)
          block(origin.x,origin.y,origin.z,width,.052,.078,navy,yaw,tilt)
        }
      }
    }
    if(view.target) {
      // The stop box on the road and a bouncing arrow over it.
      const {position:p,right,forward}=ctx.track.at(view.target.station)
      p.addScaledVector(right,view.target.lateral)
      p.y=ctx.ground(p.x,p.z)
      const yaw=Math.atan2(-forward.x,-forward.z)
      for(const side of [-1,1]) {
        origin.copy(p).addScaledVector(right,side*1.6)
        block(origin.x,p.y+.065,origin.z,.31,.029,3.2,navy,yaw,0,forward.y)
        block(origin.x,p.y+.086,origin.z,.19,.033,3.07,cyan,yaw,0,forward.y)
        for(const end of [-1,1]) {
          origin.copy(p).addScaledVector(right,side*.8).addScaledVector(forward,1.55*end)
          block(origin.x,origin.y+.076,origin.z,1.66,.029,.28,navy,yaw)
          block(origin.x,origin.y+.095,origin.z,1.56,.032,.18,cyan,yaw)
        }
      }
      const height=4.4+.45*Math.abs(Math.sin(time*3.2))
      for(const side of [-1,1]) for(let k=0;k<2;k++) {
        origin.copy(p).addScaledVector(right,side*.321)
        const h=p.y+height+k*.49
        block(origin.x,h,origin.z,.94,.33,.13,navy,yaw,side*.6)
        block(origin.x,h,origin.z,.83,.21,.157,k?white:pulse>.5?cyan:gold,yaw,side*.6)
      }
    }
    if(celebration>=0&&age<1) {
      const {centre,right,forward}=flags[celebration]
      for(let j=0;j<36;j++) {
        const side=j%2?1:-1, angle=j*2.4
        origin.copy(centre).addScaledVector(right,side*(1.63+age*(1.51+Math.cos(angle))))
          .addScaledVector(forward,Math.sin(angle)*(1+1.7*age))
        const height=.65+age*(8+3*Math.sin(angle*2)-7.8*age)
        const scale=Math.min(1,4*(1-age))
        block(origin.x,origin.y+height,origin.z,.098*scale,.22*scale,.047*scale,reward[j%4],angle+age*4,age*9,angle)
      }
    }
    lights.count=used
    lights.instanceMatrix.needsUpdate=true
    if(lights.instanceColor)lights.instanceColor.needsUpdate=true
  }
}

// The closure tape between two striped posts at 6402. It flutters, and
// when the roller reaches it the two halves whip aside from the contact.
export class ClosureTape {
  private readonly mesh:T.Mesh
  private readonly base:Float32Array
  private readonly pos:T.BufferAttribute
  // Which post each vertex belongs to: the tape is two halves that meet in
  // the middle, so the snap leaves nothing spanning the road.
  private readonly side:Float32Array
  private readonly segments=20
  private time=0
  snapped=-1
  readonly posts:T.Vector3[]
  private readonly right:T.Vector3
  private readonly forward:T.Vector3
  constructor(ctx:SiteContext,private readonly half=3.6) {
    const {position,right,forward}=ctx.track.at(tapeStation)
    this.right=right.clone()
    this.forward=forward.clone()
    const halves=[-1,1].map(side=>new T.PlaneGeometry(half,.14,this.segments,1).translate(side*half/2,0,0))
    const count=halves[0].getAttribute('position').count
    const geo=mergeGeometries(halves)
    this.side=Float32Array.from({length:2*count},(_,i)=>i<count?-1:1)
    this.pos=geo.getAttribute('position') as T.BufferAttribute
    this.base=Float32Array.from(this.pos.array as Float32Array)
    // Red and white bands along the tape.
    const colours=new Float32Array(this.pos.count*3)
    for(let i=0;i<this.pos.count;i++) {
      const band=Math.floor((this.base[i*3]+half)/.45)%2
      colours.set(band?[.95,.95,.92]:[.86,.12,.1],i*3)
    }
    geo.setAttribute('color',new T.BufferAttribute(colours,3))
    this.mesh=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
    this.mesh.name='624 · closure tape'
    const y=ctx.ground(position.x,position.z)+1.05
    this.mesh.position.set(position.x,y,position.z)
    this.mesh.rotation.y=Math.atan2(right.x,right.z)-Math.PI/2
    this.posts=[-1,1].map(side=>{
      const p=position.clone().addScaledVector(right,side*(half+.08))
      p.y=ctx.ground(p.x,p.z)
      return p
    })
    const kit=new T.Group()
    kit.name='624 · tape posts'
    const stripe=new T.MeshLambertMaterial({color:0xe03a22}),pale=new T.MeshLambertMaterial({color:0xfff3df})
    for(const p of this.posts)for(let k=0;k<4;k++) {
      const seg=new T.Mesh(new T.CylinderGeometry(.07,.07,.3,10),k%2?pale:stripe)
      seg.position.set(p.x,p.y+.15+k*.3,p.z)
      kit.add(seg)
    }
    ctx.root.add(this.mesh,kit)
  }
  snap(){if(this.snapped<0)this.snapped=0}
  update(dt:number) {
    this.time+=dt
    if(this.snapped>=0)this.snapped+=dt
    const {pos,base,half}=this
    const s=this.snapped<0?0:T.MathUtils.smoothstep(this.snapped,0,.7)
    for(let i=0;i<pos.count;i++) {
      const x=base[i*3], y=base[i*3+1]
      const along=(x+half)/(2*half)
      const sag=-.06*Math.sin(Math.PI*along)
      const flutter=.05*Math.sin(this.time*9+x*3.1)*Math.sin(Math.PI*along)
      // Snapped: each half springs back to its own post and hangs there.
      const sideOf=this.side[i], fromPost=half-Math.abs(x)
      const d=fromPost*(1-.78*s)
      const nx=sideOf*(half-d)
      const ny=y+sag*(1-s)+flutter*(1-s)-s*d*1.1
      const nz=flutter*.6-s*d*.35+.08*s*Math.sin(this.time*7+x)
      pos.setXYZ(i,nx,ny,nz)
    }
    pos.needsUpdate=true
  }
}
