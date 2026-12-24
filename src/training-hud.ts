import { tr } from './i18n'
import { powerIcon } from './hud-item-art'
import { itemHint, itemName } from './race-items'
import { trainingGates, type TrainingLesson } from './training-course'
import { trainingIcon, trainingRim } from './training-icons'
import { trainingLegend } from './training-controls'
import type { DrivingAction, Inputs } from './input'
import type { Profile } from './profile'
import { gears, type Race } from './race'
import type { HopCue } from './pad-hop'
import type { Training } from './training'

type Gesture = 'tap'|'hold'|'release'
type Cue = {
  icon:TrainingLesson|'cog'
  title:string
  hint:string
  action:DrivingAction
  gesture:Gesture
  with?:DrivingAction
}
type LessonState = Pick<Training, 'lesson'|'input'|'direction'|'manual'|'gear'|'canDownshift'|'driftTier'|'driftReleased'|'autoDrift'|'succeeded'|'automaticUse'>
  & { player:{speed:number}, padHop?:{cue?:HopCue}, items:{player:{held:string|null,warning:number},itemQueued:boolean} }

const gas = (title:string,hint:string,icon:Cue['icon']='throttle'):Cue =>
  ({title,hint,icon,action:'throttle',gesture:'hold'})

// Give one physical demonstration at a time. In particular, teach the cog
// first, then the item button as soon as a press can actually be queued.
export function trainingCue(r:LessonState):Cue {
  const {lesson:icon,input,direction}=r
  const left=direction<0
  if(icon==='pad' && r.padHop?.cue==='landed') return gas(tr('Clean landing!','Flott lending!'),tr('More nitro in your tank','Meira nitró í kútnum'),icon)
  if(r.succeeded) {
    if(icon==='camera') return {icon,title:tr('Take a break','Taktu hlé'),hint:tr('Or drive another lap','Eða aktu annan hring'),
      action:'pause',gesture:'tap'}
    if(icon==='brake' && input.brake>.1) return {icon,title:tr('Let go','Slepptu bremsunni'),
      hint:tr('Then accelerate again','Gefðu svo aftur inn'),action:'brake',gesture:'release'}
    if(icon==='nitro' && input.boost) return {icon,title:tr('Let go!','Slepptu!'),
      hint:tr('Nitro fills back up','Nitró hleðst aftur'),action:'boost',gesture:'release'}
    if(icon==='drift') return gas(tr('Mini-turbo!','Smátúrbó!'),tr('Keep accelerating','Haltu áfram að gefa inn'),icon)
    if(icon==='pad') return gas(tr('A burst of speed!','Þvílíkur kraftur!'),tr('Keep accelerating','Haltu áfram að gefa inn'),icon)
    if(icon==='gear' && r.manual && r.canDownshift) return {icon,title:tr('Shift down','Gíraðu niður'),
      hint:tr('Hold clutch, tap to shift','Haltu kúplingunni inni'),action:'shiftDown',with:'clutch',gesture:'tap'}
    switch(icon) {
      case 'turbo': case 'bale': case 'tyre': case 'oil': case 'shield': case 'magnet':
        return gas(itemName(icon,true),r.automaticUse?tr('The car used the item','Bíllinn notaði hlutinn'):tr('Item used! Drive on','Flott! Aktu áfram'),icon)
    }
    return gas(tr('Keep going!','Áfram!'),tr('Follow the road to the next sign','Fylgdu veginum að næsta skilti'))
  }
  switch(icon) {
    case 'throttle': return gas(tr('Accelerate','Gefðu inn'),tr('Hold to drive','Haltu inni til að aka'))
    case 'steer': return {icon,title:left?tr('Turn left','Beygðu til vinstri'):tr('Turn right','Beygðu til hægri'),
      hint:tr('Steer a little, then let go','Beygðu aðeins og slepptu'),action:'steer',gesture:'tap'}
    case 'brake': return {icon,title:tr('Brake','Bremsaðu'),hint:tr('Tap to slow down','Ýttu létt til að hægja á þér'),
      action:'brake',gesture:'tap'}
    case 'nitro':
      if(r.player.speed<=4 || input.throttle<=.2) return gas(tr('Get moving','Af stað!'),tr('Nitro needs speed','Nitró þarf hraða'))
      return {icon,title:tr('Nitro!','Nitró!'),hint:tr('Hold both for speed','Haltu báðum inni'),action:'boost',with:'throttle',gesture:'hold'}
    case 'drift':
      if(r.driftReleased && input.throttle<=.2) return gas(tr('Accelerate!','Gefðu í!'),tr('Catch your mini-turbo','Náðu smátúrbóinu'),icon)
      if(r.driftReleased) return gas(tr('Keep accelerating','Gefðu áfram inn'),tr('Mini-turbo is ready','Smátúrbó er tilbúið'),icon)
      if(r.player.speed<=9 || input.throttle<=.2) return gas(tr('Build up speed','Auktu hraðann'),tr('Keep accelerating to drift','Gefðu inn fyrir skrið'))
      if(r.driftTier) return {icon,title:tr('Let go!','Slepptu!'),hint:tr('Keep accelerating for a boost','Haltu gjöfinni inni til að fá smátúrbó'),
        action:r.autoDrift?'steer':'handbrake',gesture:'release'}
      return {icon,title:left?tr('Drift left','Skrið til vinstri'):tr('Drift right','Skrið til hægri'),
        hint:tr('Turn and hold the handbrake','Beygðu með handbremsu'),action:'handbrake',with:'steer',gesture:'hold'}
    case 'pad':
      if(r.padHop?.cue==='hop') return {icon,title:tr('Hop!','Hoppaðu!'),hint:tr('Tap for extra speed','Ýttu til að fá meiri hraða'),
        action:'handbrake',gesture:'tap'}
      if(r.padHop?.cue==='flags') return gas(tr('Look for the blue arrows','Finndu bláu örvarnar'),tr('Get ready to hop','Hopp fram undan'),icon)
      return gas(tr('Boost strip','Hraðabraut'),tr('Drive over the blue arrows','Aktu yfir bláu örvarnar'),icon)
    case 'gear':
      if(r.manual && r.gear===gears.length && !r.canDownshift) return {icon,title:tr('Slow down','Hægðu á þér'),hint:tr('Brake before shifting down','Bremsaðu áður en þú gírar niður'),action:'brake',gesture:'hold'}
      return r.manual ? {icon,title:r.canDownshift?tr('Shift down','Gíraðu niður'):tr('Shift up','Gíraðu upp'),
      hint:tr('Hold clutch, tap to shift','Haltu kúplingunni inni'),action:r.canDownshift?'shiftDown':'shiftUp',with:'clutch',gesture:'tap'}
      : gas(tr('Automatic gears','Sjálfskipting'),tr('Watch the gear change','Fylgstu með gírnum'),icon)
    case 'reset': return {icon,title:tr('Back on track','Aftur á braut'),hint:tr('Tap to return to the road','Ýttu til að komast á veginn'),
      action:'reset',gesture:'tap'}
    case 'camera': return {icon,title:tr('Change view','Skiptu um sýn'),hint:tr('Tap to move the camera','Ýttu til að færa myndavélina'),
      action:'camera',gesture:'tap'}
    default:
      if(r.items.player.held!==icon) return gas(tr('Get a cog','Náðu í tannhjól'),
        tr('Drive through the gold wheel','Aktu í gegnum gullhjólið'),'cog')
      if(r.items.itemQueued) return gas(itemName(icon,true),tr('Ready to go!','Allt klárt!'),icon)
      if(icon==='shield' && r.items.player.warning>0) return {icon,title:tr('Guard now!','Verðu þig!'),
        hint:tr('A bale is coming','Heyrúlla á leiðinni'),action:'item',gesture:'tap'}
      return {icon,title:itemName(icon,true),hint:itemHint(icon,true),action:'item',gesture:'tap'}
  }
}

