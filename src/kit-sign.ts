import { keyMarkup, patience } from './glass'
import type { Race } from './race'

/** On the grid: the one key cap of every mission, low in the middle. */
export const goSign=keyMarkup('data-go','data-go-key')
/** Shows it until he has pressed the key once, and with the small hand when he has stood there for six seconds of the race's own time, the countdown among them. Ask once a frame; true as long as it stands there. */
export function goKey(root:HTMLElement, setKey:(node:HTMLElement,key:string)=>void) {
  const sign=root.querySelector<HTMLElement>('[data-go]')!, cap=root.querySelector<HTMLElement>('[data-go-key]')!
  let waits=true,from=-1,hand=false
  return ({throttle,player,countdown,time}:Pick<Race,'throttle'|'player'|'countdown'|'time'>, key:()=>string)=>{
    if(!waits)return false
    waits=!(throttle>.1 || player.speed>2 || player.finished!==null)
    if(sign.hidden===waits)sign.hidden=!waits
    if(from<0)from=countdown-time
    const late=waits && from-countdown+time>=patience
    if(hand!==late) {
      hand=late
      if(late)sign.dataset.hand=''
      else delete sign.dataset.hand
    }
    if(waits) {
      const name=key() || 'W'
      setKey(cap,name)
      if(name.length>2)cap.dataset.wide=''
      else delete cap.dataset.wide
    }
    return waits
  }
}
