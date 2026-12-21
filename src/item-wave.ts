import { amp } from './item-core'
import { carHalf, flames, spendShot, type ItemBehaviour, type ItemHost } from './item-seam'
import type { ItemShot } from './race-items'

// Alda, Sæból's special (Opus card 11): today's 2.5 s surf boost without
// the magnet, plus a 6 m crest that travels with the car. A car the crest
// touches bounces aside in a burst of spray, once per use. Nothing spins.
export const waveTime = {surf:2.5} as const
export const crest = {
  // Metres either side of the surfer's centre line, so 6 m across.
  halfWidth:3,
  // Along the road from the surfer's centre: the crest runs from its rear
  // axle to a bow wave just ahead of the nose.
  behind:carHalf.length, ahead:2*carHalf.length+1,
} as const
// The crest is no shot on the road: strike needs one to name the item, and
// the wire never carries it.
export const crestShot = 'wave.crest'

const wrap = (delta:number, length:number) => delta-Math.round(delta/length)*length
// A rival's centre within the crest, its own half width included. reach
// widens a hot crest and pushes its bow wave further ahead (amp).
export function inCrest(host:Pick<ItemHost,'racers'|'length'>, surfer:number, rival:number, reach=1, level=1) {
  const s=host.racers[surfer], r=host.racers[rival]
  const along=wrap(r.distance-s.distance,host.length)
  return along>=-crest.behind && along<=crest.ahead*reach && Math.abs(r.lateral-s.lateral)<=crest.halfWidth*reach*(1+.5*(level-1))+carHalf.width/2
}

// Per race: the cars each surfer's current crest has already shoved, and
// one reusable stand-in shot per surfer.
interface Surf {struck:Map<number,Set<number>>; shots:Map<number,ItemShot>}
const newSurf = ():Surf => ({struck:new Map(),shots:new Map()})
const surf = (host:ItemHost) => host.memory<Surf>('wave',newSurf)

export const wave:ItemBehaviour = {
  kind:'wave', replaces:['wave'], shots:[crestShot], aimBack:false, guard:false, duration:waveTime.surf,
  use(host,index){
    const run=host.states[index].actives?.find(a=>a.kind==='wave')
    if(run?.level===3)run.left=3.5
    host.boost(index,run?.left ?? waveTime.surf)
    const s=host.states[index]
    s.slow=s.slip=0
    surf(host).struck.set(index,new Set())
  },
  tick(host,index,_dt,{heat,level}){
    const reach=amp(heat)
    const memory=surf(host), struck=memory.struck.get(index)
    if(!struck)return
    for(let j=0;j<host.racers.length;j++){
      if(j===index || struck.has(j) || !host.live(j) || !inCrest(host,index,j,reach,level))continue
      struck.add(j)
      const d=host.racers[index], r=host.racers[j]
      const shot=memory.shots.get(index) ?? {kind:crestShot,owner:index,target:-1,distance:0,lateral:0,speed:0,sideSpeed:0,life:0}
      memory.shots.set(index,shot)
      Object.assign(shot,{distance:d.distance,lateral:d.lateral,speed:d.speed})
      // A splash where the crest meets the car: a harmless S pop.
      Object.assign(host.event('blast',index,'wave',r.distance,(r.lateral+d.lateral)/2,index),flames(heat))
      // The surfer is already boosting: no pass boost on top.
      host.strike(j,shot,'bounce',{reward:false})
    }
  },
  step:()=>spendShot,
  collide(){},
  forecast:()=>-1,
  // Today's rule for a boost: use it at speed, off the brake.
  bot(host,index){
    const d=host.racers[index]
    return d.speed>10 && !d.brake
  },
  validShot:()=>false,
}
