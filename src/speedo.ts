import type { FieldContext } from './field'
import { assistive } from './hud-things'
import { decimal, tr } from './i18n'
import { needleArt, paintFace, paintFrost, speedoAngle, speedoFaces, type SpeedoKind } from './speedo-faces'
import { SpeedoLive, type LiveState } from './speedo-live'
import { isTractor } from './cars'
import type { Car } from './types'

// One speedometer for everything that drives, floats or flies, with a face for
// each machine. It shows the speed and is otherwise quiet.
//
//   const dial=speedo(ctx,'car')                     // while the mission is built
//   dial.update(dt,{speed,steer,nitro,boost,impact}) // every frame, metres a second
//   dial.turn('boat')                                // the car swims: it flips over
//   dial.dispose()
//
// It stands at the foot of the picture on the right. While one is there the hud
// knows its size as --speedo, so whatever else lives in that corner can move.

export type { SpeedoKind } from './speedo-faces'
export interface SpeedoState {
  /** Metres a second. Backwards is negative. */
  speed:number
  /** 0 to 1 of the red line. Without it the dial has a gearbox of its own. */
  revs?:number
  /** 0 to 1: nitro in the bottle. */
  boost?:number
  /** The nitro burns. */
  nitro?:boolean
  /** -1 to 1. */
  steer?:number
  /** 0 to 1: a knock. */
  impact?:number
  /** Metres over the ground, for whatever flies. */
  height?:number
  /** Radians: nose up and right wing down are positive. */
  pitch?:number
  roll?:number
  /** Set down somewhere else: no knock. */
  recovered?:boolean
}
export interface SpeedoOptions {
  /** Which half of a divided picture, when each driver has one. */
  seat?:0|1
  host?:HTMLElement
}

const store='sandur.speedo.v1'
type Book={hours?:number}
let book:Book|undefined
function kept():Book {
  if(book)return book
  try {
    const hours=(JSON.parse(localStorage.getItem(store)??'{}') as Book|null)?.hours
    book=typeof hours==='number'&&Number.isFinite(hours)&&hours>0?{hours}:{}
  } catch {book={}}
  return book!
}
function keep() {
  try {localStorage.setItem(store,JSON.stringify(book??{}))} catch { /* a private window keeps nothing */ }
}

const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v))

/** The needle and the gears: everything about a dial that is not a picture. */
export class SpeedoWorks {
  /** 0 to 1 on the scale, with the needle's own swing in it. */
  needle=0
  revs=0
  gear=0
  /** In the unit of the dial. */
  shown=0
  private swing=0
  private left=0
  private time=0
  constructor(readonly kind:SpeedoKind) {}
  step(dt:number,{speed,revs}:SpeedoState) {
    const face=speedoFaces[this.kind],value=Math.abs(speed)*(face.knots?1.94384:3.6),share=clamp(value/face.top,0,1.02)
    this.time+=dt
    this.shown=value
    // Six gears that drop the revs, where the machine does not tell them itself.
    const gears=face.look==='rally'||face.look==='frost'?6:face.look==='enamel'?4:1
    const at=share*gears*.98
    if(at>this.gear+1.0&&this.gear<gears-1)this.gear++
    else if(at<this.gear-.12&&this.gear>0)this.gear--
    const idle=.13+.02*Math.sin(this.time*21),turning=clamp(idle+(at-this.gear*.62)/(1+this.gear*.38)*.87,idle,1)
    this.revs+=((revs??turning)-this.revs)*(1-Math.exp(-16*dt))
    // A spring under the needle. At the end of the scale it trembles against the pin.
    const pinned=clamp((share-.93)*14,0,1),rattle=face.shake*(.25+.75*this.revs)*(share>.004||face.shake>1?1:0)+pinned*2.4
    const noise=(Math.sin(this.time*83)+Math.sin(this.time*127+1.3)+.7*Math.sin(this.time*41+.4))/2.7*rattle/264
    this.left=Math.min(.1,this.left+dt)
    for(const step=1/240;this.left>=step;this.left-=step) {
      this.swing+=((share-this.needle)*face.stiff-this.swing*face.damp)*step
      this.needle+=this.swing*step
      if(this.needle<0) {this.needle=0;this.swing*=-.3}
    }
    this.tremble=noise
  }
  tremble=0
  jolt(level:number) {this.swing-=level*2.2}
}

