import { Vector3 } from 'three'
import { BakePlay, portions, recipe, type BakeStep, type Stamp } from './bakery-play'
import { activity, bakeIcon, barn, stampIcon } from './bakery-art'
import { driverPortrait } from './driver-art'
import { parcels } from './farm-parcels'
import type { FieldContext, FieldMode } from './field'
import { tr } from './i18n'
import type { Drive } from './types'
import './bakery.css'

function cues():Record<BakeStep,[string,string]> {
  return {
    mix:[tr('Stir','Hræra'),tr('Round and round. Can you make a whirlpool?','Hring eftir hring. Getið þið búið til hringiðu?')],
    knead:[tr('Knead','Hnoða'),tr('Squish! Give the dough a tickle.','Kless! Kitlið deigið!')],
    shape:[tr('Shape','Móta'),tr('Steer to pick a stamp. Press it into each roll!','Veljið mynstur með stýrinu og stimplið bollurnar!')],
    rise:[tr('Rise','Hefa'),tr('Blow little bubbles to puff them up.','Blásið litlum loftbólum í deigið. Sjáið það þenjast út!')],
    bake:[tr('Bake','Baka'),tr('I’ll mind the oven. Ring the bell for me!','Ég sé um ofninn. Hringið bjöllunni fyrir mig!')],
    share:[tr('Share','Gefa'),tr('Who’s hungry? A roll for each of us!','Hver er svangur? Ein bolla á mann!')],
  }
}

const voice='Gummi í Ástúni'

export class Bakery implements FieldMode {
  readonly play:BakePlay
  get phase() {return this.play.phase}
  private readonly ui=document.createElement('section')
  private readonly eye=new Vector3()
  private readonly aim=new Vector3()
  private readonly labels=cues()
  private view=''
  private disposed=false
  private readonly scene:SVGGElement
  private readonly button:HTMLButtonElement
  private readonly prompt:HTMLButtonElement
  private readonly key:HTMLElement
  private readonly pedal:HTMLElement
  private readonly line:HTMLElement
  private readonly meter:HTMLElement
  private readonly row:HTMLElement
  private readonly patterns:HTMLElement
  private readonly reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
  private pick?:Stamp
  private angle=-1

  constructor(private readonly ctx:FieldContext,resume:boolean,private readonly confirm:()=>string) {
    this.play=new BakePlay(resume)
    this.ui.className='bakery'+(ctx.motion===false?'':' bk-motion')
    this.ui.innerHTML=`${barn()}
      <header class="bk-top">
        <div>${bakeIcon('shape')}<h2>${tr('Bread at Ástún','Brauðbakstur í Ástúni')}</h2></div>
        <ol aria-label="${tr('Recipe','Uppskrift')}"></ol>
      </header>
      <button class="bk-table" tabindex="-1"></button>
      <div class="bk-patterns" role="group" aria-label="${tr('Stamp a roll','Stimpla bollu')}">
        ${[tr('Star','Stjarna'),tr('Heart','Hjarta'),tr('Flower','Blóm')].map((name,i)=>
          `<button aria-label="${name}">${stampIcon((i-1) as Stamp)}</button>`).join('')}
      </div>
      <div class="bk-voice">
        <div class="bk-portrait">${driverPortrait('gummi')}</div>
        <div class="bk-copy"><b>${voice}</b><p role="status"></p></div>
        <div class="bk-tools">
          <div class="bk-meter" role="progressbar" aria-valuemin="0"></div>
          <div class="bk-pedal"><kbd></kbd> ${tr('Hold','Halda inni')}</div>
        </div>
        <button class="bk-action"><kbd></kbd><span></span></button>
      </div>`
    const find=<T extends Element>(s:string)=>this.ui.querySelector<T>(s)!
    this.scene=find('.bk-activity')
    this.button=find('.bk-action')
    this.prompt=find('.bk-table')
    this.key=find('.bk-action kbd')
    this.pedal=find('.bk-pedal kbd')
    this.line=find('.bk-copy p')
    this.meter=find('.bk-meter')
    this.row=find('ol')
    this.patterns=find('.bk-patterns')
    this.patterns.querySelectorAll('button').forEach((button,i)=>{
      button.onclick=()=>{
        if(this.play.page.step!=='shape')return
        this.play.stamp=(i-1) as Stamp
        this.tap()
      }
    })
    this.row.innerHTML=recipe.map(step=>`<li aria-label="${this.labels[step][0]}">${bakeIcon(step)}</li>`).join('')
    this.button.onclick=()=>this.phase==='drive'?this.tap():this.advance()
    this.prompt.onclick=()=>this.tap()
    ctx.hud.append(this.ui)
    this.render()
    this.camera(0)
  }

