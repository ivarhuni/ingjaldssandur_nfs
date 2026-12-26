import { MathUtils, Vector3, type Group, type Object3D } from 'three'
import { bridge, deckHalfLength } from './descent'
import type { FieldContext, FieldMode } from './field'
import { neonSign } from './neon-art'
import { leverModel, leverPlay, LeverSparks, silence, type LeverEvent, type LeverKind, type LeverPlay } from './neon-lever'
import { allNeon, hallWave, neon, neonHex, neonSite, neonWave, stormBlackout, waveLength, waveStep, type NeonPlace } from './neon-save'
import { strikeLength, type NeonSigns } from './neon-signs'
import { makeStoryActors } from './story-actors'
import type { StoryInput } from './story-controls'
import { gripHeight } from './story-grip'
import type { HeldCue } from './scene-sound'
import { keepLight } from './valley-photo'
import { tr } from './i18n'
import { makeVehicle } from './vehicle'
import { dressSagaCar } from './saga-dress'
import type { VehicleModel } from './types'

// Aron and Grandpa at one lever: the dark sign behind them, one hand on the
// red handle, and then the whole place in its own colour. Nobody speaks.
const smooth=MathUtils.smoothstep,mix=MathUtils.lerp

// Where the pair stands in front of each sign, in the sign's own frame:
// metres out from its face, metres across, and a turn of the pair. Then the
// lens for the pull, the one that opens on the lit sign, and the one high over
// the lane that shows what this light did to the valley.
interface Lens {readonly out:number,readonly across:number,readonly high:number,readonly aim:number,readonly fov:number,
  /** Looks past the sign: metres out from it and across. */
  readonly past?:readonly [out:number,across:number]}
interface Stage {readonly at:NeonPlace,readonly out:number,readonly across:number,readonly turn?:number,readonly pull:Lens,readonly lit:Lens,readonly far?:Lens}
// Leave room below their boots for the lit caption throughout the dolly.
// The long sight line down the row of bales needs a deeper tilt.
const stages:Readonly<Record<NeonPlace,Stage>>={
  brekka:{at:'brekka',out:15,across:-1.5,pull:{out:20.2,across:.3,high:.62,aim:-3.2,fov:46},lit:{out:24,across:-9,high:2.4,aim:-3.1,fov:44},far:{out:78,across:-32,high:38,aim:13,past:[-6,-39],fov:44}},
  astun:{at:'astun',out:7.5,across:-1.5,pull:{out:12.6,across:.4,high:.6,aim:-3.1,fov:52},lit:{out:16,across:-4,high:1.6,aim:-3.65,fov:46},far:{out:56,across:63,high:38,aim:13,past:[37,-19],fov:46}},
  bales:{at:'bales',out:.2,across:-46,turn:-1.5708,pull:{out:1.2,across:-51.2,high:1.05,aim:.2,fov:44},lit:{out:3.5,across:-55,high:4.2,aim:-6.2,fov:42},far:{out:3.5,across:-115,high:38,aim:20,fov:50}},
  saebol:{at:'saebol',out:6.4,across:-1.8,pull:{out:11,across:.2,high:.6,aim:-2.7,fov:60},lit:{out:17,across:6,high:2,aim:-.4,fov:44},far:{out:46,across:68,high:38,aim:10,past:[25,-8],fov:50}},
  hall:{at:'hall',out:7.5,across:-1.4,pull:{out:12.7,across:.2,high:.55,aim:-2.6,fov:54},lit:{out:17,across:3.4,high:1.4,aim:-2.25,fov:46},far:{out:60,across:-59,high:38,aim:13,past:[18.4,14.5],fov:46}},
  airstrip:{at:'airstrip',out:.6,across:-18,turn:-1.5708,pull:{out:1.2,across:-23.2,high:1.35,aim:.5,fov:44},lit:{out:0,across:-30,high:5.5,aim:-.4,fov:48},far:{out:0,across:-90,high:38,aim:13,fov:48}},
  alfadalur:{at:'alfadalur',out:4.2,across:1.9,pull:{out:9.2,across:2.35,high:.9,aim:-1.5,fov:46},lit:{out:8.4,across:3.6,high:1.5,aim:-2.2,fov:50},far:{out:50,across:-48,high:38,aim:13,past:[14,23],fov:44}},
  hraun:{at:'hraun',out:13,across:-1.4,pull:{out:18.2,across:.5,high:.55,aim:-4.4,fov:52},lit:{out:21,across:3.1,high:2,aim:-4.25,fov:44},far:{out:82,across:-20,high:38,aim:13,past:[-1,-32],fov:44}},
  gudnabud:{at:'hall',out:3.1,across:2.2,pull:{out:8.8,across:3.4,high:1.1,aim:-3.8,fov:54},lit:{out:8.8,across:3.4,high:1.1,aim:-3.8,fov:54}},
  bridge:{at:'bridge',out:0,across:0,pull:{out:0,across:0,high:0,aim:0,fov:44},lit:{out:0,across:0,high:0,aim:0,fov:44}},
}
export const neonStages=stages

