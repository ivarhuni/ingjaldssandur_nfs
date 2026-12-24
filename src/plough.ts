import { MathUtils, Vector3 } from 'three'
import type { FieldContext, FieldMode } from './field'
import { handset } from './handset'
import { assistive } from './hud-things'
import { tr } from './i18n'
import { ploughClip, PloughPlay, ploughOutro, routeInto, type PloughEvent, type PloughInput, type RoutePoint } from './plough-play'
import { clearFinish } from './plough-road'
import { PloughWorld, roadTop } from './plough-world'
import { roofHorn } from './plough-horn'
import { dippedBeams } from './roam-lights'
import { Shadows } from './shadows'
import { storyCast } from './story-book'
import { storyPortrait } from './story-portraits'
import { storyVoiceClips } from './story-voices'
import type { Drive } from './types'
import { makeVehicle } from './vehicle'
import { dialOf } from './speedo'
import type { WayGoal } from './way'
import { rideGuide } from './way-ride'
import { mateKey } from './trailride-hud'

export { readPlough } from './plough-play'
export const ploughTitle=()=>tr('Lights at Sæból','Ljósin á Sæbóli')

const paths={
  plough:'M3 25h4l2-9h9l3 5h4v4M9 16l2-7h6l1 7M25 14l4 2v10l-4 2M11 25a3 3 0 1 0 .01 0m11 0a2 2 0 1 0 .01 0',
  lamp:'M13 3h6l2 6H11ZM16 9v20m-5 0h10M11 9l-2 4m14-4 2 4',
  next:'M8 6l10 10L8 26M17 6l10 10-10 10',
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
// The task card with ten drifts as pips (small and big), Bettý's captions and
// the key of the pedal: nothing else (the owner, 23 December 2026: "too noisy").
// The dial is the way-finder's. The child sees only pictures; the counts live
// in assistive text. Text and rows are rebuilt only when the numbers behind
// them change.
export function ploughPanel(ctx:FieldContext,play:PloughPlay) {
  const root=document.createElement('div')
  root.className='story-hud plough-run'
  root.innerHTML=`
    <div class="story-task">
      <span data-picture>${icon('plough')}</span>
      <div><b>${ploughTitle()}</b><span data-track aria-hidden="true"></span><b data-task class="${assistive}"></b><b data-left class="${assistive}"></b></div>
    </div>
    <div class="story-voice">
      <div data-face></div>
      <div class="story-words" role="status"><b></b><span></span><p></p></div>
    </div>
    <div class="story-instruments">
      <div class="story-command" role="status"><kbd></kbd><b class="${assistive}"></b></div>
    </div>
    <kbd class="trail-key" data-seat="helper" hidden></kbd>`
  const pick=(selector:string)=>root.querySelector<HTMLElement>(selector)!
  const el={task:pick('[data-task]'),track:pick('[data-track]'),left:pick('[data-left]'),face:pick('[data-face]'),
    name:pick('.story-words b'),role:pick('.story-words span'),words:pick('.story-words p'),
    key:pick('.story-command kbd'),action:pick('.story-command b')}
  const write=writer(),mate=mateKey(ctx,pick('.trail-key'),'horn')
  // What stands behind the text on screen: rebuild only when it changes.
  let line:unknown,spoken:unknown,radio=false,shownPhase='',track=-1,left=-1,task=''
  // No sign of what one runs into, and no count of it, while the road is ploughed.
  ctx.hud.classList.add('plough-calm')
  ctx.hud.append(root)
  const flag=(name:string,on:boolean)=>{if(root.hasAttribute(name)!==on)root.toggleAttribute(name,on)}
  return {
    update(dt=0,honked=false){
      const {phase}=play
      if(phase==='done')return
      mate(dt,phase==='drive',honked)
      if(phase!==shownPhase){shownPhase=phase;root.dataset.phase=phase}
      flag('data-idle',phase==='drive' && play.idle>6)
      // Whoever cannot read hears it: a line without a recording stays off the glass.
      const now=play.line&&storyVoiceClips[ploughClip(play.line)]?play.line:undefined
      if(now!==line || radio!==play.overRadio) {
        line=now
        radio=play.overRadio
        flag('data-line',!!now)
        if(now && now!==spoken) {
          spoken=now
          ctx.say?.(ploughClip(now),radio)
        }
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
        // One key on the road, none once the tractor finds its own way in.
        write(el.key,stage==='drive'?ctx.hint?.('throttle')??'W':'')
        write(el.action,stage==='drive'?tr('Plough on','Áfram'):tr('Bettý is waiting','Bettý bíður'))
      }
      // One number holds every pip's state. The next drift follows from it.
      let key=0
      for(const d of play.drifts)key=key*2+(d.gone?1:0)
      if(key!==track) {
        track=key
        const next=play.nextDrift
        el.track.innerHTML=play.drifts.map(d=>'<i class="'+d.size+(d.gone?' past':d===next?' now':'')+'"></i>').join('')
      }
      const standing=play.drifts.length-play.gone
      if(standing!==left) {
        left=standing
        write(el.left,standing===1?tr('1 drift left','1 skafl eftir'):tr(`${standing} drifts left`,`${standing} skaflar eftir`))
      }
    },
    dispose(){root.remove()},
  }
}

// The plough's own sounds sit at the camera: centred and close.
const onCab={pan:0,distance:0} as const
// One soft note for a lamp, the same for all nineteen: no scale climbs with the way.
const lampNote=392

export class Plough implements FieldMode {
  readonly play:PloughPlay
  readonly run
  private readonly model
  private readonly world
  private readonly restore
  private readonly hud
  private readonly headlights
  private readonly horn
  private readonly guide
  private readonly goal:WayGoal
  private readonly eye=new Vector3()
  private readonly aim=new Vector3()
  private bearing=0
  private ended=false
  private shot=0
  private clock=0
  // Whether Bettý was calling when this frame began: the press that
  // answers her is heard as the radio, not the horn.
  private ringing=true
  private cheers=0
  // The second seat's job on the road is the tractor's horn: when it last sounded.
  private honked=-1
  // The tractor's nose dips on a bite and settles: a damped spring in
  // pitch (radians, nose up positive) and its rate.
  private pitch=0
  private pitchRate=0
  private readonly look:RoutePoint={x:0,z:0,yaw:0}

  constructor(private readonly ctx:FieldContext,resume:boolean,_confirm:()=>string) {
    const tune=ctx.tune(ctx.car)
    this.play=new PloughPlay(ctx.car,tune,undefined,resume,!!ctx.onTrail)
    this.run=this.play.run
    this.model=makeVehicle(ctx.car,tune)
    ctx.prepareVehicle?.(this.model)
    Shadows.prepare(this.model.root)
    ctx.root.add(this.model.root)
    this.world=new PloughWorld(ctx,this.play)
    this.restore=clearFinish(ctx.root,ctx.track)
    this.horn=roofHorn(this.model.root)
    this.model.root.add(this.world.bladeFor(this.model.axles.front))
    this.headlights=dippedBeams({...ctx,ground:(x,z)=>this.world.top(x,z)})
    this.hud=ploughPanel(ctx,this.play)
    const {route}=this.play,along=Array.from(route.xs,(x,i)=>({x,z:route.zs[i]})),end=along[along.length-1]
    this.goal={...end,radius:6,picture:icon('lamp'),along}
    this.guide=rideGuide(ctx,dialOf(ctx.car))
    if(ctx.kit){ctx.kit.wipes('fade');ctx.kit.dissolve=true}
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

  // Each event is a sound and a picture: a thump and a spray for a bite, a
  // thump and a heave of powder for a burst, one soft note for every lamp.
  private react(e:PloughEvent) {
    const {ctx,world,play,run}=this
    const fx=Math.sin(run.yaw),fz=-Math.cos(run.yaw)
    switch(e.type) {
      case 'bite':
        this.pitchRate-=.95
        world.bite(play.drifts[e.drift],e.slice,fx,fz)
        ctx.impact?.('landing',.55,onCab)
        ctx.townSound?.('solid',.3,0)
        break
      case 'burst': {
        const drift=play.drifts[e.drift]
        world.burst(drift,e.gold,fx,fz)
        // A burst dips the nose harder; a gold one kicks the cab back.
        this.pitchRate+=e.gold?1.9:e.size==='big'?-1.5:-.6
        ctx.impact?.('landing',.8,onCab)
        break
      }
      case 'lamp':ctx.chime?.(lampNote);break
      case 'skittle': {
        const k=play.skittles[e.skittle]
        const side=Math.max(-1,Math.min(1,((k.x-run.x)*-fz+(k.z-run.z)*fx)/4))
        world.topple(e.skittle,fx,fz)
        ctx.townSound?.('topple',.75,side)
        break
      }
      case 'sink':world.sink(play.drifts[e.drift]);break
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
    model.update(dt,speed,run.steer,run.braking,false,motion)
    this.headlights(run)
    this.world.update(dt,run)
    this.horn(dt,this.honked===this.clock)
    this.hud.update(dt,this.honked===this.clock)
    this.guide.update(dt,{x,z,yaw,speed,steer:run.steer,impact:run.impact,recovered,nitro:undefined,boosting:false},this.goal,play.phase==='drive')
    let fov=56
    if(play.phase==='outro') {
      // First the look back up the valley from behind the yard: every lamp
      // he lit burns in a line along the lane he opened, the tractor in the
      // foreground. Then Bettý at her switch, then the yard and the church.
      // Three pictures, one cut after the other: a lens that flew between
      // them had the tree and the tractor against the glass on its way. The
      // tractor stands whole and clear above the caption strip in each.
      // When she has her spare wheel to give away, the lens stays with her.
      this.shot+=dt
      const church=this.world.churchAt,scene=this.shot<ploughOutro.lookBack?0:play.wheel||this.shot<ploughOutro.tree?1:2
      // Said well before the first cut, once the lens has flown here: a film
      // that is announced in the frame of its cut is hidden behind a wipe.
      if(this.shot>1)ctx.kit?.filming()
      if(!scene) {
        const route=play.route,end=routeInto(route,route.length,this.look)
        const ex=end.x,ez=end.z
        const back=routeInto(route,route.length-70,this.look)
        let ux=ex-back.x,uz=ez-back.z,l=Math.hypot(ux,uz)||1
        ux/=l;uz/=l
        let cx=church.x-ex,cz=church.z-ez
        l=Math.hypot(cx,cz)||1
        cx=cx/l+ux;cz=cz/l+uz
        l=Math.hypot(cx,cz)||1
        const t=this.shot/ploughOutro.lookBack,e=t*t*(3-2*t),far=22-3*e
        const px=ex+cx/l*far,pz=ez+cz/l*far
        eye.set(px,h+4.6-.8*e,pz)
        aim.set(back.x,ctx.ground(back.x,back.z)-3,back.z)
        fov=50
      } else if(scene===1) {
        // Bettý on the step of her own door, her hand on the switch.
        const {bettyFigure:b}=this.world
        eye.copy(b.eye)
        aim.copy(b.aim)
        fov=46
      } else {
        // Then up and back over the ploughed road: the last lamps lead the
        // eye into the yard, to the tree, the house and the church strings.
        const t=Math.min(1,Math.max(0,this.shot-ploughOutro.tree)/5.4),e=t*t*(3-2*t)
        // Left of the tractor, so that the way to the people before it is free.
        const tree=this.world.tree,back=17+e*4,left=7+e*13
        eye.set(x-dx*back+dz*left,h+4.2+e*4,z-dz*back-dx*left)
        aim.set(MathUtils.lerp(tree.x,church.x,.45),h+.2-e*1.2,MathUtils.lerp(tree.z,church.z,.45))
        fov=54
      }
      this.bearing=yaw
    } else {
      const gap=yaw-this.bearing
      this.bearing=!dt||!motion||recovered?yaw:
        this.bearing+Math.atan2(Math.sin(gap),Math.cos(gap))*-Math.expm1(-dt*6)
      const sx=Math.sin(this.bearing),sz=-Math.cos(this.bearing)
      // High enough to look past the rear wheels to both ends of the blade
      // and the snow that rolls off them, and down on the road it leaves.
      const ex=x-9*sx,ez=z-9*sz,ax=x+6*sx,az=z+6*sz
      eye.set(ex,Math.max(ctx.ground(ex,ez)+2.4,h+5.7),ez)
      aim.set(ax,h+.9+MathUtils.clamp((ctx.ground(ax,az)-h)*.8,-1.4,.45),az)
      fov=58+(motion?Math.min(6,Math.abs(speed)*.3):0)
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
    if(input.item && play.phase==='drive' && ctx.second?.() && this.clock-this.honked>1) {
      this.honked=this.clock
      ctx.horn?.('tractor')
    }
    // Main sounds Kvitta itself; a press of the finish button gets the horn.
    this.cheer(!(input as PloughInput).kvitta)
    this.finish()
    if(this.ended)return
    this.draw(dt)
    ctx.motor?.(dt,Math.abs(run.speed),run.braking?0:input.throttle,false,run.impact,false,undefined,undefined,run)
  }

  dispose() {
    this.ended=true
    this.hud.dispose()
    this.guide.dispose()
    this.world.dispose()
    this.restore()
  }
}
