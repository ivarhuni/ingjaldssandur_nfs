import { carried, wrap } from './item-pursuit'
import { running, spendShot, type ItemBehaviour } from './item-seam'

// Blöðrutraktor: an inflated tractor on a string above the car. Whatever was
// meant for the car takes the balloon, because the balloon is bigger. The bang
// blows confetti over everybody close behind.
export const popShot='balloon.pop'
export const balloonTime={float:12, more:4, rest:1} as const
export const bang={behind:11, ahead:4, across:3.6} as const

export const balloon:ItemBehaviour={
  kind:'balloon', replaces:[], shots:[popShot], aimBack:false, guard:true, duration:balloonTime.float,
  use(host,index) {
    const run=running(host.states[index],'balloon')
    if(run && run.level>1)run.left=balloonTime.float+balloonTime.more*(run.level-1)
  },
  block(host,index,shot) {
    const s=host.states[index], run=running(s,'balloon'), d=host.racers[index]
    if(!run || run.left<=0)return false
    // Pelts only tickle it.
    if(shot.kind.startsWith('gatling.')){host.event('block',index,'balloon',undefined,undefined,shot.owner).count=1;return true}
    host.event('block',index,'balloon',undefined,undefined,shot.owner)
    host.event('blast',index,'balloon',undefined,undefined,index).radius=bang.behind
    if(run.level>1){run.level=run.level===3 ? 2 : 1}
    else run.left=0
    s.immune=Math.max(s.immune,balloonTime.rest)
    for(let j=0;j<host.racers.length;j++){
      if(j===index || !host.live(j) || host.helps(j))continue
      const r=host.racers[j], gap=wrap(d.distance-r.distance,host.length)
      if(gap>bang.behind || gap< -bang.ahead || Math.abs(r.lateral-d.lateral)>bang.across)continue
      host.strike(j,{kind:popShot,owner:index,target:j,distance:d.distance,lateral:d.lateral,speed:0,sideSpeed:0,life:0},'bounce',{reward:false})
    }
    return true
  },
  step:()=>spendShot,
  collide(){},
  forecast:()=>-1,
  bot:(host,index)=>carried(host,index)>140,
  validShot:()=>false,
}