export function findSigns(from:Object3D):NeonSigns|undefined {
  let top=from,found:NeonSigns|undefined
  while(top.parent)top=top.parent
  top.traverse(node=>{if(node.userData.neon)found=node.userData.neon as NeonSigns})
  return found
}
const kinds:Partial<Record<NeonPlace,LeverKind>>={alfadalur:'cord',gudnabud:'great'}
// The storm takes the valley first, seen from above the hall.
const opening=stormBlackout.length*waveStep+.7
const runIn=5.8
/** Seconds from the thunk: the lens rises over the farm and is there, the two
    at the breaker turn to look at the house, and the picture is taken. */
export const leverRise={from:2.5,to:8,turn:6,ends:10.5} as const
const rising=(t:number)=>MathUtils.smootherstep(t,leverRise.from,leverRise.to)
/** From the middle of the pair to the switch, so Aron's own arm reaches the
    handle from the top to the jaws. Only two of his suits have a hand that
    closes round things. */
export const standOff:Readonly<Record<LeverKind,number>>={lever:.99,cord:.97,great:1.18}
export const leverSuit=(winter=false)=>winter?'snowmobile':'rally'

/** The world a lever stands in. The last two chapters of winter are white. */
export const leverWorld=(place:NeonPlace)=>
  ({car:'cx30',light:'aurora',winter:place==='hraun'||place==='gudnabud'}) as const

/** What the hands are to do there, on its card and in the pause. */
const neonJob=(place:NeonPlace,crossing:boolean)=>crossing?tr('Drive over the bridge','Aktu yfir brúna'):place==='alfadalur'?tr('Pull the cord','Togaðu í snúruna'):
  place==='gudnabud'?tr('Pull the big switch','Taktu í stóra rofann'):tr('Pull the lever','Taktu í rofann')

export class NeonScene implements FieldMode {
  readonly phase='drive' as const
  readonly calling=false
  get errand() {return neonJob(this.place,this.crossing)}
  readonly play:LeverPlay
  private readonly great:boolean
  private readonly crossing:boolean
  private readonly kept:readonly NeonPlace[]
  private readonly signs?:NeonSigns
  private readonly actors?:ReturnType<typeof makeStoryActors>
  private readonly lever?:ReturnType<typeof leverModel>
  private readonly sparks?:LeverSparks
  private readonly car?:VehicleModel
  private readonly props:Group[]=[]
  private readonly hud:LeverHud
  private readonly site=new Vector3()
  private readonly out=new Vector3(0,0,1)
  private readonly eye=new Vector3()
  private readonly aim=new Vector3()
  private readonly contact=new Vector3()
  private time=0
  private travel=0
  private speed=0
  private shake=0
  private lift=0
  private reach=0
  private finished=false
  private asked=false
  private wind?:HeldCue
  private told=false
  /** The arm that comes to rest on Aron's shoulder. */
  private readonly embrace:Object3D[]=[]

