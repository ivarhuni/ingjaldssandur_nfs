import { Euler,type Group,MathUtils,Matrix4,Mesh,Vector3 } from 'three'
import type { FieldContext, FieldMode } from './field'
import type { Drive } from './types'
import { grassTracks } from './grass-tracks'
import { fieldSpray } from './field-spray'
import { dippedBeams } from './roam-lights'
import { Shadows } from './shadows'
import { terrainFor } from './terrain-height'
import { makeTrailVehicle } from './trail-vehicles'
import { TrailDrive, trailTitle, type TrailKind } from './trailride-drive'
import { makeTrailWorld } from './trailride-world'
import { trailPanel } from './trailride-hud'

export {readTrail,trailTitle,type TrailKind} from './trailride-drive'

// Keep the existing contact patch on the slope sampled by the two axles.
// The sled already pitches on the takeoff frame, before its height changes.
function sledShadow(root:Group) {
  const shadow=root.getObjectByName('Tyre shadows and sill light')
  if(!(shadow instanceof Mesh))return
  shadow.updateMatrix()
  const rest=shadow.matrix.clone(),opacity=shadow.material.opacity
  const slope=new Euler(),ground=new Matrix4(),scale=new Vector3()
  return (air:number,pitch:number)=>{
    if(!air&&!pitch){
      if(!shadow.matrixAutoUpdate){
        shadow.matrixAutoUpdate=true
        shadow.material.opacity=opacity
      }
      return
    }
    root.updateMatrix()
    slope.copy(root.rotation)
    slope.x-=pitch
    ground.makeRotationFromEuler(slope).setPosition(root.position.x,root.position.y-air,root.position.z)
    const lift=MathUtils.smoothstep(air,0,1),size=1-.18*lift
    shadow.matrixAutoUpdate=false
    shadow.matrix.copy(root.matrix).invert().multiply(ground).multiply(rest).scale(scale.set(size,size,1))
    shadow.matrixWorldNeedsUpdate=true
    shadow.material.opacity=opacity*(1-.5*lift)
  }
}

export class Trailride implements FieldMode {
  readonly play:TrailDrive
  readonly run
  private readonly model
  private readonly shadow
  private readonly hud
  private readonly grass
  private readonly spray
  private readonly lights
  private readonly world
  private readonly eye=new Vector3()
  private readonly aim=new Vector3()
  private bearing=0
  private orbit=0
  private time=0
  private ended=false
  private readonly tune
  // Surtur's place in the garage, with the engine of this machine.
  private readonly ride

  constructor(private readonly ctx:FieldContext,resume:boolean,confirm:()=>string,readonly kind:TrailKind) {
    const land=terrainFor(ctx.track)
    const tune=this.tune=ctx.tune(ctx.car)
    this.ride={...ctx.car,voice:kind}
    this.play=new TrailDrive(kind,ctx.car,tune,resume)
    this.run=this.play.run
    const model=this.model=makeTrailVehicle(kind,ctx.car,tune,ctx.ground,ctx.driverHero,()=>this.play.altitude>0)
    this.shadow=kind==='sled'?sledShadow(model.root):undefined
    ctx.prepareVehicle?.(model)
    Shadows.prepare(model.root)
    ctx.root.add(model.root)
    this.grass=kind==='sled'?undefined:grassTracks(ctx,land)
    this.spray=fieldSpray(ctx,land)
    this.lights=dippedBeams(ctx)
    this.world=makeTrailWorld(ctx,this.play)
    this.hud=trailPanel(ctx,this.play,confirm,()=>this.advance())
    this.draw(0)
  }
  get phase(){return this.play.phase}
  get score(){return this.play.score}

  private draw(dt:number) {
    const {run,model,ctx,play,kind}=this
    const {x,z,speed,yaw,recovered}=run
    const dx=Math.sin(yaw),dz=-Math.cos(yaw)
    const a=-model.axles.front,b=model.axles.rear
    const f=ctx.ground(x+a*dx,z+a*dz),r=ctx.ground(x-b*dx,z-b*dz)
    const bank=ctx.ground(x-dz,z+dx)-ctx.ground(x+dz,z-dx)
    const h=(f*b+r*a)/(a+b)+.025
    const motion=ctx.motion!==false
    if(motion)this.time+=dt
    const air=play.altitude
    const pitch=play.lift?(play.lift-.46)*.52:0
    model.root.position.set(x,h+air,z)
    model.root.rotation.set(Math.atan2(f-r,a+b)+pitch,-yaw,Math.atan2(bank,2),'YXZ')
    this.shadow?.(air,pitch)
    if(recovered)model.resetMotion?.()
    if(kind==='six')model.setLoad(this.phase==='outro'?0:play.target)
    model.update(dt,speed,run.steer,run.braking,run.boosting,motion)
    this.grass?.(dt,model,speed,recovered)
    this.spray?.(dt,model,speed,recovered)
    this.lights(run)
    this.world(dt)
    this.hud.update()
    // Ease out of the opening side view into a low chase without pausing
    // for a cut. A loading stop frames the raised cargo and the rear rack.
    const side=play.phase==='intro'?1.41+.23*Math.cos(this.time*.52):
      play.phase==='outro'?1.21+.18*Math.cos(this.time*.65):play.stopped?.92:play.lift?.31:.19
    this.orbit=!dt||!motion?side:this.orbit+(side-this.orbit)*-Math.expm1(-dt*4.1)
    const gap=yaw-this.bearing
    this.bearing=!dt||!motion||recovered?yaw:this.bearing+Math.atan2(Math.sin(gap),Math.cos(gap))*-Math.expm1(-dt*7)
    const boom=(kind==='six'?6.95:6.2)+Math.min(1,Math.abs(speed)/36)
    const ex=x-boom*Math.sin(this.bearing+this.orbit),ez=z+boom*Math.cos(this.bearing+this.orbit)
    const lead=Math.max(.15,5.3-this.orbit*4.15)
    const ax=x+lead*dx,az=z+lead*dz
    const aimY=h+.83+.36*air+MathUtils.clamp((ctx.ground(ax,az)-h)*.75,-1.9,1.65)
    this.eye.set(ex,Math.max(ctx.ground(ex,ez)+1.85,h+boom*.409+.24*air),ez)
    this.aim.set(ax,aimY,az)
    ctx.draw(this.eye,this.aim,55+(motion?Math.min(9,Math.abs(speed)*.26):0),dt,model,speed)
  }
  private finish(){
    if(!this.ended&&this.phase==='done'){
      this.ended=true
      this.ctx.end(trailTitle(this.kind),this.score)
    }
  }
  advance(){
    if(this.ended)return
    this.play.advance()
    this.finish()
  }
  update(dt:number,input:Drive) {
    if(this.ended)return
    const {play,run,ctx}=this
    const last=play.score,charged=play.charged,pulse=play.pulse
    play.update(dt,input)
    if(play.score!==last) {
      ctx.chime?.([392,440,523,587,659,698,784,880][(play.target+7)%8])
      ctx.trick?.(0,.64,0)
    }else if(play.charged>charged)ctx.chime?.(880)
    else if(play.pulse>pulse)ctx.chime?.(play.ready?659:330)
    this.finish()
    if(this.ended)return
    this.draw(dt)
    ctx.motor?.(dt,Math.abs(run.speed),run.braking?0:input.throttle,
      input.handbrake&&Math.abs(run.speed)>6,run.impact,run.boosting,this.ride,this.tune,run)
  }
  dispose() {this.ended=true;this.hud.dispose()}
}
