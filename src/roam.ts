import { MathUtils, Vector3 } from 'three'
import type { FieldContext, FieldMode } from './field'
import type { Drive } from './types'
import { hasTallCab } from './cars'
import { grassTracks } from './grass-tracks'
import { fieldSpray } from './field-spray'
import { RoamRides } from './roam-rides'
import { RoamDiscoveries, roamFinds, roamZones } from './roam-discoveries'
import { makeRoamAnimals } from './roam-animals'
import { makeRoamTreasures } from './roam-treasures'
import { roamPanel } from './roam-panel'
import { terrainFor } from './terrain-height'
import { dippedBeams } from './roam-lights'

export class FreeRoam implements FieldMode {
  private readonly rides
  private readonly discoveries=new RoamDiscoveries()
  private readonly treasures
  private readonly animals
  get run(){return this.rides.run}
  private readonly tallCab
  private readonly grass
  private readonly spray
  private readonly headlights
  private readonly hud
  private readonly eye=new Vector3()
  private readonly target=new Vector3()
  private bearing=0

  constructor(private readonly ctx:FieldContext) {
    const land=terrainFor(ctx.track)
    this.rides=new RoamRides(ctx)
    this.tallCab=hasTallCab(ctx.car)
    this.treasures=makeRoamTreasures(ctx,roamFinds,this.discoveries)
    this.animals=makeRoamAnimals(ctx,roamZones)
    this.grass=grassTracks(ctx,land)
    this.spray=fieldSpray(ctx,land)
    this.headlights=dippedBeams(ctx)
    this.hud=roamPanel(ctx,this.rides,this.discoveries)
    this.draw(0)
  }

  private draw(dt:number) {
    const {ctx,run,rides}=this
    const {model}=rides
    const find=this.discoveries.update(dt,run)
    if(find) {
      if(find.kind==='treasure')ctx.trick?.(2,Math.min(.97,.73+.035*this.discoveries.count),0)
      else if(find.kind==='star')ctx.chime?.(523.25*2**(Math.min(this.discoveries.streak-1,7)/12))
      else if(find.kind==='nitro')ctx.chime?.(880)
    }
    this.treasures.update(dt,run)
    this.animals.update(dt,run)
    const {x,z,yaw,speed,recovered}=run
    const motion=ctx.motion!==false
    const dx=Math.sin(yaw), dz=-Math.cos(yaw)
    const front=-model.axles.front, rear=model.axles.rear
    const f=ctx.ground(x+front*dx,z+front*dz), b=ctx.ground(x-rear*dx,z-rear*dz)
    const slope=ctx.ground(x-dz,z+dx)-ctx.ground(x+dz,z-dx)
    const h=(b*front+f*rear)/(front+rear)+.023
    model.root.position.set(x,h,z)
    model.root.rotation.set(Math.atan2(f-b,front+rear),-yaw,Math.atan2(slope,2),'YXZ')
    if(recovered)model.resetMotion?.()
    model.update(dt,speed,run.steer,run.braking,run.boosting,motion)
    this.grass?.(dt,model,speed,recovered)
    this.spray?.(dt,model,speed,recovered)
    this.headlights(run)
    this.hud.update(dt,run,find)

    const boom=rides.ride==='quad'?6.2:rides.ride==='six'?6.95:this.tallCab?9.5:8.2
    const gap=yaw-this.bearing
    this.bearing=!dt||!motion||recovered ? yaw :
      this.bearing+Math.atan2(Math.sin(gap),Math.cos(gap))*-Math.expm1(-dt*7)
    const sx=Math.sin(this.bearing),sz=-Math.cos(this.bearing)
    const ex=x-boom*sx,ez=z-boom*sz,ax=x+6*sx,az=z+6*sz
    this.eye.set(ex,Math.max(ctx.ground(ex,ez)+2.6,h+boom*.423),ez)
    this.target.set(ax,h+.84+MathUtils.clamp((ctx.ground(ax,az)-h)*.8,-1.6,1.6),az)
    ctx.draw(this.eye,this.target,58+(motion?Math.min(6,Math.abs(speed)*.15):0),dt,model,speed)
  }

  update(dt:number,input:Drive) {
    this.rides.update(dt,input)
    this.draw(dt)
    const {speed,braking,impact,boosting}=this.run
    this.ctx.motor?.(dt,Math.abs(speed),braking?0:input.throttle,
      input.handbrake && Math.abs(speed)>6,impact,boosting,this.rides.car,this.rides.tune,this.run)
  }

  dispose() {this.hud.dispose()}
}
