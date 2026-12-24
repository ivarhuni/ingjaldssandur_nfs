import { amp } from './item-core'
import { carried } from './item-pursuit'
import { carHalf, keepShot, running, spendShot, type ItemBehaviour, type ItemHost } from './item-seam'
import type { ItemShot } from './race-items'

// Mykjudreifari, every farmer's joy in spring: for two and a half seconds it
// spreads behind, wide and far. Who is in it is blown round and wears it, and
// three puddles stay behind for whoever comes next.
export const sprayShot='slurry.spray', puddleShot='slurry.puddle'
export const slurryTime={spray:2.6, puddle:9, prime:.4} as const
export const slurryDrops=[.5,1.3,2.1] as const
// The fan, in metres behind the bumper; close in it is a wall.
export const fan={length:24, near:1.7, open:.17, wall:11} as const
export const puddleHalf=1.55

const wrap=(delta:number,length:number)=>delta-Math.round(delta/length)*length
export const fanLength=(heat:number|undefined, level=1)=>fan.length*amp(heat)*(1+.3*(level-1))
/** Metres behind the spreader if this car stands in the fan, or -1. */
export function inFan(host:Pick<ItemHost,'racers'|'length'>, index:number, rival:number, reach:number) {
  const a=host.racers[index], b=host.racers[rival]
  const back=wrap(a.distance-b.distance,host.length)-2*carHalf.length
  if(back<-1 || back>reach)return -1
  return Math.abs(a.lateral-b.lateral)<=fan.near+Math.max(0,back)*fan.open ? Math.max(0,back) : -1
}

interface Spread {age:number; laid:number; struck:Set<number>}
const spreads=(host:ItemHost)=>host.memory<Map<number,Spread>>('slurry',()=>new Map())

export const slurry:ItemBehaviour={
  kind:'slurry', replaces:[], shots:[puddleShot,sprayShot], aimBack:false, guard:false, duration:slurryTime.spray,
  use(host,index) {
    const run=running(host.states[index],'slurry')
    if(run && run.level>1)run.left=slurryTime.spray+.8*(run.level-1)
    spreads(host).set(index,{age:0,laid:0,struck:new Set()})
  },
  tick(host,index,dt,{heat,level}) {
    const spread=spreads(host).get(index)
    if(!spread)return
    spread.age+=dt
    const d=host.racers[index], reach=fanLength(heat,level)*Math.min(1,spread.age/.3)
    while(spread.laid<slurryDrops.length && spread.age>=slurryDrops[spread.laid]){
      const across=[-1.5,1.6,0][spread.laid++], edge=host.edgeAt(d.distance)
      host.launch({kind:puddleShot,owner:index,target:-1,distance:d.distance-7,lateral:Math.max(-edge,Math.min(edge,d.lateral+across)),
        speed:0,sideSpeed:0,life:slurryTime.puddle})
    }
    for(let j=0;j<host.racers.length;j++){
      if(j===index || spread.struck.has(j) || !host.live(j))continue
      const back=inFan(host,index,j,reach)
      if(back<0)continue
      spread.struck.add(j)
      const shot:ItemShot={kind:sprayShot,owner:index,target:j,distance:d.distance,lateral:d.lateral,speed:0,sideSpeed:0,life:0}
      host.strike(j,shot,back<=fan.wall && !host.helps(j) ? 'spin' : 'bounce',{reward:false})
    }
  },
  step(host,shot) {
    if(shot.kind!==puddleShot)return spendShot
    const prime=Math.max(0,slurryTime.prime-(slurryTime.puddle-shot.life))
    host.warnPath(shot,prime)
    return prime>0 ? keepShot : host.contact(shot,puddleHalf+.25)
  },
  // A puddle only slides: the wheel is the driver's, the grip is not.
  collide(host,shot,racer) {
    const s=host.states[racer], before=s.reaction
    host.strike(racer,shot,'wobble',{reward:false})
    // A guard that took it for him has done its work.
    if(s.reaction===before || host.helps(racer))return
    s.slip=Math.max(s.slip,.9)
    s.slow=Math.max(s.slow,1)
  },
  forecast:()=>-1,
  // For somebody close behind; a fan at nobody is only a smell.
  bot(host,index) {
    let near=0
    for(let j=0;j<host.racers.length;j++)if(j!==index && host.live(j) && !(host.states[j].immune>0)){
      const back=inFan(host,index,j,fan.length*.8)
      if(back>=0 && !(host.difficulty==='rookie' && host.helps(j)))near++
    }
    return near>0 || carried(host,index)>1100
  },
  validShot:shot=>shot.kind===puddleShot && shot.speed===0 && shot.life<=slurryTime.puddle+1e-6,
}
