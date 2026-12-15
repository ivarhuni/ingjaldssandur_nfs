import { tr } from './i18n'
import type { PenHint } from './story-play'

export const sheepPath='M8 14C1 9 5 3 11 6Q16 0 21 6C27 3 31 9 24 14Q16 11 8 14ZM8 14C-2 13 2 24 8 19M24 14C34 13 30 24 24 19M8 14Q7 29 16 29Q25 29 24 14M12 18v1m8-1v1m-6 4 2 1 2-1'
export const callBadge=`<span data-pen-hint hidden role="img"><kbd></kbd>
  <svg viewBox="0 0 48 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.65"
    stroke-linecap="round" stroke-linejoin="round">
    <path d="${sheepPath}"/><path d="M35 10q5 6 0 12M40 6q9 10 0 20"/>
  </svg></span>`

// Resolve the seat binding on each update. A swap or a gamepad reconnect
// can change the key in the middle of the demonstration.
export function showCall(node:HTMLElement,cue:PenHint|undefined,key:string) {
  if(node.hidden===!!cue)node.hidden=!cue
  if(!cue) {
    if(node.dataset.pulse)delete node.dataset.pulse
    return
  }
  const cap=node.firstElementChild!
  if(cap.textContent!==key) {
    cap.textContent=key
    node.setAttribute('aria-label',key+' · '+tr('Tap to call a sheep','Ýttu til að kalla á kind'))
  }
  if(cue==='call') {
    if(node.dataset.pulse)delete node.dataset.pulse
  } else if(node.dataset.pulse!==cue)node.dataset.pulse=cue
}
