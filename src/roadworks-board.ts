import type { FieldContext } from './field'
import type { Drive } from './types'
import { tr } from './i18n'
import { storyCast } from './story-book'
import { handset, hostCall } from './handset'
import { storyPortrait } from './story-portraits'
import { roadJobs, type RoadworksPlay } from './roadworks-play'
import { workStations } from './roadworks-site'
import type { MachineKind } from './roadworks-machines'
import { assistive } from './hud-things'

// The same side views appear on the job board and the helper's control.
export function roadMachineIcon(kind:MachineKind) {
  const wheel=(x:number,r=6)=>'<circle cx="'+x+'" cy="35" r="'+r+'" fill="#12263b"/><circle cx="'+x+'" cy="35" r="'+(r*.45)+'" fill="#bdebf1"/>'
  const track='<rect x="5" y="30" width="36" height="11" rx="5" fill="#14283e"/><path d="M11 35.5h24" stroke="#c0dee6" stroke-dasharray="3 2" stroke-width="4"/>'
  const cab='<path fill="#14314b" d="M18 29V12h14l6 17Z"/><path fill="#bdebf1" d="M22 23v-8h8l3 8Z"/>'
  let body:string
  if(kind==='tracked'||kind==='wheeled')body=(kind==='tracked'?track:wheel(12)+wheel(32))+cab+
    '<path d="M4 29v-9h14v6h16L47 4l12 22-3 2-10-15-8 17Z"/><path d="m59 23 5 13-16 3 7-12Z"/>'
  else if(kind==='truck'||kind==='hauler')body=
    '<path d="M7 14h29l3-4h4l-5 17H11Z" transform="rotate('+(kind==='hauler'?-13:0)+' 11 27)"/>'+
    '<path d="M8 27h33V13h12l8 11v9H8Z"/><path fill="#a9e3ef" d="M45 22v-6h6l5 6Z"/>'+
    wheel(15)+wheel(28)+wheel(51,kind==='hauler'?8:6)
  else body=cab+(kind==='roller'?wheel(15,8)+'<path d="M5 18h16v8h25l4 7H6Z"/><circle cx="48" cy="31" r="11" fill="#688299"/><circle cx="48" cy="31" r="6"/>':
    track+'<path d="M4 29V18h15v6h23v6Zm34 1 17 4V20h6l-1 13 5 7H51v-4l-13-2Z"/>')
  return '<svg aria-hidden="true" viewBox="0 0 68 46" fill="#ffba35" stroke="#08192d" stroke-width="2" stroke-linejoin="round">'+body+'</svg>'
}
const star='<svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" d="m12 1 3.4 7 7.6 1.1-5.5 5.4 1.3 7.7L12 18.6l-6.8 3.6 1.3-7.7L1 9.1 8.6 8Z"/></svg>'
const check='<svg aria-hidden="true" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="4" d="m3 12 6 6L21 6"/></svg>'
function text(el:HTMLElement,value:string){
  if(el.textContent!==value)el.textContent=value
}

export class WorkBoard {
  private readonly root=document.createElement('div')
  private readonly ui
  private step=-1
  private lastLine=''
  private lastMarks=''
  private pedal=false
  private tap=false
  private release=()=>{this.pedal=this.tap=false}

