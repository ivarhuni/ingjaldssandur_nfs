import { AdditiveBlending, CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Vector3 } from 'three'
import { BakePlay, fills, recipe, stampIds, type BakeEvent, type BakeStep } from './bakery-play'
import { bakeIcon, stampIcon } from './bakery-art'
import { BakeScene } from './bakery-scene'
import { bakeryCaption } from './bakery-voice'
import { driverPortrait } from './driver-art'
import { parcels } from './farm-parcels'
import type { FieldContext, FieldMode } from './field'
import { tr } from './i18n'
import type { Drive, VehicleModel } from './types'
import { makeVehicle } from './vehicle'
import { dressSagaCar } from './saga-dress'
import './bakery.css'

const steps=():Record<BakeStep,string>=>({
  pour:tr('Pour','Hella'),mix:tr('Stir','Hræra'),knead:tr('Knead','Hnoða'),shape:tr('Stamp','Stimpla'),
  rise:tr('Rise','Hefa'),bake:tr('Bake','Baka'),share:tr('Share','Gefa'),
})
const stampNames=()=>[tr('Car','Bíll'),tr('Tractor','Traktor'),tr('Sheep','Kind'),tr('Star','Stjarna'),tr('Heart','Hjarta')]
const voice='Gummi í Ástúni'
const ease=(t:number)=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)}

// Brauðbakstur í Ástúni: arrive at golden hour, bake in seven stations,
// share, feast, leave by itself (spec section 0). The kitchen is a 2D page
// (ruling R1); the arrival and the last frame are the valley in 3D.
export class Bakery implements FieldMode {
  readonly play:BakePlay
  get phase() {return this.play.phase}
  /** The cue the shared router plays (hostIndex): rows 0 and 1 arrive. */
  get voice() {return this.play.phase==='intro'?(this.play.indoors?1:0):this.play.voice.index}
  private readonly ui=document.createElement('section')
  private readonly scene:BakeScene
  private readonly row:HTMLElement
  private readonly line:HTMLElement
  private readonly strip:HTMLElement
  private readonly action:HTMLElement
  private readonly reward:HTMLElement
  private readonly keys:SVGTextElement[]
  private readonly sticker:HTMLElement
  private readonly eye=new Vector3()
  private readonly aim=new Vector3()
  private readonly door=new Vector3()
  private readonly out=new Vector3()
  private readonly side=new Vector3()
  private car?:VehicleModel
  private glow?:Mesh<PlaneGeometry,MeshBasicMaterial>
  private view=''
  private size=''
  private caption=-2
  private shownStep=''
  private disposed=false
  private ended=false
  private later:{at:number,fn:()=>void}[]=[]
  private clock=0
  private riseNote=0
  private readonly labels=steps()

  constructor(private readonly ctx:FieldContext,resume:boolean,private readonly confirm:()=>string) {
    this.play=new BakePlay(resume)
    this.scene=new BakeScene((name,arg)=>this.sound(name,arg),()=>ctx.driverHero?.()??'aron',this.play.page.step)
    const names=stampNames()
    this.ui.className='bakery'
    this.ui.innerHTML=`
      <header class="bk-top">
        <div class="bk-title">${bakeIcon('bake')}<h2>${tr('Bread at Ástún','Brauðbakstur í Ástúni')}</h2></div>
        <ol aria-label="${tr('Recipe','Uppskrift')}">${recipe.map(step=>`<li aria-label="${this.labels[step]}">${bakeIcon(step)}</li>`).join('')}<li class="bk-sticker-slot" aria-hidden="true"></li></ol>
      </header>
      <button class="bk-table" tabindex="-1" aria-label="${tr('Bake','Baka')}"></button>
      <div class="bk-patterns" role="group" aria-label="${tr('Stamp a roll','Stimpla bollu')}" hidden>
        ${stampIds.map((id,i)=>`<button aria-label="${names[i]}" data-stamp="${id}">${stampIcon(id)}</button>`).join('')}
      </div>
      <div class="bk-action"><span></span></div>
      <div class="bk-voice">
        <div class="bk-portrait">${driverPortrait('gummi')}</div>
        <div class="bk-copy"><b>${voice}</b><p role="status"></p></div>
      </div>
      <div class="bk-reward" aria-hidden="true"><div class="bk-reward-slot bk-reward-bun"></div><div class="bk-reward-slot" data-unlock="bakery" hidden></div></div>
      <div class="bk-flash" aria-hidden="true"></div>`
    const find=<T extends Element>(s:string)=>this.ui.querySelector<T>(s)!
    this.ui.prepend(this.scene.stage)
    this.row=find('ol')
    this.line=find('.bk-copy p')
    this.strip=find('.bk-voice')
    this.action=find('.bk-action span')
    this.reward=find('.bk-reward')
    // The seat's key letters sit small inside the pictograms (R18).
    this.keys=[...this.scene.stage.querySelectorAll<SVGTextElement>('text[data-key]')]
    this.sticker=find('.bk-sticker-slot')
    // Invisible pointer targets over the scene's stamp carousel.
    this.scene.stage.append(find('.bk-patterns'))
    find<HTMLButtonElement>('.bk-table').onclick=()=>this.play.advance()
    this.scene.stage.querySelectorAll<HTMLButtonElement>('.bk-patterns button').forEach((button,i)=>{
      button.onclick=()=>this.play.pick(i)
    })
    ctx.hud.append(this.ui)
    this.place()
    if(this.play.phase==='drive') {
      this.scene.settle(this.play)
      this.ui.classList.add('bk-in')
    }
    this.render(true)
    this.resize()
    this.camera(0)
  }