const star=`<svg viewBox="0 0 64 64" aria-hidden="true">
  <path d="M32 4 41 21 60 24 46 38 49 58 32 49 15 58 18 38 4 24 23 21Z" fill="#ffb51d" stroke="#fff5b5" stroke-width="4" stroke-linejoin="round"/>
  <path d="M32 9 33 33 9 25 25 24Z" fill="#fff695"/><path d="M33 33 56 26 43 38 46 52Z" fill="#ff8c10"/>
  <path d="M21 32 29 40 44 24" stroke="#173049" fill="none" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`
// A cuff and pointing finger demonstrate the press and, separately, lifting
// off at the end of a slide. Keep the legend clear throughout the gesture.
const lift='<svg class="training-lift" viewBox="0 0 26 36" aria-hidden="true"><path d="M1 16L13 2 25 16H18V33H8V16Z" fill="#ffda61" stroke="#06182b" stroke-width="2.6" stroke-linejoin="round"/></svg>'
const hand=`<svg class="training-hand" viewBox="0 0 46 56" aria-hidden="true">
  <path d="M17 45 4 29Q2 21 10 23L15 28V8C15 1 25 1 25 8V21Q29 16 33 22Q38 20 40 26Q46 26 42 38L38 46Z"
    fill="white" stroke="#041427" stroke-width="3.5" stroke-linejoin="round"/>
  <path d="M26 24V29M33 24V30M39 27V32" stroke="#7093ac" stroke-width="2.4" stroke-linecap="round"/>
  <path d="M14 43H40V53H14Z" fill="#ff5b26" stroke="#041427" stroke-width="3"/>
</svg>`.replace(/>\s+</g,'><')

