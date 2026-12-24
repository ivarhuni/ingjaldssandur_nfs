import * as T from 'three'
import { hasTallCab } from './cars'
import { FlightChain, flightPrizes } from './flight-prizes'
import { badgeModel, prizeFinish } from './prize-models'
import type { SkyLight } from './sky'
import { makeJumpPose, sampleJump } from './race-jumps'
import { makeTrackFrame } from './tracks'
import type { SceneState } from './replay'
import type { Track } from './types'

const smooth=T.MathUtils.smoothstep

// The prizes that hang on a jump. Whoever flies through one has it: it is gone,
// and nothing glitters round the car or in front of the lens.
export class FlightPrizeArt {
  readonly root=new T.Group()
  readonly chain:FlightChain
  private readonly marks
  private readonly badges
  private readonly pose=makeJumpPose()
  private readonly car=makeTrackFrame()
  private readonly pin=new T.Object3D()
  constructor(private readonly track:Track,light:SkyLight='day') {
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
      this.badges=new T.InstancedMesh(badgeModel(motif),prizeFinish(light),this.marks.length)
      this.badges.name='Flight prize · '+motif
      this.badges.frustumCulled=false
      this.badges.instanceMatrix.setUsage(T.DynamicDrawUsage)
      this.root.add(this.badges)
    }
    this.reset()
  }
  reset() {
    this.chain.reset()
    this.root.visible=false
  }
  update({time,player,flight}:Pick<SceneState,'time'|'player'|'flight'>,motion:boolean,bumper=false) {
    const {badges,marks,chain,track,pin}=this
    if(!badges)return 0
    const {distance,lateral,speed}=player
    const gained=flight ? chain.present(flight,distance,lateral,speed) : chain.step(distance,lateral,speed)
    const at=distance%track.length
    this.root.visible=at>marks[0].distance-195 && at<marks[4].distance+105
    if(!this.root.visible)return gained
    const {position,right,forward}=track.at(distance,this.car)
    position.addScaledVector(right,lateral)
    const tall=!bumper && hasTallCab(player.car)
    badges.count=0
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
      // Turning, and a little longer with its best side to the driver.
      const turn=motion ? time*2.1-i*.9 : 0
      pin.rotation.set(0,yaw+turn-.34*Math.sin(2*turn),.06*Math.sin(phase*.7),'YXZ')
      const size=gain*(.66+.44*smooth(gap,2,24)+.36*smooth(gap,31,98))
      pin.scale.setScalar(size)
      pin.updateMatrix()
      badges.setMatrixAt(badges.count++,pin.matrix)
    }
    badges.visible=badges.count>0
    if(badges.visible)badges.instanceMatrix.needsUpdate=true
    return gained
  }
}
