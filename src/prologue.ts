import { MathUtils, Matrix4, Vector3 } from 'three'
import { cars, hasTallCab } from './cars'
import { makeView } from './cutscene-camera'
import { firstHold, guardSeconds } from './cutscene'
import { goldPlate, neonGrid } from './cutscenes/neon-night-set'
import type { FieldContext } from './field'
import { GridDetail, blocksDriver } from './grid-detail'
import { powerIcon } from './hud-item-art'
import { Race, localGridSize } from './race'
import { tr } from './i18n'
import { Festival } from './race-festival-kit'
import { neon, allNeon } from './neon-save'
import { neonDress } from './neon-dress'
import { makeJumpPose, stuntFrame } from './stunt-pose'
import { stuntCourse } from './stunt-course'
import { makeSpray } from './spray'
import { fitRoadContact } from './road-contact'
import { applyReaction } from './reaction-pose'
import { dippedBeams } from './roam-lights'
import type { ItemKind } from './race-items'
import { rollingStart } from './rolling-start'
import type { SagaDrive } from './saga-beats'
import { stageDress } from './saga-dress'
import { idle } from './story-controls'
import { framing, chaseView } from './story-chase'
import { TrackPowers } from './track-powers'
import { racingTracks } from './tracks'
import type { Drive } from './types'
import { makeVehicle } from './vehicle'

const hall={...racingTracks.find(t=>t.id==='vonarland')!,laps:1}
const guests=()=>neonGrid.map(({id,plate})=>({...cars.find(c=>c.id===id)!,storyPlate:plate}))
const tick=1/120
const opening:readonly ItemKind[]=['turbo','shield','magnet']

/** On the original single-item seat keep two prizes in reserve. A seat
 * with the three-pocket driver owns all switches, fusions and pickups. */
function loadPockets(race:Race) {
  const seat=race.items.player
  const rack=(seat as typeof seat & {rack?:{kind:ItemKind,level:1,charges:number,hot:0,rolling:number,lane:0,event:number,wait:number}[]}).rack
  const spare=opening.slice(1)
  seat.held=opening[0]
  if(rack)for(const kind of spare)rack.push({kind,level:1,charges:0,hot:0,rolling:0,lane:0,event:-1,wait:0})
  return {
    refill(){if(!rack&&!seat.held&&spare.length)seat.held=spare.shift()!},
    read(){return rack?rack.map(p=>p.kind):seat.held?[seat.held,...spare]:[]},
  }
}

// The same fixed-step grid as a local race. Scale the whole simulation,
// including items, rivals and the bend guide, for the opening's short lap.
export class OpeningLap {
  readonly race:Race
  readonly lastGate:number
  readonly pockets
  private rest=0
  private stopped=false
  private fireBack?:boolean
  private switchPocket=false
  elapsed=0
  constructor(ctx:Pick<FieldContext,'car'|'tune'|'driverHero'>) {
    this.race=rollingStart(new Race(hall,ctx.car,ctx.tune(ctx.car),false,'rookie',0,true,guests(),
      undefined,false,localGridSize,ctx.driverHero?.()),12,true)
    // The film ends with the car already accelerating away. Place the
    // entire lens past the starting truss, with the grid behind the boom.
    for(const racer of this.race.racers)racer.distance+=racer===this.race.player?20:12
    this.lastGate=Math.max(...this.race.items.gates.map(g=>g.distance))
    this.pockets=loadPockets(this.race)
  }
  get done(){return this.race.player.distance>=this.lastGate}
  step(dt:number,input:Drive & {itemNext?:boolean}){
    const {race}=this,p=race.player
    this.elapsed+=dt
    this.rest+=dt*1.12
    // One render frame can contain zero ticks or twelve. Keep the shot
    // and its aim together until a tick consumes it, then clear both edges.
    if(input.item)this.fireBack=!!input.itemBack
    this.switchPocket||=!!input.itemNext
    const drive={...input,throttle:input.throttle>.28?1:input.throttle}
    while(this.rest>=tick&&!this.done){
      drive.item=this.fireBack!==undefined
      drive.itemBack=this.fireBack
      drive.itemNext=this.switchPocket
      this.fireBack=undefined
      this.switchPocket=false
      race.step(tick,drive)
      this.pockets.refill()
      this.rest-=tick
      if(p.speed<.6&&drive.throttle<.1)this.stopped=true
      if(this.stopped)continue
      // Let the group take its own line and spread naturally. At the
      // leader's door each driver lifts, with one car length to spare.
      for(let i=1;i<race.racers.length;i++){
        const r=race.racers[i]
        const gap=p.distance-r.distance
        if(gap<19){
          const cap=p.speed+Math.max(0,gap-7)*1.06
          r.speed=Math.min(r.speed,cap)
          r.distance=Math.min(r.distance,p.distance-6.8)
        }
      }
    }
  }
}

