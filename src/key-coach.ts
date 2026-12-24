import type { Race } from './race'

// The caps beside a prize teach a button, and a lesson ends. After three
// prizes spent in one sitting the window stands alone. A prize that is left
// lying brings its cap back, for the driver who has forgotten or hands the
// pad to somebody else.

export const lessons=3, forgotten=8
const learnt=[0,0]
/** A new sitting, for tests. */
export function forgetKeys() {learnt.fill(0)}

/** True while this seat still needs to see its buttons. Ask once a frame. */
export function keyCoach(seat:0|1) {
  let items:unknown, serial=0, since=0, pocket:unknown
  return ({items:now,time}:Pick<Race,'items'|'time'>)=>{
    if(now!==items) {
      items=now
      serial=now.events.at(-1)?.id ?? 0
      since=time
    }
    for(let i=now.events.length-1;i>=0;i--) {
      const event=now.events[i]
      if(event.id<=serial)break
      if(event.kind==='use' && event.racer===now.playerIndex)learnt[seat]++
    }
    serial=Math.max(serial,now.events.at(-1)?.id ?? 0)
    const held=now.player.rolling>0 ? undefined : now.player.rack[0]
    if(held!==pocket || time<since) {
      pocket=held
      since=time
    }
    return learnt[seat]<lessons || !!held && time-since>forgotten
  }
}
