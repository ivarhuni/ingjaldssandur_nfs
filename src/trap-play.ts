import * as T from 'three'
import { fogBanks } from './cutscenes/set-a5-airstrip'
import type { FieldContext } from './field'
import { DriveCard, LaneCar, pictures, RingingBell, thickFog, type Call, type LaneBody } from './ghost-chase'
import { tr } from './i18n'
import { track } from './kolla-ghost'
import type { FamilyField } from './saga'
import type { SagaDrive } from './saga-beats'
import type { HeldCue } from './scene-sound'
import type { StoryInput } from './story-controls'
import { arrive, flightTime, funnel, FunnelYard, meadow, orchard, OrchardYard, QuadGuide, raised, under } from './trap-world'

// Gildran, twice, and the ride behind langafi. Plan A is three things to touch
// and a banner that catches the wrong ghost. Plan B is Aron's: five turnips up
// a ramp, and then the only time this game asks anybody to do nothing at all.
const {clamp,smoothstep:smooth}=T.MathUtils
type Driver=Pick<LaneBody,'speed'|'follow'>
const nearLane=(way:ReturnType<typeof track>,x:number,z:number)=>{
  let s=0, best=Infinity
  for(let d=0;d<=way.length;d+=.25) {const p=way.at(d), gap=Math.hypot(p.x-x,p.z-z);if(gap<best) {best=gap;s=d}}
  return s
}
const stopAt=(left:number)=>left<.6?0:Math.sqrt(7*(left-.4))+.35

const calls={
  bales:{cue:'s07-play-5',who:'gauja',is:'Fyrst rúllurnar! Ýtið þremur í trekt.',en:'Bales first! Push three into a funnel.',hold:2.7},
  horn:{cue:'s07-play-6',who:'gauja',is:'Flautið á Guðna og Munda!',en:'Honk for Guðni and Mundi!',hold:1.9},
  king:{cue:'s07-play-7',who:'gauja',is:'Og nú kóngurinn. Eitt kast!',en:'And now the king. One throw!',hold:2},
  verse:{cue:'visa-ghost-gauja',who:'gauja',room:true,hold:7.4,captionBreak:3.35,is:'Máninn lýsir myrka nótt, mjúk er brekkan okkar. Svífur einhver seint og hljótt ... sjást þó rauðir sokkar!',
    en:'Moonlight on the darkest night, soft our little hillside. Someone glides by, late and still: but two red socks are showing!'},
  plan:{cue:'s07-mid-1',who:'gauja',is:'Borði, tvær dráttarvélar og einn kóngur. Þetta getur ekki klikkað!',en:'A banner, two tractors and one king. This cannot fail!',hold:4.9},
  turnips:{cue:'s07-play-8',who:'arelia',room:true,is:'Aron á betra ráð. Rófur upp rampinn!',en:'Aron has a better idea. Turnips up the ramp!',hold:2.7},
  hush:{cue:'s07-play-9',who:'betty',room:true,is:'Uss. Sleppið öllu. Alveg kyrr.',en:'Hush. Let go of everything. Quite still.',hold:2.2},
  cellar:{cue:'s07-mid-2',who:'kristjan',is:'Komið með mér. Það er dálítið í kjallaranum.',en:'Come with me. There is something in the cellar.',hold:3.3},
} as const satisfies Record<string,Call>
export const trapCalls=calls