function write(node:HTMLElement,value:string) {
  if(node.textContent!==value)node.textContent=value
}

export class TrainingHud {
  private root=document.createElement('div')
  private readonly cue:HTMLElement
  private readonly sign:HTMLElement
  private readonly title:HTMLElement
  private readonly hint:HTMLElement
  private readonly keys:HTMLElement
  private readonly stars:HTMLElement
  private readonly progress:HTMLElement[]
  private readonly gear:HTMLElement
  private readonly speed:HTMLElement
  private readonly bottle:HTMLElement
  private readonly pause:HTMLElement
  private readonly buttons=new Map<DrivingAction,HTMLElement>()
  private stage=-1
  private score=-1
  private device=''
  private lastCue?:Cue
  private fuel=-1
  private success=false

  constructor(container:HTMLElement,private training:Training,private p:Pick<Profile,'motion'>,private input:Inputs) {
    const el=this.root
    el.className='training-hud'
    el.innerHTML=`
      <div class="training-stars">${star}<b></b>
        <div><span>${tr('Training Ground','Æfingasvæði')}</span>
          <div class="training-trail" aria-hidden="true">${'<i></i>'.repeat(trainingGates.length)}</div>
        </div>
      </div>
      <div class="training-cue" role="status" aria-atomic="true">
        <div class="training-sign"></div>
        <div class="training-words"><strong></strong><span></span></div>
        <div class="training-keys"></div>
      </div>
      <div class="training-pause"><kbd></kbd> ${tr('Pause','Hlé')}</div>
      <div class="training-instruments">
        <div><b class="training-gear"></b><b class="training-speed"></b> km/h</div>
        <div class="training-fuel"><span>${tr('Nitro','Nitró')}</span>
          <i role="meter" aria-valuemin="0" aria-valuemax="100" aria-label="${tr('Nitro','Nitró')}"></i>
        </div>
      </div>`
    const find=(selector:string)=>el.querySelector<HTMLElement>(selector)!
    this.cue=find('.training-cue')
    this.sign=find('.training-sign')
    this.title=find('.training-words strong')
    this.hint=find('.training-words span')
    this.keys=find('.training-keys')
    this.stars=find('.training-stars b')
    this.progress=Array.from(el.querySelectorAll('.training-trail i'))
    this.gear=find('.training-gear')
    this.speed=find('.training-speed')
    this.bottle=find('.training-fuel i')
    this.pause=find('.training-pause kbd')
    container.append(el)
    this.update()
  }

