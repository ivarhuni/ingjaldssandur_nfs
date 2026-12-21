import { amp } from './item-core'
import { carHalf, flames, spendShot, type ItemBehaviour, type ItemHost } from './item-seam'
import type { ItemShot } from './race-items'

// Þotuhreyfill, Flugvöllur's special (Opus card 12): today's stronger 3.1 s
// boost plus a jet wash 12 m long and 3 m wide behind the car for the whole
// boost. A car that enters the wash spins once per use; an assisted driver
// bounces instead. Do not tailgate.
export const jetTime = {burn:3.1} as const
export const wash = {length:12, halfWidth:1.5} as const
export const washShot = 'jet.wash'

const wrap = (delta:number, length:number) => delta-Math.round(delta/length)*length
// A rival whose nose is inside the wash: from the jet's rear bumper back
// 12 m, and within 1.5 m of its centre line plus the rival's half width.
// reach makes a hot wash longer and wider (amp).
export function inWash(host:Pick<ItemHost,'racers'|'length'>, jet:number, rival:number, reach=1, level=1) {
  const s=host.racers[jet], r=host.racers[rival]
  const behind=wrap(s.distance-r.distance,host.length)
  return behind>0 && behind-2*carHalf.length<=wash.length*reach*(1+.5*(level-1)) && Math.abs(r.lateral-s.lateral)<=wash.halfWidth*reach+carHalf.width/2
}

interface Burn {struck:Map<number,Set<number>>; shots:Map<number,ItemShot>}
const newBurn = ():Burn => ({struck:new Map(),shots:new Map()})
const burn = (host:ItemHost) => host.memory<Burn>('jet',newBurn)

export const jet:ItemBehaviour = {
  kind:'jet', replaces:['jet'], shots:[washShot], aimBack:false, guard:false, duration:jetTime.burn,
  use(host,index){
    const run=host.states[index].actives?.find(a=>a.kind==='jet')
    if(run?.level===3)run.left=4
    host.boost(index,run?.left ?? jetTime.burn)
    const s=host.states[index]
    s.slow=s.slip=0
    burn(host).struck.set(index,new Set())
  },
  tick(host,index,_dt,{heat,level}){
    const reach=amp(heat)
    const memory=burn(host), struck=memory.struck.get(index)
    if(!struck)return
    for(let j=0;j<host.racers.length;j++){
      if(j===index || struck.has(j) || !host.live(j) || !inWash(host,index,j,reach,level))continue
      struck.add(j)
      const d=host.racers[index], r=host.racers[j]
      const shot=memory.shots.get(index) ?? {kind:washShot,owner:index,target:-1,distance:0,lateral:0,speed:0,sideSpeed:0,life:0}
      memory.shots.set(index,shot)
      Object.assign(shot,{distance:d.distance,lateral:d.lateral,speed:d.speed})
      // Puffs where the wash catches the car: a harmless S pop.
      Object.assign(host.event('blast',index,'jet',r.distance,r.lateral,index),flames(heat))
      host.strike(j,shot,host.helps(j) ? 'bounce' : 'spin',{reward:false})
    }
  },
  step:()=>spendShot,
  collide(){},
  forecast:()=>-1,
  bot(host,index){
    const d=host.racers[index]
    return d.speed>10 && !d.brake
  },
  validShot:()=>false,
}
