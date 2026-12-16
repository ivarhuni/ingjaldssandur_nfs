import type { FieldContext } from './field'
import { decimal, tr } from './i18n'
import { atlasIds, atlasPicture, atlasPlace, type AtlasId } from './story-atlas'
import type { ValleyRoute } from './valley-sites'
import { assistive, lightRow, nearPips, thingRow } from './hud-things'

const arrow='<svg aria-hidden="true" viewBox="0 0 40 40"><path d="M20 3 36 33 20 26 4 33Z" fill="#fff" stroke="#081c30" stroke-width="3.4" stroke-linejoin="round"/></svg>'

// The valley drive's HUD: the next stop, an arrow with pips that go out as
// it nears, and one star slot per map activity.
export function valleyPanel(ctx:FieldContext,route:ValleyRoute,done:readonly AtlasId[],confirm:()=>string,enter:(id:AtlasId)=>void) {
  const root=document.createElement('div')
  root.className='valley-drive'
  root.innerHTML=`<div class="valley-target" role="status"><span></span><div><small></small><b></b></div></div>
    <div class="valley-pointer"><span>${arrow}</span><b></b><em aria-hidden="true">${thingRow(0,5,'')}</em><small class="${assistive}"></small></div>
    <div class="valley-stamps"><span aria-hidden="true">${thingRow(atlasIds.filter(id=>done.includes(id)).length,atlasIds.length,'')}</span>
      <b class="${assistive}">${done.length} / ${atlasIds.length}</b></div>
    <div class="valley-hints">
      <span><kbd></kbd>${tr('Hold for guidance','Haltu inni til að fá leiðsögn')}</span>
      <span><kbd></kbd>${tr('Next stop','Næsti staður')}</span>
      <span><kbd></kbd>${tr('Back to route','Á leiðina')}</span>
    </div>
    <div class="valley-invite" hidden><div></div><button class="valley-play"><kbd></kbd><span></span></button></div>`
  const el=(s:string)=>root.querySelector<HTMLElement>(s)!
  const title=el('.valley-target b'),site=el('.valley-target small'),picture=el('.valley-target span')
  const pointer=el('.valley-pointer span'),here=el('.valley-pointer b'),near=el('.valley-pointer em'),metres=el('.valley-pointer small')
  let lit=-1
  const invite=el('.valley-invite'),options=el('.valley-invite div'),activity=el('.valley-play span')
  const enterKey=el('.valley-play kbd'),hints=el('.valley-hints')
  const keys=hints.querySelectorAll('kbd')
  let previous:AtlasId|undefined,selected:AtlasId|undefined
  const text=(el:HTMLElement,value:string)=>{if(el.textContent!==value)el.textContent=value}
  el('.valley-play').addEventListener('click',()=>enter(route.selected))
  ctx.hud.appendChild(root)
  return {
    update(){
      const arrived=route.nearby===route.goal
      const display=arrived?route.selected:route.target
      if(previous!==display) {
        previous=display
        const place=atlasPlace(previous)
        title.textContent=place.title
        site.textContent=place.site
        picture.innerHTML=atlasPicture(previous)
      }
      pointer.classList.toggle('arrived',arrived)
      pointer.style.transform=arrived?'':'rotate('+route.bearing+'rad)'
      // Pips under the arrow go out as the stop nears; the number is for
      // screen readers. On arrival the pips give way to one visible word,
      // announced once.
      text(here,arrived?tr('Here!','Komin!'):'')
      text(metres,arrived?'':route.remaining>999?decimal(route.remaining/1000,1)+' km':Math.round(route.remaining)+' m')
      if(near.hidden!==arrived)near.hidden=arrived
      const pips=nearPips(route.remaining)
      lit=lightRow(near,pips,lit)
      const nearby=route.nearby
      invite.hidden=!nearby
      hints.hidden=!!nearby
      if(!nearby) {
        selected=undefined
        text(keys[0],ctx.hint?.('throttle')??'↑')
        text(keys[1],ctx.hint?.('item')??'V')
        text(keys[2],ctx.hint?.('reset')??'R')
        return
      }
      const key=confirm(),helper=ctx.hint?.('item')
      text(enterKey,helper && helper!==key?key+' / '+helper:key)
      if(selected===route.selected)return
      selected=route.selected
      const place=atlasPlace(selected)
      activity.textContent=place.title
      options.innerHTML=nearby.ids.map(id=>
        `<button data-valley="${id}" aria-label="${atlasPlace(id).title}" aria-pressed="${id===selected}">
          ${atlasPicture(id)}${done.includes(id)?'<i>★</i>':''}</button>`).join('')
      options.querySelectorAll('button').forEach((button,i)=>button.addEventListener('click',()=>enter(nearby.ids[i])))
      options.classList.toggle('many',route.grouped)
    },
    dispose(){root.remove()},
  }
}