  // When s09-end is installed, the hold cues the film and its rope team
  // throws the switch. Standalone play still performs the whole wave.
  constructor(private readonly ctx:FieldContext,readonly place:NeonPlace,
    private readonly startGreatSwitch?:()=>void) {
    const stage=stages[place],signs=this.signs=findSigns(ctx.root)
    const mounted=signs?.mounted.get(stage.at)
    if(mounted) {
      this.site.copy(mounted.site)
      this.out.copy(mounted.normal).normalize()
    }
    this.great=place==='gudnabud'
    this.crossing=place==='bridge'
    this.kept=neon.lit.filter(id=>id!==place)
    const seats=ctx.pedals?.()?.length===2?2:1
    const seconds=this.great?waveLength(this.kept.length+1)+1.2:strikeLength(place)
    this.play=leverPlay(place,seats,seconds,stage.far?leverRise.ends:this.crossing?silence+seconds+3.4:undefined)
    neon.show(this.great && startGreatSwitch?allNeon('off'):{[place]:'off'})
    if(this.crossing) {
      this.car=makeVehicle(ctx.car,{...ctx.tune(ctx.car),wing:false,neon:false})
      dressSagaCar(ctx.car,this.car)
      ctx.prepareVehicle?.(this.car)
      ctx.root.add(this.car.root)
    } else {
      const actors=this.actors=makeStoryActors(undefined,leverSuit(ctx.winter))
      const yaw=Math.atan2(this.out.x,this.out.z)+(stage.turn??0)
      const at=this.point(stage.out,stage.across)
      actors.root.position.set(at.x,ctx.ground(at.x,at.z),at.z)
      actors.root.rotation.y=yaw
      actors.root.visible=true
      actors.ground(ctx.ground)
      actors.joi.traverse(node=>{if(node.name==='Shoulder'&&node.position.x<0)this.embrace.push(node,...node.children.filter(c=>c.name==='Elbow'))})
      const kind=kinds[place]??'lever',lever=this.lever=leverModel(kind)
      const c=Math.cos(yaw),s=Math.sin(yaw),lx=standOff[kind]
      lever.root.position.set(at.x+c*lx,ctx.ground(at.x+c*lx,at.z-s*lx),at.z-s*lx)
      lever.root.rotation.y=yaw
      this.sparks=new LeverSparks()
      lever.root.add(this.sparks.mesh)
      this.contact.copy(lever.contact)
      ctx.root.add(actors.root,lever.root)
      this.props.push(actors.root,lever.root)
    }
    this.hud=new LeverHud(ctx,place,seats,this.crossing)
    this.draw(0)
  }

  // A point in front of the sign: metres out from its face and across it.
  private point(out:number,across:number) {
    const {x,z}=this.out
    return {x:this.site.x+x*out+z*across,z:this.site.z+z*out-x*across}
  }
  /** The storm is still taking the lights, and there is nothing to hold. */
  private get storm() { return this.great && !this.startGreatSwitch }
  private get waiting() { return this.storm && this.time<opening }
  advance() { /* The hold is the scene. Nothing skips it. */ }

  update(dt:number,input:StoryInput) {
    if(this.finished)return
    this.time+=dt
    const pedals=this.ctx.pedals?.()??[input.throttle>=.45]
    if(this.waiting) {
      neon.show(neonWave(stormBlackout,this.time-.6,'off',[...this.kept]))
      this.play.update(0,pedals.map(()=>true))
      this.hud.update(this.play,true)
      this.draw(dt)
      return
    }
    if(!this.asked) {
      this.asked=true
      this.ctx.say?.(leverVoice(this.place))
    }
    if(this.storm && !this.play.thrown)neon.show(allNeon('off'))
    const events=this.crossing?this.cross(dt,pedals):this.play.update(dt,pedals)
    if(this.great && this.startGreatSwitch && events.includes('thunk')) {
      this.finished=true
      this.startGreatSwitch()
      return
    }
    const holding=this.play.hands.every(Boolean) && !this.play.thrown
    this.shake=holding?Math.min(1,this.shake+dt*2.4):Math.max(0,this.shake-dt*5)
    for(const event of events)this.hear(event)
    if(stages[this.place].far && this.play.since>=3.2) {
      this.wind??=this.ctx.sceneCue?.('wind',{gain:.4,hold:true})
      // From here on he counts in the picture. Nothing stands before it.
      this.hud.fade(smooth(this.play.since,3.2,3.8))
    }
    if(this.place==='brekka' && !this.told && this.play.since>=leverRise.to) {
      this.told=true
      this.ctx.say?.('s01-end-1',true)
    }
    if(this.great && this.play.since>=.25) {
      // Nine colours, outward from the hall, one every 0.35 s.
      const among=[...this.kept,this.place],t=this.play.since-.25
      if(t<waveLength(among.length)+.05)neon.show(neonWave(hallWave,t,'on',among))
      else neon.show()
    }
    // If a pedal came over from the film, open Aron's fingers and lift
    // the matching pedal in time with his hand. Only the input arms a seat.
    const stuck=this.play.stuck
    if(stuck.some(Boolean)) {
      const beat=(this.time-(this.storm?opening:0))%1.35
      this.lift=smooth(beat,.06,.38)*(1-smooth(beat,.72,1.18))
    } else this.lift=Math.max(0,this.lift-dt*7)
    this.hud.update(this.play,false,this.crossing?pedals:this.play.hands,stuck,this.lift)
    this.draw(dt)
    if(this.finished)this.leave()
  }

