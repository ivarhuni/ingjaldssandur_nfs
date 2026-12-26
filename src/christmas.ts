import { MathUtils, Vector3, type Object3D } from 'three'
import { ChristmasDrive, christmasStops, finale } from './christmas-drive'
import { farewell } from './closing'
import { ChristmasHud, christmasTitle } from './christmas-hud'
import { ChristmasWorld } from './christmas-world'
import { treeLocation } from './christmas-world-sites'
import type { FieldContext, FieldMode } from './field'
import { tr } from './i18n'
import { RoamDrive } from './roam-drive'
import { dippedBeams } from './roam-lights'
import { Shadows } from './shadows'
import { terrainFor } from './terrain-height'
import { clearFinish } from './plough-road'
import type { Drive } from './types'
import type { NeonSigns } from './neon-signs'
import { makeVehicle } from './vehicle'
import { dressSagaCar } from './saga-dress'
import { dialOf } from './speedo'
import { storyIcon } from './story-hud'
import type { WayGoal } from './way'
import { rideGuide } from './way-ride'

const houses=[{x:44,z:704},{x:-710,z:-755},{x:-664,z:-1271.5},treeLocation]

/** At the end they stand beside the car with the great tree behind them, and the lens
    looks once at the whole yard from where it kept it dark before the start. */
export const yard=(()=>{
  const {x,z}=christmasStops[3],{x:tx,z:tz}=treeLocation
  const far=Math.hypot(tx-x,tz-z),dx=(tx-x)/far,dz=(tz-z)/far
  const spot=(back:number,right:number)=>({x:x-dx*back-dz*right,z:z-dz*back+dx*right})
  return {floor:{...spot(6.5,4.6),yaw:Math.atan2(-dx,dz)},lens:spot(20,1.5)}
})()

/** The drive to each house, in the order of the stops. */
const roads=[()=>tr('Drive to Hraun','Keyrið í Hraun'),()=>tr('Drive to the hall','Keyrið að Samkomuhúsinu'),()=>tr('Drive to Ástún','Keyrið í Ástún'),()=>tr('Drive to Sæból','Keyrið á Sæból')]
export class Christmas implements FieldMode {
  get errand() {const {phase,leg}=this.drive;return phase==='drive'||phase==='intro'?roads[Math.min(leg,roads.length-1)]():tr('Light the Christmas lights','Kveikið á jólaljósunum')}
  readonly drive:ChristmasDrive
  readonly run:RoamDrive
  private readonly model
  private readonly scene
  private readonly hud
  private readonly headlights
  private readonly guide
  private readonly restore
  /** The neon snowflake on the roof at Hraun belongs to another evening. */
  private unhang?:()=>void
  private goal?:WayGoal
  private readonly eye=new Vector3()
  private readonly aim=new Vector3()
  private bearing=0
  /** The lens stands still: before the start, or at a house that has just been lit. */
  private looking=false
  private ended=false

  constructor(private readonly ctx:FieldContext,resume:boolean) {
    const tune=ctx.tune(ctx.car)
    this.drive=new ChristmasDrive(resume,ctx.chime)
    this.run=new RoamDrive(terrainFor(ctx.track),ctx.car,tune)
    this.drive.place(this.run)
    this.model=makeVehicle(ctx.car,tune)
    dressSagaCar(ctx.car,this.model)
    ctx.prepareVehicle?.(this.model)
    Shadows.prepare(this.model.root)
    ctx.root.add(this.model.root)
    this.scene=new ChristmasWorld(ctx,this.drive)
    this.headlights=dippedBeams(ctx,this.model)
    this.hud=new ChristmasHud(ctx)
    this.guide=rideGuide(ctx,dialOf(ctx.car))
    this.restore=clearFinish(ctx.root,ctx.track)
    let valley:Object3D=ctx.root
    while(valley.parent)valley=valley.parent
    valley.traverse(({userData:{neon}})=>{this.unhang??=(neon as NeonSigns|undefined)?.cover('hraun')})
    this.draw(0)
    // The yard is far from the start: it stands ready for the picture that is kept of it.
    this.scene.update(0,treeLocation)
  }