const art=(inside:string)=>`<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">${inside}</svg>`
const signs={
  bale:art('<circle cx="32" cy="32" r="22" fill="#e8c766" stroke="#5b3a0c" stroke-width="3"/><path d="M32 32c4-6 12 0 8 7s-18 6-19-5 9-19 20-15 15 18 7 27" fill="none" stroke="#a87a26" stroke-width="4"/>'),
  king:art('<path d="M21 20h22v36H21Z" fill="#ffc17e" stroke="#5b3417" stroke-width="3"/><path d="M21 24h22v8H21Zm0 20h22v7H21Z" fill="#d2232e"/><path d="M19 20l3-12 6 7 4-9 4 9 6-7 3 12Z" fill="#f6c343" stroke="#5b3a0c" stroke-width="3"/><circle cx="28" cy="38" r="2" fill="#17202a"/><circle cx="36" cy="38" r="2" fill="#17202a"/>'),
  baton:art('<g transform="rotate(-38 32 32)"><rect x="6" y="26" width="52" height="12" rx="4" fill="#ffc17e" stroke="#5b3417" stroke-width="3"/><path d="M12 26v12M52 26v12" stroke="#009bd4" stroke-width="7"/></g><path d="M8 50c5 4 10 5 15 4M12 42c3 3 6 4 9 4" stroke="#7fe0ff" stroke-width="3" fill="none"/>'),
  turnip:art('<path d="M31 22c-14 0-20 8-18 17 2 10 12 13 18 21 6-8 16-11 18-21 2-9-4-17-18-17Z" fill="#f3dfae" stroke="#4b2a3f" stroke-width="3"/><path d="M13 34c2-8 9-12 18-12s16 4 18 12c-10-4-26-4-36 0Z" fill="#9a4f8e"/><path d="M31 22c-2-7-8-10-13-9 1 6 6 9 13 9Zm0 0c0-8 5-13 11-13 1 7-4 12-11 13Z" fill="#6fae49" stroke="#2d5a24" stroke-width="2.4"/>'),
  still:art('<path d="M18 34V18a4 4 0 0 1 8 0v-5a4 4 0 0 1 8 0v4a4 4 0 0 1 8 0v6a4 4 0 0 1 8 0v15c0 11-7 19-17 19-8 0-12-4-16-11l-6-10c-2-4 3-7 6-4Z" fill="#ffd9b0" stroke="#5b3417" stroke-width="3"/>'),
} as const
const button=(sign:string,key:string,hot=1)=>`<span style="position:relative;width:14vmin;height:14vmin;opacity:${hot}">${sign}${key?`<b style="position:absolute;right:-1.4vmin;bottom:-.6vmin;padding:.7vmin 1.4vmin;border-radius:1.1vmin;background:#0b1c2ee6;color:#fff;font:800 3vmin/1 var(--display,sans-serif)">${key}</b>`:''}</span>`

// ------------------------------------------------------------- the plan card