  private leave() {
    const {ctx,place}=this,canvas=ctx.hud.ownerDocument.querySelector<HTMLCanvasElement>('#scene canvas')
    const {far}=stages[place]
    if(far && canvas) {
      // Where the light stands in the last picture.
      const ahead=this.aim.clone().sub(this.eye).normalize(),side=new Vector3(-ahead.z,0,ahead.x).normalize(),over=new Vector3().crossVectors(side,ahead)
      const to=this.site.clone().sub(this.eye),d=2*to.dot(ahead)*Math.tan(MathUtils.degToRad(far.fov/2))
      void keepLight(canvas,place,.5+to.dot(side)/d*canvas.height/canvas.width,.5-to.dot(over)/d)
    }
    neon.light(place)
    neon.show()
    ctx.end(neonSite(place))
  }

  // Over the bridge the pedal drives the car, and the wheels do the rest.
  private cross(dt:number,pedals:readonly boolean[]) {
    const {play}=this
    const go=play.thrown || pedals.some(Boolean)
    // Ease down to a parade pace so all nine colours can catch the car
    // while it is still on the eight-metre deck. Travel is in metres.
    const pace=mix(3.7,2.05,smooth(this.travel,0,runIn))
    this.speed=go?mix(this.speed,pace,1-Math.exp(-dt*7)):0
    this.travel+=this.speed*dt
    play.held=Math.min(1,this.travel/runIn)
    if(!play.thrown && play.held>=1)play.since=.25
    const events=play.thrown?play.update(dt,pedals):[]
    this.ctx.motor?.(dt,this.speed,go?.5:0,false,0,false)
    return events
  }

  private hear(event:LeverEvent) {
    const {ctx,place}=this
    switch(event) {
      case 'creak':ctx.neonCue?.('creak',place);break
      case 'spark':
        this.sparks?.burst(this.contact,.8)
        ctx.neonCue?.('spark',place)
        this.hud.say(this.play.seats===2?tr('Both together!','Bæði saman!'):tr('Keep holding!','Ekki sleppa!'))
        break
      case 'thunk':
        this.sparks?.burst(this.contact,1.5)
        ctx.neonCue?.('thunk',place)
        break
      case 'sign':
        neon.light(place)
        if(!this.great)neon.show()
        ctx.neonCue?.('gas',place)
        break
      case 'hold':
        if(!stages[place].far)this.hud.flash(ctx.motion!==false)
        this.hud.say(tr(neonSite(place)+' is lit','Ljósin loga: '+neonSite(place)))
        break
      case 'answer':if(!this.crossing)ctx.neonCue?.('answer',place);break
      case 'done':this.finished=true;break
    }
  }

  private lens(lens:Lens,drift=0) {
    const at=this.point(lens.out+drift,lens.across)
    const y=this.ctx.ground(at.x,at.z)
    const to=this.point(...lens.past??[0,0])
    return {eye:new Vector3(at.x,y+lens.high,at.z),aim:new Vector3(to.x,this.site.y+lens.aim,to.z),fov:lens.fov}
  }

