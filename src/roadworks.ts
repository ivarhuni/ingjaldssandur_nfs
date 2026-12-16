import { MathUtils, Vector3 } from 'three'
import type { FieldContext, FieldMode } from './field'
import type { Drive } from './types'
import { roadJobs, RoadworksPlay } from './roadworks-play'
import { RoadworksSite, workLanes, workStations } from './roadworks-site'
import { makeRoadMachine } from './roadworks-machines'
import { roadworksSummary, WorkBoard } from './roadworks-board'
import './roadworks.css'

export { readRoadworks, roadworksTitle } from './roadworks-play'
export { roadMachineIcon } from './roadworks-board'

export class Roadworks implements FieldMode {
  readonly play:RoadworksPlay
  private readonly machines
  private readonly site
  private readonly board
  private readonly rig={x:0,z:0,yaw:0,speed:0}
  private readonly aim=new Vector3()
  private readonly eye=new Vector3()
  private readonly frame
  private ended=false
  private crop=0
  private lastStep=-1

  constructor(private readonly ctx:FieldContext,resume:boolean,confirm:()=>string){
    this.play=new RoadworksPlay({stations:workStations,lanes:workLanes},resume)
    this.site=new RoadworksSite(ctx)
    this.machines=roadJobs.map(job=>makeRoadMachine(job.kind))
    for(const machine of this.machines)ctx.root.add(machine.root)
    this.frame=ctx.track.at(this.play.station)
    this.board=new WorkBoard(ctx,()=>this.advance(),confirm)
    this.draw(0)
  }
  get phase(){return this.play.phase}
  advance(){
    if(this.ended)return
    this.play.advance()
    if(this.phase==='done'){
      this.ended=true
      this.ctx.end(roadworksSummary(this.play.stars),this.play.count)
    } else this.board.update(this.play)
  }
  private draw(dt:number){
    const {play,ctx,rig,frame}=this
    ctx.track.at(play.station,frame)
    const {position,forward,right}=frame
    position.addScaledVector(right,play.lateral)
    const {x,z}=position
    const h=ctx.ground(x,z)
    const yaw=Math.atan2(forward.x,-forward.z)+play.steer*.105
    const fx=Math.sin(yaw),fz=-Math.cos(yaw)
    const pitch=Math.atan2(ctx.ground(x+fx*1.85,z+fz*1.85)-ctx.ground(x-fx*1.85,z-fz*1.85),3.7)
    const bank=Math.atan2(ctx.ground(x-fz,z+fx)-ctx.ground(x+fz,z-fx),2)
    Object.assign(rig,{x,z,yaw,speed:play.speed})
    this.site.update(dt,play.step,play.target,play.work,rig)
    for(let i=0;i<this.machines.length;i++)this.machines[i].root.visible=i===play.step
    const model=this.machines[play.step]
    model.root.position.set(x,h+.02,z)
    model.root.rotation.set(pitch,-yaw,bank,'YXZ')
    model.update(dt,play.speed,play.steer,play.work,play.load)
    this.board.update(play)

    // See the working edge of the bucket, tailgate, blade or drum. Keep the
    // camera fixed relative to the road when reduced motion is selected.
    const digger=play.step<2,tipper=play.step===2||play.step===3
    const welcome=play.phase==='intro',finished=play.phase==='outro'
    const crop=ctx.motion===false?.73:1-MathUtils.smoothstep(play.remaining,0,7)
    if(this.lastStep!==play.step||!dt)this.crop=crop
    else this.crop+=(crop-this.crop)*-Math.expm1(-dt*4.6)
    this.lastStep=play.step
    const close=this.crop
    const angle=finished?-2.73:welcome?1.04:digger?.68+.54*close:tipper?-.47-.65*close:-.62-.71*close
    const reach=finished?16:tipper?12.4:digger?10:9.1
    const rise=finished?9.5:tipper?6.9:digger?5.45:5
    const lead=finished?-4.25:welcome?2.1:tipper?2.5-3.2*close:digger?3.65-2.26*close:3.35-1.9*close
    const behind=reach*Math.cos(angle),side=reach*Math.sin(angle)
    const ex=x-forward.x*behind+right.x*side,ez=z-forward.z*behind+right.z*side
    this.eye.set(ex,Math.max(ctx.ground(ex,ez)+2.8,h+rise),ez)
    const lift=finished?-.75:welcome?.14:tipper?1.5+.81*close:1.02
    this.aim.set(x+forward.x*lead,h+lift,z+forward.z*lead)
    ctx.draw(this.eye,this.aim,finished?51:48,dt,undefined,play.speed)
  }
  update(dt:number,input:Drive){
    if(this.ended)return
    const {play,ctx}=this
    const previous=play.count,help=play.assisted
    const controls=this.board.controls(input)
    play.update(dt,controls)
    if(!help&&play.assisted)ctx.chime?.(523)
    if(play.count>previous) {
      ctx.chime?.([587,698,880][play.target])
      if(play.target===2)ctx.trick?.(0,.85,0)
    }
    const power=play.phase==='drive'?(play.work>0&&play.work<1?.68:.4*controls.throttle):0
    ctx.motor?.(dt,play.speed,power,false,0,false)
    this.draw(dt)
  }
  dispose(){
    this.ended=true
    this.board.dispose()
    this.site.dispose()
    // Stage.stop retires every rig and its shared materials with the field.
    for(const model of this.machines)model.root.visible=false
  }
}
