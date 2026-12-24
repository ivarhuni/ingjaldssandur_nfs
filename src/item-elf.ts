import { carried, wrap } from './item-pursuit'
import { carHalf, running, spendShot, type ItemBehaviour, type ItemHost } from './item-seam'

// Álfasteinn: for a while the car belongs to the hidden people, and is their
// size. It is so small that it slips under all the others, nothing can hit it,
// and small hands take something out of each of their pockets on the way.
export const elfTime={away:4.6, more:1.3, push:1.3} as const
export const elfReach={along:2*carHalf.length+.2, across:2} as const

/** How large the car is meanwhile: it shrinks to a third, and pops back up at the end. */
export const elfSmall=.42
export function elfSize(run:{left:number,level:number}|undefined) {
  if(!run || run.left<=0)return 1
  const past=elfTime.away+elfTime.more*(run.level-1)-run.left, u=Math.max(0,Math.min(1,past/.34,run.left/.24)), e=u*u*(3-2*u)
  return 1-(1-elfSmall)*e-.10*Math.sin(Math.PI*u)*(run.left<.24 ? -1 : 1)
}

interface Seat {met:Set<number>}
const seats=(host:ItemHost)=>host.memory<Map<number,Seat>>('elf',()=>new Map())

export const elf:ItemBehaviour={
  kind:'elf', replaces:[], shots:[], aimBack:false, guard:true, duration:elfTime.away,
  use(host,index) {
    const s=host.states[index], run=running(s,'elf')
    if(run && run.level>1)run.left=elfTime.away+elfTime.more*(run.level-1)
    s.slow=s.slip=0
    host.boost(index,elfTime.push)
    seats(host).set(index,{met:new Set()})
  },
  tick(host,index,_dt,run) {
    const s=host.states[index], seat=seats(host).get(index)
    s.immune=Math.max(s.immune,Math.min(run.left,.1))
    if(!seat || !run.left)return
    const d=host.racers[index]
    for(let j=0;j<host.racers.length;j++){
      if(j===index || seat.met.has(j) || !host.live(j))continue
      const r=host.racers[j]
      if(Math.abs(wrap(r.distance-d.distance,host.length))>elfReach.along || Math.abs(r.lateral-d.lateral)>elfReach.across)continue
      seat.met.add(j)
      // Nothing is ever taken from a small driver.
      if(!host.helps(j))host.swipe(index,j)
    }
  },
  // Whatever it was, it is behind it already.
  block:()=>true,
  step:()=>spendShot,
  collide(){},
  forecast:()=>-1,
  // Straight through whoever is in the way.
  bot(host,index) {
    const d=host.racers[index], j=host.next(index,16)
    return j>=0 && Math.abs(host.racers[j].lateral-d.lateral)<2 || carried(host,index)>700
  },
  validShot:()=>false,
}
