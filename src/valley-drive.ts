import { makeTune } from './cars'
import { FarmKit } from './farm-kit'
import type { FieldContext, FieldMode } from './field'
import { success } from './field-success'
import { tr } from './i18n'
import { FreeRoam } from './roam'
import { atlasPicture, stripName, type AtlasId } from './story-atlas'
import type { Drive } from './types'
import { valleyPanel } from './valley-panel'
import { ringRadius, ValleyRoute, valleySites } from './valley-sites'
import { wayFinder, type WayGoal, type WayRider } from './way'

const gold=0xffc53b,cyan=0x22eff0
// Standing in the ring this long, the visit begins by itself.
const settle=1.2
// Whoever touches nothing at all is driven there, slowly.
const patience=20,stroll=11

function dressStops(ctx:FieldContext,done:readonly AtlasId[],route:ValleyRoute) {
  const kit=new FarmKit(ctx.ground,ctx.light)
  for(const site of valleySites()) {
    const won=site.ids.some(id=>done.includes(id))
    const frames=kit.world.ground(site.x,site.z,-site.yaw)
    const accent=won?gold:cyan
    for(const side of [-1,1]) {
      const post=frames.ground(4.7*side,0)
      post.box(0x713f27,0,1.57,0,.16,3.24,.16)
      post.box(0xfbf2df,0,.65,0,.19,.78,.19)
      post.box(accent,0,2.74,0,.18,.92,.18)
      for(let i=0;i<4;i++)post.box(i%2?0xf9f3eb:accent,side*(.25+i*.35),2.76-i*.09,0,.36,.88-i*.18,.075)
      if(won) {
        post.shape('rock',gold,0,3.37,0,.55,.55,.55)
        for(const k of [-1,1])post.beam(gold,[0,3.36,0],[k*.42,3.79,0],.12)
      }
    }
  }
  ctx.root.add(kit.finish())

  // The line lies on the road to the goal, and the light with its picture stands there.
  const way=typeof HTMLCanvasElement==='undefined'?undefined:wayFinder(ctx)
  const led={bearing:0,off:0}
  if(way)route.lead=()=>{
    if(!way.ready || arrived())return
    led.bearing=way.bearing
    led.off=way.astray
    return led
  }
  // Once there, the line and its goal have done their work.
  const arrived=()=>route.nearby===route.goal
  const goals=new Map<AtlasId,WayGoal>()
  const goal=()=>{
    const {target,goal:{x,z}}=route
    let to=goals.get(target)
    if(!to)goals.set(target,to={x,z,radius:ringRadius,picture:atlasPicture(target)})
    return to
  }
  const update=(dt:number,run:WayRider)=>{
    way?.to(arrived()?undefined:goal())
    way?.update(dt,run)
  }
  return Object.assign(update,{dispose(){way?.dispose()}})
}

// Item does nothing on the way: the goal is chosen in the book, and no ride is borrowed at a station.
export const destinationInput=(input:Drive):Drive=>input.item?{...input,item:false}:input

// The scene and HUD parts of the drive. Tests replace them to run the
// drive's own input handling without WebGL or a document.
export type ValleyParts = {
  roam(ctx:FieldContext):Pick<FreeRoam,'run'|'update'|'dispose'>
  stops(...of:Parameters<typeof dressStops>):((dt:number,run:WayRider)=>void)&{dispose?():void}
  panel:typeof valleyPanel
}
const sceneParts:ValleyParts={roam:ctx=>new FreeRoam(ctx,true),stops:dressStops,panel:valleyPanel}

export class ValleyDrive implements FieldMode {
  readonly phase='drive'
  get errand() {return tr('Follow the road','Keyrið eftir veginum')+': '+stripName(this.route.target)}
  readonly drive
  readonly route
  private readonly signs
  private readonly hud
  private closed=false
  private travelled=0
  private stood=0
  private greeted=false
  private untouched=0
  get metres() {return this.travelled}
  constructor(private readonly ctx:FieldContext,target:AtlasId,from:AtlasId|undefined,done:readonly AtlasId[],
    private readonly arrive:(id:AtlasId)=>void,parts:ValleyParts=sceneParts) {
    this.route=new ValleyRoute(target)
    this.signs=parts.stops(ctx,done,this.route)
    // Use the same vehicle rig, ground contact, effects and driving physics
    // as Free Roam. The family Mazda leaves the garage tune untouched.
    this.drive=parts.roam({...ctx,tune:car=>({...makeTune(car),wing:false,neon:false})})
    this.route.start(this.drive.run,from)
    this.hud=parts.panel(ctx,this.route)
    this.update(0,{throttle:0,steer:0,brake:0,boost:false,handbrake:false,clutch:0,
      shiftUp:false,shiftDown:false,reset:false})
  }
  /** Into the visit, once it stands in the ring. */
  advance() {
    const {route}=this
    if(this.closed || route.nearby!==route.goal)return
    this.closed=true
    this.arrive(route.target)
  }
  update(dt:number,input:Drive) {
    if(this.closed)return
    const {drive,route}=this
    const {run}=drive
    const touched=input.throttle>.01||input.brake>.01||Math.abs(input.steer)>.09||input.boost||input.handbrake||input.reset
    this.untouched=touched?0:this.untouched+dt
    const alone=this.untouched>patience
    const controls=route.controls(dt,run,alone?{...destinationInput(input),throttle:.25}:destinationInput(input),alone?stroll:undefined)
    this.signs(dt,run)
    const {x,z}=run
    drive.update(dt,controls)
    // A reset places the car back on the road without driving there.
    if(!controls.reset)this.travelled+=Math.hypot(run.x-x,run.z-z)
    route.observe(run)
    this.hud.update(dt,run,touched)
    // The visit starts by itself: nothing waits for a key.
    if(route.nearby===route.goal && Math.abs(run.speed)<1) {
      // Once a drive, however often he lets go and rolls on.
      if(!this.greeted)success(this.ctx)
      this.greeted=true
      this.stood+=dt
      if(this.stood>=settle)this.advance()
    } else this.stood=0
  }
  dispose() {
    this.closed=true
    this.hud.dispose()
    this.signs.dispose?.()
    this.drive.dispose()
  }
}