export class Speedo {
  readonly root=document.createElement('div')
  private kind:SpeedoKind
  private works:SpeedoWorks
  private live?:SpeedoLive
  private body!:HTMLElement
  private needle!:HTMLElement
  private digits!:HTMLElement[]
  private frost?:HTMLElement
  private hours?:HTMLElement
  private tall?:{craft:HTMLElement,text:HTMLElement}
  private figures!:HTMLElement
  private spoken!:HTMLElement
  private readonly state:LiveState={needle:0,revs:0,side:0,push:0,pitch:0,roll:0}
  private number=-1
  private angle=NaN
  private pose=''
  private before=0
  private rime=1
  private rimed=''
  private sinceSpoken=9
  private flip=0
  private next?:SpeedoKind
  private hour=''
  private readonly night:boolean
  constructor(private readonly ctx:FieldContext,kind:SpeedoKind,{seat,host}:SpeedoOptions={}) {
    this.kind=kind
    this.night=ctx.light==='aurora'
    this.root.className='speedo'
    this.root.dataset.light=ctx.light
    if(seat!==undefined)this.root.dataset.seat=String(seat)
    this.works=new SpeedoWorks(kind)
    this.build()
    ;(host??ctx.hud).append(this.root)
  }
  private build() {
    const {root,kind,night}=this,{look,knots}=speedoFaces[kind],flies=look==='sky'
    root.dataset.look=look
    root.dataset.kind=kind
    root.innerHTML=`<div class="speedo-body">
      <canvas class="speedo-face" width="560" height="560"></canvas>
      ${look==='brass'||flies?'<canvas class="speedo-live" width="340" height="340"></canvas>':''}
      <div class="speedo-needle">${needleArt(kind)}</div>
      <span class="speedo-digits" aria-hidden="true"><b></b><b></b><b></b></span>
      <span class="speedo-unit" aria-hidden="true">${knots?tr('knots','hnútar'):tr('km/h','km/klst')}</span>
      ${look==='enamel'?'<span class="speedo-hours" aria-hidden="true"></span>':''}
      ${look==='brass'||flies?'':'<canvas class="speedo-live" width="340" height="340"></canvas>'}
      ${look==='frost'?'<canvas class="speedo-frost" width="420" height="420"></canvas>':''}<i class="speedo-glass"></i></div>
      ${flies?'<div class="speedo-height" aria-hidden="true"><i></i><b></b></div>':''}<small class="${assistive}"></small>`
    const one=<E extends HTMLElement>(name:string)=>root.querySelector<E>('.speedo-'+name)!
    paintFace(one<HTMLCanvasElement>('face'),kind,night)
    const glass=one<HTMLCanvasElement>('live').getContext('2d')
    this.live=glass?new SpeedoLive(glass,kind):undefined
    this.body=one('body')
    this.needle=one('needle')
    this.figures=one('digits')
    this.digits=[...this.figures.children] as HTMLElement[]
    this.spoken=root.querySelector('small')!
    this.frost=look==='frost'?one('frost'):undefined
    if(this.frost)paintFrost(this.frost as HTMLCanvasElement)
    this.hours=look==='enamel'?one('hours'):undefined
    this.tall=flies?{craft:root.querySelector<HTMLElement>('.speedo-height i')!,text:root.querySelector<HTMLElement>('.speedo-height b')!}:undefined
    this.number=-1
    this.angle=NaN
    this.pose=this.rimed=this.hour=''
  }
  /** The machine becomes another one: the dial turns over and shows its other face. */
  turn(kind:SpeedoKind) {
    if(kind===(this.next??this.kind))return
    this.next=kind
    if(!this.flip)this.flip=1e-3
  }
  show(on:boolean) {if(this.root.hidden===on)this.root.hidden=!on}

