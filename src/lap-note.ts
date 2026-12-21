import { tr } from './i18n'
import { clock } from './profile'
import type { Race } from './race'
import './lap-note.css'

// The short word at the line: a chequered flag for the last lap, so a child
// who cannot read knows it too, and the time of the lap just driven. It has a
// place of its own at the top centre of each driver's picture, where neither
// the item reel, its pockets nor a warning can cover it (src/lap-note.css).

const wave=(x:number,y:number)=>(10+x*8.4).toFixed(1)+' '+(7+y*9+Math.sin(x*1.25)*2.4).toFixed(1)
const along=[0,1,2,3,4,5]
const edge='M'+along.map(x=>wave(x,0)).join('L')+'L'+along.toReversed().map(x=>wave(x,3)).join('L')+'Z'
const checks=[0,1,2].flatMap(y=>along.slice(0,5).filter(x=>(x+y)%2===0)
  .map(x=>'M'+wave(x,y)+'L'+wave(x+1,y)+'L'+wave(x+1,y+1)+'L'+wave(x,y+1)+'Z')).join('')
export const chequeredFlag=`<svg viewBox="0 0 56 48" aria-hidden="true"><path d="M8 3V46" stroke="#041020" stroke-width="7" stroke-linecap="round"/>
  <path d="${edge}" fill="white" stroke="#041020" stroke-width="5" stroke-linejoin="round"/><path d="${checks}" fill="#041020"/>
  <path d="M8 3V46" stroke="#ffd34a" stroke-width="3.4" stroke-linecap="round"/></svg>`

/** `times` adds the lap time, and a note for every lap. Without it only the last lap speaks. */
export const lapNote=(times:boolean)=>`<div class="lap-note" data-lap-note role="status" hidden>${chequeredFlag}<b data-lap-word></b>${times ? '<span data-lap-time></span>' : ''}</div>`

/** Seconds on screen: the last lap stays longer. */
export const lapNoteTime={last:2.6,lap:1.75} as const

/** Shows the note as its own driver crosses the line. Answers whether it is up. */
export function lapNotes(root:{querySelector(selector:string):unknown},times:boolean) {
  const find=(name:string)=>root.querySelector('[data-lap-'+name+']') as HTMLElement
  const note=find('note'),word=find('word'),time=times ? find('time') : undefined
  let completed=-1,until=-Infinity
  return (race:Race)=>{
    const laps=race.lapTimes.length
    if(completed<0 || laps<completed) {
      completed=laps
      until=-Infinity
    }
    if(laps>completed && race.player.finished===null) {
      const last=race.lap===race.track.laps
      completed=laps
      if(last || time) {
        until=race.time+(last ? lapNoteTime.last : lapNoteTime.lap)
        if(last)note.dataset.last=''
        else delete note.dataset.last
        word.textContent=last ? tr('Final lap','Síðasti hringur') : tr('Lap '+laps,laps+'. hringur')
        if(time)time.textContent=clock(race.lapTimes[laps-1])
      }
    }
    const up=race.time<until && race.player.finished===null
    if(note.hidden===up)note.hidden=!up
    return up
  }
}