  private draw(dt:number) {
    const {ctx,play}=this,motion=ctx.motion!==false
    if(this.crossing) {this.drawBridge(dt);return}
    const actors=this.actors!,lever=this.lever!
    // In the film version the hold only takes the slack out of the rope.
    const pulled=play.held*(this.great && this.startGreatSwitch ? .13 : 1)
    // Catch an early pull. A quick tap mustn't rewind the reaching arm.
    this.reach=Math.max(this.reach,smooth(this.time-(this.storm?opening-.4:0),.25,1.05),smooth(play.held,0,.28))
    lever.set(pulled,motion?this.shake*(this.great?1.8:.8):0)
    this.sparks!.update(dt)
    const g=lever.grip(pulled)
    const hold=play.since>1.1?1-smooth(play.since,1.1,1.6):this.reach
    const lit=play.since-.25
    // They look at the handle, then the cheer is on the sign's own time.
    const pose=lit>.97?4.05+Math.min(1.75,(lit-.97)*.9):2.1
    const rise=lever.root.position.y-actors.root.position.y
    const {lift}=this
    actors.pose(pose,false,motion,0,{
      x:standOff[kinds[this.place]??'lever']+g.x+gripHeight*Math.sin(g.lean)-.12*lift,
      y:rise+g.y-gripHeight*Math.cos(g.lean)+.23*lift,
      z:g.z,lean:g.lean,hold:hold*(1-.19*lift),
    })
    const stage=stages[this.place]
    if(this.great) {this.drawGreat(dt,stage);return}
    if(play.since>leverRise.turn)this.lookHome(smooth(play.since,leverRise.turn,leverRise.turn+1.1))
    const a=this.lens(stage.pull),b=this.lens(stage.lit)
    const u=motion?smooth(lit,.55,3.2):Number(lit>.55)
    // A small push in while the hand is down, and a jolt with the thunk.
    const push=motion?.35*pulled*(1-u):0,jolt=motion&&play.since>=0?.045*Math.exp(-play.since*9)*Math.sin(play.since*70):0
    this.eye.lerpVectors(a.eye,b.eye,u)
    this.eye.lerp(actors.root.position,push*.1)
    this.eye.y+=jolt
    this.aim.lerpVectors(a.aim,b.aim,u)
    let fov=mix(a.fov,b.fov,u)
    const v=stage.far?motion?rising(play.since):Number(play.since>3.2):0
    if(v) {
      // One move: it starts while the first one is still ending.
      const c=this.lens(stage.far!)
      this.eye.lerp(c.eye,v)
      this.aim.lerp(c.aim,v)
      this.eye.y=Math.max(this.eye.y,ctx.ground(this.eye.x,this.eye.z)+1.4)
      fov=mix(fov,c.fov,v)
    }
    if(this.signs)this.signs.across=mix(1,3.4,v)
    ctx.draw(this.eye,this.aim,fov,dt)
  }

  // The two at the breaker turn round to the house, towards each other, and
  // Grandpa's hand comes to rest on Aron's shoulder.
  private lookHome(k:number) {
    const {joi,aron}=this.actors!,[shoulder,elbow]=this.embrace
    joi.rotation.y=Math.PI*k
    aron.rotation.y=-Math.PI*k
    joi.position.x=mix(-.48,-.4,k)
    aron.position.x=mix(.48,.26,k)
    if(shoulder)shoulder.rotation.set(mix(shoulder.rotation.x,0,k),mix(shoulder.rotation.y,0,k),mix(shoulder.rotation.z,-.7,k))
    if(elbow)elbow.rotation.set(mix(elbow.rotation.x,0,k),0,mix(elbow.rotation.z,0,k))
    this.actors!.root.updateMatrixWorld(true)
    this.actors!.ground(this.ctx.ground)
  }