// Capitals in as few strokes as a hurry allows.
const letters={
  B:'M0 184V150h8c14 0 14 16 0 16H0M8 166c17 0 17 18 0 18H0',R:'M0 184V150h9c15 0 15 18 0 18H0M9 168l13 16',E:'M20 150H0v34h20M0 167h16',K:'M0 150v34M20 150L0 168M6 163l15 21',A:'M-2 184l13-34 13 34M3 172h16',U:'M0 150v20c0 18 22 18 22 0V150',
  O:'M11 150c-16 0-16 34 0 34s16-34 0-34',S:'M20 155c-6-8-20-6-18 4 2 8 18 6 18 16 0 12-16 11-20 4',
  T:'M-1 150h24M11 150v34',
} as const
/** Gauja's plan on the hall's own blackboard: it draws itself while she explains it. */
class PlanCard {
  private readonly board?:HTMLElement
  private readonly strokes:{node:SVGPathElement,from:number,to:number,length:number}[]=[]
  constructor(ctx:FieldContext) {
    const page=ctx.hud?.ownerDocument
    if(!page)return
    const board=this.board=page.createElement('div')
    board.setAttribute('role','img')
    board.setAttribute('aria-label',tr('A chalk drawing: a banner, two tractors, a king and Brekkuskotta','Krítarteikning: borði, tvær dráttarvélar, kóngur og Brekkuskotta'))
    board.style.cssText='position:absolute;inset:0;display:grid;place-items:start center;padding-top:3vh;box-sizing:border-box;pointer-events:none;background:radial-gradient(ellipse at 50% 40%,#24413a 0,#16302b 62%,#0b1a18 100%)'
    // One stroke is one path; everything is drawn with a piece of chalk that is a little too thick.
    const chalk='#eef3ea', y='#ffd76a', r='#ff8a7a', b='#8fd0ff', w='#ffffff'
    const word=[...'BREKKUSKOTTA'].map(l=>letters[l as keyof typeof letters]), pitch=35
    const drawn:[d:string,colour:string,from:number,to:number,width?:number,right?:number][]=[
      ['M255 128C400 112 560 112 705 128L702 214C560 199 402 199 258 214Z',chalk,.3,1.3,8],
      ...word.map((d,i):[string,string,number,number,number,number]=>[d,r,.7+i*.8/word.length,.7+(i+1.3)*.8/word.length,7,480-word.length*pitch/2+i*pitch+pitch/2-11]),
      ['M258 128V352M702 128V352',y,1.2,1.7,7],
      // Two tractors, one on each side, big wheel and small.
      ['M150 356c0-50 74-50 74 0s-74 50-74 0Zm98 18c0-28 42-28 42 0s-42 28-42 0ZM176 318v-46h44l12 42h52v44M196 272v-26h26',r,1.9,2.9],
      ['M736 356c0-50 74-50 74 0s-74 50-74 0Zm-66 18c0-28 42-28 42 0s-42 28-42 0ZM784 318v-46h-44l-12 42h-52v44M764 272v-26h-26',r,2.3,3.3],
      // One king, who holds the rope.
      ['M448 380v-88h62v88ZM448 292l-6-30 20 16 17-24 17 24 20-16-6 30M466 322h3M491 322h3M464 346c10 8 22 8 32 0',y,3.4,4.3],
      ['M479 254C482 232 480 218 480 204',chalk,4.1,4.4,5],
      // And who it is all for.
      ['M428 508c-6-52 6-92 52-92s60 40 52 92c-10-12-18-12-26 0-10-12-18-12-26 0-8-12-18-12-26 0-8-12-16-12-26 0Z',w,4.6,5.5,8],
      ['M462 452h4M494 452h4M470 476c6 6 14 6 20 0',b,5.4,5.7,9],
      ['M320 470c30-26 62-32 92-20l-18-16m18 16-24 10M640 470c-30-26-62-32-92-20l18-16m-18 16 24 10',b,5.6,6.2],
    ]
    board.innerHTML='<svg viewBox="100 80 760 460" style="width:min(80vw,132vh);height:auto;filter:url(#s07-chalk)" fill="none" stroke-linecap="round" stroke-linejoin="round"><filter id="s07-chalk" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="3.4"/><feComposite in2="n" operator="arithmetic" k1="1.5" k2=".35"/></filter></svg>'
    const svg=board.querySelector('svg')!
    for(const [d,colour,from,to,width=9,right] of drawn) {
      const node=page.createElementNS('http://www.w3.org/2000/svg','path')
      node.setAttribute('d',d)
      node.setAttribute('stroke',colour)
      node.setAttribute('stroke-width',String(width))
      if(right!==undefined)node.setAttribute('transform',`translate(${right} 0)`)
      svg.append(node)
      const length=node.getTotalLength?.()??2000
      node.style.strokeDasharray=String(length)
      node.style.strokeDashoffset=String(length)
      this.strokes.push({node,from,to,length})
    }
    ctx.hud.append(board)
  }
  /** t: seconds of the lesson. out: 0 to 1 as the board is wiped away. */
  frame(t:number,out:number) {
    if(!this.board)return
    this.board.style.opacity=String(1-out)
    this.board.hidden=out>=1
    for(const {node,from,to,length} of this.strokes)node.style.strokeDashoffset=String(length*(1-clamp((t-from)/(to-from),0,1)))
  }
  dispose() {this.board?.remove()}
}
/** Seconds the plan is on the board before the yard. */
const lesson=7.4

// ------------------------------------------------------------------- plan A

