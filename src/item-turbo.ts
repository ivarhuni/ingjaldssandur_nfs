import { running, spendShot, type ItemBehaviour } from './item-seam'

// Túrbó: today's single 2.2 s boost (decision §2.2: one charge). A separated
// last place gets today's longer recovery boost. Spending it during a longer
// boost never shortens that boost. The flame cones burn for the boost.
export const turboTime = {boost:2.2, recovery:6.5} as const

export const turbo:ItemBehaviour = {
  kind:'turbo', replaces:['turbo'], shots:[], aimBack:false, guard:false, duration:turboTime.boost,
  use(host,index,{level}){
    const s=host.states[index]
    if(level===2 || level===3)host.boost(index,level===2?3.3:4.4)
    else if(s.turbo<=turboTime.boost)host.boost(index,host.separated(index) ? turboTime.recovery : turboTime.boost)
    s.slow=s.slip=0
    const run=running(s,'turbo')
    if(run)run.left=Math.max(run.left,s.turbo)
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
