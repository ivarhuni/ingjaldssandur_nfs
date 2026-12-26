import { MathUtils, Vector3 } from 'three'
import type { FieldContext, FieldMode } from './field'
import type { Drive } from './types'
import { hasTallCab } from './cars'
import { grassTracks } from './grass-tracks'
import { fieldSpray } from './field-spray'
import { RoamRides } from './roam-rides'
import { RoamDiscoveries, roamFinds, roamZones, type RoamFind } from './roam-discoveries'
import { makeRoamAnimals } from './roam-animals'
import { makeRoamTreasures } from './roam-treasures'
import { roamPanel } from './roam-panel'
import { bendPace, guided, HandRest } from './road-hand'
import { success } from './field-success'
import { SevenFound } from './roam-seven'
import { terrainFor } from './terrain-height'
import { dippedBeams } from './roam-lights'
import { SeaPlay } from './sea-play'
import { dialOf } from './speedo'
import { rideGuide } from './way-ride'
import { wayFinder, type WayGoal } from './way'
import { prizePicture } from './roam-collection'
import { RoamLookout } from './roam-lookout'
import './roam-lookout.css'
import { pass, valleyWeather } from './valley-weather'
import { steaming, WetSteam } from './wet-steam'

// After a chest the plate stands for three seconds, and three more are his alone before the line comes back.
const pause=6

const pressed=(d:Drive)=>d.throttle>.05||d.brake>.05||Math.abs(d.steer)>.09||d.boost||d.handbrake||!!d.item||d.reset

export class FreeRoam implements FieldMode {
  private readonly rides
  private readonly discoveries
  private readonly treasures
  private readonly seven
  private readonly animals
  get run(){return this.rides.run}
  private readonly tallCab
  private readonly grass
  private readonly spray
  private readonly headlights
  private readonly sea
  private readonly hud
  private readonly dial
  private readonly way
  private readonly rest=new HandRest()
  private readonly lookout
  private readonly weather
  private readonly steam
  /** Some key is down, on whichever of the two seats. */
  private hands=false
  private quiet=0
  private readonly eye=new Vector3()
  private readonly target=new Vector3()
  private bearing=0

  // The chest the line leads to. It lets go of whoever has other plans.
  private quest?:RoamFind
  /** The way to it is still being looked for. */
  private asking=false
  private prize?:WayGoal
  private treasure() {
    const {discoveries,run,prize}=this
    if(discoveries&&discoveries.count===discoveries.total) {
      // All seven are found: no line and no light any more. Whoever only holds the throttle
      // is still taken along the valley, to the sea and back again, and never into the river.
      this.quest=undefined
      const far=({x,z}:{x:number,z:number})=>Math.hypot(x-run.x,z-run.z)
      if(!prize||far(prize)<14) {
        const [here]=roamZones,sea=roamZones.at(-1)!,{x,z}=far(here)>far(sea)?here:sea
        this.asking=true
        this.prize={x,z,radius:12}
      }
      return this.prize
    }
    if(discoveries&&(!this.quest||!discoveries.available(this.quest))) {
      const find=this.quest=discoveries.nearest(run.x,run.z)
      this.asking=true
      this.prize=find&&{x:find.x,z:find.z,radius:find.radius,picture:prizePicture(find.zone)}
    }
    return this.prize
  }

  /** led: a drive with a goal of its own. It shows the way itself, and nothing lies along it. */
  constructor(private readonly ctx:FieldContext,led=false) {
    const land=terrainFor(ctx.track)
    this.rides=new RoamRides(ctx)
    this.tallCab=hasTallCab(ctx.car)
    if(!led) {
      this.discoveries=new RoamDiscoveries()
      this.hud=roamPanel(ctx,this.rides,this.discoveries)
      this.treasures=makeRoamTreasures(ctx,roamFinds,this.discoveries,undefined,this.hud.slot)
      this.seven=new SevenFound(ctx)
      this.weather=valleyWeather(ctx)
      if(this.weather)this.steam=new WetSteam(ctx.root,ctx.track,ctx.ground)
      // A drive that is only calculated, in a test, has no picture to put the line in.
      if(typeof HTMLCanvasElement!=='undefined')this.way=wayFinder(ctx,{calm:true})
    }
    this.animals=makeRoamAnimals(ctx,roamZones)
    this.lookout=new RoamLookout({ground:ctx.ground,shut:land.inYard})
    this.grass=grassTracks(ctx,land)
    this.spray=fieldSpray(ctx,land)
    this.headlights=dippedBeams(ctx,()=>this.rides.model)
    this.sea=new SeaPlay(led?{...ctx,hint:undefined}:ctx,()=>this.rides)
    this.dial=rideGuide(ctx,dialOf(ctx.car),false)
    this.draw(0)
  }

