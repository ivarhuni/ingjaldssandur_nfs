import { ChevronLeft, ChevronRight } from 'lucide'
import { tr } from './i18n'
import { svg } from './stat-card'
import { withOpenSides } from './open-track'
import { isFullRace, racingTracks } from './tracks'
import type { Track } from './types'

export const openSidesKey = 'sandur.open-sides.v1'
type Store = Pick<Storage,'getItem'|'setItem'>

// Keep the choice per circuit, independent of the driver's car, seat and assist.
// A denied write still leaves the setting usable until the game closes.
export class OpenTrackSettings {
  private readonly ids = new Set<string>()

  constructor(private readonly store:()=>Store) {
    try {
      const saved:unknown = JSON.parse(store().getItem(openSidesKey) ?? '[]')
      if(Array.isArray(saved)) for(const {id} of racingTracks) if(saved.includes(id))this.ids.add(id)
    } catch { /* A new game starts on the marked roads. */ }
  }

  enabled(track:Track) {
    return isFullRace(track) && this.ids.has(track.id)
  }

  toggle(track:Track) {
    if(!isFullRace(track))return false
    if(!this.ids.delete(track.id))this.ids.add(track.id)
    try {
      this.store().setItem(openSidesKey,JSON.stringify([...this.ids]))
      return true
    } catch { return false }
  }

  // Cup and pass & play can use the exact same circuit as a quick race.
  route(track:Track,restricted:boolean) {
    return withOpenSides(track,!restricted && this.enabled(track))
  }
}

export const openSidesLabel = () => tr('Drive off track','Út fyrir braut')
export const noOpenRecords = () => tr('No records saved','Met ekki skráð')

// Echo the diamond boards a child can follow from the road and back (fieldPosts).
const board=(out:boolean)=>`<path d="M12 0 24 12 12 24 0 12Z" fill="#132536"/>
  <path d="${out?'M9 6l7 6-7 6':'M15 6l-7 6 7 6'}" fill="none" stroke="${out?'#41f5ff':'#ffac24'}" stroke-width="3.5"/>`

export function openTrackLegend() {
  const sign=(out:boolean)=>`<svg aria-hidden="true" viewBox="0 0 24 24">${board(out)}</svg>`
  return `<span>${sign(true)}${tr('Out','Út')}</span><span>${sign(false)}${tr('Back','Inn')}</span><strong>${noOpenRecords()}</strong>`
}

// Seen from behind, the same little red car leaves the marked road for the grass.
export function roadPicture(open:boolean) {
  return `<svg class="road-picture" viewBox="0 0 80 46" aria-hidden="true" focusable="false" stroke-linejoin="round">
    <path fill="#8adfe9" d="M0 0H80V46H0Z"/>
    <path fill="#39906e" d="M0 17 17 2 32 12 47 5 58 14 67 8 80 16V46H0Z"/>
    <path fill="#86d253" d="M0 20 80 14V46H0Z"/>
    <path fill="#415165" stroke="#f4fbff" d="M9 46 32 17H43L54 46"/>
    <path fill="white" d="M36 20H38L37 25H35ZM34 30H37L35 39H31Z"/>
    ${open?`<path stroke="#132536" stroke-width="3" d="M53 17V27"/><g transform="translate(42 1) scale(.9)">${board(true)}</g>`:''}
    <g class="road-car" transform="${open?'translate(59 33) rotate(9)':'translate(34 34)'}">
      <path d="M-12 8V0L-9-2-6-8H6L9-2 12 0V8H6V6H-6V8Z" fill="#06162d" stroke="#06162d" stroke-width="3"/>
      <path fill="#f03622" d="M-12 5V0L-9-2-6-8H6L9-2 12 0V5Z"/>
      <path fill="#132d47" d="M-7-2-5-6H5L7-2Z"/>
      <path stroke="#fff2ac" stroke-width="3" d="M-10 1H-5M5 1H10"/>
    </g>
  </svg>`
}

export function openSidesControl(open:boolean,trackName='') {
  const label=openSidesLabel()
  const arrow=(step:-1|1)=>`<i data-delta="${step}" aria-hidden="true">${svg(step===1?ChevronRight:ChevronLeft)}</i>`
  return `<button class="adjust open-sides" data-act="open-sides" data-cycle="true" aria-pressed="${open}">
    ${roadPicture(open)}<span>${label}${trackName?`<small>${trackName}${open?' · '+noOpenRecords():''}</small>`:''}</span>
    <strong>${arrow(-1)}${open?tr('On','Á'):tr('Off','Af')}${arrow(1)}</strong>
  </button>`
}
