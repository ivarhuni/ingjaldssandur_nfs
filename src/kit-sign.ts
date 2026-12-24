import type { Race } from './race'

/** The hand beside a key cap: it presses, or holds (.kit-sign in mission-kit.css). */
export const hand='<svg viewBox="0 0 64 64"><path d="M24 58q-9-8-14-20q-1-5 4-5l8 7V13q0-5 5-5t5 5v16q6-3 9 1q6-2 8 3q6-1 7 5v8q0 8-5 13Z"/></svg>'

/** On the grid: one key cap low in the middle and a hand that holds it down. */
export const goSign=`<div class="kit-sign" data-press="hold" data-go aria-hidden="true" hidden><kbd data-go-key></kbd>${hand}</div>`
/** Shows it until he has pressed the key once. Ask once a frame; true as long as it stands there. */
export function goKey(root:HTMLElement, setKey:(node:HTMLElement,key:string)=>void) {
  const sign=root.querySelector<HTMLElement>('[data-go]')!, cap=root.querySelector<HTMLElement>('[data-go-key]')!
  let waits=true
  return ({throttle,player}:Pick<Race,'throttle'|'player'>, key:()=>string)=>{
    if(!waits)return false
    waits=!(throttle>.1 || player.speed>2 || player.finished!==null)
    if(sign.hidden===waits)sign.hidden=!waits
    if(waits) {
      const name=key() || 'W'
      setKey(cap,name)
      if(name.length>2)cap.dataset.wide=''
      else delete cap.dataset.wide
    }
    return waits
  }
}