/** Three things to touch, in the order Gauja calls them. */
export class FunnelPlay {
  stage:'plan'|'bales'|'horn'|'show'|'throw'|'fall'|'done'='plan'
  time=0
  /** Seconds in this stage. */
  waited=0
  s=0
  readonly roll=2.5
  readonly rolled:(number|undefined)[]=[undefined,undefined,undefined]
  called?:number
  thrown?:number
  /** The board is being wiped, 0 to 1. */
  wiped=0
  private readonly touch=funnel.loose.map(({from:[x,z]})=>nearLane(funnel.lane,x,z)-2.9)
  constructor(private readonly body:Driver,private readonly call:(line:Call)=>void=()=>{},private readonly horn:()=>void=()=>{}) {}
  get step() {return this.stage==='plan'||this.stage==='bales'?0:this.stage==='horn'||this.stage==='show'?1:this.stage==='throw'?2:3}
  private to(stage:FunnelPlay['stage']) {this.stage=stage;this.waited=0}
  update(dt:number,input:StoryInput) {
    this.time+=dt
    this.waited+=dt
    const {body,waited}=this, press=!!input.go||input.item||!!input.kvitta
    if(this.stage!=='plan') {
      this.wiped=Math.min(1,this.wiped+dt/.35)
      // The car goes on to its place whatever else is being asked for.
      this.s=body.follow(dt,funnel.lane,this.s,input,Math.min(9.5,stopAt(funnel.lane.length-this.s)))
    }
    if(this.stage==='plan') {
      if(waited>.25)this.call(calls.plan)
      if(waited>lesson||waited>1.4&&press)this.to('bales')
    } else if(this.stage==='bales') {
      if(waited>.6)this.call(calls.bales)
      this.touch.forEach((at,i)=>{if(this.rolled[i]===undefined&&this.s>=at)this.rolled[i]=this.time})
      const last=this.rolled[2]
      if(last!==undefined&&this.time-last>this.roll+.3)this.to('horn')
    } else if(this.stage==='horn') {
      this.call(calls.horn)
      // Somebody small may not have found the horn: afi reaches over.
      const helped=waited>10||waited>6&&!!input.go
      if(helped&&!input.kvitta)this.horn()
      if(input.kvitta||helped) {
        this.called=this.time
        this.to('show')
      }
    } else if(this.stage==='show') {
      if(waited>.9)this.call(calls.verse)
      if(waited>under-2.2)this.call(calls.king)
      if(waited>under-.6)this.to('throw')
    } else if(this.stage==='throw') {
      if(press||waited>12) {
        this.thrown=this.time
        this.to('fall')
      }
    } else if(this.stage==='fall'&&waited>flightTime+1.25)this.stage='done'
  }
  since(at:number|undefined) {return at===undefined?undefined:this.time-at}
}

abstract class TrapField implements FamilyField {
  readonly phase='drive'
  protected over=false
  protected abstract readonly card:DriveCard
  constructor(protected readonly ctx:FieldContext) {}
  advance() {}
  abstract update(dt:number,input:StoryInput):void
  protected finish(text:string) {
    if(this.over)return
    this.over=true
    this.quiet()
    this.ctx.end(text)
  }
  protected abstract quiet():void
  dispose() {
    this.over=true
    this.quiet()
    this.card.dispose()
  }
  protected sting(cue:Parameters<NonNullable<FieldContext['sceneCue']>>[0],gain=1) {return this.ctx.sceneCue?.(cue,{gain})}
}

