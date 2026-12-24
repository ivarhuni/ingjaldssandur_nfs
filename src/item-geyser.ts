import { amp, blastRadius, exposedSeat, reactionFor } from './item-core'
import { behind, carried, wrap } from './item-pursuit'
import { carHalf, keepShot, type ItemBehaviour, type ItemHost } from './item-seam'
import type { ItemShot } from './race-items'

// Goshver: a hot spring opens under the car and shoots it into the sky. It
// comes down further on at full speed, and the hole is still there for whoever
// follows.
export const holeShot='geyser.hole'
export const geyserTime={hole:6.5, prime:.55, push:1.7} as const
export const holeReach=2.2

const offset=(host:ItemHost, shot:ItemShot, index:number)=>{
  const d=host.racers[index]
  return Math.hypot(d.lateral-shot.lateral,Math.max(0,Math.abs(wrap(d.distance-shot.distance,host.length))-carHalf.length))
}

export const geyser:ItemBehaviour={
  kind:'geyser', replaces:[], shots:[holeShot], aimBack:false, guard:true,
  use(host,index,{level=1}) {
    const d=host.racers[index], s=host.states[index]
    const flight=host.fly(index,'soar',index%2 ? 1 : -1)
    s.slow=s.slip=0
    host.boost(index,(flight?.length ?? 1)+geyserTime.push)
    host.event('blast',index,'geyser',undefined,undefined,index).radius=blastRadius('geyser')
    for(let k=0;k<level;k++)host.launch({kind:holeShot,owner:index,target:-1,distance:d.distance-1.5-7*k,lateral:d.lateral,speed:0,sideSpeed:0,life:geyserTime.hole})
  },
  step(host,shot) {
    const prime=Math.max(0,geyserTime.prime-(geyserTime.hole-shot.life))
    host.warnPath(shot,prime)
    return prime>0 ? keepShot : host.contact(shot,holeReach)
  },
  collide(host,shot,racer) {
    const blast=host.event('blast',racer,'geyser',shot.distance,shot.lateral,shot.owner)
    blast.radius=blastRadius('geyser',amp(shot.heat))
    blast.tags=1
    for(let j=0;j<host.racers.length;j++){
      if(j===shot.owner || !host.live(j))continue
      const {reaction}=reactionFor('geyser',offset(host,shot,j),host.helps(j),exposedSeat(host.racers[j].car?.id ?? ''))
      if(reaction)host.strike(j,shot,reaction,{reward:false})
    }
  },
  forecast:()=>-1,
  // Out from under somebody's bumper.
  bot(host,index) {
    const j=behind(host,index,26)
    return j>=0 && Math.abs(host.racers[j].lateral-host.racers[index].lateral)<2.6 || carried(host,index)>700
  },
  validShot:shot=>shot.kind===holeShot && shot.speed===0 && shot.life<=geyserTime.hole+1e-6,
}
