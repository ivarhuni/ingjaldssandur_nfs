import { MathUtils, Vector3 } from 'three'
import type { FieldContext, FieldMode } from './field'
import { handset } from './handset'
import { assistive, lightRow, pacePips, thingRow } from './hud-things'
import { tr } from './i18n'
import { PloughPlay, ploughOutro, routeInto, type PloughEvent, type PloughInput, type RoutePoint } from './plough-play'
import { PloughWorld, roadTop } from './plough-world'
import { dippedBeams } from './roam-lights'
import { Shadows } from './shadows'
import { storyCast } from './story-book'
import { storyPortrait } from './story-portraits'
import type { Drive } from './types'
import { makeVehicle } from './vehicle'

export { readPlough } from './plough-play'
export const ploughTitle=()=>tr('Lights at Sæból','Ljósin á Sæbóli')

const paths={
  plough:'M3 25h4l2-9h9l3 5h4v4M9 16l2-7h6l1 7M25 14l4 2v10l-4 2M11 25a3 3 0 1 0 .01 0m11 0a2 2 0 1 0 .01 0',
  lamp:'M13 3h6l2 6H11ZM16 9v20m-5 0h10M11 9l-2 4m14-4 2 4',
  bolt:'M16 2H24L18 13h6L9 30l4-12H7Z',
  next:'M8 6l10 10L8 26M17 6l10 10-10 10',
  // Kvitta's two pictures, as on the story HUD: the horn, and the handset
  // while a press answers the radio.
  horn:'M11 13.5A5 5 0 1 0 11 18.5ZM11 14h6l11-7v18l-11-7h-6',
  radio:'M11 9V2M8 9h14v21H8ZM11 13h8v6h-8ZM11 23h8M11 26h8M25 6q3 3 0 6M28 3q5 6 0 12',
  pin:'M16 3a3 3 0 0 1 2 5l-1 4c4 2 5 6 4 10s-3 7-5 7-4-3-5-7 0-8 4-10l-1-4a3 3 0 0 1 2-5Z',
}
function icon(id:keyof typeof paths){
  return `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.5"
    stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[id]}"/></svg>`
}
// Remembers what each element shows, so a frame with nothing new reads no
// text back from the page.
function writer() {
  const shown=new Map<object,string>()
  return (el:{textContent:string|null},s:string)=>{if(shown.get(el)!==s){shown.set(el,s);el.textContent=s}}
}
// Six snow skittles as pins: each one standing is pale, each one down gold.
function pinRow(down:number,total:number) {
  let row=''
  for(let i=0;i<total;i++)row+='<i'+(i<down?' class="got"':'')+'>'+icon('pin')+'</i>'
  return row
}

