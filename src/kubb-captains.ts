import * as T from 'three'
import { Company, type Blocking } from './cutscene-cast'
import { king, kubbTeams, type KubbMatch } from './kubb-match'

// The other farm. Its captain stands behind the far line with the stick in
// the hand and throws it; the two others wait behind until it is their turn.

// Between two blocks, where the lens sees his boots.
const front=[1.75,-5.6] as const
// Far enough back that grass shows over the blocks before them, and clear of the bunting pole.
const waits=[[0,0],[3.1,-9],[4.3,-9]] as const
// Who has played looks on from the other side, so nobody crosses anybody's way.
const played=[[-3.64,-9],[-2.27,-9],[0,0]] as const
const speed=1.7
/** Seconds an arm goes on after the stick has left the hand. */
export const swing=.3
/** The hand lies on the stick, or reaches for the next one. */
export function holds(game:KubbMatch,home:boolean) {
  const {shot,phase}=game
  if(phase==='outro'||phase==='done')return false
  if(!shot)return game.home===home && game.armed
  if(shot.hit && shot.lane===king || shot.age<shot.time+shot.look-.32)return false
  return shot.home===home?game.left>1:game.left===1
}

export class Captains {
  private readonly cast
  private readonly paths:Blocking[]
  private readonly at=new T.Vector3()
  private round
  private clock=0
  private weight=0

  constructor(parent:T.Object3D,round:number,ground:(x:number,z:number)=>number) {
    this.cast=new Company(kubbTeams.map(team=>team.captain),ground)
    this.round=round
    this.paths=kubbTeams.map(({captain},i)=>{
      const [x,z]=i===round?front:(i<round?played:waits)[i]
      return this.cast.path(captain,{x,z,yaw:0})
    })
    parent.add(this.cast.root)
  }
  /** hand: the middle of the stick before a throw, where the captain holds it. */
  update(game:KubbMatch,dt:number,hand:T.Vector3) {
    this.clock+=dt
    const {cast,clock}=this, {shot}=game
    // The king lies: one goes back, the next steps up to the line.
    const next=game.result==='win'&&!game.complete?game.round+1:game.round
    if(next!==this.round) {
      for(const i of [this.round,next]) {
        const here=this.paths[i].at(clock)
        this.paths[i]=cast.path(kubbTeams[i].captain,{x:here.x,z:here.z,yaw:here.yaw},[{t:clock+(i===next?.5:0),to:i===next?front:played[i],speed,face:0}])
      }
      this.round=next
    }
    const after=shot&&!shot.home&&shot.age<swing
    this.weight+=(Number(after||holds(game,false))-this.weight)*-Math.expm1(-dt*11)
    this.at.copy(hand)
    if(after)this.at.add(follow)
    for(const [i,{captain}] of kubbTeams.entries())cast.play(captain,clock,[],{blocking:this.paths[i],tweak:pose=>{
      const {weight}=this
      if(i!==this.round||weight<.01)return
      const arm=pose.arms.R
      arm.hold={at:[this.at.x,this.at.y,this.at.z],weight}
      arm.curl=T.MathUtils.lerp(arm.curl,after?.2:.9,weight)
      arm.index=T.MathUtils.lerp(arm.index,after?.2:.9,weight)
    }})
  }
  leave() {this.cast.root.visible=false}
}
const follow=new T.Vector3(-.05,.5,.42)
