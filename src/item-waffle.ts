import { reactionFor, exposedSeat } from './item-core'
import { carried, hover, hoverLife, sights, type Hover } from './item-pursuit'
import { flames, type ItemBehaviour, type ItemHost } from './item-seam'

// Vöfflujárn: a waffle iron the size of a shed comes down over the car ahead.
// Its shadow lies on the road first; swerve out from under it and it bakes the
// gravel. Whoever it gets drives on as a waffle, flat, crisp and slow, and pops
// up again with cream on.
export const ironShot='waffle.iron'
export const iron:Hover={flight:3.4, over:1.25, lock:.36, after:.75, side:4.6, reach:1.75, along:3.4}

/** The cars ahead in order, for an item that has something for several of them. */
export function row(host:ItemHost, index:number, range:number, count:number) {
  const list:number[]=[], at=host.racers[index].distance
  for(let j=0;j<host.racers.length;j++){
    const gap=host.racers[j].distance-at
    if(j!==index && host.live(j) && gap>0 && gap<range)list.push(j)
  }
  return list.sort((a,b)=>host.racers[a].distance-host.racers[b].distance).slice(0,count)
}

export const waffle:ItemBehaviour={
  kind:'waffle', replaces:[], shots:[ironShot], aimBack:false, guard:false,
  use(host,index,{heat,level=1}) {
    const d=host.racers[index], targets=row(host,index,170,level)
    if(!targets.length)targets.push(-1)
    for(const target of targets)host.launch({kind:ironShot,owner:index,target,distance:d.distance+4,lateral:d.lateral,
      speed:d.speed+34,sideSpeed:0,life:hoverLife(iron),...flames(heat)})
  },
  // It stays where it fell; only the car goes on, flat as it is.
  step(host,shot,dt) {
    const struck=hover(host,shot,dt,iron)
    if(shot.life<=iron.after)shot.speed=shot.sideSpeed=0
    if(struck<0)return struck
    host.event('blast',struck,'waffle',shot.distance,shot.lateral,shot.owner)
    const {reaction}=reactionFor('waffle',0,host.helps(struck),exposedSeat(host.racers[struck].car?.id ?? ''),{heat:shot.heat})
    if(reaction)host.strike(struck,shot,reaction)
    return -1
  },
  collide(){},
  forecast:(host,index,guarded)=>sights(host,index,140,guarded),
  bot:(host,index)=>sights(host,index,120,false)>=0 || carried(host,index)>1000,
  validShot:shot=>shot.kind===ironShot && shot.life<=hoverLife(iron)+1e-6,
}
