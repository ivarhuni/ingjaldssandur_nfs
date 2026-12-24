import { amp, exposedSeat, reactionFor } from './item-core'
import { carried, clamp, pursue, sights, wrap } from './item-pursuit'
import { carHalf, flames, keepShot, spendShot, type ItemBehaviour, type ItemHost } from './item-seam'
import type { ItemShot } from './race-items'

// Traktorsegg. It rolls ahead and grows, throws the car it meets over
// backwards, breaks, and out comes a very small tractor with the shell for a
// hat. That one hoots, runs after the next car and gives it a push. Laid
// behind instead, the egg stands in the road and rocks until somebody comes.
export const eggShot='egg.roll', chickShot='egg.chick'
export const eggTime={life:6.5, laid:13, prime:.55, grow:2.4, chick:7} as const
export const eggSpeed=(speed:number, reach=1)=>Math.max(46,speed+25)*reach
// Metres from its middle to its side: a hen's egg by the time it has rolled a while.
export const eggSize=(shot:Pick<ItemShot,'speed'|'life'|'heat'>)=>
  (shot.speed>0 ? .62+.62*clamp((eggTime.life-shot.life)/eggTime.grow,0,1) : 1.05)*amp(shot.heat)
export const chickChase={least:15, most:34, side:7, dodge:.45} as const

const ahead=(host:ItemHost, shot:ItemShot, range:number)=>{
  let target=-1
  for(let j=0;j<host.racers.length;j++){
    if(j===shot.owner || !host.live(j))continue
    const gap=wrap(host.racers[j].distance-shot.distance,host.length)
    if(gap>-1 && gap<range){range=gap;target=j}
  }
  return target
}
// The shell breaks: with somebody in front of it, or by itself at the end of its road.
function hatch(host:ItemHost, shot:ItemShot, racer:number) {
  const crack=host.event('blast',Math.max(0,racer),'egg',shot.distance,shot.lateral,shot.owner)
  Object.assign(crack,flames(shot.heat))
  const from=racer<0 ? shot : host.racers[racer]
  let target=-1, range=190
  for(let j=0;j<host.racers.length;j++){
    if(j===shot.owner || j===racer || !host.live(j))continue
    const gap=host.racers[j].distance-from.distance
    if(gap>0 && gap<range){range=gap;target=j}
  }
  host.launch({kind:chickShot,owner:shot.owner,target,distance:shot.distance+2.5,lateral:shot.lateral,
    speed:Math.max(24,shot.speed*.7),sideSpeed:0,life:eggTime.chick})
}

export const egg:ItemBehaviour={
  kind:'egg', replaces:[], shots:[eggShot,chickShot], aimBack:true, guard:false,
  use(host,index,{back,heat,level=1}) {
    const d=host.racers[index]
    for(let k=0;k<level;k++){
      const lane=level===1 ? 0 : (k-(level-1)/2)*2.7
      host.launch({kind:eggShot,owner:index,target:-1,distance:d.distance+(back ? -3.4 : 3.6),lateral:d.lateral+lane,
        speed:back ? 0 : eggSpeed(d.speed,amp(heat)),sideSpeed:0,life:back ? eggTime.laid : eggTime.life,...flames(heat)})
    }
  },
  step(host,shot,dt) {
    if(shot.kind===chickShot)return pursue(host,shot,dt,chickChase,1.5)
    const rolling=shot.speed>0
    if(shot.life<=dt*1.5){hatch(host,shot,-1);return spendShot}
    if(rolling){
      // An egg never rolls quite straight, but it means to get there.
      const target=ahead(host,shot,130), age=eggTime.life-shot.life
      const lean=target<0 ? 0 : clamp((host.racers[target].lateral-shot.lateral)*.95,-3.4,3.4)
      shot.sideSpeed=lean+1.5*Math.cos(age*5.2)
    }
    const prime=rolling ? 0 : Math.max(0,eggTime.prime-(eggTime.laid-shot.life))
    host.warnPath(shot,prime)
    host.move(shot,dt)
    if(prime>0)return keepShot
    return host.contact(shot,carHalf.width*.62+eggSize(shot))
  },
  collide(host,shot,racer) {
    if(shot.kind===chickShot){
      host.event('blast',racer,'egg',shot.distance,shot.lateral,shot.owner).tags=1
      host.strike(racer,shot,'bounce',{reward:false})
      return
    }
    hatch(host,shot,racer)
    const {reaction}=reactionFor('egg',0,host.helps(racer),exposedSeat(host.racers[racer].car?.id ?? ''),{heat:shot.heat})
    if(reaction)host.strike(racer,shot,reaction)
  },
  forecast:(host,index,guarded)=>sights(host,index,120,guarded,4.2),
  bot(host,index) {
    return sights(host,index,105,false,3)>=0 || carried(host,index)>900
  },
  validShot:shot=>shot.kind===eggShot ? shot.speed>=0 && shot.life<=eggTime.laid+1e-6 : shot.kind===chickShot && shot.life<=eggTime.chick+1e-6,
}