// The task card, ten drifts as pips (small and big, gold for one go), the
// row of nineteen lamps, six skittle pins, Bettý's captions, the pictured
// Kvitta button that rings while she calls, and the pedal prompt. R6: the
// child sees only pictures; the counts live in assistive text. Text and
// rows are rebuilt only when the numbers behind them change.
export function ploughPanel(ctx:FieldContext,play:PloughPlay,confirm:()=>string,advance:()=>void) {
  const root=document.createElement('div')
  root.className='story-hud plough-run'
  root.innerHTML=`
    <div class="story-task">
      <span data-picture>${icon('plough')}</span>
      <div><small>${ploughTitle()}</small><b data-task></b><span data-track aria-hidden="true"></span><b data-left class="${assistive}"></b></div>
    </div>
    <div class="plough-lamps">${icon('lamp')}<span data-lamps aria-hidden="true">${thingRow(0,play.lamps.length,'')}</span><b class="${assistive}"></b>
      <span data-pins aria-hidden="true">${pinRow(0,play.skittles.length)}</span><b data-pins-left class="${assistive}"></b></div>
    <div class="plough-gold" aria-hidden="true"><b></b></div>
    <div class="story-voice">
      <div data-face></div>
      <div class="story-words" role="status"><b></b><span></span><p></p></div>
      <button data-act="plough-advance"><kbd></kbd><span></span>${icon('next')}</button>
    </div>
    <div class="story-instruments">
      <span class="story-kvitta" role="img"><kbd></kbd>${icon('horn')}${icon('radio')}</span>
      <div class="story-command" role="status"><kbd></kbd><b></b><i></i></div>
      <div class="story-speed"><span></span>
        <em data-pace aria-hidden="true">${thingRow(0,5,'')}</em><small class="${assistive}"><strong></strong> km/h</small></div>
    </div>
    <div class="plough-fuel">${icon('bolt')}<i></i></div>`
  const pick=(selector:string)=>root.querySelector<HTMLElement>(selector)!
  const el={task:pick('[data-task]'),track:pick('[data-track]'),left:pick('[data-left]'),lamps:pick('[data-lamps]'),
    lit:pick('.plough-lamps b'),gold:pick('.plough-gold b'),face:pick('[data-face]'),name:pick('.story-words b'),
    role:pick('.story-words span'),words:pick('.story-words p'),hint:pick('button kbd'),label:pick('button span'),
    key:pick('.story-command kbd'),action:pick('.story-command b'),pace:pick('[data-pace]'),
    speed:pick('.story-speed strong'),reset:pick('.story-speed span'),fuel:pick('.plough-fuel i'),
    kvitta:pick('.story-kvitta'),kvittaKey:pick('.story-kvitta kbd'),pins:pick('[data-pins]'),pinsLeft:pick('[data-pins-left]')}
  pick('button').onclick=advance
  const write=writer()
  let line:unknown,lit=-1,pace=-1,goldTime=0,lastGold=0,radio=false,charge=-1,pins=-1
  // The numbers behind the text on screen: rebuild only when one changes.
  let shownPhase='',gone=-1,gold=-1,shownLit=-1,track=-1,left=-1,litText=-1,kmh=-1,calling:boolean|undefined,ready:boolean|undefined,task=''
  ctx.hud.append(root)
  const flag=(name:string,on:boolean)=>{if(root.hasAttribute(name)!==on)root.toggleAttribute(name,on)}
  return {
    update(dt:number){
      const {phase,run}=play
      if(phase==='done')return
      if(phase!==shownPhase){shownPhase=phase;root.dataset.phase=phase}
      if(play.gone!==gone){gone=play.gone;root.setAttribute('data-drifts',String(gone))}
      if(play.gold!==gold){gold=play.gold;root.setAttribute('data-gold-count',String(gold))}
      if(play.lit!==shownLit){shownLit=play.lit;root.setAttribute('data-lit',String(shownLit))}
      flag('data-calling',play.calling)
      flag('data-ready-finish',play.ready)
      flag('data-betty',play.bettyOut)
      flag('data-lights',play.lightsOn)
      flag('data-arriving',play.arriving)
      const now=play.line
      if(now!==line || radio!==play.overRadio) {
        line=now
        radio=play.overRadio
        flag('data-line',!!now)
        if(now) {
          el.face.innerHTML=storyPortrait(now.speaker)+handset(radio)
          write(el.name,storyCast[now.speaker].name)
          write(el.role,storyCast[now.speaker].role)
          write(el.words,now.text)
        }
      }
      const stage=phase==='outro'?'outro':play.arriving?'arriving':'drive'
      if(stage!==task) {
        task=stage
        write(el.task,stage==='outro'?tr('Bettý switches on the lights','Bettý kveikir ljósin'):
          stage==='arriving'?tr('Into the yard at Sæból','Inn á hlaðið á Sæbóli'):tr('Clear the road to Sæból','Ryðjið veginn að Sæbóli'))
      }
      // One number holds every pip's state: standing, gone, or gone in one
      // go. The next drift follows from it.
      let key=0
      for(const d of play.drifts)key=key*3+(d.gold?2:d.gone?1:0)
      if(key!==track) {
        track=key
        const next=play.nextDrift
        el.track.innerHTML=play.drifts.map(d=>'<i class="'+d.size+(d.gold?' gold':d.gone?' past':d===next?' now':'')+'"></i>').join('')
      }
      const standing=play.drifts.length-play.gone
      if(standing!==left) {
        left=standing
        write(el.left,standing===1?tr('1 drift left','1 skafl eftir'):tr(`${standing} drifts left`,`${standing} skaflar eftir`))
      }
      lit=lightRow(el.lamps,play.lit,lit,play.lamps.length)
      if(play.lit!==litText) {
        litText=play.lit
        write(el.lit,tr(`${play.lit} of ${play.lamps.length} lamps lit`,`${play.lit} af ${play.lamps.length} ljósum kveikt`))
      }
      if(play.toppled!==pins) {
        pins=play.toppled
        el.pins.innerHTML=pinRow(pins,play.skittles.length)
        write(el.pinsLeft,tr(`${pins} of ${play.skittles.length} snow skittles down`,`${pins} af ${play.skittles.length} snjókeilum fallnar`))
      }
      if(play.calling!==calling) {
        calling=play.calling
        el.kvitta.toggleAttribute('data-radio',calling)
        el.kvitta.setAttribute('aria-label',calling?tr('Kvitta answers Bettý','Kvitta svarar Bettý'):tr('Kvitta sounds the horn','Kvitta flautar'))
      }
      if(play.gold>lastGold){lastGold=play.gold;goldTime=1.8;write(el.gold,tr('In one go!','Í einu höggi!'))}
      goldTime=Math.max(0,goldTime-dt)
      flag('data-gold',goldTime>0)
      if(phase==='outro') {
        // The finish waits until the lights have run round the church.
        if(play.ready!==ready) {
          ready=play.ready
          write(el.hint,ready?confirm():'')
          write(el.label,ready?tr('Finish','Ljúka'):'')
        }
        return
      }
      const next=play.nextDrift
      const ahead=next?next.s-play.s:Infinity
      const boostable=!!next && next.size==='big' && !next.touched && ahead<32 && ahead>3 && play.charge>=.5 && play.boost<=0 && !play.arriving
      flag('data-ready',boostable || play.boost>0)
      write(el.key,play.arriving||play.boost>0?'':boostable?ctx.hint?.('boost')??'B':ctx.hint?.('throttle')??'W')
      write(el.action,play.arriving?tr('Bettý is waiting','Bettý bíður'):play.boost>0?tr('Through!','Í gegn!'):
        boostable?tr('Boost!','Nitró!'):tr('Plough on!','Áfram!'))
      pace=lightRow(el.pace,pacePips(run.speed,16),pace)
      const speed=Math.round(Math.abs(run.speed)*3.6)
      if(speed!==kmh){kmh=speed;write(el.speed,String(speed))}
      // Kvitta's label follows what a press does: answer Bettý while she
      // calls, the tractor's horn after that. The picture carries the key.
      write(el.kvittaKey,ctx.hint?.('reset')??'R')
      write(el.reset,play.calling?tr('Answer','Svara'):tr('Horn','Flauta'))
      const fill=Math.round(play.charge*40)/40
      if(fill!==charge){charge=fill;el.fuel.style.transform='scaleX('+fill+')'}
    },
    dispose(){root.remove()},
  }
}

