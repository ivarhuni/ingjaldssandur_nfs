import { MathUtils,Vector3 } from 'three'
import { makeTune } from '../../src/cars'
import { applyDriverPlate,setPlateSeed } from '../../src/plates'
import { terrainFor } from '../../src/terrain-height'
import { tracks } from '../../src/tracks'
import type { Stage } from '../../src/stage'
import type { ItemEvent,ItemKind } from '../../src/race-items'
import { makeDriver,vehicle } from './drive'
import { takes } from './lenses'
import cues from './cue-ticks.json'
import { chapters,farming } from './farm'

export type Mic={tick:number,id:string,speed:number,rpm:number,gear:number,throttle:number,d:number,pan:number,
  boost:boolean,drift:number,release:number,events:ItemEvent[],held?:ItemKind|null,rolling?:number,position?:number,
  magnet?:number,turbo?:number,shield?:number,progress?:number,cargo?:number,streak?:number,success?:string,prize?:ItemKind,traded?:ItemKind}
export type Shot=(u:number,dt:number,visible:boolean)=>void
const {lerp,clamp}=MathUtils
const ease=(u:number)=>u*u*(3-2*u)

function landscape(stage:Stage,id:string):Shot {
  const day=id==='brekka'
  const track=tracks.find(t=>t.id==='brekka')!
  stage.visit(track,day?'day':'sunset')
  const land=terrainFor(track)
  const point=(x:number,y:number,z:number)=>new Vector3(x,y+Math.max(land.height(x,z),land.water),z)
  const a=day?point(76,28,112):point(-35,7.6,-4)
  const b=day?point(44,12.1,46):point(-25,8.5,11)
  const c=day?point(8,8,-23):point(-7,6.85,-18)
  const d=day?point(12,4.5,-22):point(-6,6.5,-18)
  const eye=new Vector3(),target=new Vector3()
  return (u,dt,visible)=>{
    if(!visible)return
    const t=.65*u+.35*ease(u)
    eye.lerpVectors(a,b,t)
    target.lerpVectors(c,d,ease(u))
    if(!day){
      const look=new Vector3().subVectors(target,eye)
      look.applyAxisAngle(new Vector3(0,1,0),.335*ease(Math.min(1,t*2)))
      target.addVectors(eye,look)
    }
    stage.drawTour(eye,target,day?32-4*t:43+4*t,dt)
  }
}
function barn(stage:Stage):Shot {
  const car=vehicle('cx30')
  stage.showroom(car,makeTune(car))
  const view=stage.view
  return (u,_,visible)=>{
    if(!visible)return
    const t=.62*u+.38*ease(u),a=-1.08+.7*t,d=10.2-2.4*t
    view.clearViewOffset()
    view.fov=42-3*t
    view.position.set(Math.sin(a)*d,2.95-1.71*t,-Math.cos(a)*d)
    view.lookAt(0,1.32-.44*t,0)
    view.updateProjectionMatrix()
    stage.renderView()
  }
}
function raceShot(stage:Stage,id:string,mic:Mic[]):Shot {
  const {race:course,light,first,from,to,lead,rate}=takes[id]
  const sim=makeDriver(course)
  const {race}=sim,{track,player}=race
  const land=terrainFor(track),view=stage.view
  stage.start(race,sim.tune,undefined,light)
  const shutter=stage['shutter'], original=shutter?.draw, render=stage.renderView
  sim.advance(Math.max(0,first-120))
  land.time.value=sim.tick/120
  const focus=new Vector3(),eye=new Vector3(),pos=new Vector3()
  let frame=0,seen=0,traded:ItemKind|undefined
  return (u,dt,visible)=>{
    const next=first+frame++*rate
    // The game still animates suspension, spray, weather and the item
    // system every step. Draw once with the film lens in place.
    try{
      stage.renderView=()=>{}
      if(shutter)shutter.draw=()=>{}
      if(sim.tick===next)stage.drawRace(race,dt)
      while(sim.tick<next){
        const delta=Math.min(next-sim.tick,rate)
        sim.advance(sim.tick+delta)
        stage.drawRace(race,delta/120)
      }
    }finally{
      stage.renderView=render
      if(shutter)shutter.draw=original!
    }
    const t=id==='grid'?MathUtils.smoothstep(u,.12,.84):.45*u+.55*ease(u),l=(i:number)=>lerp(from[i],to[i],t)
    let station=player.distance,lateral=player.lateral
    if(id==='catch'){
      // Follow the actual trajectory as the bale closes. Only hand focus
      // to the other car when the two are physically close.
      const shot=race.items.shots.find(s=>s.owner===0&&s.kind==='bale')
      const target=shot??race.racers[cues.baleTarget]
      station=target.distance
      lateral=target.lateral
    }
    const {position,right,forward}=track.at(station)
    focus.copy(position).addScaledVector(right,lateral)
    eye.copy(focus).addScaledVector(forward,l(0)).addScaledVector(right,l(1))
    eye.y=Math.max(eye.y+l(2),land.height(eye.x,eye.z)+.32)
    focus.y+=player.car.id.startsWith('massey')?1.4:.97
    focus.addScaledVector(forward,lead)
    if(id==='grid')focus.addScaledVector(right,2.1*(1-t)).addScaledVector(forward,14*(1-t))
    if(id==='aron'||id==='joi')focus.addScaledVector(right,id==='aron'?.63:.48+1.03*t)
    if(id==='pass'){
      const mark=track.at(11)
      eye.copy(mark.position).addScaledVector(mark.right,9.6)
      eye.y+=2.05-.36*u
      focus.copy(mark.position).addScaledVector(mark.forward,-15+33*t)
      focus.y+=1.13
    }
    if(id==='ribbon'){
      // Lift above the Lancer wing as the motorcycle passes under the aurora.
      const rise=MathUtils.smoothstep(u,.18,.51)
      eye.y+=1.05*rise*(1-MathUtils.smoothstep(u,.57,.94))
    }
    if(id==='throw'){
      const item=race.items.shots.find(s=>s.owner===0&&s.kind==='bale')
      if(item){
        const p=track.at(item.distance)
        pos.copy(p.position).addScaledVector(p.right,item.lateral)
        pos.y+=1.02
        focus.lerp(pos,Math.min(.88,t*1.35))
      }
    }
    if(id==='tyre'){
      // The camera follows the same thrown tyre through the bounce.
      const item=race.items.shots.find(s=>s.owner===0&&s.kind==='tyre')
      const target=item??(sim.tick>=cues.tyreImpact?race.racers[cues.tyreTarget]:player)
      const p=track.at(target.distance)
      focus.copy(p.position).addScaledVector(p.right,target.lateral).addScaledVector(p.forward,1.6)
      focus.y+=.95
      eye.copy(focus).addScaledVector(p.forward,l(0)).addScaledVector(p.right,l(1))
      eye.y+=l(2)
    }
    if(id==='stripe'){
      const pull=MathUtils.smoothstep(u,.51,.69)
      // A high trailing lens holds the stripe through the overtake.
      eye.addScaledVector(right,5*pull)
      eye.y+=pull*4.47
      focus.addScaledVector(forward,-4*pull)
    }
    view.position.copy(eye)
    view.lookAt(focus)
    view.rotateZ(l(4))
    view.fov=l(3)
    view.updateProjectionMatrix()
    view.updateMatrixWorld()
    if(visible){
      stage['grid']?.follow(stage['vehicles'],eye)
      stage['shadows']!.follow(focus,Math.max(32,eye.distanceTo(focus)*.88))
      stage['sky']!.update(0,view)
      stage['rain']?.update(view,stage['grid']?.nearby??stage['vehicles'],stage['rainTime'],player.speed,true,false)
      stage.renderView()
    }
    // A cut between consecutive cameras must not replay the previous
    // frame’s foley. Include only events since the preceding exposure.
    const events=race.items.events.filter(e=>e.id>seen && (!e.racer||e.owner===0) && e.age<rate/120).map(e=>({...e}))
    seen=race.items.events.at(-1)?.id??seen
    const s=race.items.player
    const pick=race.items.events.findLast(e=>e.kind==='pickup'&&!e.racer)
    if(pick?.traded)traded=pick.traded
    const shot=race.items.events.findLast(e=>e.kind==='use'&&!e.racer)
    pos.copy(stage['vehicles'][0].root.position)
    const d=pos.distanceTo(eye)
    pos.project(view)
    mic.push({tick:sim.tick,id:player.car.id,speed:player.speed,rpm:race.rpm,gear:race.gear,throttle:race.throttle,
      d,pan:clamp(pos.x,-1,1),events,boost:player.boost,drift:race.driftTier,release:race.miniTurbo>0?race.miniTurboTier:0,
      held:s.held,rolling:s.rolling,prize:shot?.item??undefined,traded,position:race.position,magnet:s.magnet,turbo:s.turbo,shield:s.shield})
  }
}
export function setup(stage:Stage,id:string,mic:Mic[]):Shot {
  stage['p'].winter=false
  stage['p'].camera=0
  setPlateSeed(0)
  if(id==='aron'||takes[id]?.race.car==='massey-max')applyDriverPlate('massey-max','Aron Máni','aurora')
  if(id in takes)return raceShot(stage,id,mic)
  if(id in chapters)return farming(stage,id,mic)
  if(id==='hlada')return barn(stage)
  if(['brekka','home'].includes(id))return landscape(stage,id)
  throw new Error('Missing camera '+id)
}
