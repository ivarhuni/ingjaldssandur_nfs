import { carried, wrap } from './item-pursuit'
import { carHalf, running, spendShot, type ItemBehaviour, type ItemHost } from './item-seam'

// Lopapeysa: the whole car in a knitted jumper. Everything bounces off the
// wool, each thing that does gives it a push, and whoever drives into it is
// sent off like from a bouncy castle.
export const bumpShot='jumper.bump'
export const jumperTime={wear:5.5, more:1.5, push:.9} as const
export const wool={along:2*carHalf.length+.7, across:2.35} as const

interface Seat {bumped:Set<number>}
const seats=(host:ItemHost)=>host.memory<Map<number,Seat>>('jumper',()=>new Map())

export const jumper:ItemBehaviour={
  kind:'jumper', replaces:[], shots:[bumpShot], aimBack:false, guard:true, duration:jumperTime.wear,
  use(host,index) {
    const s=host.states[index], run=running(s,'jumper')
    if(run && run.level>1)run.left=jumperTime.wear+jumperTime.more*(run.level-1)
    s.slow=s.slip=0
    seats(host).set(index,{bumped:new Set()})
  },
  tick(host,index,_dt,run) {
    const s=host.states[index], seat=seats(host).get(index)
    // Nobody aims at a jumper: the rivals see it as safe as a bubble.
    s.immune=Math.max(s.immune,Math.min(run.left,.1))
    if(!seat || !run.left)return
    const d=host.racers[index]
    for(let j=0;j<host.racers.length;j++){
      if(j===index || seat.bumped.has(j) || !host.live(j))continue
      const r=host.racers[j]
      if(Math.abs(wrap(r.distance-d.distance,host.length))>wool.along || Math.abs(r.lateral-d.lateral)>wool.across)continue
      seat.bumped.add(j)
      host.event('blast',index,'jumper',(r.distance+d.distance)/2,(r.lateral+d.lateral)/2,index)
      host.strike(j,{kind:bumpShot,owner:index,target:j,distance:d.distance,lateral:d.lateral,speed:0,sideSpeed:0,life:0},'bounce',{reward:false})
      host.boost(index,jumperTime.push)
    }
  },
  block(host,index,shot) {
    const event=host.event('block',index,'jumper',undefined,undefined,shot.owner)
    event.count=1
    host.boost(index,jumperTime.push)
    return true
  },
  step:()=>spendShot,
  collide(){},
  forecast:()=>-1,
  // Best in a crowd.
  bot(host,index) {
    const d=host.racers[index]
    for(let j=0;j<host.racers.length;j++)if(j!==index && host.live(j) && !(host.difficulty==='rookie' && host.helps(j)) &&
      Math.abs(host.racers[j].distance-d.distance)<9 && Math.abs(host.racers[j].lateral-d.lateral)<3)return true
    return carried(host,index)>600
  },
  validShot:()=>false,
}