// Notes for the lamps: a pentatonic climb that turns back down an octave,
// so nineteen lamps sing one phrase from the first post to the yard.
// The plough's own sounds sit at the camera: centred and close.
const onCab={pan:0,distance:0} as const
const lampNotes=[523,587,659,784,880,1047,1175,1319,1568,1319,1175,1047,880,1047,1175,1319,1568,1760,2093]
const lightsChord=[523,659,784,1047,784,1047,1319,1568]

export class Plough implements FieldMode {
  readonly play:PloughPlay
  readonly run
  private readonly model
  private readonly world
  private readonly hud
  private readonly headlights
  private readonly eye=new Vector3()
  private readonly aim=new Vector3()
  private bearing=0
  private ended=false
  private shot=0
  private readonly tunes:{at:number,hz:number}[]=[]
  private clock=0
  // Whether Bettý was calling when this frame began: the press that
  // answers her is heard as the radio, not the horn.
  private ringing=true
  private cheers=0
  // The tractor's nose dips on a bite and settles: a damped spring in
  // pitch (radians, nose up positive) and its rate.
  private pitch=0
  private pitchRate=0
  private readonly look:RoutePoint={x:0,z:0,yaw:0}

  constructor(private readonly ctx:FieldContext,_resume:boolean,confirm:()=>string) {
    const tune=ctx.tune(ctx.car)
    this.play=new PloughPlay(ctx.car,tune)
    this.run=this.play.run
    this.model=makeVehicle(ctx.car,tune)
    ctx.prepareVehicle?.(this.model)
    Shadows.prepare(this.model.root)
    ctx.root.add(this.model.root)
    this.world=new PloughWorld(ctx,this.play)
    this.model.root.add(this.world.bladeFor(this.model.axles.front))
    this.headlights=dippedBeams(ctx)
    this.hud=ploughPanel(ctx,this.play,confirm,()=>this.advance())
    this.draw(0)
  }
  get phase(){return this.play.phase}
  get score(){return this.play.score}
  // Bettý's call is on the radio: Kvitta answers it, including on the frame
  // the press itself answers the call.
  get calling(){return this.ringing || this.play.calling}