  private drawGreat(dt:number,stage:Stage) {
    const {ctx,play}=this,lit=play.since-.25,wave=waveLength(this.kept.length+1)
    const high=this.storm && (this.time<opening-.35 || lit>=.18 && lit<wave+1.1)
    if(this.signs)this.signs.across=high?3.4:1
    if(high) {
      // High over Hraun, down the whole valley to the sea.
      const t=lit>0?lit:this.time,x=this.site.x+900-9*t,z=this.site.z+1950-22*t
      this.eye.set(x,ctx.ground(x,z)+110-2*t,z)
      this.aim.set(this.site.x+130,ctx.ground(this.site.x,this.site.z)+2,this.site.z-260)
      ctx.draw(this.eye,this.aim,44,dt)
      return
    }
    const beacon=lit>=wave+1.1?this.signs?.mounted.get('gudnabud'):undefined
    if(beacon) {
      const {x,z}=beacon.normal,t=lit-wave-1.1
      const ex=beacon.site.x+x*(13-t*.5)+z*8,ez=beacon.site.z+z*(13-t*.5)-x*8
      this.eye.set(ex,ctx.ground(ex,ez)+2,ez)
      this.aim.copy(beacon.site)
      ctx.draw(this.eye,this.aim,44,dt)
      return
    }
    const a=this.lens(stage.pull,-.5*play.held)
    ctx.draw(a.eye,a.aim,a.fov,dt)
  }

  private drawBridge(dt:number) {
    const {ctx,play}=this,track=ctx.track,car=this.car!
    // Ignite at front-axle contact. The camera starts over the shoulder,
    // swings out along the rail and rises to reveal the whole river.
    const d=bridge-deckHalfLength+car.axles.front+this.travel-runIn
    const {position,right,forward}=track.at(d),yaw=Math.atan2(-right.z,right.x)
    car.root.position.set(position.x,ctx.ground(position.x,position.z),position.z)
    car.root.rotation.set(Math.atan(forward.y),yaw,0,'YXZ')
    car.update(dt,this.speed,0,false,false,ctx.motion!==false)
    const deck=track.at(bridge).position
    const lit=smooth(play.since,.25,5.5),swing=smooth(this.travel,1,runIn+8)
    const side=mix(2.15,9.6,swing),back=mix(5.1,3.9,swing)
    this.aim.lerpVectors(car.root.position,deck,.56*lit)
    this.aim.y+=.84
    const x=this.aim.x+right.x*side-right.z*back,z=this.aim.z+right.z*side+right.x*back
    this.eye.set(x,Math.max(ctx.ground(x,z)+1.1,this.aim.y+mix(1.24,4.3,lit)),z)
    ctx.draw(this.eye,this.aim,mix(43,46,lit),dt,car,this.speed)
  }

  dispose() {
    this.finished=true
    this.wind?.stop(.8)
    if(this.signs)this.signs.across=1
    neon.show()
    this.hud.dispose()
    // Nobody sees them any more. They stay in the scene: the stage gives them back.
    for(const prop of this.props)prop.visible=false
    if(this.car)this.car.root.visible=false
  }
}

const pedal=`<path fill="#0f2537" stroke="#fff9e6" stroke-width="3" d="M14 62H58V68H14Z"/>
  <g class="nl-foot"><path fill="#ff5a36" stroke="#fff9e6" stroke-width="3" d="M22 22Q22 15 29 15H43Q50 15 50 22L54 55Q54 60 49 60H23Q18 60 18 55Z"/>
  <path fill="none" stroke="#ffd7c7" stroke-width="3.4" d="M27 27H45M26 36H46M25 45H47"/></g>
  <path class="nl-lift" fill="none" stroke="#ffdf85" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" d="M24 55L36 46L48 55M36 47V57"/>`
