import { MathUtils, Vector3 } from 'three'
import type { FieldContext, FieldMode } from './field'
import type { Drive } from './types'
import { tr } from './i18n'
import { storyCast } from './story-book'
import { handset, hostCall } from './handset'
import { storyPortrait } from './story-portraits'
import { roadJobs, RoadworksPlay } from './roadworks-play'
import { RoadworksSite, workLanes, workStations } from './roadworks-site'
import { makeRoadMachine, type MachineKind } from './roadworks-machines'
import './roadworks.css'

export { readRoadworks, roadworksTitle } from './roadworks-play'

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

class WorkBoard {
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
        <div><small></small><b></b></div>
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
    this.ui={icon:el('[data-machine]'),name:el('.rw-board b'),step:el('small'),marks:el('[data-stops]'),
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

export class Roadworks implements FieldMode {
  readonly play:RoadworksPlay
  private readonly machines
  private readonly site
  private readonly board
  private readonly rig={x:0,z:0,yaw:0,speed:0}
  private readonly aim=new Vector3()
  private readonly eye=new Vector3()
  private readonly frame
  private ended=false
  private crop=0
  private lastStep=-1

  constructor(private readonly ctx:FieldContext,resume:boolean,confirm:()=>string){
    this.play=new RoadworksPlay({stations:workStations,lanes:workLanes},resume)
    this.site=new RoadworksSite(ctx)
    this.machines=roadJobs.map(job=>makeRoadMachine(job.kind))
    for(const machine of this.machines)ctx.root.add(machine.root)
    this.frame=ctx.track.at(this.play.station)
    this.board=new WorkBoard(ctx,()=>this.advance(),confirm)
    this.draw(0)
  }
  get phase(){return this.play.phase}
  advance(){
    if(this.ended)return
    this.play.advance()
    if(this.phase==='done'){
      this.ended=true
      const total=this.play.stars.toString(2).replaceAll('0','').length
      const bonus=total?'\n'+tr('Helper stars','Hjálparstjörnur')+' '+total+' / 18':''
      this.ctx.end(tr('Road 624 is open again!','Vegur 624 er opinn á ný!')+bonus,this.play.count)
    } else this.board.update(this.play)
  }
  private draw(dt:number){
    const {play,ctx,rig,frame}=this
    ctx.track.at(play.station,frame)
    const {position,forward,right}=frame
    position.addScaledVector(right,play.lateral)
    const {x,z}=position
    const h=ctx.ground(x,z)
    const yaw=Math.atan2(forward.x,-forward.z)+play.steer*.105
    const fx=Math.sin(yaw),fz=-Math.cos(yaw)
    const pitch=Math.atan2(ctx.ground(x+fx*1.85,z+fz*1.85)-ctx.ground(x-fx*1.85,z-fz*1.85),3.7)
    const bank=Math.atan2(ctx.ground(x-fz,z+fx)-ctx.ground(x+fz,z-fx),2)
    Object.assign(rig,{x,z,yaw,speed:play.speed})
    this.site.update(dt,play.step,play.target,play.work,rig)
    for(let i=0;i<this.machines.length;i++)this.machines[i].root.visible=i===play.step
    const model=this.machines[play.step]
    model.root.position.set(x,h+.02,z)
    model.root.rotation.set(pitch,-yaw,bank,'YXZ')
    model.update(dt,play.speed,play.steer,play.work,play.load)
    this.board.update(play)

    // See the working edge of the bucket, tailgate, blade or drum. Keep the
    // camera fixed relative to the road when reduced motion is selected.
    const digger=play.step<2,tipper=play.step===2||play.step===3
    const welcome=play.phase==='intro',finished=play.phase==='outro'
    const crop=ctx.motion===false?.73:1-MathUtils.smoothstep(play.remaining,0,7)
    if(this.lastStep!==play.step||!dt)this.crop=crop
    else this.crop+=(crop-this.crop)*-Math.expm1(-dt*4.6)
    this.lastStep=play.step
    const close=this.crop
    const angle=finished?-2.73:welcome?1.04:digger?.68+.54*close:tipper?-.47-.65*close:-.62-.71*close
    const reach=finished?16:tipper?12.4:digger?10:9.1
    const rise=finished?9.5:tipper?6.9:digger?5.45:5
    const lead=finished?-4.25:welcome?2.1:tipper?2.5-3.2*close:digger?3.65-2.26*close:3.35-1.9*close
    const behind=reach*Math.cos(angle),side=reach*Math.sin(angle)
    const ex=x-forward.x*behind+right.x*side,ez=z-forward.z*behind+right.z*side
    this.eye.set(ex,Math.max(ctx.ground(ex,ez)+2.8,h+rise),ez)
    const lift=finished?-.75:welcome?.14:tipper?1.5+.81*close:1.02
    this.aim.set(x+forward.x*lead,h+lift,z+forward.z*lead)
    ctx.draw(this.eye,this.aim,finished?51:48,dt,undefined,play.speed)
  }
  update(dt:number,input:Drive){
    if(this.ended)return
    const {play,ctx}=this
    const previous=play.count,help=play.assisted
    const controls=this.board.controls(input)
    play.update(dt,controls)
    if(!help&&play.assisted)ctx.chime?.(523)
    if(play.count>previous) {
      ctx.chime?.([587,698,880][play.target])
      if(play.target===2)ctx.trick?.(0,.85,0)
    }
    const power=play.phase==='drive'?(play.work>0&&play.work<1?.68:.4*controls.throttle):0
    ctx.motor?.(dt,play.speed,power,false,0,false)
    this.draw(dt)
  }
  dispose(){
    this.ended=true
    this.board.dispose()
    this.site.dispose()
    // Stage.stop retires every rig and its shared materials with the field.
    for(const model of this.machines)model.root.visible=false
  }
}