  private draw(dt:number) {
    const {ctx,run,rides}=this
    const {model}=rides
    const find=this.discoveries?.update(dt,run)
    if(find?.kind==='treasure') {
      if(this.discoveries!.count===this.discoveries!.total)this.seven!.fire()
      else success(ctx)
      this.quiet=pause
    } else this.quiet=Math.max(0,this.quiet-dt)
    this.treasures?.update(dt,run)
    this.animals.update(dt,run)
    const {x,z,yaw,speed,recovered}=run
    const motion=ctx.motion!==false
    const dx=Math.sin(yaw), dz=-Math.cos(yaw)
    const front=-model.axles.front, rear=model.axles.rear
    const f=ctx.ground(x+front*dx,z+front*dz), b=ctx.ground(x-rear*dx,z-rear*dz)
    const slope=ctx.ground(x-dz,z+dx)-ctx.ground(x+dz,z-dx)
    const h=(b*front+f*rear)/(front+rear)+.023
    if(!this.sea.afloat){
      model.root.position.set(x,h,z)
      model.root.rotation.set(Math.atan2(f-b,front+rear),-yaw,Math.atan2(slope,2),'YXZ')
    }
    if(recovered)model.resetMotion?.()
    // The vehicle's own update, on land and at sea.
    if(!this.sea.place(dt)){
      this.grass?.(dt,model,speed,recovered)
      this.spray?.(dt,model,speed,recovered)
    }
    this.headlights(run,1,this.sea.afloat)
    this.hud?.update(dt,run,find,this.sea.afloat,this.hands)
    this.dial.turn(this.sea.open>.5?'boat':dialOf(rides.car))
    this.dial.update(dt,run)
    this.way?.to(this.sea.afloat?undefined:this.treasure())
    this.way?.show(!this.quiet&&!!this.quest)
    if(this.way)this.way.hush=this.lookout.open
    this.way?.update(dt,run)

    const boom=rides.ride==='quad'?6.2:rides.ride==='six'?6.95:this.tallCab?9.5:8.2
    const gap=yaw-this.bearing
    this.bearing=!dt||!motion||recovered ? yaw :
      this.bearing+Math.atan2(Math.sin(gap),Math.cos(gap))*-Math.expm1(-dt*7)
    const sx=Math.sin(this.bearing),sz=-Math.cos(this.bearing)
    const ex=x-boom*sx,ez=z-boom*sz,ax=x+6*sx,az=z+6*sz
    this.eye.set(ex,Math.max(ctx.ground(ex,ez)+2.6,h+boom*.423),ez)
    this.target.set(ax,h+.84+MathUtils.clamp((ctx.ground(ax,az)-h)*.8,-1.6,1.6),az)
    const fov=this.sea.view(this.eye,this.target,dt)
    this.seven?.update(dt)
    this.weather?.update(dt)
    // The sun is on the wet road again.
    this.steam?.update(dt,steaming(this.weather!.second-pass-24),x,z)
    const angle=this.look(dt,h,fov??58+(motion?Math.min(6,Math.abs(speed)*.15):0))
    ctx.draw(this.eye,this.target,angle,dt,model,speed)
  }

  // Let go of every key, and the lens rises and turns to what is worth seeing (roam-lookout.ts).
  private look(dt:number,h:number,fov:number) {
    const {lookout,run,ctx}=this,{x,z,yaw,speed,recovered}=run
    if(recovered||this.sea.afloat)lookout.reset()
    else fov=lookout.update(dt,this.hands||this.quiet>0,speed,{x,z,yaw,h},this.weather?.subject,this.eye,this.target,fov,this.weather?.wide)
    if(ctx.hud?.hasAttribute?.('data-lookout')!==lookout.open)ctx.hud?.toggleAttribute?.('data-lookout',lookout.open)
    return fov
  }

  // Whoever only presses the throttle is taken along the yellow line, from chest to chest.
  private hand(dt:number,input:Drive) {
    const {way,run}=this,free=this.rest.free(dt,input)
    if(!way||!this.prize)return input
    if(way.ready||!free)this.asking=false
    // From a chest it only rolls until the way to the next one is found.
    if(this.asking)return guided(input,run.speed,0,4)
    if(!free||!way.ready)return input
    if(!this.quest)return guided(input,run.speed,way.bearing,bendPace(way.bearing))
    // He sees the chest open: it lies twelve metres ahead, and he comes to it slowly.
    const left=Math.hypot(this.quest.x-run.x,this.quest.z-run.z)-this.quest.radius
    return guided(input,run.speed,way.bearing,Math.min(bendPace(way.bearing),4.5+.55*Math.max(0,left)))
  }

  update(dt:number,input:Drive) {
    dt=this.sea.pace(dt)
    const pair=this.ctx.seats?.()
    this.hands=pressed(input)||!!pair&&(pressed(pair.driver)||pressed(pair.helper))
    if(!this.sea.update(dt,input))this.rides.update(dt,this.hand(dt,input))
    this.draw(dt)
    const {speed,braking,impact,boosting}=this.run
    this.ctx.motor?.(dt,Math.abs(speed),braking?0:input.throttle,
      input.handbrake && Math.abs(speed)>6,impact,boosting,this.rides.car,this.rides.tune,this.run)
  }

  dispose() {
    this.ctx.hud?.removeAttribute?.('data-lookout')
    this.weather?.dispose()
    this.sea.dispose()
    this.hud?.dispose()
    this.way?.dispose()
    this.dial.dispose()
  }
}