export function openingDrive(ctx:FieldContext) {
  const lap=new OpeningLap(ctx),{race}=lap
  // Stage.field has built the ordinary fair. Add the chase lights alone.
  const fair=new Festival(hall,ctx.light,ctx.ground)
  neonDress(fair,ctx.ground)
  const stunts=stuntCourse(hall,ctx.light,ctx.winter,'all')
  const spray=makeSpray(hall,ctx.light,ctx.motion,undefined,ctx.winter)
  const beam=dippedBeams(ctx,()=>models[0])
  const jump=makeJumpPose(),normal=new Vector3(),back=new Vector3(),basis=new Matrix4()
  const powers=new TrackPowers(hall,ctx.light,ctx.winter)
  const detail=new GridDetail(race)
  const models=race.racers.map(({car},i)=>{
    const model=i?detail.rival(car,i):makeVehicle(car,{...ctx.tune(car),paint:car.paint,wing:false,neon:false})
    ctx.prepareVehicle?.(model)
    if(car.id==='lancer')goldPlate(model)
    ctx.root.add(model.root)
    return model
  })
  powers.bindCars(models.map(({root},i)=>({root,id:race.racers[i].car.id})))
  const dress=stageDress(models[0],4)
  ctx.root.add(fair.root,powers.root,stunts.root,spray.root)
  const view=makeView(),camera=framing('sheep'),car=race.player
  const panel=ctx.hud.ownerDocument?.createElement('div')
  const skip=ctx.hud.ownerDocument?.createElement('div')
  if(panel&&skip){
    panel.className='opening-lap'
    panel.style.cssText='position:absolute;left:50%;bottom:5%;transform:translateX(-50%);display:flex;align-items:center;gap:.46em;pointer-events:none'
    skip.className='opening-skip'
    skip.hidden=true
    skip.style.cssText='position:absolute;bottom:17%;left:50%;transform:translateX(-50%);padding:.3em .75em;border-radius:1em;color:white;background:#172534db;font-weight:700'
    skip.textContent=tr('Hold brake to skip','Haltu bremsunni inni til að sleppa')
    ctx.hud.append(panel,skip)
  }
  let shown='',bearing=0,first=true,finished=false,hold=0
  function showPockets(){
    const prizes=lap.pockets.read()
    if(panel&&shown!==prizes.join('/')){
      shown=prizes.join('/')
      panel.innerHTML=prizes.map((kind,i)=>'<span style="display:grid;place-items:center;background:#142738e8;border:2px solid '+
        (i?'#87d0bf':'#ffcf6b')+';border-radius:50%;width:'+MathUtils.lerp(6.9,5.4,Number(!!i))+'vmin;aspect-ratio:1">'+powerIcon(kind)+'</span>').join('')
    }
  }
  // A flashback cannot grant any of this year's ten switches, even if
  // the player leaves by the pause menu before reaching the final gate.
  neon.show(allNeon('on'),false)
  function close(){
    if(finished)return false
    finished=true
    neon.show()
    return true
  }
  function finish(){
    if(close())ctx.end(hall.title)
  }
  function update(dt:number,input:Drive){
    if(finished)return
    // Driving filters ordinary menu confirmation. A deliberate brake
    // hold can still leave the lap without touching the helper's Fire.
    hold=lap.elapsed>=guardSeconds&&input.brake>.72&&input.throttle<.1?hold+dt:0
    if(skip){
      skip.hidden=hold<.26
      if(!skip.hidden)skip.style.background='linear-gradient(90deg,#087d66 '+Math.round(hold/firstHold*100)+'%,#172534db 0)'
    }
    if(hold>=firstHold){finish();return}
    lap.step(dt,input)
    if(lap.done){finish();return}
    const motion=ctx.motion!==false
    let hidden=0
    for(const [i,model] of models.entries()){
      const r=race.racers[i],at=hall.at(r.distance)
      const yaw=Math.atan2(at.forward.x,-at.forward.z)
      const elevated=stuntFrame(hall,r.distance,r.lateral,r.speed,at,jump)
      const body=model.root
      normal.crossVectors(at.right,at.forward).normalize()
      body.position.copy(at.position).addScaledVector(at.right,r.lateral).addScaledVector(normal,.013)
      body.quaternion.setFromRotationMatrix(basis.makeBasis(at.right,normal,back.copy(at.forward).negate()))
      body.rotateY(-r.yaw)
      body.scale.y=motion?1-.046*jump.compression:1
      const state=race.items.states[i]
      const hit=applyReaction(body,state?.reaction,state?.react,r,hall,i,motion,elevated)
      const twist=hit||elevated?0:fitRoadContact(body,hall,at,r)
      if(!i){
        const {x,y,z}=body.position
        const delta=yaw-bearing
        bearing=first?yaw:bearing+Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*8))
        chaseView({x,z,h:y,bearing,speed:r.speed,motion},camera,ctx.ground,view)
        // The yard exit descends while the circuit climbs. Match the
        // departing view pitch over the CX-30 before following the grade.
        view.aim.y-=.4*(1-MathUtils.smoothstep(lap.elapsed,0,1))
        first=false
      } else {
        body.visible=!blocksDriver(view.eye,models[0].root.position,body.position,hasTallCab(r.car))
        if(!body.visible)hidden|=1<<i
      }
      model.update(dt,r.speed,r.steer,r.brake,r.boost,motion,twist)
      // The lamps as they are now, brake and all.
      if(!i)beam({x:body.position.x,z:body.position.z,yaw})
    }
    const nearby=detail.follow(models,view.eye)
    spray.update(dt,race,motion,models,nearby,race.impactKind)
    stunts.update(dt,race,motion,false,NaN,NaN,hidden)
    dress.frame(race.time)
    fair.update(race.time,car.distance,race.lanterns,false,undefined,motion)
    powers.update(race,race,motion)
    showPockets()
    if(dt>0)ctx.engine?.(dt,race)
    ctx.draw(view.eye,view.aim,view.fov,dt,models[0],car.speed)
  }
  // The incoming camera and all three prizes must already be visible
  // before the film lets go of the last frame. No simulation time passes.
  update(0,idle())
  return {phase:'drive',lap,update,advance:finish,
    // The rivals go with the scene they are in, or the book of stock cars would hold them for good.
    dispose(){close();panel?.remove();skip?.remove();detail.abandon()}}
}

export const prologue:SagaDrive={title:()=>hall.title,errand:()=>tr('Drive one lap','Keyrið einn hring'),car:'cx30',light:'aurora',winter:true,racing:true,track:hall,build:openingDrive}