  update(dt:number,s:SpeedoState) {
    const {works,state,ctx}=this,{look}=speedoFaces[this.kind]
    works.step(dt,s)
    const knock=s.recovered?0:s.impact??0
    if(knock>.12&&this.sinceKnock>.25) {
      this.sinceKnock=0
      works.jolt(knock)
      this.live?.wet(knock)
    }
    this.sinceKnock+=dt
    const pace=clamp(Math.abs(s.speed)/16,0,1),steer=s.steer??0
    if(this.flip) {
      const was=this.flip
      this.flip=Math.min(1,this.flip+dt*2.4)
      if(was<.5&&this.flip>=.5&&this.next) {
        this.kind=this.next
        this.next=undefined
        const swift=this.works.shown
        this.works=new SpeedoWorks(this.kind)
        this.works.shown=swift
        this.build()
        this.live?.wet(1)
        return
      }
      if(this.flip>=1)this.flip=0
    }
    const flap=this.flip?90*Math.sin(Math.PI*this.flip)*(this.flip<.5?1:-1):0
    const pose=flap?'rotateX('+flap.toFixed(1)+'deg)':''
    if(pose!==this.pose)this.body.style.transform=this.pose=pose

    const angle=speedoAngle(clamp(works.needle+works.tremble,-.01,1.03))
    if(!(Math.abs(angle-this.angle)<.08))this.needle.style.transform='rotate('+(this.angle=angle).toFixed(2)+'deg)'
    // A number that does not flicker between two.
    const value=works.shown<.7?0:works.shown
    if(Math.abs(value-this.number)>.62||value===0&&this.number!==0) {
      this.number=Math.round(value)
      const text=String(this.number),n=text.length
      for(let i=0;i<3;i++) {
        const figure=i<n?text[i]:''
        if(this.digits[i].textContent!==figure)this.digits[i].textContent=figure
      }
      if((n>2)!==this.wide)this.root.toggleAttribute('data-wide',this.wide=n>2)
      const back=s.speed<-.3
      if(this.root.hasAttribute('data-back')!==back)this.root.toggleAttribute('data-back',back)
    }
    if((this.sinceSpoken+=dt)>1.5) {
      this.sinceSpoken=0
      this.spoken.textContent=this.number+' '+(speedoFaces[this.kind].knots?tr('knots','hnútar'):'km/h')
    }

    state.needle=works.needle
    state.revs=works.revs
    state.bottle=s.boost
    state.side=steer*pace+(s.roll??0)*.8
    state.push=dt>0?clamp((Math.abs(s.speed)-this.before)/dt/9.8,-1,1):0
    this.before=Math.abs(s.speed)
    state.pitch=s.pitch??0
    state.roll=s.roll??0
    this.live?.draw(dt,state)

    if(look==='brass') {
      // The number floats.
      const sea=this.live?.sea,y=clamp(-(sea?.at(0)??0)*60,-12,12),tilt=sea?clamp((sea.at(-.4)-sea.at(.4))*46,-16,16):0
      this.figures.style.transform='translate(-50%,'+(y-50).toFixed(1)+'%) rotate('+tilt.toFixed(1)+'deg)'
    }
    if(this.frost) {
      // Standing still it freezes over. Speed blows it clear.
      this.rime+=(clamp(1.05-works.shown/52,.16,1)-this.rime)*(1-Math.exp(-(works.shown>30?1.6:.35)*dt))
      const rime=this.rime.toFixed(2)
      if(rime!==this.rimed)this.frost.style.opacity=this.rimed=rime
    }
    if(this.hours) {
      const book=kept(),hours=book.hours=(book.hours??8471)+dt/60*(.4+works.revs)
      // A minute in the valley is an hour for the old engine.
      const text=(hours%1e5).toFixed(1).padStart(7,'0').replace('.','')
      if(text!==this.hour) {
        this.hour=text
        this.hours.innerHTML=[...text].map(figure=>'<b>'+figure+'</b>').join('')
      }
    }
    if(this.tall) {
      const metres=Math.max(0,s.height??0),share=Math.min(1,Math.log1p(metres/12)/Math.log1p(600/12)),step=metres<100?1:5
      const text=metres>=1000?decimal(metres/1000,1)+' km':Math.round(metres/step)*step+' m'
      if(this.tall.text.textContent!==text)this.tall.text.textContent=text
      const at=(share*100).toFixed(1)
      if(at!==this.climbed)this.root.style.setProperty('--height',this.climbed=at)
    }
  }
  private wide=false
  private climbed=''
  private sinceKnock=9

  dispose() {
    if(this.hours)keep()
    this.root.remove()
  }
}

/** The face that belongs to a car of the garage or to a ride that sits in its place. */
export const dialOf=(car:Pick<Car,'id'|'voice'>):SpeedoKind=>
  car.voice==='sled'?'sled':car.voice?'quad':car.id==='motorbike'?'bike':isTractor(car)?'tractor':'car'

export const speedo=(ctx:FieldContext,kind:SpeedoKind,options?:SpeedoOptions)=>new Speedo(ctx,kind,options)