export class FunnelField extends TrapField {
  readonly play:FunnelPlay
  protected readonly card
  private readonly car
  private readonly yard
  private readonly board
  private music?:HeldCue
  private heard=0
  private look=0
  constructor(ctx:FieldContext) {
    super(ctx)
    this.car=new LaneCar(ctx,funnel.start,5)
    this.card=new DriveCard(ctx,[signs.bale,pictures.horn,signs.king],tr('Three steps','Þrjú skref'))
    this.yard=new FunnelYard(ctx)
    this.board=new PlanCard(ctx)
    this.card.front()
    this.play=new FunnelPlay(this.car.body,line=>this.card.call(line),()=>ctx.horn?.('car'))
    for(const cue of ['plan','thunk','cloth','rope','sheet','horn-tractor','bark'] as const)ctx.prepareCue?.(cue)
    this.draw(0)
  }
  private once(n:number,when:boolean,run:()=>void) {
    if(when&&!(this.heard&1<<n)) {this.heard|=1<<n;run()}
  }
  private sounds() {
    const {play,ctx}=this, show=play.since(play.called)??-1, thrown=play.since(play.thrown)??-1
    if(!this.music&&show<0)this.music=ctx.sceneCue?.('plan',{gain:.5,hold:true})
    // Gauja's verse has the yard to itself.
    if(show>.4) {this.music?.stop(.8);this.music=undefined}
    play.rolled.forEach((at,i)=>{
      const t=play.since(at)??-1
      this.once(i,t>=0,()=>{this.sting('thump',.8);ctx.trick?.(0,.5,0)})
      this.once(3+i,t>play.roll,()=>{this.sting('thunk',1);ctx.chime?.([392,493.88,587.33][i])})
    })
    this.once(6,show>.35,()=>this.sting('horn-tractor',.8))
    this.once(7,show>arrive,()=>this.sting('rope',.9))
    this.once(8,show>raised-.2,()=>{this.sting('cloth',1);ctx.chime?.(659.26)})
    this.once(9,thrown>flightTime,()=>{this.sting('thunk',1.2);ctx.trick?.(2,.9,0)})
    this.once(10,thrown>flightTime+.3,()=>this.sting('sheet',1.2))
  }
  private draw(dt:number) {
    const {play,car,yard,card,ctx}=this, {stage}=play, {run}=car
    const settled=stage!=='plan'&&stage!=='bales'&&play.s>funnel.lane.length-3
    this.look=dt?this.look-(Number(settled)-this.look)*Math.expm1(-dt*1.7):0
    yard.frame(dt,{time:play.time,rolled:play.rolled,roll:play.roll,called:play.since(play.called),thrown:play.since(play.thrown),car:run})
    yard.lens.k=smooth(this.look,.03,.97)
    car.frame(dt,{own:yard.lens})
    this.board.frame(play.stage==='plan'?play.waited:lesson,play.wiped)
    const pulse=.8+.2*Math.sin(play.time*5)>.8?1:.72
    const hint=stage==='horn'&&play.waited>.4?button(pictures.horn,ctx.hint?.('reset')??'',pulse):stage==='throw'?button(signs.baton,ctx.hint?.('item')??'',pulse):''
    card.frame(dt,car.view.eye,car.view.aim,{filled:play.step,hint})
  }
  update(dt:number,input:StoryInput) {
    if(this.over)return
    this.play.update(dt,input)
    this.sounds()
    this.draw(dt)
    if(this.play.stage==='done')this.finish(tr('The banner came down. On Logi.','Borðinn féll. Á Loga.'))
    else if(this.play.stage!=='fall'&&this.card.leaves(dt,input,this.play.stage==='plan'||Math.abs(this.car.run.speed)<.5))this.finish(tr('Plan A','Fyrri gildran'))
  }
  protected quiet() {this.music?.stop(.4);this.music=undefined}
  dispose() {super.dispose();this.board.dispose()}
}

// ------------------------------------------------------------------- plan B

export class OrchardPlay {
  stage:'lay'|'hush'|'walk'|'home'|'done'='lay'
  time=0
  waited=0
  s=0
  readonly laid:(number|undefined)[]=orchard.marks.map(()=>undefined)
  /** Seconds nobody has touched anything. */
  quiet=0
  /** 0 to 1: how still it is, and how near the lens dares to look. */
  calm=0
  ghost:number=orchard.wonders
  pace=0
  glow=0
  private readonly at=orchard.marks.map(([x,z])=>nearLane(orchard.lane,x,z)-1.2)
  constructor(private readonly body:Driver,private readonly call:(line:Call)=>void=()=>{}) {}
  get left() {return this.laid.filter(at=>at===undefined).length}
  /** Lamps off. */
  get dark() {return this.stage!=='lay'}
  /** All of them laid, and on the way round to hide. */
  get hiding() {return this.stage==='lay'&&!this.left&&this.s>orchard.across.from}
  private to(stage:OrchardPlay['stage']) {this.stage=stage;this.waited=0}
  update(dt:number,input:StoryInput) {
    this.time+=dt
    this.waited+=dt
    const {body,waited}=this, {length}=orchard.lane, still=input.throttle<.1&&Math.abs(input.steer)<.25&&input.brake<.1&&!input.kvitta&&!input.item
    if(this.stage==='lay') {
      if(waited>.5)this.call(calls.turnips)
      this.s=body.follow(dt,orchard.lane,this.s,input,Math.min(this.left?8:9.5,stopAt(length-this.s)))
      this.at.forEach((at,i)=>{if(this.laid[i]===undefined&&this.s>=at)this.laid[i]=this.time})
      if(this.s>length-1.2)this.to('hush')
    } else {
      this.s=body.follow(dt,orchard.lane,this.s,{...input,throttle:0,steer:0,brake:1},0)
      if(this.stage==='hush') {
        this.call(calls.hush)
        this.quiet=still?this.quiet+dt:0
        this.calm=clamp(this.calm+(still?dt/2.4:-dt/.6),0,1)
        // Something far off in the fog already has its lights on.
        this.glow+=((still?.55:.12)-this.glow)*-Math.expm1(-dt*2)
        if(waited>2.4&&this.quiet>=3||waited>6.2)this.to('walk')
      } else {
        const left=orchard.walk.length-this.ghost
        this.calm=Math.min(1,this.calm+dt/2.4)
        this.glow+=(1-this.glow)*-Math.expm1(-dt*2)
        this.pace+=(Math.min(3,.35+1.5*left)*Number(left>.05)-this.pace)*-Math.expm1(-dt*2.2)
        this.ghost=Math.min(orchard.walk.length,this.ghost+this.pace*dt)
        if(this.stage==='walk'&&left<.35)this.to('home')
        else if(this.stage==='home'&&waited>2.2)this.stage='done'
      }
    }
  }
}