  private camera(dt:number) {
    // Hold the daylight view still behind the illustrated panes. Repaint
    // the world when the canvas changes size or the player goes indoors.
    const outside=this.phase==='intro'
    const key=`${outside}-${innerWidth}-${innerHeight}-${devicePixelRatio}`
    if(!outside&&key===this.view)return
    this.view=key
    const {track,ground}=this.ctx
    const [,lat,lon]=parcels.find(([model])=>model==='astunBarn')!
    const x=(lon-track.lon)*45400,z=(track.lat-lat)*111500
    const y=ground(x,z)
    if(outside) {
      this.eye.set(x+15,y+5.7,z+18)
      this.aim.set(x,y+.5,z)
    } else {
      this.eye.set(x,y+2.45,z-7)
      this.aim.set(x-14,y-4,z-78)
    }
    this.ctx.draw(this.eye,this.aim,outside?37:48,dt)
  }

  private keys() {
    const action=this.phase==='drive'?this.ctx.hint?.('item')??'V':this.confirm()
    const pedal=this.ctx.hint?.('throttle')??'↑'
    if(this.key.textContent!==action)this.key.textContent=action
    if(this.pedal.textContent!==pedal)this.pedal.textContent=pedal
  }

  private stampCue() {
    if(this.patterns.hidden)return
    if(this.pick!==this.play.stamp) {
      this.pick=this.play.stamp
      this.patterns.dataset.pick=String(this.pick)
    }
    // A direction change can carry a partly charged hold to the next stamp.
    const steps=this.ctx.motion===false||this.reducedMotion.matches?4:24
    const angle=Math.floor(this.play.holdFraction*steps)*(360/steps)
    if(this.angle!==angle) {
      this.angle=angle
      this.patterns.style.setProperty('--hold',angle+'deg')
    }
  }

  private render() {
    const {step,progress}=this.play.page
    const [action,line]=this.labels[step]
    this.ui.dataset.phase=this.phase
    this.ui.dataset.step=step
    this.scene.innerHTML=this.phase==='intro'?'':activity(this.play)
    this.patterns.hidden=step!=='shape'||this.phase!=='drive'
    this.stampCue()
    this.prompt.setAttribute('aria-label',action)
    const intro=this.phase==='intro'
    const text=this.phase==='drive'?line:intro?
      tr('Aron Máni, Jói! Come into the barn. Shall we bake some rolls?',
         'Aron Máni, Jói! Komið inn í hlöðuna. Eigum við að baka bollur?'):
      tr('A roll for me too? Thank you, bakers! You even stamped mine.',
         'Bolla handa mér líka? Takk, bakarar! Það er meira að segja mynstur á minni.')
    if(this.line.textContent!==text)this.line.textContent=text
    this.button.querySelector('span')!.innerHTML=this.phase==='drive'?bakeIcon(step)+action:
      (intro?tr('Come in','Inn í hlöðuna'):tr('Finish','Ljúka'))+' <span aria-hidden="true">→</span>'
    const index=recipe.indexOf(step)
    Array.from(this.row.children).forEach((li,i)=>{
      li.className=i<index||this.phase==='outro'?'bk-done':i===index?'bk-current':''
      if(i===index)li.setAttribute('aria-current','step')
      else li.removeAttribute('aria-current')
    })
    this.meter.setAttribute('aria-label',action)
    this.meter.setAttribute('aria-valuemax',String(portions[step]))
    this.meter.setAttribute('aria-valuenow',String(progress))
    this.meter.innerHTML=Array.from({length:portions[step]},(_,i)=>`<i class="${i<progress?'bk-filled':''}"></i>`).join('')
    this.keys()
  }

  private beat(start:BakeStep) {
    const transition=this.play.page.step!==start||this.phase==='outro'
    if(this.ctx.chime) {
      const melody=[440,494,587,659]
      this.ctx.chime(transition?880:melody[this.play.page.progress-1])
    } else this.ctx.trick?.(transition?1:0,transition ? .77 : .45,0)
    this.render()
  }
  private tap() {
    const start=this.play.page.step
    if(this.play.tap())this.beat(start)
  }
  advance() {
    if(this.disposed||this.phase==='done'||this.phase==='drive')return
    const finish=this.phase==='outro'
    this.play.advance()
    if(finish) {
      this.ctx.end(tr('Three warm rolls at Ástún','Þrjár volgar bollur í Ástúni'),3)
      return
    }
    this.render()
    this.camera(0)
  }

  update(dt:number,input:Drive) {
    if(this.disposed||this.phase==='done')return
    this.camera(dt)
    const start=this.play.page.step, stamp=this.play.stamp
    if(this.play.tick(dt,input))this.beat(start)
    else if(start==='shape') {
      if(stamp!==this.play.stamp)this.scene.innerHTML=activity(this.play)
      this.stampCue()
    }
    this.keys()
  }
  dispose() {
    this.disposed=true
    this.button.onclick=this.prompt.onclick=null
    this.patterns.querySelectorAll('button').forEach(button=>button.onclick=null)
    this.ui.remove()
  }
}