// The pictures carry the scene: the place's own sign, and a pedal for each
// hand with a ring that fills while it is held.
class LeverHud {
  private readonly root:HTMLElement
  private readonly rings:(SVGElement|HTMLElement)[]
  private readonly hands:HTMLElement[]
  private readonly pedals:HTMLElement
  private readonly instruction:string
  private readonly keys:string[]
  private readonly live:HTMLElement
  private readonly shade:HTMLElement
  private shown=''
  constructor(ctx:FieldContext,private readonly place:NeonPlace,seats:1|2,crossing:boolean) {
    const root=this.root=ctx.hud.ownerDocument.createElement('section')
    root.className='neon-lever'
    // Use the side opposite the family, keeping the two pedals together.
    if(stages[place].across>0)root.dataset.left=''
    const label=neonJob(place,crossing)
    const key=(i:number)=>ctx.hint?.('throttle',seats===2?(i?'helper':'driver'):undefined)??'W'
    root.style.setProperty('--sign',neonHex[place])
    this.instruction=seats===1?tr('Hold the pedal','Haltu fetlinum inni'):crossing?tr('Either player can drive','Hvort ykkar sem er getur keyrt'):
      tr('Both players hold the pedal','Bæði halda fetlinum inni')
    root.innerHTML=`<div class="nl-flash" aria-hidden="true"></div>
      <div class="nl-place"><svg viewBox="0 0 72 72" aria-hidden="true">${neonSign(place,false,'-hud')}</svg>
        <svg class="nl-lit" viewBox="0 0 72 72" aria-hidden="true">${neonSign(place,true,'-hud-lit')}</svg>
        <span><small>${neonSite(stages[place].at)}</small><b>${label}</b></span></div>
      <div class="nl-hands" role="img">
        ${Array.from({length:seats},(_,i)=>`<div class="nl-hand" data-seat="${i?'P2':'P1'}"><svg viewBox="0 0 96 96" aria-hidden="true">
          <circle cx="48" cy="48" r="43" fill="#071b33e6" stroke="#48627a" stroke-width="6"/>
          <circle class="nl-ring" cx="48" cy="48" r="43" fill="none" stroke-width="7" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1" transform="rotate(-90 48 48)"/>
          <g transform="translate(13 9) scale(.97)">${pedal}</g></svg><kbd></kbd></div>`).join(seats===2&&!crossing?'<i class="nl-plus" aria-hidden="true"></i>':'')}
      </div><p class="nl-live" role="status" aria-live="polite"></p>`
    ctx.hud.appendChild(root)
    this.rings=[...root.querySelectorAll<SVGElement>('.nl-ring')]
    this.pedals=root.querySelector<HTMLElement>('.nl-hands')!
    this.pedals.setAttribute('aria-label',this.instruction)
    this.hands=[...this.pedals.querySelectorAll<HTMLElement>('.nl-hand')]
    this.live=root.querySelector<HTMLElement>('.nl-live')!
    this.shade=root.querySelector<HTMLElement>('.nl-flash')!
    this.keys=this.hands.map((_,i)=>key(i))
    this.hands.forEach((hand,i)=>{hand.querySelector('kbd')!.textContent=this.keys[i]})
    if(ctx.motion!==false)root.dataset.motion=''
  }
  update(play:LeverPlay,waiting:boolean,hands:readonly boolean[]=play.hands,stuck=play.stuck,lift=0) {
    const state=waiting?'wait':play.since>=.25?'lit':play.thrown?'thrown':'hold'
    const text=state+hands.join()+stuck.join()
    if(stuck.some(Boolean))this.pedals.style.setProperty('--lift',lift.toFixed(3))
    if(text!==this.shown) {
      this.shown=text
      this.root.dataset.state=state
      const keys=this.keys.filter((_,i)=>stuck[i]).join(' + ')
      this.pedals.setAttribute('aria-label',keys?tr('Release '+keys+' and press again','Slepptu '+keys+' og ýttu aftur'):this.instruction)
      this.hands.forEach((hand,i)=>{
        hand.toggleAttribute('data-down',hands[i]||play.thrown)
        // The bridge drives directly. Its pedals have no arming state.
        hand.toggleAttribute('data-stuck',stuck[i]===true)
      })
    }
    for(const ring of this.rings)ring.setAttribute('stroke-dashoffset',String(+(1-play.held).toFixed(3)))
  }
  say(text:string) { this.live.textContent=text }
  fade(k:number) { this.root.style.opacity=String(1-k) }
  flash(motion:boolean) { if(motion)this.shade.dataset.on='' }
  dispose() { this.root.remove() }
}
/** The recording of the one thing to do here, the words beside the sign. */
export const leverVoice=(place:NeonPlace)=>'lever-'+(place==='bridge'?'bridge':place==='alfadalur'?'cord':place==='gudnabud'?'great':'pull')