  // The barn's gable door (farm-barn.ts: the Ástún opening at +d/2) and
  // the CX-30 parked six metres out with its lamps on (spec R3, step A).
  private place() {
    const {ctx}=this
    const [,lat,lon,bearing,,length]=parcels.find(([model])=>model==='astunBarn')!
    const x=(lon-ctx.track.lon)*45400,z=(ctx.track.lat-lat)*111500
    const yaw=(180-bearing)*Math.PI/180,s=Math.sin(yaw),c=Math.cos(yaw)
    const y=ctx.ground(x,z)
    this.out.set(s,0,c)
    this.side.set(c,0,-s)
    this.door.set(x+s*length/2,y+1.3,z+c*length/2)
    const car=makeVehicle(ctx.car,ctx.tune(ctx.car))
    dressSagaCar(ctx.car,car)
    ctx.prepareVehicle?.(car)
    const cx=this.door.x+this.out.x*4.6-this.side.x*3.4,cz=this.door.z+this.out.z*4.6-this.side.z*3.4
    const heading=Math.atan2(-this.out.x,this.out.z)+.35
    car.root.position.set(cx,ctx.ground(cx,cz)+.023,cz)
    car.root.rotation.set(0,-heading,0,'YXZ')
    car.lamps.emission.y=1
    car.update(0,0,0,false,false,true)
    ctx.root.add(car.root)
    this.car=car
    // Creative interpretation: warm light spilling from the open door.
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=64
    const g=canvas.getContext('2d')!
    const fall=g.createRadialGradient(32,44,2,32,38,32)
    fall.addColorStop(0,'rgba(255,214,150,1)')
    fall.addColorStop(.5,'rgba(255,165,80,.5)')
    fall.addColorStop(1,'rgba(255,140,60,0)')
    g.fillStyle=fall
    g.fillRect(0,0,64,64)
    const map=new CanvasTexture(canvas)
    map.colorSpace=SRGBColorSpace
    const glow=new Mesh(new PlaneGeometry(4.6,3.6),new MeshBasicMaterial({map,transparent:true,opacity:.55,blending:AdditiveBlending,depthWrite:false}))
    glow.position.copy(this.door).addScaledVector(this.out,.22)
    glow.rotation.y=Math.atan2(this.out.x,this.out.z)
    ctx.root.add(glow)
    this.glow=glow
  }

  private resize() {
    const key=innerWidth+'x'+innerHeight+'x'+devicePixelRatio
    if(key===this.size)return
    this.size=key
    const scale=Math.min(Math.max(innerWidth/1440,innerHeight/800),innerWidth/1100)
    this.scene.stage.style.setProperty('--s',String(scale))
    this.scene.resize(scale*Math.min(2,devicePixelRatio))
  }

  // Arrival: three eased keyframes over the greeting, from high in the
  // south-east down to the door and through it. Indoors the valley is drawn
  // only on resize (it shows through the window); the last frame is outside.
  private camera(dt:number) {
    const {play,ctx,eye,aim,door,out,side}=this
    const outside=play.phase==='intro'&&!play.indoors||play.mode==='out'||play.mode==='done'
    const key=outside?'out':'in-'+this.size
    if(!outside&&key===this.view)return
    this.view=key
    let fov=45
    if(play.phase==='intro') {
      const t=play.skipped?Math.max(play.intro/4.6,.8):play.intro/4.6
      const a=ease(t/.55), b=ease((t-.55)/.45)
      const e1=[door.x+out.x*40-side.x*14+12,door.y+19,door.z+out.z*40-side.z*14+22]
      const e2=[door.x+out.x*14,door.y+.6,door.z+out.z*14]
      const e3=[door.x-out.x*1.5,door.y+.25,door.z-out.z*1.5]
      const m=(i:number)=>b>0?e2[i]+(e3[i]-e2[i])*b:e1[i]+(e2[i]-e1[i])*a
      eye.set(m(0),m(1),m(2))
      aim.copy(door).addScaledVector(out,-6*b)
      aim.y=door.y+.2-1.2*(1-a)
      fov=37+13*b
      if(this.glow)this.glow.material.opacity=.4+.55*Math.max(a,b)
    } else if(outside) {
      eye.copy(door).addScaledVector(out,17).addScaledVector(side,-7)
      eye.y=door.y+2.4
      aim.copy(door).addScaledVector(out,3).addScaledVector(side,-1.5)
      aim.y=door.y-.2
      fov=44
      if(this.glow)this.glow.material.opacity=.85
    } else {
      // From inside the barn toward the window and the valley.
      eye.copy(door).addScaledVector(out,-5)
      eye.y=door.y+1.2
      aim.copy(eye).addScaledVector(side,-40).addScaledVector(out,-12)
      aim.y=eye.y-3
      fov=50
    }
    ctx.draw(eye,aim,fov,dt)
  }

