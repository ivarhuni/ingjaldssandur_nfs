import { reactionFor, exposedSeat } from './item-core'
import { hoistTime } from './item-flight'
import { carried, hover, hoverLife, hoverPhase, sights, wrap, type Hover } from './item-pursuit'
import { flames, keepShot, type ItemBehaviour } from './item-seam'
import { row } from './item-waffle'
import type { ItemShot } from './race-items'

// Segulkrani: a drone with a scrapyard magnet. It takes the car ahead off the
// road, holds it up while everybody drives through underneath, and lets go.
export const magnetShot='crane.magnet'
export const magnet:Hover={flight:3.6, over:1.25, lock:.12, after:hoistTime.hang+.9, side:7.5, reach:2.3, along:3.6}
// Seconds it lets the lifted car dangle, counted from the catch.
export const cranePull=hoistTime.hang
function letGo(shot:ItemShot) {
  shot.target=-1
  shot.speed+=18
  shot.sideSpeed=0
}

export const crane:ItemBehaviour={
  kind:'crane', replaces:[], shots:[magnetShot], aimBack:false, guard:false,
  use(host,index,{heat,level=1}) {
    const d=host.racers[index], targets=row(host,index,170,level)
    if(!targets.length)targets.push(-1)
    for(const target of targets)host.launch({kind:magnetShot,owner:index,target,distance:d.distance+3,lateral:d.lateral,
      speed:d.speed+30,sideSpeed:0,life:hoverLife(magnet),...flames(heat)})
  },
  step(host,shot,dt) {
    // With somebody on the hook it goes where he goes.
    if(shot.life<=magnet.after-dt && shot.target>=0){
      const d=host.racers[shot.target]
      if(host.live(shot.target) && shot.life>magnet.after-cranePull){
        shot.speed=Math.max(0,d.speed+wrap(d.distance-shot.distance,host.length)*8)
        shot.sideSpeed=(d.lateral-shot.lateral)*8
      }else letGo(shot)
      host.move(shot,dt)
      return keepShot
    }
    const struck=hover(host,shot,dt,magnet)
    if(struck<0){
      // He drove out from under it: it flies on, with nobody.
      if(shot.target>=0 && hoverPhase(magnet,shot.life)==='after')letGo(shot)
      return struck
    }
    const {reaction}=reactionFor('crane',0,host.helps(struck),exposedSeat(host.racers[struck].car?.id ?? ''),{heat:shot.heat})
    if(reaction)host.strike(struck,shot,reaction)
    // Only if it really has him: a guard slips off the magnet.
    if(host.states[struck].reaction?.pose==='hoist' && host.states[struck].react===0)shot.target=struck
    else letGo(shot)
    return keepShot
  },
  collide(){},
  forecast:(host,index,guarded)=>sights(host,index,140,guarded),
  bot:(host,index)=>sights(host,index,110,false)>=0 || carried(host,index)>1000,
  validShot:shot=>shot.kind===magnetShot && shot.life<=hoverLife(magnet)+1e-6,
}
