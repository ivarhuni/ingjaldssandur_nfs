import { cars } from './cars'
import { handicapBadge } from './handicap-view'
import { tr } from './i18n'
import type { LanRace } from './lan'
import { circuitOrder, lapPercent } from './network-circuit-sim'
import { clock } from './profile'
import { racingTracks } from './tracks'

const text=(name:string)=>name.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')

// Names are supplied by participants. Keep them in text nodes, never attributes.
export function standingsMarkup(link?:Pick<LanRace,'mode'|'trackId'|'players'|'slot'|'results'>) {
  if(link?.mode!=='circuit' || !link.results?.done) return ''
  const result=link.results
  const track=racingTracks.find(t=>t.id===link.trackId)
  if(!track || result.seats.length!==link.players.length) return ''
  const rows=circuitOrder(result).map((slot,i)=>{
    const player=link.players[slot], seat=result.seats[slot]
    const plate=player.plate && player.plate!==player.name?player.plate:cars.find(c=>c.id===player.car)?.model
    const local=slot===link.slot
    const time=seat.finished!==null?clock(seat.finished):
      (seat.left?tr('Left','Hætti'):tr('DNF','Tími úti'))+' · '+lapPercent(seat.distance,track.length)+'%'
    return '<li'+(local?' aria-current="true"':'')+'><i>'+String(i+1).padStart(2,'0')+'</i>'+
      '<div><b>'+text(player.name)+'</b><small>'+text(plate??'')+'</small></div>'+handicapBadge(player.handicap)+
      (local?'<em>'+tr('You','Þú')+'</em>':'')+'<strong>'+time+'</strong></li>'
  })
  return '<section class="lan-results"><h3>'+text(track.name)+'<span>'+tr('Results','Úrslit')+
    '</span></h3><ol>'+rows.join('')+'</ol></section>'
}