  constructor(private ctx:FieldContext,advance:()=>void,private confirm:()=>string) {
    const root=this.root
    root.className='roadworks'
    root.innerHTML=`
      <div class="rw-board">
        <span data-machine></span>
        <div><small data-jobs aria-hidden="true"></small><span class="${assistive}" data-step></span><b></b></div>
        <div data-stops role="img"></div>
      </div>
      <div class="rw-voice">
        <div data-face></div>
        <div role="status" aria-atomic="true"><b></b><p></p></div>
        <button data-act="roadworks-advance"><kbd></kbd><span></span></button>
      </div>
      <div class="rw-tools">
        <button data-drive><kbd></kbd>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" d="M12 1 2 12h6v10h8V12h6Z"/></svg><span></span>
        </button>
        <button data-help><kbd></kbd>${star}<span></span><i></i></button>
      </div>`
    const el=(selector:string)=>root.querySelector<HTMLElement>(selector)!
    this.ui={icon:el('[data-machine]'),name:el('.rw-board b'),step:el('[data-step]'),jobs:el('[data-jobs]'),marks:el('[data-stops]'),
      face:el('[data-face]'),who:el('.rw-voice b'),line:el('p'),next:el('.rw-voice button'),
      confirm:el('.rw-voice kbd'),button:el('.rw-voice span'),drive:el('[data-drive]'),help:el('[data-help]'),
      go:el('[data-drive] span'),job:el('[data-help] span'),throttle:el('[data-drive] kbd'),
      item:el('[data-help] kbd'),bar:el('[data-help] i')}
    this.ui.next.addEventListener('click',advance)
    this.ui.drive.addEventListener('pointerdown',e=>{
      this.ui.drive.setPointerCapture(e.pointerId)
      this.pedal=true
    })
    this.ui.drive.addEventListener('lostpointercapture',()=>{this.pedal=false})
    this.ui.help.addEventListener('click',()=>{this.tap=true})
    window.addEventListener('blur',this.release)
    ctx.hud.appendChild(root)
  }
  controls(input:Drive):Drive {
    if(!this.tap&&!this.pedal)return input
    const mixed={...input,throttle:this.pedal?1:input.throttle,item:this.tap||input.item}
    this.tap=false
    return mixed
  }
  update(play:RoadworksPlay){
    const {root,ui}=this
    if(root.dataset.phase!==play.phase)root.dataset.phase=play.phase
    if(play.phase==='done')return
    if(this.step!==play.step){
      this.step=play.step
      ui.icon.innerHTML=roadMachineIcon(play.job.kind)
      text(ui.name,play.job.name)
      text(ui.step,tr('Machine','Vél')+' '+(play.step+1)+' / '+roadJobs.length)
      // The six machines in a row: the finished ones lit, this one raised.
      ui.jobs.innerHTML=roadJobs.map((job,i)=>'<i class="'+(i<play.step?'past':i===play.step?'now':'')+'">'+
        roadMachineIcon(job.kind)+'</i>').join('')
    }
    if(play.phase!=='drive'){
      const line=play.line
      if(this.lastLine!==line.text){
        this.lastLine=line.text
        ui.face.innerHTML=storyPortrait(line.speaker)+handset(hostCall('roadworks',play.phase,Number(play.lastLine)))
        text(ui.who,storyCast[line.speaker].name)
        text(ui.line,line.text)
      }
      text(ui.confirm,this.confirm())
      text(ui.button,play.lastLine?play.phase==='intro'?tr('Let’s go!','Af stað!'):tr('Finish','Ljúka'):tr('Next','Áfram'))
      return
    }
    const state=play.sparkle?'success':play.work?'working':play.ready?'ready':'drive'
    if(root.dataset.state!==state)root.dataset.state=state
    if(root.hasAttribute('data-helper')!==play.assisted)root.toggleAttribute('data-helper',play.assisted)
    const stamp=play.count+'-'+play.step
    if(this.lastMarks!==stamp) {
      this.lastMarks=stamp
      const count=play.count-play.step*3
      ui.marks.innerHTML=workStations.map((_,i)=>'<i>'+(i<count?(play.stars&(1<<(play.step*3+i))?star:check):'')+'</i>').join('')
      ui.marks.setAttribute('aria-label',tr('Spots repaired','Loknir verkþættir')+' '+count+' / 3')
    }
    text(ui.throttle,this.ctx.hint?.('throttle')||'W')
    text(ui.item,this.ctx.hint?.('item')||'V')
    text(ui.go,tr('Hold to drive','Haltu inni og aktu'))
    text(ui.job,play.sparkle?tr('Well done!','Vel gert!'):play.assisted&&!play.work?tr('Ready!','Tilbúið!'):play.job.action)
    ui.bar.style.transform='scaleX('+play.work+')'
  }
  dispose(){
    window.removeEventListener('blur',this.release)
    this.root.remove()
  }
}

// The closing line on the finish card: one star per helper star, no count.
export function roadworksSummary(stars:number) {
  const total=stars.toString(2).replaceAll('0','').length
  return tr('Road 624 is open again!','Vegur 624 er opinn á ný!')+(total?'\n'+tr('Helper stars','Hjálparstjörnur')+' '+'★'.repeat(total):'')
}