export class OrchardField extends TrapField {
  readonly play:OrchardPlay
  protected readonly card
  private readonly car
  private readonly yard
  private readonly bell
  private readonly banks
  private readonly around={x:-680,z:-748}
  private readonly clear:()=>void
  private heard=0
  private beside=0
  private wide=0
  constructor(ctx:FieldContext) {
    super(ctx)
    this.clear=thickFog(ctx.root,72)
    this.car=new LaneCar(ctx,orchard.start,5,{fog:true})
    this.card=new DriveCard(ctx,orchard.marks.map(()=>signs.turnip),tr('Turnips left','Rófur eftir'))
    this.yard=new OrchardYard(ctx)
    this.bell=new RingingBell(ctx)
    this.banks=fogBanks(ctx.ground,this.around,34,36)
    ctx.root.add(this.banks.mesh)
    this.play=new OrchardPlay(this.car.body,line=>this.card.call(line))
    for(const cue of ['plip','crunch','hush','clue'] as const)ctx.prepareCue?.(cue)
    this.draw(0)
  }
  private draw(dt:number) {
    const {play,car,yard,card}=this, {run}=car, hush=play.dark
    if(hush)this.beside=Math.min(1,this.beside+dt/1.7)
    yard.frame({time:play.time,laid:play.laid,car:run,dark:hush?play.time-(play.stage==='hush'?play.waited:9):undefined,calm:smooth(play.calm,0,1),ghost:play.ghost,pace:play.pace,glow:play.glow,beside:this.beside})
    // A cut to the far side of the field, and from there in beside the car.
    yard.lens.k=Number(hush||play.hiding)
    this.wide+=(Number(play.stage==='lay')-this.wide)*-Math.expm1(-dt*2)
    car.frame(dt,{own:yard.lens,lit:!hush,wide:.6*this.wide})
    this.banks.frame(play.time,car.view.eye,hush?1.35:1)
    if(hush) {
      const w=orchard.walk.at(play.ghost), level=play.stage==='hush'?.7*play.calm:play.stage==='walk'?1.1:0
      this.bell.frame(dt,{x:run.x,z:run.z,yaw:Math.atan2(car.view.aim.x-car.view.eye.x,car.view.eye.z-car.view.aim.z)},w,{every:play.stage==='hush'?1.3:.62,level})
    }
    let hint=''
    if(play.stage==='hush') {
      // The ring closes while nobody touches anything.
      const full=Math.round(24*clamp(play.quiet/3,0,1))*15
      hint=`<span style="width:16vmin;height:16vmin;padding:2.4vmin;box-sizing:border-box;border-radius:50%;background:radial-gradient(#0b1c2ef2 62%,transparent 63%),conic-gradient(#8dffb0 ${full}deg,#ffffff40 0)">${signs.still}</span>`
    }
    card.frame(dt,car.view.eye,car.view.aim,{filled:play.left,hint})
  }
  update(dt:number,input:StoryInput) {
    if(this.over)return
    const {play,ctx,yard}=this, {left}=play, before=play.stage, eaten=yard.eaten.filter(s=>s<play.ghost).length
    play.update(dt,input)
    if(play.left<left) {
      this.sting('plip',1)
      ctx.chime?.(392*2**([0,2,4,7,9][4-play.left]/12))
    }
    play.laid.forEach((at,i)=>{
      if(at!==undefined&&play.time-at>.7&&!(this.heard&1<<i)) {this.heard|=1<<i;this.sting('thump',.45)}
    })
    if(before==='lay'&&play.stage==='hush')this.sting('hush',.9)
    if(yard.eaten.filter(s=>s<play.ghost).length>eaten)ctx.sceneCue?.('crunch',{gain:.7,distance:14})
    if(before==='walk'&&play.stage==='home')this.sting('clue',.8)
    this.draw(dt)
    if(play.stage==='done')this.finish(tr('It walked up the ramp by itself.','Hann gekk sjálfur upp rampinn.'))
    else if((play.stage==='lay'||play.stage==='hush')&&this.card.leaves(dt,play.stage==='hush'&&play.waited<1?{...input,brake:0}:input,Math.abs(this.car.run.speed)<.5))this.finish(tr('Plan B','Seinni gildran'))
  }
  protected quiet() {this.bell.stop()}
  dispose() {super.dispose();this.clear()}
}

