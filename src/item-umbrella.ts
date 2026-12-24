import { exposedSeat, reactionFor } from './item-core'
import { carried, pursue, wrap } from './item-pursuit'
import { running, type ItemBehaviour, type ItemHost } from './item-seam'

// Grandfather's umbrella, open over the tail. What comes from behind or from
// above bounces off it and flies home to whoever sent it. In front there is
// nothing at all, and after three knocks it turns inside out.
export const backShot='umbrella.back'
export const umbrellaTime={open:6.5, more:1.6, back:7} as const
export const umbrellaKnocks=3
const backChase={least:26, most:55, side:9, dodge:.5} as const
const fromAbove=/^(waffle|crane|firework)\./

interface Seat {knocks:number}
const seats=(host:ItemHost)=>host.memory<Map<number,Seat>>('umbrella',()=>new Map())

export const umbrella:ItemBehaviour={
  kind:'umbrella', replaces:[], shots:[backShot], aimBack:false, guard:true, duration:umbrellaTime.open,
  use(host,index) {
    const run=running(host.states[index],'umbrella')
    if(run && run.level>1)run.left=umbrellaTime.open+umbrellaTime.more*(run.level-1)
    seats(host).set(index,{knocks:umbrellaKnocks})
  },
  block(host,index,shot) {
    const d=host.racers[index], seat=seats(host).get(index)
    if(!seat || seat.knocks<=0)return false
    if(!fromAbove.test(shot.kind) && wrap(shot.distance-d.distance,host.length)>.5)return false
    const event=host.event('block',index,'umbrella',undefined,undefined,shot.owner)
    event.count=1
    // Pelts drum on it. Everything else goes back.
    if(shot.kind.startsWith('gatling.'))return true
    if(--seat.knocks<=0){
      const run=running(host.states[index],'umbrella')
      if(run)run.left=Math.min(run.left,.05)
    }
    host.states[index].immune=Math.max(host.states[index].immune,.4)
    const sender=shot.owner
    if(sender!==index && host.live(sender) && !(index>=host.localCount && host.helps(sender)))
      host.launch({kind:backShot,owner:index,target:sender,distance:d.distance-2.5,lateral:d.lateral,speed:d.speed,sideSpeed:0,life:umbrellaTime.back})
    return true
  },
  step:(host,shot,dt)=>pursue(host,shot,dt,backChase),
  collide(host,shot,racer) {
    host.event('blast',racer,'umbrella',shot.distance,shot.lateral,shot.owner)
    const {reaction}=reactionFor('umbrella',0,host.helps(racer),exposedSeat(host.racers[racer].car?.id ?? ''))
    if(reaction)host.strike(racer,shot,reaction)
  },
  forecast:()=>-1,
  // Up when somebody is near enough behind to be tempted.
  bot(host,index) {
    const d=host.racers[index]
    for(let j=0;j<host.racers.length;j++)if(j!==index && host.live(j)){
      const gap=d.distance-host.racers[j].distance
      if(gap>8 && gap<70 && host.states[j].held)return carried(host,index)>120
    }
    return carried(host,index)>700
  },
  validShot:shot=>shot.kind===backShot && shot.life<=umbrellaTime.back+1e-6,
}
