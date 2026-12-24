import type { FieldContext } from './field'
import { tr } from './i18n'
import { tracks } from './tracks'
import { road624 } from './road-624'
import type { RoamDrive } from './roam-drive'
import type { RoamRides } from './roam-rides'
import { roamFindName, type RoamDiscoveries, type RoamFind } from './roam-discoveries'
import { prizePicture, roamCollection } from './roam-collection'
import { GoSign, KeySign } from './key-sign'
import './roam.css'

const places=tracks.map(t=>({
  name:t.name, x:(t.lon-road624.lon)*45400, z:(road624.lat-t.lat)*111500,
}))

function location(x:number,z:number) {
  let label=z>3000 ? 'Sandsheiði' : 'Ingjaldssandur'
  let nearest=290**2
  for(const place of places) {
    const d=(place.x-x)**2+(place.z-z)**2
    if(d<nearest) {nearest=d;label=place.name}
  }
  return label
}

const art=(inside:string)=>`<svg viewBox="0 0 80 68" aria-hidden="true">${inside}</svg>`
const farm=art(`<path fill="#accfdf" d="M1 43 19 16l10 11L45 4l30 39Z"/>
  <path fill="#fff" d="M34 20 45 4l12 16-9-4-6 5-4-4Z"/>
  <path fill="#96c84b" d="M2 58Q8 37 76 34L63 59Z"/>
  <path fill="white" d="M21 35h43v23H21Z"/><path fill="#40c982" stroke="#17394c" stroke-width="3" d="M14 36 30 23h25l15 13Z"/>
  <path fill="#17394c" d="M26 40h7v7h-7ZM50 40h8v7h-8ZM38 42h8v16h-8Z"/>`)
function bike(six:boolean) {
  const wheels=six?[13,39,65]:[17,63]
  return art(`<path d="M6 39v-12h30l9 6 9-9h12l9 13-20 10H25Z" fill="${six?'#ffc532':'#32ddfb'}" stroke="#ecffff" stroke-width="3"/>
    <path d="M34 26h12M60 24l-5-10h-9" stroke="#eaffff" stroke-width="5" fill="none"/>
    <path d="M66 28h7l3 6h-7Z" fill="#fff8a5"/>
    ${wheels.map(x=>`<circle cx="${x}" cy="47" r="11" fill="#152034" stroke="#e5f4ff" stroke-width="3"/>
      <circle cx="${x}" cy="47" r="4.5" fill="#b7cedb"/>`).join('')}`)
}
const car=art(`<path d="M4 46V34l12-5 11-13h27l12 14 10 4v12Z" fill="#e23b3b" stroke="#ecffff" stroke-width="3"/>
  <path d="M23 29l8-9h9v9ZM44 20h8l8 9H44Z" fill="#152034"/>
  ${[21,59].map(x=>`<circle cx="${x}" cy="47" r="9" fill="#152034" stroke="#e5f4ff" stroke-width="3"/>`).join('')}`)
/** What one gets into with the key: a loan at its station, one's own car from a loan. */
const rides={car,quad:bike(false),six:bike(true)}
/** The keepsake is out of its chest and in its slot after this many seconds, and its name stands so long. */
const landing=1.5,plate=3

/** Place, treasures, and one key at a time. Nothing else. */
export function roamPanel(ctx:FieldContext,riding:RoamRides,discoveries:RoamDiscoveries) {
  const hud=document.createElement('div')
  hud.className='roam-hud'
  hud.innerHTML=`
    <section class="roam-north">
      <div class="roam-place">${farm}<div><small>${tr('Free Roam','Frjáls akstur')}</small><b data-place></b></div></div>
      <div class="roam-prize" role="status" hidden><i></i><b></b></div>
    </section>`
  const motion=ctx.motion!==false
  const collection=roamCollection(hud,discoveries,motion)
  ctx.hud.appendChild(hud)
  const el=(s:string)=>hud.querySelector<HTMLElement>(s)!
  const place=el('[data-place]')
  const prize=el('.roam-prize'),icon=el('.roam-prize i'),title=el('.roam-prize b')
  const sign=new KeySign(ctx),go=new GoSign()
  let remaining=0,flying=0,lastX=Infinity,lastZ=Infinity
  return {
    /** Where the slot of a treasure lies in the picture, for the keepsake on its way there. */
    slot:(find:Pick<RoamFind,'zone'>)=>collection.slot(find.zone),
    update(dt:number,run:RoamDrive,find?:RoamFind,afloat=false) {
      if(Math.abs(run.x-lastX)+Math.abs(run.z-lastZ)>12) {
        lastX=run.x
        lastZ=run.z
        const here=location(run.x,run.z)
        if(place.textContent!==here)place.textContent=here
      }
      // A ride beside him while he stands, or else the key that makes it go.
      const next=!afloat&&riding.nearby?riding.offer:undefined
      const gas=go.update(dt,run.speed,afloat)
      if(next)sign.update(dt,ctx.hint?.('item')??'V',rides[next] as `<svg${string}`)
      else sign.update(dt,gas?ctx.hint?.('throttle')??'W':undefined)

      if(find?.kind==='treasure') {
        remaining=plate
        flying=motion?landing:0
        if(!flying)collection.refresh()
        icon.innerHTML=prizePicture(find.zone)
        title.textContent=roamFindName(find)
        prize.hidden=false
        if(motion)prize.animate?.([{opacity:0,transform:'translateX(-4%)'},{opacity:1,transform:'none'}],
          {duration:220,easing:'ease-out'})
      } else {
        if(remaining>0 && (remaining-=dt)<=0)prize.hidden=true
        if(flying>0 && (flying-=dt)<=0)collection.refresh()
      }
    },
    dispose(){sign.dispose();hud.remove()},
  }
}