  private draw(dt:number,throttle=0) {
    const {run,model,ctx,drive,eye,aim}=this
    const {x,z,yaw,speed,recovered}=run
    const motion=ctx.motion!==false
    const dx=Math.sin(yaw),dz=-Math.cos(yaw)
    const front=-model.axles.front,rear=model.axles.rear
    const f=ctx.ground(x+front*dx,z+front*dz),b=ctx.ground(x-rear*dx,z-rear*dz)
    const slope=ctx.ground(x-dz,z+dx)-ctx.ground(x+dz,z-dx)
    const h=(b*front+f*rear)/(front+rear)+.023
    model.root.position.set(x,h,z)
    model.root.rotation.set(Math.atan2(f-b,front+rear),-yaw,Math.atan2(slope,2),'YXZ')
    if(recovered)model.resetMotion?.()
    model.update(dt,speed,run.steer,run.braking,run.boosting,motion)
    this.headlights(run)
    this.scene.update(dt,run)
    this.hud.update(drive,speed,throttle,dt)
    if(this.goal?.along!==drive.path)this.goal={x:drive.stop.x,z:drive.stop.z,radius:5,picture:storyIcon('assist'),along:drive.path}
    this.guide.update(dt,run,this.goal,drive.phase==='drive'&&!drive.arrival)

    // Separate shots let the whole family see the lights turn on. Returning
    // to chase view is a cut, so no one has to watch a 180° camera swing.
    let fov=45
    if(drive.phase==='intro') {
      eye.set(21,ctx.ground(21,15)+3.85,15)
      aim.set(8,ctx.ground(8,0)+1.2,0)
      this.bearing=yaw
      this.looking=true
    } else if(drive.arrival>0 || drive.phase!=='drive') {
      // The same view while the lights come on and while they are looked at.
      const at=drive.phase==='game'?drive.leg:drive.lit-1,focus=houses[at]
      eye.set(x,h+3.5,z)
      aim.set(focus.x,ctx.ground(focus.x,focus.z)+(at===3?3.45:3),focus.z)
      this.bearing=yaw
      this.looking=drive.arrival>0
    } else {
      // The still picture dissolves into the car on its way: a lens that swung round
      // would carry the car under the plate and the dial.
      if(this.looking)ctx.kit?.cuts.dissolve()
      this.looking=false
      const gap=yaw-this.bearing
      this.bearing=!dt||!motion||recovered?yaw:
        this.bearing+Math.atan2(Math.sin(gap),Math.cos(gap))*-Math.expm1(-dt*7)
      const sx=Math.sin(this.bearing),sz=-Math.cos(this.bearing)
      const ex=x-8.3*sx,ez=z-8.3*sz,ax=x+6*sx,az=z+6*sz
      eye.set(ex,Math.max(ctx.ground(ex,ez)+2.25,h+3.6),ez)
      aim.set(ax,h+.86+MathUtils.clamp((ctx.ground(ax,az)-h)*.8,-1.4,.45),az)
      fov=58+(motion?Math.min(6,Math.abs(speed)*.15):0)
    }
    ctx.draw(eye,aim,fov,dt,model,speed)
  }

  private finish() {
    if(this.ended || this.drive.phase!=='done')return
    this.ended=true
    const {kit}=this.ctx
    if(kit)kit.floor=yard.floor
    this.ctx.end(christmasTitle(),this.drive.score)
    // The snow goes on falling and the bulbs go on glowing over the end.
    if(kit?.winning)kit.still=false
  }

  private get playing() {return this.ctx.kit?.playing!==false}

  advance() {
    if(this.ended||!this.playing)return
    this.drive.advance()
    this.finish()
  }

  update(dt:number,input:Drive & {kvitta?:boolean}) {
    if(this.ended) {
      if(this.ctx.kit?.winning) {
        this.scene.update(dt,this.run)
        this.ctx.draw(this.eye,this.aim,45,dt,this.model,0)
      }
      return
    }
    const {drive,run}=this
    // While the camera arrives from the air no clock of the evening runs.
    if(!this.playing) {this.draw(dt);return}
    const parked=drive.phase==='game'
    const controls=drive.controls(dt,run,input)
    if(!parked)run.update(dt,controls)
    drive.update(dt,run,input)
    if(parked && drive.phase==='finale') {
      const [now,later]=finale.map(line=>({id:'host-christmas-finale-'+(line.clip+1),line}))
      farewell(this.ctx.kit,now,[later])
    }
    this.draw(dt,input.throttle)
    // The yellow line goes out at once at a house: a film may begin here.
    if(!parked && drive.phase==='game')this.guide.way?.update(1,run)
    run.recovered&&=!parked
    this.ctx.motor?.(dt,Math.abs(run.speed),run.braking?0:controls.throttle,
      controls.handbrake && Math.abs(run.speed)>6,run.impact,run.boosting,undefined,undefined,run)
    this.finish()
  }

  dispose() {
    this.ended=true
    this.hud.dispose()
    this.guide.dispose()
    this.scene.dispose()
    this.restore()
    this.unhang?.()
    // The field host retires its Three.js scene with the stage.
  }
}
