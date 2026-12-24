import { exposedSeat, reactionFor } from './item-core'
import { behind, carried, pursue, safe, sights } from './item-pursuit'
import { flames, keepShot, type ItemBehaviour, type ItemHost } from './item-seam'
import type { ItemShot } from './race-items'

// Vélhrútur: a wooden ram on wheels with springs for legs and a boxing glove
// for a forehead. It runs after the car ahead, butts it over the horizon and
// goes on to the next. Thrown behind, it turns round and waits for nobody.
export const ramShot='ram.run'
export const ramTime={life:8, leave:1.1} as const
export const ramChase={least:17, most:42, side:8, dodge:.42} as const
// Cars one ram has in it.
export const ramButts=2

function after(host:ItemHost, shot:ItemShot, from:number, back:boolean) {
  const at=back ? behind(host,from,130) : host.next(from,130)
  return at===shot.owner ? -1 : at
}

export const ram:ItemBehaviour={
  kind:'ram', replaces:[], shots:[ramShot], aimBack:true, guard:false,
  use(host,index,{back,heat,level=1}) {
    const d=host.racers[index]
    host.launch({kind:ramShot,owner:index,target:back ? behind(host,index,130) : host.next(index,170),distance:d.distance+(back ? -4 : 4),
      lateral:d.lateral,speed:back ? Math.max(0,d.speed-22) : d.speed+30,sideSpeed:0,life:ramTime.life,rank:ramButts+level-1,...flames(heat)})
  },
  step(host,shot,dt) {
    if(shot.target<0){
      // Nobody left to butt: off into the field, pleased with itself.
      shot.life=Math.min(shot.life,ramTime.leave)
      shot.sideSpeed=(shot.lateral<0 ? -1 : 1)*7
      shot.distance+=shot.speed*dt
      shot.lateral+=shot.sideSpeed*dt
      return keepShot
    }
    const back=shot.speed<host.racers[shot.target].speed
    const struck=pursue(host,shot,dt,ramChase)
    if(struck<0)return struck
    host.clearWarning(shot)
    const blow=host.event('blast',struck,'ram',shot.distance,shot.lateral,shot.owner)
    if(back)blow.tags=1
    const first=(shot.rank ?? 1)>=ramButts
    const {reaction}=reactionFor('ram',0,host.helps(struck),exposedSeat(host.racers[struck].car?.id ?? ''),{heat:shot.heat})
    if(reaction)host.strike(struck,shot,reaction,{reward:first})
    shot.rank=(shot.rank ?? 1)-1
    const next=shot.rank>0 ? after(host,shot,struck,back) : -1
    shot.target=next>=0 && !safe(host,next) ? next : -1
    return keepShot
  },
  collide(){},
  forecast:(host,index,guarded)=>sights(host,index,150,guarded),
  bot:(host,index)=>sights(host,index,120,false)>=0 || carried(host,index)>1000,
  validShot:shot=>shot.kind===ramShot && shot.speed>=0 && shot.life<=ramTime.life+1e-6,
}