  advance() {
    if(this.disposed||this.play.phase==='done')return
    this.play.advance()
  }

  private at(delay:number,fn:()=>void) {this.later.push({at:this.clock+delay,fn})}

  private sound(name:string,arg=0) {
    const {ctx}=this, chime=(hz:number)=>ctx.chime?.(hz)
    const town=(kind:'break'|'topple'|'tyre'|'solid',level:number,pan=0)=>ctx.townSound?.(kind,level,pan)
    switch(name) {
      case 'tap': chime(1175); break
      case 'milk': town('topple',.45,-.2);[988,880,740].forEach((hz,i)=>this.at(i*.09,()=>chime(hz))); break
      case 'egg': town('topple',.35,.2);[880,740,587].forEach((hz,i)=>this.at(i*.09,()=>chime(hz))); break
      case 'done': town('break',.55,.1);this.at(.12,()=>town('break',.45,-.1)); break
      case 'poof': ctx.trick?.(0,.6,0);chime(1047); break
      case 'whirl': ctx.trick?.(0,.75,0);chime(1319); break
      case 'slap': town('tyre',.6,0);this.at(.08,()=>chime(1568));this.at(.16,()=>chime(2093)); break
      case 'pat': town('tyre',.35,0); break
      case 'flip': chime(784);this.at(.1,()=>chime(1047)); break
      case 'land': ctx.impact?.('landing',.35,{pan:0,distance:4}); break
      case 'giggle': [1568,1760,2093].forEach((hz,i)=>this.at(i*.07,()=>chime(hz))); break
      case 'choose': chime([523,587,659,784,880][arg]??660); break
      case 'stamp': town('solid',.7,0);chime([392,440,494,587,659][arg]??440); break
      case 'tiny': chime(1568);this.at(.1,()=>chime(2093)); break
      case 'towel': ctx.trick?.(0,.8,0);chime(1760); break
      case 'notch': town('break',.28,0);chime(523*2**(arg/7)); break
      case 'bell-ready': chime(1319); break
      case 'ring': [1319,1760,2093].forEach((hz,i)=>this.at(i*.14,()=>chime(hz))); break
      case 'burst': ctx.impact?.('boom',.45,{pan:0,distance:6},{ceilingDb:-9,releaseMax:1.2});ctx.trick?.(2,.9,0); break
      case 'land-bun': town('solid',.25,(arg-3)/4);chime([523,587,659,698,784,880,988][arg]??880); break
      case 'plate': chime(2093); break
      case 'bite': town('break',.5,0); break
      case 'bleat': ctx.horn?.('bleat'); break
      case 'firework': ctx.trick?.(2,.7,(arg%3-1)*.5); break
      case 'hop': town('solid',.4,-.4);chime(784+arg*60); break
      case 'sticker': town('solid',.6,0);chime(880); break
    }
  }

  private events(events:readonly BakeEvent[]) {
    const {ctx,play}=this
    for(const e of events) {
      if(e.kind==='beat'&&e.step==='mix'&&e.hero) {
        ctx.chime?.(440*2**(play.page.beats/16))
        if(play.page.beats===10)ctx.trick?.(0,.6,0)
      }
      if(e.kind==='beat'&&e.step==='pour'&&e.hero&&play.page.beats===2)ctx.townSound?.('topple',.4,-.3)
      if(e.kind==='beat'&&!e.hero&&e.step!=='mix'&&e.step!=='shape')ctx.chime?.(660)
      if(e.kind==='indoors') {
        this.ui.classList.add('bk-in')
        this.flash()
        ;[1319,1568,1760,2093].forEach((hz,i)=>this.at(.25+i*.16,()=>ctx.chime?.(hz)))
      }
      if(e.kind==='skip')ctx.chime?.(1047)
      if(e.kind==='ring')this.at(.3,()=>this.flash())
      if(e.kind==='feast') {
        this.at(7.6,()=>{this.reward.classList.add('bk-show');this.sound('sticker')})
        this.at(9,()=>{this.reward.classList.add('bk-fly');this.row.classList.add('bk-stuck')})
      }
      if(e.kind==='out')this.ui.classList.add('bk-out')
      if(e.kind==='done'&&!this.ended) {
        this.ended=true
        this.camera(0)
        // UNLOCK: bakery
        ctx.end(tr('Six warm rolls at Ástún','Sex volgar bollur í Ástúni'),6)
      }
    }
  }