  private render(c:Cue) {
    const {root,training:r,input}=this
    this.lastCue=c
    this.device=input.device
    root.dataset.action=c.action
    this.cue.dataset.gesture=c.gesture
    this.sign.style.setProperty('--rim',c.icon==='cog'?'#ffcf3b':trainingRim[c.icon])
    this.sign.innerHTML=(c.icon==='cog'?powerIcon('cog'):trainingIcon(c.icon,r.direction)) +
      (r.succeeded?`<span class="training-award">${star}</span>`:'')
    write(this.title,c.title)
    write(this.hint,c.hint)
    write(this.pause,input.driveLabel('pause'))
    this.keys.replaceChildren()
    this.buttons.clear()
    for (const action of c.with?[c.with,c.action]:[c.action]) {
      const {label,profile}=input.driveBinding(action,input.device,false,action==='steer'?r.direction:undefined)
      if(action===c.action) root.dataset.device=profile
      if(!label) {
        // A sideways Joy-Con, for example, has no clutch. Shifts still work.
        write(this.hint,action!=='clutch'?tr('Set a button in Controls','Veldu takka í Stýringum'):
          tr('Tap to change gear','Ýttu til að skipta um gír'))
        continue
      }
      const k=document.createElement('kbd')
      k.dataset.control=action
      k.dataset.device=profile
      k.dataset.length=label.length>7?'long':label.length>2?'word':'short'
      const legend=document.createElement('span')
      trainingLegend(legend,label,input,action)
      k.append(legend)
      if(action===c.action) k.insertAdjacentHTML('beforeend',c.gesture==='release'?lift+hand:hand)
      if(this.buttons.size)this.keys.append('+')
      this.keys.append(k)
      this.buttons.set(action,k)
    }
  }

  update(_race?:Race) {
    const {root,training:r}=this
    if(root.hasAttribute('data-motion')!==this.p.motion)root.toggleAttribute('data-motion',this.p.motion)
    const c=trainingCue(r)
    const stageChanged=this.stage!==r.stage
    if(stageChanged || this.score!==r.earned.size) {
      this.stage=r.stage
      this.score=r.earned.size
      root.dataset.stage=String(r.stage)
      root.dataset.lesson=r.lesson
      root.dataset.rounds=String(r.rounds)
      root.dataset.earned=String(this.score)
      write(this.stars,String(this.score))
      this.stars.setAttribute('aria-label',tr('Stars earned','Stjörnur')+' '+this.score)
      this.progress.forEach((dot,i)=>{
        dot.toggleAttribute('data-active',i===r.stage)
        dot.toggleAttribute('data-earned',r.earned.has(trainingGates[i].lesson))
      })
    }
    if(stageChanged || this.success!==r.succeeded || this.device!==this.input.device ||
      c.title!==this.lastCue?.title || c.hint!==this.lastCue.hint || c.action!==this.lastCue.action) {
      this.success=r.succeeded
      root.toggleAttribute('data-success',this.success)
      this.render(c)
    }
    for(const [action,k] of this.buttons) {
      const held=action==='steer'?r.input.steer*r.direction>.1:this.input.drivingHeld(action)
      if(k.hasAttribute('data-held')!==held)k.toggleAttribute('data-held',held)
    }
    write(this.speed,String(Math.round(r.player.speed*3.6)))
    const gear=(r.manual?'M':'A')+r.gear
    if(this.gear.textContent!==gear) {
      this.gear.textContent=gear
      this.gear.setAttribute('aria-label',(r.manual?tr('Manual gear','Beinskipt, gír'):tr('Automatic gear','Sjálfskipting, gír'))+' '+r.gear)
    }
    const fuel=Math.round(r.nitro*100)
    if(fuel!==this.fuel) {
      this.fuel=fuel
      this.bottle.setAttribute('aria-valuenow',String(fuel))
      this.bottle.style.setProperty('--fuel',fuel+'%')
    }
  }

  dispose(){this.root.remove()}
}
