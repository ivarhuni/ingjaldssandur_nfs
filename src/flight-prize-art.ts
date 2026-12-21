import * as T from 'three'
import { hasTallCab } from './cars'
import { FlightChain, flightPrizes, type FlightPrize } from './flight-prizes'
import { makeJumpPose, sampleJump } from './race-jumps'
import { makeTrackFrame } from './tracks'
import type { SceneState } from './replay'
import type { Track } from './types'

const ink=0x101d36, ivory=0xfff9df, ice=0x90e5f4, gold=0xffbb25, coral=0xff5439
const smooth=T.MathUtils.smoothstep
const tau=2*Math.PI

// Enamel pins cut to each motif. The first contour is the casting.
// The coloured inlays use a 100-unit square with the origin at top left.
type Paint=(hex:number,...xy:number[])=>void
const pins:Record<FlightPrize['motif'],(paint:Paint)=>void>={
  roof(p) {
    p(ivory, 2,46, 25,15, 75,15, 98,46, 98,53, 87,53, 87,86, 13,86, 13,53, 2,53)
    p(0x118668, 2,46, 25,15, 75,15, 98,46)
    p(0x62e590, 2,46, 25,15, 34,15, 24,46)
    p(0x14bf7e, 34,15, 75,15, 81,46, 24,46)
    p(ink, 2,46, 98,46, 98,53, 2,53)
    p(0x237391, 20,61, 34,61, 34,75, 20,75)
    p(0x237391, 66,61, 80,61, 80,75, 66,75)
    p(ink, 42,61, 58,61, 58,86, 42,86)
  },
  bunting(p) {
    p(ivory, 1,13, 50,23, 99,13, 99,25, 91,65, 70,47, 53,88, 47,88, 30,47, 9,65, 1,25)
    p(coral, 3,25, 32,31, 11,59)
    p(0x11bbdc, 68,31, 97,25, 89,59)
    p(gold, 33,32, 50,35, 67,32, 50,80)
    p(ink, 1,19, 50,28, 99,19, 99,25, 50,35, 1,25)
  },
  shell(p) {
    p(ivory, 3,46, 7,27, 22,16, 33,16, 44,8, 56,8, 67,16, 78,16, 93,27, 97,46, 89,59, 64,79, 62,91, 38,91, 36,79, 11,59)
    for(const s of [-1,1]){
      const x=(n:number)=>50+s*n
      p(0xff8881, x(4),76, x(11),20, x(20),23)
      p(0xfc665d, x(9),77, x(31),30, x(40),37)
    }
    p(coral, 36,79, 64,79, 62,91, 38,91)
  },
  lava(p) {
    p(ivory, 3,56, 16,31, 36,15, 69,15, 91,36, 97,65, 81,85, 26,85, 7,73)
    p(0x44567a, 8,57, 19,34, 38,20, 66,20, 86,39, 91,64, 78,80, 28,80, 12,70)
    p(ink, 8,57, 40,43, 62,47, 86,39, 91,64, 78,80, 28,80, 12,70)
    p(0xff510d, 30,26, 47,43, 62,34, 74,28, 64,44, 79,64, 55,48, 43,55, 26,77, 36,48)
    p(0xffde40, 37,36, 47,46, 66,35, 56,45, 45,51, 33,66, 40,48)
    p(0x9ebdda, 20,35, 30,29, 25,40, 13,49)
  },
  flower(p) {
    const petals:number[]=[]
    for(let i=0;i<6;i++) for(const [turn,r] of [[-.5,28],[-.32,43],[-.14,48],[.14,48],[.32,43]]){
      const a=(i+turn)*tau/6
      petals.push(50+r*Math.sin(a),50-r*Math.cos(a))
    }
    p(ivory,...petals)
    p(0xff7f24, 30,50, 36,36, 50,30, 64,36, 70,50, 64,64, 50,70, 36,64)
    p(0xffdb18, 33,47, 39,36, 52,33, 63,40, 65,52, 55,62, 42,61)
    p(ivory, 38,45, 43,38, 52,37, 46,45)
  },
  churn(p) {
    p(ivory, 29,5, 71,5, 71,15, 65,15, 65,25, 83,42, 83,88, 77,95, 23,95, 17,88, 17,42, 35,25, 35,15, 29,15)
    p(0x346b9a, 29,5, 71,5, 71,15, 29,15)
    p(ice, 53,16, 65,16, 65,25, 83,42, 83,87, 62,87, 62,42, 53,25)
    p(0x317491, 17,41, 83,41, 83,49, 17,49)
    p(0x317491, 17,81, 83,81, 83,88, 77,95, 23,95, 17,88)
    p(0x128acc, 38,67, 48,52, 58,67, 55,75, 48,78, 41,75)
  },
  lantern(p) {
    p(ivory, 15,32, 30,17, 42,17, 42,5, 58,5, 58,17, 70,17, 85,32, 85,40, 77,40, 73,78, 82,86, 82,94, 18,94, 18,86, 27,78, 23,40, 15,40)
    p(coral, 15,32, 30,17, 70,17, 85,32)
    p(coral, 18,86, 27,78, 73,78, 82,86, 82,94, 18,94)
    p(ink, 15,32, 85,32, 85,40, 15,40)
    p(gold, 27,41, 73,41, 69,77, 31,77)
    p(ivory, 35,61, 45,56, 50,42, 55,56, 65,61, 55,65, 50,76, 45,65)
  },
  post(p) {
    p(ivory, 17,7, 44,7, 44,50, 56,50, 56,27, 81,27, 81,79, 92,85, 92,94, 8,94, 8,85, 17,79)
    p(0xffcf0c, 17,7, 44,7, 44,84, 17,84)
    p(0xffbc0a, 56,27, 81,27, 81,84, 56,84)
    p(ink, 17,17, 44,17, 44,43, 17,43)
    p(ink, 56,35, 81,35, 81,57, 56,57)
    p(ivory, 23,25, 38,25, 38,35, 23,35)
    p(ivory, 62,42, 75,42, 75,51, 62,51)
  },
  turf(p) {
    p(ivory, 3,40, 13,20, 37,15, 60,18, 82,15, 97,31, 97,47, 90,47, 90,81, 10,81, 10,48, 3,48)
    p(0x16895f, 3,40, 13,20, 37,15, 60,18, 82,15, 97,31, 97,47, 68,44, 60,57, 53,44, 3,48)
    p(0x89e457, 3,40, 13,20, 37,15, 60,18, 82,15, 95,30, 67,28, 57,36, 33,30)
    p(0x516881, 10,52, 39,49, 44,59, 10,61)
    p(0x2f4765, 10,65, 23,65, 27,81, 10,81)
    p(0x7a92a7, 30,64, 65,62, 60,81, 34,81)
    p(0x435a7b, 71,50, 90,51, 90,81, 65,81)
  },
  kite(p) {
    p(ivory, 13,18, 65,3, 93,39, 59,74, 44,80, 33,96, 12,90, 16,78, 27,79, 34,66)
    p(coral, 13,18, 65,3, 54,31)
    p(0x168fbe, 54,31, 93,39, 44,78)
    p(gold, 13,18, 54,31, 44,78)
    p(0xff5734, 13,89, 17,78, 27,80, 39,70, 44,79, 33,95)
  },
  plane(p) {
    p(ivory, 3,42, 94,7, 97,11, 68,91, 46,73, 27,87, 27,58)
    p(0x2899c6, 27,58, 92,11, 39,60, 27,87)
    p(ink, 39,60, 49,70, 27,87)
    p(ice, 39,60, 68,91, 96,11, 64,73)
  },
}

