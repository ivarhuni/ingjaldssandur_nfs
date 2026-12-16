import type { FieldContext } from './field'
import { tr } from './i18n'
import { storyPortrait } from './story-portraits'
import { storyCast } from './story-book'
import { flockSize, fold, type ShepherdPlay } from './shepherd-play'
import { assistive, heightPips, lightRow, nearPips, pacePips, thingRow } from './hud-things'

const lamb=`<svg aria-hidden="true" viewBox="0 0 48 44">
  <g stroke="#061529" stroke-width="2" stroke-linejoin="round">
    <path fill="#f9c591" d="M14 17Q3 13 2 18q2 11 13 7m19-8q11-4 12 1-2 11-13 7"/>
    <path fill="#ffe5bc" d="M11 15Q8 40 24 41q16-1 13-26"/>
    <path fill="white" d="M8 17C2 12 8 4 14 6Q18 0 24 4Q31 0 35 7C45 6 44 20 35 18Q30 23 24 18Q18 23 13 18Z"/>
    <path d="M21 32l3 2 3-2" fill="none" stroke-linecap="round"/>
  </g><g fill="#12213a"><ellipse cx="17" cy="25" rx="2" ry="2.8"/><ellipse cx="31" cy="25" rx="2" ry="2.8"/></g>
</svg>`
const bell=`<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
  <path d="M13 7a3 3 0 1 1 6 0M7 16a9 9 0 0 1 18 0l3 7H4ZM13 26q3 5 6 0M3 6 1 12m28-6 2 6"/>
</svg>`
function write(el:HTMLElement,text:string) {
  if(el.textContent!==text)el.textContent=text
}