// ------------------------------------------------------------ behind the quad

export class FollowPlay {
  time=0
  s=0
  quad=10
  pace=0
  /** Seconds since langafi last looked back and beckoned. */
  wave=9
  arrived=0
  constructor(private readonly body:Driver,private readonly call:(line:Call)=>void=()=>{}) {}
  get done() {return this.arrived>1.1}
  update(dt:number,input:StoryInput) {
    const {lane}=meadow, stop=lane.length-8
    this.time+=dt
    if(this.time>.7)this.call(calls.cellar)
    this.s=this.body.follow(dt,lane,this.s,input,Math.min(input.boost?15:12.5,stopAt(stop-this.s)))
    const want=Math.min(lane.length,this.s+10.5), pull=clamp(Math.max(0,this.body.speed)+1.4*(want-this.quad-.6),0,16)
    this.pace+=(pull*Number(this.quad<lane.length-.05)-this.pace)*-Math.expm1(-dt*4)
    this.quad=Math.min(lane.length,this.quad+this.pace*dt)
    this.wave+=dt
    if(this.wave>(this.body.speed<1?4.5:9))this.wave=0
    if(this.s>stop-1.2)this.arrived+=dt
  }
}
export class FollowField extends TrapField {
  readonly play:FollowPlay
  protected readonly card
  private readonly car
  private readonly guide
  private readonly banks
  private readonly around={x:0,z:0}
  private readonly clear:()=>void
  constructor(ctx:FieldContext) {
    super(ctx)
    this.clear=thickFog(ctx.root,95)
    this.car=new LaneCar(ctx,meadow.start,6,{fog:true})
    this.card=new DriveCard(ctx,[],'')
    this.guide=new QuadGuide(ctx)
    this.banks=fogBanks(ctx.ground,this.around,30,38,true)
    ctx.root.add(this.banks.mesh)
    this.play=new FollowPlay(this.car.body,line=>this.card.call(line))
    this.draw(0)
  }
  private draw(dt:number) {
    const {play,car,around}=this, {run}=car
    this.guide.frame(play.time,dt,meadow.lane,play.quad,play.pace,play.wave)
    car.frame(dt)
    around.x=run.x+18*Math.sin(run.yaw)
    around.z=run.z-18*Math.cos(run.yaw)
    this.banks.frame(play.time,car.view.eye,.8)
    this.card.frame(dt,car.view.eye,car.view.aim)
  }
  update(dt:number,input:StoryInput) {
    if(this.over)return
    this.play.update(dt,input)
    this.draw(dt)
    if(this.play.done||this.card.leaves(dt,input,Math.abs(this.car.run.speed)<.5))this.finish(tr('The cellar at Álfadalur','Kjallarinn í Álfadal'))
  }
  protected quiet() {}
  dispose() {super.dispose();this.clear()}
}

export const trapA:SagaDrive={title:()=>tr('The trap','Gildran'),errand:()=>tr('Push the bales, honk, and then the king','Ýtið rúllunum, flautið og svo kóngurinn'),car:'cx30',light:'aurora',build:ctx=>new FunnelField(ctx)}
export const trapB:SagaDrive={title:()=>tr('Turnips up the ramp','Rófur upp rampinn'),errand:()=>tr('Lay the turnips up the ramp','Leggið rófurnar upp rampinn'),car:'cx30',light:'nightFog',build:ctx=>new OrchardField(ctx)}
export const behindTheQuad:SagaDrive={title:()=>tr('After the quad','Á eftir fjórhjólinu'),errand:()=>tr('Follow the quad','Keyrið á eftir fjórhjólinu'),car:'cx30',light:'nightFog',build:ctx=>new FollowField(ctx)}