const white=new T.Color(ivory),amber=new T.Color(gold)
const rays=[amber,new T.Color(ice),new T.Color(coral)]

function casting(motif:FlightPrize['motif'],glint:T.Vector2) {
  const points:number[]=[], colors:number[]=[]
  const color=new T.Color()
  let layer=0
  pins[motif]((hex,...xy)=>{
    const contour:T.Vector2[]=[]
    for(let i=0;i<xy.length;i+=2)contour.push(new T.Vector2(xy[i]-50,50-xy[i+1]))
    const shape=new T.Shape(contour)
    const part=layer ? new T.ShapeGeometry(shape).toNonIndexed().translate(0,0,11+layer*.7)
      : new T.ExtrudeGeometry(shape,{bevelSize:9,bevelThickness:6,bevelSegments:2,depth:10}).translate(0,0,-5)
    const {position,normal}=part.attributes
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
      const nz=Math.abs(normal.getZ(i))
      // A navy outline against bright clouds, then a chamfer of polished
      // brass. Bake the light into the enamel for the unlit night races.
      if(nz<.58)color.setHex(ink)
      else if(nz<.999){
        color.setHex(gold).lerp(white,.39+.46*normal.getY(i))
        // Place the glint on this pin's upper shoulder, following the cut.
        if(x+y>57*(glint.x+glint.y))glint.set(x/57,y/57)
      }
      else color.setHex(hex).multiplyScalar(.92+.004*y)
      points.push(x/57,y/57,z/57)
      colors.push(color.r,color.g,color.b)
    }
    layer++
  })
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  return geometry
}

