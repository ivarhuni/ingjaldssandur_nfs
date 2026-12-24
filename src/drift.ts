import { Vector3 } from 'three'
import { hasTallCab, isTractor } from './cars'
import { makeVehicle } from './vehicle'
import { dressSagaCar } from './saga-dress'
import { Shadows } from './shadows'
import { driftBest, driftVenues, DriftRun, saveDrift } from './drift-run'
import { QuickReturn } from './rescue-race'
import { driftLine } from './drift-line'
import { driftCourse, driftWake } from './drift-course'
import type { FieldContext, FieldMode } from './field'
import type { Drive } from './types'
import { tr, isIcelandic } from './i18n'
import { dialOf } from './speedo'
import { rideGuide } from './way-ride'
import './drift.css'

export { driftBest, driftVenues } from './drift-run'

const english=new Intl.NumberFormat('en')
// Some Chromium builds silently fall back to English for is-IS.
function points(value:number) {
  const text=english.format(value)
  return isIcelandic()?text.replace(/[,.]/g,c=>c===','?'.':','):text
}
const two=(v:number)=>String(v).padStart(2,'0')

function instructions(ctx:FieldContext,run:DriftRun) {
  if(!run.started || run.speed<1) {
    const key=ctx.hint?.('throttle')
    return tr('Hold '+(key || 'throttle')+' · Steer to slide',
      (key?'Haltu '+key+' inni':'Gefðu í')+' · Beygðu til að drifta')
  }
  if(run.notice && run.elapsed<run.noticeUntil) {
    const {bonus,result,broke}=run.notice
    if(result==='linked') return tr('Drift gate +','Drift í hliði +')+points(bonus)
    if(result==='passed') return tr('Gate +','Hlið +')+points(bonus)
    if(broke) return tr('Missed · Chain broken','Framhjá · Keðjan slitnaði')
    return tr('Missed · Aim between the blue flags','Framhjá · Miðaðu milli bláu fánanna')
  }
  if(!run.hits && run.next>0 && run.next<run.gates.length)
    return tr('Pass a gate for full slide points','Hliðin gefa full stig')
  if(run.elapsed<2) return tr('Aim between the blue flags','Miðaðu milli bláu fánanna')
  if(!run.sliding && run.elapsed>4 && run.elapsed<8) {
    const key=ctx.hint?.('handbrake')
    return tr('Try '+(key || 'the handbrake')+' for a wider slide',
      'Prófaðu '+(key || 'handbremsuna')+' til að drifta meira')
  }
  return ''
}

function instruments(ctx:FieldContext,run:DriftRun,best:number) {
  const hud=document.createElement('div')
  hud.className='drift-hud'
  hud.innerHTML=`
    <div class="drift-score">
      <div><b data-score>0</b><strong data-combo>×1</strong></div>
      <div class="drift-chain"><i></i></div>
      <div data-goal>${tr('Target','Markmið')} ${points(run.venue.target)}</div>
    </div>
    <div class="drift-next">
      <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="6" stroke-linejoin="round">
        <path d="M4 24H42M25 7L42 24L25 41" />
      </svg>
      <div><span data-gate></span><b data-distance></b></div>
    </div>
    <div class="drift-progress">
      <span data-flags></span><div>${run.gates.map(()=>'<i></i>').join('')}</div>
      <span>${tr('Best','Met')} <strong>${best?points(best):'—'}</strong></span>
    </div>
    <div class="drift-gauge">
      <div><span data-angle>0°</span> ${tr('slide','skrið')}</div>
      <div class="drift-arc"><i></i></div>
      <span class="drift-pace"><b data-speed>0</b> km/h</span>
      <div class="drift-boost">${tr('Boost','Nitró')} <div><i></i></div></div>
    </div>
    <div class="drift-instruction" role="status"></div>`
  ctx.hud.append(hud)
  const node=(selector:string)=>hud.querySelector<HTMLElement>(selector)!
  const field=(id:string)=>{
    const el=node('[data-'+id+']')
    let previous=''
    return (s:string)=>{
      if(previous!==s) el.textContent=previous=s
    }
  }
  const score=field('score'),gate=field('gate'),metres=field('distance'),combo=field('combo')
  const speed=field('speed'),angle=field('angle'),flags=field('flags'),goal=field('goal')
  const needle=node('.drift-arc i'),next=node('.drift-next'),notice=node('.drift-instruction')
  const marks=hud.querySelectorAll('.drift-progress i'),chain=node('.drift-chain i')
  const charge=node('.drift-boost i')
  let feedback='', drawn=-1,rotation=-1
  function update() {
    const upcoming=run.gates[run.next]
    score(points(run.score))
    combo('×'+points(run.multiplier))
    speed(String(Math.round(run.speed*3.6)))
    angle(Math.round(run.angle)+'°')
    if(run.score>=run.venue.target) goal(best && best<run.score?tr('New best','Nýtt met'):tr('Target met','Markmiði náð'))
    gate(upcoming?tr('Gate ','Hlið ')+two(run.next+1)+' / '+run.gates.length:tr('Finish','Mark'))
    metres(Math.ceil((upcoming?.at ?? run.venue.length)-run.distance)+' m')
    const offset=(upcoming?.side ?? 0)-run.lateral
    const turn=(!upcoming || Math.abs(offset)<2)?-90:offset<0?180:0
    if(rotation!==turn) {
      next.style.setProperty('--turn',turn+'deg')
      rotation=turn
    }
    if(drawn!==run.next) {
      drawn=run.next
      flags(run.hits+' / '+run.gates.length+tr(' gates',' hlið'))
      marks.forEach((el,i)=>el.className=i===drawn?'active':run.gates[i].result)
    }
    hud.classList.toggle('sliding',run.sliding)
    hud.classList.toggle('boosting',run.boost)
    chain.style.transform='scaleX('+run.chain.toFixed(3)+')'
    charge.style.transform='scaleX('+run.nitrous.toFixed(3)+')'
    needle.style.transform='translateX('+Math.round(run.slip*45)+'%)'
    const message=instructions(ctx,run)
    if(message!==feedback) {
      feedback=message
      notice.textContent=feedback
    }
  }
  update()
  return {update,remove:()=>hud.remove()}
}