  advance() {
    if(this.ended)return
    this.play.advance()
    this.cheer(true)
    this.finish()
  }

  // R5: a press in the yard before the finish is offered gets the horn and
  // a wave from Bettý, and hurries nothing.
  private cheer(horn:boolean) {
    if(this.play.cheers===this.cheers)return
    this.cheers=this.play.cheers
    this.world.wave()
    if(horn)this.ctx.horn?.('tractor')
  }

  private finish() {
    if(this.ended || this.play.phase!=='done')return
    this.ended=true
    this.ctx.end(tr('The road is open and the lights are on at Sæból.','Vegurinn er opinn og ljósin loga á Sæbóli.'),this.play.score)
  }

  private tune(hz:number,delay=0){this.tunes.push({at:this.clock+delay,hz})}

  // Each event is a sound and a picture: a thump and a spray for a bite, a
  // whump and a heave of powder for a burst, a bell for every lamp.
  private react(e:PloughEvent) {
    const {ctx,world,play,run}=this
    const fx=Math.sin(run.yaw),fz=-Math.cos(run.yaw)
    switch(e.type) {
      case 'bite':
        this.pitchRate-=.95
        world.bite(play.drifts[e.drift],e.slice,fx,fz)
        ctx.impact?.('landing',.55,onCab)
        ctx.townSound?.('solid',.3,0)
        this.tune(330+e.slice*65)
        break
      case 'burst': {
        const drift=play.drifts[e.drift]
        world.burst(drift,e.gold,fx,fz)
        // A burst dips the nose harder; a gold one kicks the cab back.
        this.pitchRate+=e.gold?1.9:e.size==='big'?-1.5:-.6
        if(e.gold) {
          ctx.impact?.('boom',.62,onCab)
          ctx.trick?.(2,1,0)
          ;[784,988,1175,1568].forEach((hz,i)=>this.tune(hz,i*.09))
        } else if(e.size==='big') {
          ctx.impact?.('crash',.5,onCab)
          ;[523,659,784].forEach((hz,i)=>this.tune(hz,i*.1))
        } else {
          ctx.impact?.('landing',.8,onCab)
          this.tune(784)
        }
        break
      }
      case 'lamp':this.tune(lampNotes[e.lamp%lampNotes.length],.05);break
      case 'skittle': {
        const k=play.skittles[e.skittle]
        const side=Math.max(-1,Math.min(1,((k.x-run.x)*-fz+(k.z-run.z)*fx)/4))
        world.topple(e.skittle,fx,fz)
        ctx.townSound?.('topple',.75,side)
        break
      }
      case 'sink':world.sink(play.drifts[e.drift]);break
      case 'lights':lightsChord.forEach((hz,i)=>this.tune(hz,i*.22));break
      case 'parked':this.tune(392);break
      case 'boost':ctx.chime?.(880);break
    }
  }