const paper=new T.Color(0xfffffb)
const steps=9
// Five glints and all five pairs of comets can coexist after a long frame.
// At three and five add respectively one and two more pairs to the fan.
const maxVertices=5*24+2*(5+1+2)*(steps*6+24*2)
class Sparks {
  private readonly positions=new T.BufferAttribute(new Float32Array(maxVertices*3),3).setUsage(T.DynamicDrawUsage)
  private readonly colors=new T.BufferAttribute(new Float32Array(maxVertices*3),3).setUsage(T.DynamicDrawUsage)
  private readonly point=new T.Vector3()
  readonly mesh=new T.Mesh(new T.BufferGeometry(),
    new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false,fog:false}))
  count=0
  constructor(){
    this.mesh.name='Flight prize · glints and streamers'
    this.mesh.frustumCulled=false
    this.mesh.geometry.setAttribute('position',this.positions)
    this.mesh.geometry.setAttribute('color',this.colors)
  }
  private vertex(basis:T.Matrix4,x:number,y:number,z:number,tint:T.Color) {
    const p=this.point.set(x,y,z).applyMatrix4(basis)
    this.positions.setXYZ(this.count,p.x,p.y,p.z)
    this.colors.setXYZ(this.count++,tint.r,tint.g,tint.b)
  }
  star(basis:T.Matrix4,x:number,y:number,z:number,r:number,tint:T.Color) {
    let dx=r,dy=0
    for(let i=1;i<=8;i++) {
      const size=i%2 ? .25*r : r
      const a=i*tau/8,u=Math.cos(a)*size,v=Math.sin(a)*size*1.25
      this.vertex(basis,x,y,z,paper)
      this.vertex(basis,x+dx,y+dy,z,tint)
      this.vertex(basis,x+u,y+v,z,tint)
      dx=u;dy=v
    }
  }
  burst(basis:T.Matrix4,age:number,score:number) {
    const pairs=score===5 ? 3 : score===3 ? 2 : 1
    const t=age/(.25+.13*pairs)
    if(t<0 || t>=1)return
    const fade=1-smooth(t,.5,1)
    for(let side=-1;side<=1;side+=2)for(let j=0;j<pairs;j++){
      const tint=rays[j], span=2.3+.46*pairs+.69*j
      let x=0,y=0,z=0,w=0
      for(let k=0;k<=steps;k++) {
        const f=k/steps,u=Math.max(0,t-.41*(1-f))
        const a=u*8+j*2
        const nx=side*(.62+.23*j+span*u)
        // Lift the long tails clear of the fork boards on landing.
        const ny=.32+.27*j+(.78+pairs*.36-j*.54)*4*u*(1-u)+.16*Math.sin(a)
        const nz=.23-1.8*u+.17*Math.cos(a)
        const width=(.05+.025*pairs)*f*fade*Math.min(1,u*13)
        if(k){
          this.vertex(basis,x,y-w,z,tint)
          this.vertex(basis,x,y+w,z,white)
          this.vertex(basis,nx,ny+width,nz,white)
          this.vertex(basis,nx,ny+width,nz,white)
          this.vertex(basis,nx,ny-width,nz,tint)
          this.vertex(basis,x,y-w,z,tint)
        }
        x=nx;y=ny;z=nz;w=width
      }
      this.star(basis,x,y,z,.26*fade,tint)
      this.star(basis,x+side*.42,y+.36+.24*Math.cos(11*t+j),z,.115*fade,white)
    }
  }
  finish() {
    this.mesh.visible=this.count>0
    if(!this.count)return
    this.mesh.geometry.setDrawRange(0,this.count)
    for(const buffer of [this.positions,this.colors]) {
      buffer.clearUpdateRanges()
      buffer.addUpdateRange(0,this.count*3)
      buffer.needsUpdate=true
    }
  }
}