export function shepherdPanel(ctx:FieldContext,play:ShepherdPlay,advance:()=>void,confirm:()=>string) {
  const root=document.createElement('div')
  const hint=(key:Parameters<NonNullable<FieldContext['hint']>>[0],fallback:string)=>ctx.hint?.(key)??fallback
  root.className='story-hud shepherd-hud'
  root.innerHTML=`<div class="story-task" role="status">
      <span data-picture>${lamb}</span>
      <div><small></small><em data-rounds aria-hidden="true"></em><span class="${assistive}" data-round></span><b data-task></b><span data-track>${'<i></i>'.repeat(flockSize)}</span></div>
    </div>
    <div class="story-compass" role="img">
      <span data-pointer><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3 36 33 20 26 4 33Z" fill="#fff" stroke="#081c30" stroke-width="3.4" stroke-linejoin="round"/></svg></span>
      <span data-near aria-hidden="true">${thingRow(0,5,'')}</span>
      <b class="${assistive}"></b>
    </div>
    <div class="shepherd-total">${lamb}<span data-safe aria-hidden="true">${thingRow(0,flockSize,'')}</span><b class="${assistive}"></b></div>
    <div class="shepherd-controls">
      <span><kbd></kbd><b></b></span>
      <span>${bell}<kbd></kbd><b></b><i></i></span>
      <span><kbd></kbd><b></b></span>
      <span><kbd></kbd><b></b></span>
      <span><kbd></kbd><b></b></span>
    </div>
    <div class="shepherd-alt"><b>${tr('Height','Hæð')}</b><em data-high aria-hidden="true">${thingRow(0,5,'')}</em>
      <small class="${assistive}" data-altitude></small><span><em data-pace aria-hidden="true">${thingRow(0,5,'')}</em><small class="${assistive}" data-speed></small></span></div>
    <div class="story-voice">
      <div data-face>${storyPortrait('kristjan')}</div>
      <div class="story-words" role="status" aria-atomic="true"><b>${storyCast.kristjan.name}</b><p></p></div>
      <button data-act="story-advance"><kbd></kbd><span></span> ›</button>
    </div>`
  ctx.hud.appendChild(root)
  const el=(s:string)=>root.querySelector<HTMLElement>(s)!
  const task=el('[data-task]'),title=el('small'),total=el('.shepherd-total b')
  const compass=el('.story-compass'),pointer=el('[data-pointer]'),distance=el('.story-compass b')
  const controls=Array.from(root.querySelectorAll<HTMLElement>('.shepherd-controls span'),
    span=>({key:span.querySelector('kbd')!,label:span.querySelector('b')!}))
  const call=el('.shepherd-controls i')
  const altitude=el('[data-altitude]'),speed=el('[data-speed]')
  const rounds=el('[data-rounds]'),roundText=el('[data-round]'),near=el('.story-compass [data-near]'),flock=el('[data-safe]')
  const high=el('[data-high]'),pace=el('.shepherd-alt [data-pace]')
  let lit={near:-1,high:-1,pace:-1,safe:-1,round:''}
  const voice=el('p'),confirmKey=el('button kbd'),next=el('button span')
  const marks=Array.from(root.querySelectorAll<HTMLElement>('[data-track] i'))
  el('button').addEventListener('click',advance)
  function update() {
    const {phase,round,drone:d,free,found,herding,safe}=play
    if(phase==='done')return
    if(root.dataset.phase!==phase)root.dataset.phase=phase
    write(total,safe+' / '+flockSize)
    lit.safe=lightRow(flock,safe,lit.safe,flockSize)
    if(phase!=='drive') {
      const intro=phase==='intro'
      write(title,intro?tr('Drone shepherds','Smalað með dróna'):tr('Everyone’s home!','Allt féð er komið heim!'))
      write(voice,intro?tr('Jói, Aron Máni! Can you find the sheep? Fly the drone behind them and guide them gently into the pen.',
        'Jói og Aron Máni! Finnið þið kindurnar? Fljúgið drónanum á bak við þær og rekið þær rólega inn í réttina.'):
        tr('All nine are safe. Look at that little black one, already nibbling the grass!',
        'Allar níu komnar í réttina. Sjáið þið litlu svörtu kindina? Hún er strax farin að bíta gras!'))
      write(confirmKey,confirm())
      write(next,intro?tr('Take off','Á loft!'):tr('Finish','Ljúka'))
      return
    }
    const celebrating=play.celebration>0
    root.toggleAttribute('data-free',free)
    // Three flocks as three marks: brought home, now, still out.
    const flockNow=celebrating?round:round+1
    write(title,free?tr('Free flight','Frjálst flug'):tr('Flock','Hópur'))
    write(roundText,free?'':tr('Flock ','Hópur ')+flockNow+' / 3')
    const marks3=free?'':Array.from({length:3},(_,i)=>'<i class="'+(i<flockNow-1||celebrating&&i<flockNow?'past':i===flockNow-1?'now':'')+'"></i>').join('')
    if(lit.round!==marks3){lit.round=marks3;rounds.innerHTML=marks3}
    write(task,free?tr('Explore Brekka','Skoðaðu Brekku'):
      celebrating?tr('Safe in the pen!','Komnar í réttina!'):
      herding?tr('Guide them home','Rektu þær heim'):
      found?tr('Fly behind them','Fljúgðu á bak við þær'):tr('Find the sheep','Finndu kindurnar'))
    const remaining=play.remaining
    marks.forEach((mark,i)=>{
      const style=i<safe?'past':i<safe+remaining?'now':''
      if(mark.className!==style)mark.className=style
    })
    const home=herding&&!free
    const range=home?Math.hypot(fold.x-d.x,fold.z-d.z):play.distance
    const dir=home?Math.atan2(fold.x-d.x,d.z-fold.z)-d.yaw:play.bearing
    pointer.style.transform='rotate('+dir+'rad)'
    const metres=Math.round(range)+' m'
    write(distance,metres)
    lit.near=lightRow(near,nearPips(range),lit.near)
    compass.setAttribute('aria-label',(home?tr('Pen','Rétt'):tr('Target','Markmið'))+' · '+metres)
    write(altitude,tr('Height','Hæð')+' '+Math.round(d.altitude)+' m')
    write(speed,Math.round(Math.hypot(d.vx,d.vz)*3.6)+' km/h')
    lit.high=lightRow(high,heightPips(d.altitude),lit.high)
    lit.pace=lightRow(pace,pacePips(Math.hypot(d.vx,d.vz),15),lit.pace)
    write(controls[0].key,hint('throttle','↑'))
    write(controls[0].label,free?tr('Fly','Fljúga'):tr('Hold to follow','Haltu inni til að fylgja'))
    write(controls[1].key,hint('item','X'))
    write(controls[1].label,tr('Bell','Bjalla'))
    if(free) {
      write(controls[2].key,hint('boost','Shift'))
      write(controls[2].label,tr('Climb','Hækka'))
      write(controls[3].key,hint('brake','↓'))
      write(controls[3].label,tr('Hover','Svif'))
    }
    write(controls[4].key,free?hint('reset','R'):hint('handbrake','␣'))
    write(controls[4].label,free?tr('Guide me','Vísa mér veginn'):tr('Free flight','Frjálst flug'))
    call.style.transform='scaleX('+play.pulse+')'
  }
  return {update,dispose:()=>root.remove()}
}