  private flash() {
    this.ui.classList.remove('bk-flashing')
    requestAnimationFrame(()=>this.ui.classList.add('bk-flashing'))
  }

  private render(force=false) {
    const {play}=this
    const step=play.page.step
    this.ui.dataset.phase=play.phase
    this.ui.dataset.step=step
    this.ui.dataset.mode=play.mode
    const success=play.mode==='burst'||play.phase==='outro'
    if(success!==(this.ui.dataset.state==='success')) {
      if(success)this.ui.dataset.state='success'
      else delete this.ui.dataset.state
    }
    // The capture tool's key moments (data-job): each station's big show,
    // the bell, the burst, each bite and the beats of the feast.
    const f=play.feast
    const job=play.phase==='intro'?(play.indoors?'indoors':play.intro>=3.6?'door':''):
      play.phase==='drive'?(play.mode==='show'?step+'-show':play.mode==='bell'||play.mode==='burst'?play.mode:step==='share'&&play.handed?'bite-'+play.handed:''):
      play.phase==='outro'?(f<2.6?'kolla':f<5.6?'fireworks':f<7.6?'basket':f<10?'sticker':'out'):''
    if(job!==(this.ui.dataset.job??'')) {
      if(job)this.ui.dataset.job=job
      else delete this.ui.dataset.job
    }
    const press=play.mode==='bell'||(play.mode==='live'&&(step==='knead'||step==='shape'||step==='share'))
    if(press!==(this.ui.dataset.command==='press')) {
      if(press)this.ui.dataset.command='press'
      else delete this.ui.dataset.command
    }
    if(force||this.shownStep!==step+play.phase) {
      this.shownStep=step+play.phase
      this.action.textContent=this.labels[step]
      const index=recipe.indexOf(step)
      Array.from(this.row.children).forEach((li,i)=>{
        if(i>=recipe.length)return
        li.className=i<index||(play.phase!=='drive'&&play.phase!=='intro')?'bk-done':i===index&&play.phase==='drive'?'bk-current':''
        if(i===index)li.setAttribute('aria-current','step')
        else li.removeAttribute('aria-current')
      })
      this.scene.stage.querySelector<HTMLElement>('.bk-patterns')!.hidden=step!=='shape'||play.phase!=='drive'
      const slot=this.reward.querySelector('.bk-reward-bun')!
      if(play.page.stamps[0]&&!slot.childElementCount)slot.innerHTML=this.sticker.innerHTML=stampIcon(play.page.stamps[0])
    }
    const index=play.voice.index
    if(index!==this.caption) {
      this.caption=index
      const text=bakeryCaption(index)
      this.line.textContent=text
      this.strip.classList.toggle('bk-speaking',!!text)
    }
    for(const key of this.keys) {
      const label=this.ctx.hint?.(key.dataset.key==='item'?'item':'throttle')??(key.dataset.key==='item'?'V':'W')
      if(key.textContent===label)continue
      key.textContent=label
      key.setAttribute('font-size',label.length>3?'15':label.length>1?'20':'26')
    }
  }

  update(dt:number,input:Drive) {
    if(this.disposed||this.ended)return
    this.clock+=dt
    this.resize()
    const {play}=this
    play.tick(dt,input)
    this.events(play.events)
    if(play.page.step==='rise'&&play.mode==='live'&&input.throttle>.12&&(this.riseNote-=dt)<=0) {
      this.riseNote=.36
      this.ctx.chime?.(392*2**(play.page.beats/fills.rise))
    }
    this.later=this.later.filter(l=>l.at>this.clock||(l.fn(),false))
    this.scene.update(dt,play,input)
    this.car?.update(dt,0,0,false,false)
    this.render()
    this.camera(dt)
  }

  dispose() {
    this.disposed=true
    this.ui.querySelectorAll<HTMLButtonElement>('button').forEach(b=>b.onclick=null)
    this.ui.remove()
    if(this.car)this.ctx.root.remove(this.car.root)
    if(this.glow) {
      this.ctx.root.remove(this.glow)
      this.glow.geometry.dispose()
      this.glow.material.map?.dispose()
      this.glow.material.dispose()
    }
  }
}
