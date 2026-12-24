import { tr } from './i18n'
import { roamFindName, roamFinds, roamZones, type RoamDiscoveries } from './roam-discoveries'
import './roam-collection.css'

// The same cut, colour and tilt as each keepsake rising out of the chest.
// Each drawing has a strong outer edge that also reads as an empty socket.
const carvings:Record<string,string>={
  brekka:`
    <circle cx="32" cy="12" r="7" fill="none" stroke="var(--gold)" stroke-width="5"/>
    <circle cx="32" cy="51" r="6" fill="var(--gold)"/>
    <path fill="var(--gold)" stroke="var(--rim)" d="M10 47l6-9 4-19q12-8 24 0l4 19 6 9v4H10Z"/>
    <path fill="var(--shade)" d="M36 17q9 23-16 31h32l-6-10-4-19Z"/>
    <path fill="var(--red)" d="M19 23q13-4 26 0l1 6q-14-4-28 0Z"/>
    <path fill="var(--shine)" d="M22 30h5l-3 10h-6ZM10 45h44v5H10Z"/>`,
  hraun:`
    <path fill="var(--gold)" stroke="var(--rim)" d="M32 56 5 29 8 15 20 9 32 17 44 9 56 15 59 29Z"/>
    <path fill="var(--red)" d="M32 51 9 28l2-11 9-4 12 9 12-9 9 4 2 11Z"/>
    <path fill="var(--ruby)" d="M32 51 18 36l20-5 15-14 2 11Z"/>
    <path fill="var(--shine)" d="M13 21l6-5 9 6-9 4Z"/>`,
  alfadalur:`<g transform="rotate(-30 32 32)">
    <path fill="var(--gold)" stroke="var(--rim)" d="M28 20h8v17h9v6h-9v5h11v7H28Z"/>
    <g fill="none" stroke="var(--gold)" stroke-width="6">
      <circle cx="23" cy="21" r="9"/><circle cx="41" cy="21" r="9"/><circle cx="32" cy="12" r="8"/>
    </g>
    <circle fill="var(--mint)" stroke="var(--rim)" cx="32" cy="21" r="7"/>
    <path fill="var(--shine)" d="m27 20 4-4 3 2-4 4Z M30 30h2v21h-2Z"/>
  </g>`,
  vonarland:`
    <path fill="var(--wood)" stroke="var(--rim)" d="M18 21h28v35H18Z"/>
    <path fill="var(--shade)" d="M36 22h9v31h-9Z"/>
    <path fill="var(--shine)" d="M16 48h32v5H16Z"/>
    <path fill="var(--red)" stroke="var(--rim)" d="M16 22 14 6l10 8 8-10 8 10 10-8-2 16Z"/>
    <path fill="var(--gold)" d="M15 21h34v6H15Zm17 8 8 8-8 8-8-8Z"/>
    <path fill="var(--shine)" d="m32 29 8 8H24Z"/>`,
  astun:`<g transform="rotate(-31 32 32)">
    <path fill="var(--gold)" stroke="var(--rim)" fill-rule="evenodd"
      d="M25 3v13l7 4 7-4V3l8 8v12l-9 7v12a10 10 0 1 1-12 0V30l-9-7V11ZM32 45a5 5 0 1 0 .1 0Z"/>
    <path fill="var(--shine)" d="M19 12l4-5v11l9 5-7 2-6-4Z"/>
    <path fill="var(--shade)" d="M30 27h4v13h-4Z"/>
  </g>`,
  airport:`<g transform="rotate(34 32 32)">
    <path fill="var(--red)" stroke="var(--rim)" d="M4 20h56v12H4ZM19 46h26v8H19Z"/>
    <path fill="var(--shine)" d="M8 20h5v12H8ZM51 20h5v12h-5Z"/>
    <path fill="var(--gold)" stroke="var(--rim)" d="M32 3q12 7 2 55h-4Q20 10 32 3Z"/>
    <path fill="var(--ink)" d="M26 19q6-7 12 0l-1 10H27Z"/>
    <path fill="var(--ice)" d="M27 19q5-6 10 0l-1 3h-8Z"/>
  </g>`,
  saebol:`
    <path fill="var(--pearl)" stroke="var(--rim)"
      d="M32 53 5 35q-4-9 4-12 0-8 8-8 2-8 10-5 5-6 10 0 8-3 10 5 8 0 8 8 8 3 4 12Z"/>
    <path fill="var(--ice)" d="M9 23 28 44 18 16 32 43 27 10h10l-5 33 15-27-11 28 19-21-14 25H23Z"/>
    <circle fill="var(--gold)" stroke="var(--rim)" cx="32" cy="46" r="10"/>
    <circle fill="var(--shine)" cx="29" cy="43" r="4"/>`,
}

// The colours of roam-collection.css, for a picture that stands alone.
const paints:Record<string,string>={gold:'#ffca26',rim:'#7a4a00',shine:'#fffad9',shade:'#cc7115',red:'#ff4531',ruby:'#c32041',mint:'#45edbb',wood:'#f29336',ice:'#86d9f9',pearl:'#f5feff',ink:'#1c3149'}
const drawn=new Map<string,string>()
/** The keepsake of a zone as a picture of its own: for the badge over the chest it lies in. */
export function prizePicture(zone:string) {
  let picture=drawn.get(zone)
  if(!picture)drawn.set(zone,picture='<svg viewBox="0 0 64 64" stroke-width="2" stroke-linejoin="round">'+
    (carvings[zone]??'').replace(/var\(--(\w+)\)/g,(_,name:string)=>paints[name]??'#fff')+'</svg>')
  return picture
}

const prizes=roamFinds.filter(f=>f.kind==='treasure')

export function roamCollection(parent:HTMLElement,discoveries:RoamDiscoveries,motion:boolean) {
  const strip=document.createElement('aside')
  strip.className='roam-collection'
  const slots=prizes.map(find=>{
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
    svg.setAttribute('viewBox','0 0 64 64')
    svg.setAttribute('role','img')
    svg.innerHTML=carvings[find.zone]+`<path class="roam-glint" d="m56 -1 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/>`
    strip.appendChild(svg)
    const place=roamZones.find(zone=>zone.id===find.zone)!.name
    return {find,svg,place}
  })

  // Restore silently, then animate only the slot that changed.
  let previous=-1
  function refresh(){
    const count=discoveries.count
    if(count===previous)return
    for(const {find,svg,place} of slots){
      const found=!discoveries.available(find)
      if(previous>=0 && svg.hasAttribute('data-found')===found)continue
      const state=found?tr('Collected','Komið í safnið'):tr('Still hidden','Enn í felum')
      if(motion && found && previous>=0)svg.classList.add('just-found')
      svg.toggleAttribute('data-found',found)
      svg.setAttribute('aria-label',roamFindName(find)+' · '+place+' · '+state)
    }
    previous=count
    strip.setAttribute('aria-label',tr('Treasures','Fjársjóðir')+' · '+count+tr(' of ',' af ')+discoveries.total)
  }
  refresh()
  parent.appendChild(strip)
  /** The middle of a slot in the picture, -1 to 1 both ways. */
  function slot(zone:string) {
    const svg=slots.find(s=>s.find.zone===zone)?.svg,at=svg?.getBoundingClientRect(),all=parent.getBoundingClientRect()
    return at&&all.width&&all.height?{x:(at.left+at.width/2-all.left)/all.width*2-1,y:1-(at.top+at.height/2-all.top)/all.height*2}:undefined
  }
  return {refresh,slot}
}
