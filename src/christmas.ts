import { MathUtils, Vector3 } from 'three'
import { ChristmasDrive } from './christmas-drive'
import { ChristmasGame, christmasAction, christmasActivity, christmasInput } from './christmas-games'
import { ChristmasHud, christmasTitle } from './christmas-hud'
import { ChristmasWorld } from './christmas-world'
import { treeLocation } from './christmas-world-sites'
import type { FieldContext, FieldMode } from './field'
import type { CarriedPedal } from './story-controls'
import { RoamDrive } from './roam-drive'
import { dippedBeams } from './roam-lights'
import { Shadows } from './shadows'
import { terrainFor } from './terrain-height'
import type { Drive } from './types'
import { makeVehicle } from './vehicle'
import { dressSagaCar } from './saga-dress'

const houses=[{x:44,z:704},{x:-710,z:-755},{x:-664,z:-1271.5},treeLocation]

export class Christmas implements FieldMode {
  readonly drive:ChristmasDrive
  readonly run:RoamDrive
  private readonly model
  private readonly scene
  private readonly hud
  private readonly headlights
  private readonly eye=new Vector3()
  private readonly aim=new Vector3()
  private bearing=0
  private press=false
  private ended=false
  private game?:ChristmasGame

  constructor(private readonly ctx:FieldContext,resume:boolean,private readonly confirm:()=>string) {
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
    this.headlights=dippedBeams(ctx)
    this.hud=new ChristmasHud(ctx,()=>this.advance(),confirm)
    this.draw(0)
    if(this.drive.phase==='game')this.startGame()
  }

  private startGame() {
    const {drive,ctx}=this
    // The cue names the button the job is played with: the horn at the choir.
    const action=christmasAction(christmasActivity(drive.leg).job)
    this.game=new ChristmasGame(ctx.hud,drive.leg,()=>drive.light(this.run),
      ()=>ctx.hint?.(action) || this.confirm(),drive.seed,drive.earned,ctx.motion,ctx.chime,seat=>ctx.hint?.('throttle',seat) ?? '')
  }

  /** A stop's picture is open: two seats play it as a page (christmasPages). */
  get open() {return !!this.game}

  private draw(dt:number) {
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
    this.hud.update(drive,speed)

    // Separate shots let the whole family see the lights turn on. Returning
    // to chase view is a cut, so no one has to watch a 180° camera swing.
    let fov=45
    if(drive.phase==='intro') {
      eye.set(21,ctx.ground(21,15)+3.85,15)
      aim.set(8,ctx.ground(8,0)+1.2,0)
      this.bearing=yaw
    } else if(drive.arrival>0 || drive.phase==='finale') {
      const focus=houses[drive.lit-1]
      eye.set(x,h+3.5,z)
      aim.set(focus.x,ctx.ground(focus.x,focus.z)+(drive.lit===4?3.45:3),focus.z)
      this.bearing=yaw
    } else {
      const gap=yaw-this.bearing
      this.bearing=!dt||!motion||recovered?yaw:
        this.bearing+Math.atan2(Math.sin(gap),Math.cos(gap))*-Math.expm1(-dt*7)
      const sx=Math.sin(this.bearing),sz=-Math.cos(this.bearing)
      const ex=x-8.3*sx,ez=z-8.3*sz,ax=x+6*sx,az=z+6*sz
      eye.set(ex,Math.max(ctx.ground(ex,ez)+2.25,h+3.6),ez)
      aim.set(ax,h+.86+MathUtils.clamp((ctx.ground(ax,az)-h)*.8,-1.4,.45),az)
      fov=58+(motion?Math.min(6,Math.abs(speed)*.15)+drive.boost*3:0)
    }
    ctx.draw(eye,aim,fov,dt,model,speed)
  }

  private finish() {
    if(this.ended || this.drive.phase!=='done')return
    this.ended=true
    this.ctx.end(christmasTitle(),this.drive.score)
  }

  advance() {
    if(this.ended)return
    if(this.game)this.press=true
    else {
      this.drive.advance()
      this.finish()
    }
  }

  update(dt:number,input:Drive & {kvitta?:boolean,carriedPedal?:readonly CarriedPedal[]}) {
    if(this.ended)return
    const {drive,run,game}=this
    if(game) {
      // Held go plays every stop by itself (the floor): hold only finishes.
      // Two seats take a fresh press first; a pedal carried in from the
      // road shows the release cue until it is let go.
      const seat=christmasInput(game.job,input)
      game.update(dt,this.press || seat.press,seat.held,seat.release)
      this.press=false
      // The activity fills the entire display. Keep the motor at idle and
      // spare the renderer a second, invisible scene beneath the drawing.
      this.ctx.motor?.(dt,0,0,false,0,false)
      if(!game.done) {
        drive.milestone(game.earned)
        return
      }
      game.dispose()
      this.game=undefined
      this.draw(dt)
      return
    }
    const controls=drive.controls(dt,run,input)
    run.update(dt,controls)
    drive.update(dt,run,input)
    this.draw(dt)
    if(drive.phase==='game')this.startGame()
    this.ctx.motor?.(dt,Math.abs(run.speed),run.braking?0:controls.throttle,
      controls.handbrake && Math.abs(run.speed)>6,run.impact,run.boosting,undefined,undefined,run)
    this.finish()
  }

  dispose() {
    this.ended=true
    this.game?.dispose()
    this.hud.dispose()
    this.scene.dispose()
    // The field host retires its Three.js scene with the stage.
  }
}