  private draw(dt:number) {
    const {run,model,ctx,play,eye,aim}=this
    const {x,z,yaw,speed,recovered}=run
    const motion=ctx.motion!==false
    const dx=Math.sin(yaw),dz=-Math.cos(yaw)
    const front=-model.axles.front,rear=model.axles.rear
    // On the road part the wheels stand on the road itself (see roadTop).
    const f=Math.max(ctx.ground(x+front*dx,z+front*dz),roadTop(play.route,play.s+front,play.lateral))
    const b=Math.max(ctx.ground(x-rear*dx,z-rear*dz),roadTop(play.route,play.s-rear,play.lateral))
    const slope=ctx.ground(x-dz,z+dx)-ctx.ground(x+dz,z-dx)
    const h=(b*front+f*rear)/(front+rear)+.023
    // A stiff damped spring: the nose dips on a bite and settles in about
    // half a second. Reduced motion keeps the tractor level.
    if(dt && motion) {
      this.pitchRate+=(-140*this.pitch-11*this.pitchRate)*dt
      this.pitch=MathUtils.clamp(this.pitch+this.pitchRate*dt,-.16,.2)
    } else this.pitch=this.pitchRate=0
    model.root.position.set(x,h+Math.min(0,this.pitch)*.25,z)
    model.root.rotation.set(Math.atan2(f-b,front+rear)+this.pitch,-yaw,Math.atan2(slope,2),'YXZ')
    if(recovered)model.resetMotion?.()
    model.update(dt,speed,run.steer,run.braking,play.boost>0,motion)
    this.headlights(run)
    this.world.update(dt,run)
    this.hud.update(dt)
    let fov=56
    if(play.phase==='outro') {
      // First the look back up the valley from behind the yard: every lamp
      // he lit burns in a line along the lane he opened, the tractor in the
      // foreground. Then Bettý at her switch, then the yard and the church.
      this.shot+=dt
      const church=this.world.churchAt
      const switchShot=ploughOutro.lookBack+2
      if(this.shot<ploughOutro.lookBack) {
        const route=play.route,end=routeInto(route,route.length,this.look)
        const ex=end.x,ez=end.z
        const back=routeInto(route,route.length-70,this.look)
        let ux=ex-back.x,uz=ez-back.z,l=Math.hypot(ux,uz)||1
        ux/=l;uz/=l
        let cx=church.x-ex,cz=church.z-ez
        l=Math.hypot(cx,cz)||1
        cx=cx/l+ux;cz=cz/l+uz
        l=Math.hypot(cx,cz)||1
        // Low enough that the tractor sits above the caption strip, the
        // lamps running away from it up the valley.
        const t=this.shot/ploughOutro.lookBack,e=t*t*(3-2*t),far=17-3*e
        const px=ex+cx/l*far,pz=ez+cz/l*far
        eye.set(px,ctx.ground(px,pz)+4.6-.8*e,pz)
        aim.set(back.x,ctx.ground(back.x,back.z)+.4,back.z)
        fov=50
      } else if(this.shot<switchShot) {
        // Bettý by her door, the house behind her, reaching for the switch.
        const b=this.world.bettyAt,bx=b.x||x,bz=b.z||z
        let ux=x-bx,uz=z-bz
        const l=Math.hypot(ux,uz)||1
        ux/=l;uz/=l
        const gy=ctx.ground(bx,bz)
        eye.set(bx+ux*4.6-uz*1.8,gy+1.7,bz+uz*4.6+ux*1.8)
        aim.set(bx,gy+1.15,bz)
        fov=46
      } else {
        // Then up and back over the ploughed road: the last lamps lead the
        // eye into the yard, to the tree, the house and the church strings.
        const t=Math.min(1,(this.shot-switchShot)/6),e=t*t*(3-2*t)
        const tree=this.world.tree,back=9+e*13
        eye.set(x-dx*back,h+3.4+e*8,z-dz*back)
        aim.set(MathUtils.lerp(tree.x,church.x,.45),h+2.2-e*.6,MathUtils.lerp(tree.z,church.z,.45))
        fov=54
      }
      this.bearing=yaw
    } else {
      const gap=yaw-this.bearing
      this.bearing=!dt||!motion||recovered?yaw:
        this.bearing+Math.atan2(Math.sin(gap),Math.cos(gap))*-Math.expm1(-dt*6)
      const sx=Math.sin(this.bearing),sz=-Math.cos(this.bearing)
      const ex=x-8.6*sx,ez=z-8.6*sz,ax=x+7*sx,az=z+7*sz
      eye.set(ex,Math.max(ctx.ground(ex,ez)+2.4,h+3.9),ez)
      aim.set(ax,h+.9+MathUtils.clamp((ctx.ground(ax,az)-h)*.8,-1.4,.45),az)
      fov=58+(motion?Math.min(6,Math.abs(speed)*.3)+(play.boost>0?3:0):0)
    }
    ctx.draw(eye,aim,fov,dt,model,speed)
  }

  update(dt:number,input:Drive) {
    if(this.ended)return
    const {play,run,ctx}=this
    this.clock+=dt
    this.ringing=play.calling
    play.update(dt,input as PloughInput)
    for(const e of play.events)this.react(e)
    // Main sounds Kvitta itself; a press of the finish button gets the horn.
    this.cheer(!(input as PloughInput).kvitta)
    for(let i=this.tunes.length-1;i>=0;i--) {
      if(this.tunes[i].at>this.clock)continue
      ctx.chime?.(this.tunes[i].hz)
      this.tunes.splice(i,1)
    }
    this.finish()
    if(this.ended)return
    this.draw(dt)
    ctx.motor?.(dt,Math.abs(run.speed),run.braking?0:input.throttle,false,run.impact,play.boost>0,undefined,undefined,run)
  }

  dispose() {
    this.ended=true
    this.hud.dispose()
    this.world.dispose()
  }
}
