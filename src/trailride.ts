import { Euler,type Group,MathUtils,Matrix4,Mesh,Vector3 } from 'three'
import type { FieldContext, FieldMode } from './field'
import { tr } from './i18n'
import type { Drive } from './types'
import { aurora } from './aurora'
import { grassTracks } from './grass-tracks'
import type { GrassCar } from './meadow'
import { fieldSpray } from './field-spray'
import { dippedBeams } from './roam-lights'
import { Shadows } from './shadows'
import { terrainFor } from './terrain-height'
import { road624 } from './road-624'
import { makeTrailVehicle } from './trail-vehicles'
import { TrailDrive, trailTitle, type TrailKind } from './trailride-drive'
import { trailBells } from './trailride-bells'
import { brekkaPen } from './trailride-pen'
import { trailMet } from './trailride-met'
import { makeTrailWorld } from './trailride-world'
import { trailPanel } from './trailride-hud'
import type { WayGoal } from './way'
import { rideGuide } from './way-ride'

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

/** What is to be done on the way to each stop. The last stop is home. */
const jobs={
  quad:[()=>tr('Find the lost bells','Finnið týndu bjöllurnar')],
  six:[()=>tr('Fetch the jack','Sækið tjakkinn'),()=>tr('Fetch the rope','Sækið reipið'),()=>tr('Fetch the toolbox','Sækið verkfærakassann'),()=>tr('Drive home to Gummi','Keyrið heim til Gumma')],
  sled:[()=>tr('Follow the star trail','Fylgið stjörnuslóðinni')],
} as const
export class Trailride implements FieldMode {
  get errand() {const of=jobs[this.play.kind];return of[Math.min(this.play.target,of.length-1)]()}
  readonly play:TrailDrive
  readonly run
  private readonly model
  private readonly shadow
  private readonly hud
  private readonly grass
  private readonly spray
  private readonly lights
  private readonly guide
  private goal?:WayGoal
  private readonly world
  private readonly met
  private readonly bells
  private readonly pen
  private readonly eye=new Vector3()
  private readonly aim=new Vector3()
  private bearing=0
  private orbit=0
  private time=0
  private ended=false
  private landed=false
  private rung=false
  // The second of two notes, or what is left of three bells: seconds to go.
  private due:number[]=[]
  private readonly tune
  // Surtur's place in the garage, with the engine of this machine.
  private readonly ride

  /** The story has words of its own: the sled goes to fetch the radio (host-sled-2). */
  get hostIndex(){return this.ctx.onTrail&&this.kind==='sled'&&this.play.phase==='intro'?1:0}

