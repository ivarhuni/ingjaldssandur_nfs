import type { FieldContext, FieldMode } from './field'
import { tr } from './i18n'
import { storyPortrait } from './story-portraits'
import { storyCast } from './story-book'
import { flockSize, fold, ShepherdPlay } from './shepherd-play'
import { shepherdWorld } from './shepherd-world'
import type { Drive } from './types'
import './shepherd.css'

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

function flightPanel(ctx:FieldContext,play:ShepherdPlay,advance:()=>void,confirm:()=>string) {
  const root=document.createElement('div')
  const hint=(key:Parameters<NonNullable<FieldContext['hint']>>[0],fallback:string)=>ctx.hint?.(key)??fallback
  root.className='story-hud shepherd-hud'
  root.innerHTML=`<div class="story-task" role="status">
      <span data-picture>${lamb}</span>
      <div><small></small><b data-task></b><span data-track>${'<i></i>'.repeat(flockSize)}</span></div>
    </div>
    <div class="story-compass" role="img">
      <span data-pointer><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3 36 33 20 26 4 33Z" fill="#fff" stroke="#081c30" stroke-width="3.4" stroke-linejoin="round"/></svg></span>
      <b></b>
    </div>
    <div class="shepherd-total">${lamb}<b></b></div>
    <div class="shepherd-controls">
      <span><kbd></kbd><b></b></span>
      <span>${bell}<kbd></kbd><b></b><i></i></span>
      <span><kbd></kbd><b></b></span>
      <span><kbd></kbd><b></b></span>
      <span><kbd></kbd><b></b></span>
    </div>
    <div class="shepherd-alt"><b></b><span></span></div>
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
  const altitude=el('.shepherd-alt b'),speed=el('.shepherd-alt span')
  const voice=el('p'),confirmKey=el('button kbd'),next=el('button span')
  const marks=Array.from(root.querySelectorAll<HTMLElement>('[data-track] i'))
  el('button').addEventListener('click',advance)
  function update() {
    const {phase,round,drone:d,free,found,herding,safe}=play
    if(phase==='done')return
    if(root.dataset.phase!==phase)root.dataset.phase=phase
    write(total,safe+' / '+flockSize)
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
    write(title,free?tr('Free flight','Frjálst flug'):tr('Flock ','Hópur ')+(celebrating?round:round+1)+' / 3')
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
    compass.setAttribute('aria-label',(home?tr('Pen','Rétt'):tr('Target','Markmið'))+' · '+metres)
    write(altitude,tr('Height','Hæð')+' '+Math.round(d.altitude)+' m')
    write(speed,Math.round(Math.hypot(d.vx,d.vz)*3.6)+' km/h')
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

export class Shepherd implements FieldMode {
  readonly play
  private readonly draw
  private readonly hud
  private disposed=false
  get phase(){return this.play.phase}

  constructor(private readonly ctx:FieldContext,resume:boolean,confirm:()=>string) {
    this.play=new ShepherdPlay(resume)
    this.draw=shepherdWorld(ctx,this.play)
    this.hud=flightPanel(ctx,this.play,()=>this.advance(),confirm)
    this.draw(0)
    this.hud.update()
  }
  advance() {
    if(this.disposed||this.phase==='done')return
    this.play.advance()
    if(this.play.phase==='done') {
      this.ctx.end(tr('All nine sheep are safe in the pen.','Allar níu kindurnar komnar í réttina.'),flockSize)
    } else this.hud.update()
  }
  update(dt:number,input:Drive) {
    if(this.disposed||this.phase==='done')return
    const {play,ctx}=this
    const {safe,round,found,pulse}=play
    play.update(dt,input)
    if(play.round!==round)ctx.trick?.(2,1,0)
    else if(play.safe!==safe)ctx.chime?.(660+play.safe*44)
    else if(play.pulse>pulse)ctx.chime?.(880)
    else if(!found&&play.found)ctx.chime?.(554)
    this.draw(dt)
    this.hud.update()
  }
  dispose() {
    this.disposed=true
    this.hud.dispose()
    // Stage retires the complete field and its shared resources.
  }
}