export class Drift implements FieldMode {
  readonly run:DriftRun
  private readonly car
  private readonly line
  private readonly cluster
  private readonly refresh
  private readonly wake
  private readonly quick=new QuickReturn()
  private readonly stray=new Vector3()
  private asked=false
  private readonly tall
  private readonly best
  private readonly eye=new Vector3()
  private readonly target=new Vector3()
  private readonly front=new Vector3()
  private readonly back=new Vector3()
  private readonly left=new Vector3()
  private readonly right=new Vector3()
  private readonly dial
  private side=0
  private ended=false

  constructor(private readonly ctx:FieldContext,private readonly story?:(ctx:FieldContext,run:DriftRun)=>ReturnType<typeof instruments>) {
    const venue=driftVenues.find(v=>v.track.id===ctx.track.id)
    if(!venue) throw new Error('Unknown drift venue')
    const tune=ctx.tune(ctx.car)
    this.run=new DriftRun(venue,ctx.car,tune)
    this.best=story?0:driftBest(ctx.track)
    this.line=driftLine(venue)
    this.tall=hasTallCab(ctx.car)
    this.refresh=driftCourse(ctx.root,this.line,this.run)
    this.car=makeVehicle(ctx.car,tune)
    dressSagaCar(ctx.car,this.car)
    ctx.prepareVehicle?.(this.car)
    Shadows.prepare(this.car.root)
    ctx.root.add(this.car.root)
    this.wake=driftWake(ctx,this.line,this.car,isTractor(ctx.car))
    this.cluster=story?story(ctx,this.run):instruments(ctx,this.run,this.best)
    this.dial=rideGuide(ctx,dialOf(ctx.car),false)
    this.draw(0,false)
  }

  private draw(dt:number,brake:boolean,reset=false) {
    const {line,car,run,ctx,tall}=this
    const s=run.distance,x=run.lateral
    const c=Math.cos(run.yaw),a=Math.sin(run.yaw)
    const front=-car.axles.front,back=car.axles.rear
    // Fit the rigid body to the grade under both axles, not the coast's
    // base DEM. The beach falls away sideways towards the sea.
    line.at(s,x,car.root.position)
    line.at(s+c*front,x+a*front,this.front)
    line.at(s-c*back,x-a*back,this.back)
    line.at(s+a,x-c,this.left)
    line.at(s-a,x+c,this.right)
    const pitch=Math.atan2(this.front.y-this.back.y,front+back)
    const roll=Math.atan2(this.right.y-this.left.y,2)
    car.root.rotation.set(pitch,-line.heading(s)-run.yaw,roll,'YXZ')
    // The reset key: the car goes back to the middle.
    if(ctx.motion!==false) {
      if(reset && !this.asked) this.quick.start(0)
      this.quick.carry(0,car.root,dt)
    }
    this.asked=reset
    const counter=Math.max(-1,Math.min(1,run.steer*.48-run.slip*1.6))
    car.update(dt,run.speed,counter,brake,run.boost,ctx.motion!==false)
    this.refresh()
    this.wake(run,reset)
    const motion=ctx.motion!==false
    this.side+=((motion?x*.84:x)-this.side)*-Math.expm1(-dt*9)
    line.at(s-(tall?9.1:7.4),motion?this.side-run.slip*1.15:x,this.eye)
    this.eye.y+=tall?4.35:3.13
    line.at(s+7,x*.67,this.target)
    this.target.y+=tall?1.16:.95
    // The lens flies along with a car on its way back to the middle.
    if(motion) {this.quick.astray(0,this.stray).multiplyScalar(.9);this.eye.add(this.stray);this.target.add(this.stray)}
    ctx.draw(this.eye,this.target,59+(motion?Math.min(6,run.speed*.18):0),dt,car,run.speed)
    this.cluster.update()
    const {pace}=this
    pace.x=x
    pace.z=s
    pace.speed=run.speed
    // It leans with the slide, not with the wheel.
    pace.steer=-run.slip
    pace.boosting=run.boost
    pace.nitro=run.nitrous
    pace.recovered=reset
    this.dial.update(dt,pace)
  }
  private readonly pace={x:0,z:0,yaw:0,speed:0,steer:0,boosting:false,nitro:1,recovered:false}

  update(dt:number,drive:Drive) {
    if(this.ended) return
    const run=this.run
    run.advance(dt,drive)
    this.draw(dt,drive.brake>.16 || drive.handbrake,drive.reset)
    this.ctx.motor?.(dt,run.speed,drive.throttle,run.sliding,0,run.boost)
    if(run.finished) {
      this.ended=true
      if(this.story) {this.ctx.end('',run.score);return}
      const record=saveDrift(this.ctx.track,run.score)
      const verdict=run.score>=run.venue.target?tr('Target met','Markmiði náð'):tr('Target ','Markmið ')+points(run.venue.target)
      const gates=run.hits+'/'+run.gates.length+tr(' gates',' hlið')
      this.ctx.end(verdict+' · '+gates+(record?tr(' · New best',' · Nýtt met'):''),run.score)
    }
  }

  dispose() {
    this.ended=true
    this.cluster.remove()
    this.dial.dispose()
    // Stage owns and retires ctx.root and all attached GPU resources together.
  }
}