export class FlightPrizeArt {
  readonly root=new T.Group()
  readonly chain:FlightChain
  private readonly marks
  private readonly badges
  private readonly sparks=new Sparks()
  private readonly pose=makeJumpPose()
  private readonly car=makeTrackFrame()
  private readonly pin=new T.Object3D()
  private readonly glint=new T.Vector2()
  private readonly hits=new Float64Array(5)
  private finishedAt=-Infinity
  showingTally=false
  /** A merged split picture holds both seats' tallies: seat one's moves left (-1), seat two's right (1). */
  shift=0
  constructor(private readonly track:Track,private readonly camera:T.PerspectiveCamera) {
    this.chain=new FlightChain(track)
    this.marks=flightPrizes(track).map(({distance,lateral,motif})=>{
      const {position,right}=track.at(distance)
      sampleJump(track,distance,0,this.pose)
      position.addScaledVector(right,lateral)
      position.y+=this.pose.lift
      return {position,right,distance,lateral,motif}
    })
    this.root.name='Flight prizes'
    if(this.marks.length) {
      const {motif}=this.marks[0]
      const material=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,fog:false})
      this.badges=new T.InstancedMesh(casting(motif,this.glint),material,this.marks.length)
      this.badges.name='Enamel · '+motif
      this.badges.frustumCulled=false
      this.badges.instanceMatrix.setUsage(T.DynamicDrawUsage)
      this.root.add(this.badges,this.sparks.mesh)
    }
    this.reset()
  }
  reset() {
    this.chain.reset()
    this.hits.fill(-Infinity)
    this.finishedAt=-Infinity
    this.showingTally=false
    this.root.visible=false
  }
  // Once the string is behind us, reuse its five castings between the
  // streamers. Centre-line drivers see their three, never empty slots.
  private tally(age:number,motion:boolean) {
    const {camera,pin,badges,chain:{count},sparks}=this
    if(!badges)return
    const perfect=count===5
    const depth=2
    const height=2*depth/camera.projectionMatrix.elements[5]
    const unit=height*Math.min(1,camera.aspect/1.25)
    const appear=motion?smooth(age,0,.13)*(1-smooth(age,.7,.9)):1
    const hop=motion?Math.sin(Math.PI*smooth(age,.1,.42)):0
    for(let i=0;i<count;i++) {
      const side=i-(count-1)/2
      const centre=side===0
      const lift=(perfect?.011:.007)*(1-Math.abs(side))+(perfect?.009:.005)*hop
      pin.position.set(.048*side*unit+this.shift*.22*height*camera.aspect,.31*height+lift*unit,-depth)
        .applyQuaternion(camera.quaternion).add(camera.position)
      pin.quaternion.copy(camera.quaternion)
      pin.rotateZ(-side*.105)
      pin.scale.setScalar(unit*appear*(centre?(perfect?.029:.026):.022))
      pin.updateMatrix()
      badges.setMatrixAt(badges.count++,pin.matrix)
      if(centre && perfect) {
        sparks.star(pin.matrix,-.94,.72,0,.24,amber)
        sparks.star(pin.matrix,.94,.72,0,.24,amber)
      } else if(!perfect && (i===0 || i===count-1)) {
        // A silver glint on each wing for the shorter string.
        sparks.star(pin.matrix,i===0?-1.31:1.31,.16,0,.32,rays[1])
      }
    }
  }
  update({time,player,flight}:Pick<SceneState,'time'|'player'|'flight'>,motion:boolean,bumper=false) {
    const {badges,marks,sparks,chain,track,pin}=this
    if(!badges)return 0
    const {distance,lateral,speed}=player
    const gained=flight ? chain.present(flight,distance,lateral,speed) : chain.step(distance,lateral,speed)
    const at=distance%track.length
    // Time the readback from the final station, even when the last
    // pickup was the fourth. A reverse crossing cannot earn it again.
    if(!chain.count)this.finishedAt=-Infinity
    else if(at>=marks[4].distance && this.finishedAt===-Infinity)this.finishedAt=time
    const age=time-this.finishedAt
    this.showingTally=at>=marks[4].distance && age>=0 && age<.9
    this.root.visible=at>marks[0].distance-195 && at<marks[4].distance+105
    if(!this.root.visible)return gained
    for(let i=chain.count-gained;i<chain.count;i++)this.hits[i]=time
    const {position,right,forward}=track.at(distance,this.car)
    position.addScaledVector(right,lateral)
    const tall=!bumper && hasTallCab(player.car)
    badges.count=sparks.count=0
    for(let i=0;i<marks.length;i++){
      const mark=marks[i],gap=mark.distance-at
      const gain=smooth(gap,bumper?2.7:0,bumper?8:4)*(1-smooth(gap,136,195))
      if(!gain || (chain.mask & 1<<i))continue
      // A successful launch draws the near pin to the driver's lane.
      // Unclaimed pins stay where they are, even if the driver changes lanes.
      // The first pin is just eight metres from the takeoff sample.
      const pull=(chain.pending & 1<<i) ? 1-smooth(gap,1,i===0?7.8:17) : 0
      const phase=motion ? time*3.1-i*1.14 : 0
      pin.position.copy(mark.position).addScaledVector(mark.right,pull*(lateral-mark.lateral))
      pin.position.y+=(tall?3.1:bumper?1.85:2.36)+.11*Math.sin(phase)
      const eye=bumper?1.73:-7
      const yaw=Math.atan2(position.x+eye*forward.x-pin.position.x,position.z+eye*forward.z-pin.position.z)
      pin.rotation.set(0,yaw+.25*Math.sin(phase),.085*Math.sin(phase*1.4),'YXZ')
      const size=gain*(.66+.62*smooth(gap,2,24)+.44*smooth(gap,31,98))
      pin.scale.setScalar(size)
      pin.updateMatrix()
      badges.setMatrixAt(badges.count++,pin.matrix)
      if(motion)sparks.star(pin.matrix,this.glint.x,this.glint.y,.34,.29+.14*Math.cos(phase*1.7),amber)
    }
    if(chain.count && time-this.hits[chain.count-1]<.72) {
      sampleJump(track,distance,speed,this.pose,this.car,lateral)
      pin.position.copy(position).addScaledVector(forward,bumper?6:0)
      pin.position.y+=this.pose.lift+(bumper?1.2+this.pose.pitch*3:tall?2.48:1.91)
      pin.rotation.set(0,Math.atan2(-right.z,right.x),0,'YXZ')
      pin.scale.setScalar(bumper?.68:1)
      pin.updateMatrix()
      if(motion) {
        for(let i=0;i<chain.count;i++)sparks.burst(pin.matrix,time-this.hits[i],i+1)
      } else if(!this.showingTally) {
        // Still pin beside the cab, with one fixed glint for each pickup.
        for(let i=0;i<chain.count;i++)sparks.star(pin.matrix,1.55+i*.28,.54,0,.125,amber)
        pin.translateX(2.1*pin.scale.x)
        pin.scale.multiplyScalar(.48)
        pin.updateMatrix()
        badges.setMatrixAt(badges.count++,pin.matrix)
      }
    }
    if(this.showingTally)this.tally(age,motion)
    sparks.finish()
    badges.visible=badges.count>0
    if(badges.visible)badges.instanceMatrix.needsUpdate=true
    return gained
  }
}