  constructor(private readonly ctx:FieldContext,resume:boolean,confirm:()=>string,readonly kind:TrailKind) {
    const land=terrainFor(ctx.track)
    const tune=this.tune=ctx.tune(ctx.car)
    this.ride={...ctx.car,voice:kind}
    this.play=new TrailDrive(kind,ctx.car,tune,resume)
    this.run=this.play.run
    const model=this.model=makeTrailVehicle(kind,ctx.car,tune,ctx.ground,ctx.driverHero,()=>this.play.altitude>0)
    this.shadow=kind==='sled'?sledShadow(model.root):undefined
    // The field stays off the open quad: no straw through the seat, and the
    // bells he finds are all that hangs on its rack.
    if(kind==='quad')Object.assign(model,{clean:true} satisfies Pick<GrassCar,'clean'>)
    ctx.prepareVehicle?.(model)
    Shadows.prepare(model.root)
    ctx.root.add(model.root)
    this.grass=kind==='sled'?undefined:grassTracks(ctx,land)
    this.spray=fieldSpray(ctx,land)
    this.lights=dippedBeams(ctx,model)
    this.world=makeTrailWorld(ctx,this.play,model.root)
    this.met=kind==='six'?trailMet(ctx,this.play):undefined
    this.bells=kind==='quad'?trailBells(ctx,this.play,model.root):undefined
    this.pen=kind==='quad'?brekkaPen(ctx,this.play):undefined
    if(this.pen&&ctx.kit){ctx.kit.wipes('fade');ctx.kit.dissolve=true;ctx.kit.floor=this.pen.floor}
    this.hud=trailPanel(ctx,this.play)
    this.guide=rideGuide(ctx,kind==='sled'?'sled':'quad')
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
    if(kind==='six')model.setLoad(play.phase==='outro'?3:play.target)
    model.update(dt,speed,run.steer,run.braking,run.boosting,motion)
    // The springs give once under what has just come aboard.
    if(this.landed) {
      this.landed=false
      const springs=model.root.getObjectByName('Trail suspension')
      if(springs)springs.position.y-=.075
    }
    this.grass?.(dt,model,speed,recovered)
    this.spray?.(dt,model,speed,recovered)
    this.lights(run)
    this.world(dt)
    this.bells?.(dt,this.rung)
    this.pen?.update(dt)
    this.hud.update(dt,this.rung)
    const {goal}=play
    if(this.goal?.x!==goal.x||this.goal.z!==goal.z)this.goal={x:goal.x,z:goal.z,radius:play.home?6:4,along:play.route.path}
    this.guide.update(dt,{x,z,yaw,speed,nitro:kind==='quad'?undefined:run.nitro,boosting:run.boosting,steer:run.steer,impact:run.impact,recovered,
      airborne:air>.25,height:air},this.goal,play.phase==='drive')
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
    if(kind==='sled'&&play.phase==='intro') {
      // From the snow beside the sled, with the whole start gate above it.
      const gate=road624.at(2.5).position,dx=x-gate.x,dz=z-gate.z,far=Math.hypot(dx,dz)
      const ex=x+dx/far*8.4,ez=z+dz/far*8.4
      this.eye.set(ex,ctx.ground(ex,ez)+1.8,ez)
      this.aim.set(x,h+1.9,z)
    }
    this.met?.update(dt,this.eye)
    let fov=55+(motion?Math.min(9,Math.abs(speed)*.26):0)
    if(this.pen&&play.phase==='outro')fov=this.pen.lens(this.eye,this.aim)
    ctx.draw(this.eye,this.aim,fov,dt,model,speed)
  }
  private finish(){
    if(!this.ended&&this.phase==='done'){
      this.ended=true
      const {ctx,model,kind}=this
      if(kind==='six'&&ctx.kit)
        // Gummi has carried his jack off. Now he stands with the others and claps.
        for(const gone of [ctx.root.getObjectByName('Gummi á Ástúni'),model.root.getObjectByName('Jack')])if(gone)gone.visible=false
      ctx.end(trailTitle(kind),this.score)
    }
  }
  private get awake(){return !this.ctx.kit||this.ctx.kit.playing}
  advance(){
    // While the film brings them here, a press only leaves the film.
    if(this.ended||!this.awake)return
    this.play.advance()
    this.finish()
  }
  // One soft answer for what has just been reached, and nothing in between.
  // Two notes for a thing aboard and for coming home, one for a star, and a
  // stroke of its own bell for the quad.
  private sound(dt:number,reached:boolean,pressed:boolean){
    const {ctx,play,kind}=this,home=play.phase==='outro'
    this.due=this.due.map(s=>s-dt).filter(s=>{
      if(s>0)return true
      if(kind==='quad')ctx.sceneCue?.('bell',{pan:0,distance:4,gain:1})
      else ctx.chime?.(523.25)
      return false
    })
    if(kind==='quad') {
      if(reached&&home)this.due=[.5,1.1,1.7]
      else if(reached)ctx.sceneCue?.('bell',{pan:0,distance:4,gain:1})
      else if(pressed&&play.phase==='drive')ctx.sceneCue?.('bell',{pan:0,distance:4,gain:.5})
    }else if(reached&&(home||kind==='six')){
      this.landed=kind==='six'&&!home
      ctx.chime?.(392)
      this.due=[.25]
    }else if(reached)ctx.chime?.(784)
  }
  update(dt:number,input:Drive) {
    if(this.ended)return
    const {play,run,ctx,kind}=this
    const last=play.score,called=play.called
    // The first word of the opening waits until the film has set them down.
    play.update(play.phase==='intro'&&!this.awake?0:dt,input)
    this.rung=!!input.item
    if(play.called&&!called)ctx.chime?.(523.25)
    this.sound(dt,play.score!==last,this.rung)
    // The northern lights greet the sled as it comes home: the one great gust.
    if(kind==='sled'&&play.score!==last&&play.phase==='outro'&&ctx.motion!==false)aurora.surge(.8)
    this.finish()
    if(this.ended)return
    this.draw(dt)
    ctx.motor?.(dt,Math.abs(run.speed),run.braking?0:input.throttle,
      input.handbrake&&Math.abs(run.speed)>6,run.impact,run.boosting,this.ride,this.tune,run)
  }
  dispose() {this.ended=true;this.met?.dispose();this.hud.dispose();this.guide.dispose()}
}
