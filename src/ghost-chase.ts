import { fastNormals } from './fast-normals'
import * as T from 'three'
import { captionParts, type Line } from './cutscene'
import { makeView, type Ground, type View } from './cutscene-camera'
import { drawFogIn } from './cutscene-field'
import { CutsceneUi } from './cutscene-ui'
import { marksA5 } from './cutscenes/marks-a5'
import { Glows } from './cutscenes/night-lights'
import { fogBanks, fogLamps, lampSwitch, noFarShore } from './cutscenes/set-a5-airstrip'
import { DuvetCover } from './duvet-cover'
import type { FieldContext } from './field'
import { fieldSpray } from './field-spray'
import { grassTracks } from './grass-tracks'
import { tr } from './i18n'
import { Kolla, kollaAt, track, type Track } from './kolla-ghost'
import { performance } from './performance'
import { dippedBeams } from './roam-lights'
import { RoamDrive } from './roam-drive'
import type { FamilyField } from './saga'
import type { SagaDrive } from './saga-beats'
import { dressSagaCar } from './saga-dress'
import type { SceneAudio } from './cutscene-player'
import type { HeldCue } from './scene-sound'
import { Shadows } from './shadows'
import { chaseView, framing } from './story-chase'
import type { StoryInput } from './story-controls'
import { Parts } from './story-machinery-parts'
import { storyVoiceClips } from './story-voices'
import { terrainFor } from './terrain-height'
import type { Car, VehicleModel } from './types'
import { makeVehicle } from './vehicle'

// Eltingaleikurinn: the white shape runs, afi drives, and three times the fog
// takes its lights away and leaves only the bell. One pedal gets a family to
// Álfadalur; an ear gets them there without a wrong turn.
const {clamp,lerp,smoothstep:smooth}=T.MathUtils
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
const hash=(n:number)=>{const s=Math.sin(n*127.1)*43758.5453;return s-Math.floor(s)}
/** East and south metres, and a bearing clockwise from north. */
export type LanePose={readonly x:number,readonly z:number,readonly yaw:number}
type Pose=LanePose
type P=readonly [x:number,z:number]

// ------------------------------------------------------- one car on a lane

/** Nothing shows past `metres`, and nothing at all of the far side of the fjord. Returns the way back. */
export function thickFog(root:T.Group,metres:number) {
  const clear=drawFogIn(root,metres), back=noFarShore(root)
  return ()=>{clear();back()}
}
/** The family car on a lane that helps: the pedal alone follows it, a hand on
    the wheel wanders and is brought back. Shared by the chase and the traps. */
export class LaneCar {
  readonly run:RoamDrive
  readonly model:VehicleModel
  readonly view:View=makeView()
  private readonly full:number
  private readonly grass
  private readonly spray
  private readonly beams
  private readonly lamps
  private readonly cones
  private dark=false
  private clock=0
  private hand=0
  private bearing:number
  private gas=0
  private wide=0
  constructor(private readonly ctx:FieldContext,at:Pose,speed=0,{car=ctx.car,model,fog=false}:{car?:Car,model?:VehicleModel,fog?:boolean}={}) {
    const land=terrainFor(ctx.track), tune=ctx.tune(car), rig={...car,grip:Math.max(1.2,car.grip),acceleration:8.5}
    this.full=rig.topSpeed/3.6*performance(tune).top
    this.run=new RoamDrive(land,rig,tune)
    this.model=model??makeVehicle(car,tune)
    if(!model)dressSagaCar(car,this.model)
    ctx.prepareVehicle?.(this.model)
    Shadows.prepare(this.model.root)
    ctx.root.add(this.model.root)
    this.grass=grassTracks(ctx,land)
    this.spray=fieldSpray(ctx,land)
    this.beams=dippedBeams(ctx,this.model)
    this.lamps=lampSwitch(this.model)
    if(fog) {
      this.cones=fogLamps(this.model)
      this.model.root.add(this.cones.root)
    }
    this.bearing=at.yaw
    this.put(at,speed)
  }
  /** What the rules of a drive need of a car. */
  get body():LaneBody {
    const car=this, {run}=car
    return {
      get speed() {return run.speed},
      follow:(...a)=>car.follow(...a),
      // Along the car's own steering circle, forwards out of the middle and back into it.
      pivot({x,z,yaw},turn,dt) {
        const r=4.4, u=r*Math.sin(Math.abs(turn)), v=r*(1-Math.cos(turn))*Math.sign(turn), s=Math.sin(yaw), c=Math.cos(yaw)
        const dx=x+u*s+v*c-run.x, dz=z-u*c+v*s-run.z, k=-Math.expm1(-dt*7), swing=wrap(yaw+turn-run.yaw)
        car.put({x:run.x+dx*k,z:run.z+dz*k,yaw:run.yaw+swing*k},0)
        run.steer=clamp(swing*6,-1,1)
      },
    }
  }
  put({x,z,yaw}:Pose,speed=0) {
    const {run}=this
    run.x=x;run.z=z;run.yaw=yaw
    run.speed=speed
    run.steer=0
  }
  /** Drives along a lane at up to cap metres a second. s is where it was; the answer is where it is. */
  follow(dt:number,lane:Track,s:number,input:StoryInput,cap:number) {
    const {run}=this
    let best=Infinity, on=s
    for(let d=Math.max(0,s-2);d<=Math.min(lane.length,s+7);d+=.25) {
      const p=lane.at(d), gap=(p.x-run.x)**2+(p.z-run.z)**2
      if(gap<best) {best=gap;on=d}
    }
    const to=lane.at(on+clamp(Math.abs(run.speed)*.62,4,11)), error=wrap(Math.atan2(to.x-run.x,run.z-to.z)-run.yaw)
    this.hand=Math.abs(input.steer)>.15?Math.min(1,this.hand+dt*6):Math.max(0,this.hand-dt*2.5)
    // A child may weave as much as it likes, inside eight metres of the lane.
    const trust=.7*this.hand*(1-smooth(Math.sqrt(best),3.5,8))
    // At the end of a lane the car stands, whatever is pressed.
    const hold=cap<.3, want=hold?0:Math.min(cap,Math.abs(error)>.9?5.5:Math.abs(error)>.5?8.5:99), go=!hold&&input.throttle>.12&&input.brake<.1
    this.gas=go&&run.speed<want+.5?1:0
    run.update(dt,{...input,reset:false,boost:false,item:false,clutch:0,handbrake:!go&&Math.abs(run.speed)<1.5,
      steer:hold?0:clamp(2.4*error,-1,1)*(1-trust)+clamp(input.steer,-1,1)*trust,throttle:go?want/this.full:0,
      brake:run.speed>want+.8||(hold||input.brake>.1)&&run.speed>.3?1:0})
    // The river is on the other side of the road, and this is not the night for it.
    if(run.recovered) {
      const p=lane.at(on)
      this.put({x:p.x,z:p.z,yaw:Math.PI-p.yaw})
    }
    return on
  }
  /** Puts the wheels on the ground and the lens behind them. */
  frame(dt:number,{wide=0,zoom=1,lit=true,own,engine=true}:{wide?:number,/** Above 1 what is far ahead comes nearer and the car stays the size it was. */zoom?:number,lit?:boolean,/** A lens of the drive's own, with how much of it: 0 is the chase camera. */own?:View&{k:number},engine?:boolean}={}) {
    const {ctx,run,model,view}=this, {x,z,yaw,speed}=run, {ground}=ctx
    const dx=Math.sin(yaw), dz=-Math.cos(yaw), a=-model.axles.front, b=model.axles.rear
    const f=ground(x+a*dx,z+a*dz), r=ground(x-b*dx,z-b*dz), bank=ground(x-dz,z+dx)-ground(x+dz,z-dx)
    const h=(f*b+r*a)/(a+b)+.023, motion=ctx.motion!==false
    model.root.position.set(x,h,z)
    model.root.rotation.set(Math.atan2(f-r,a+b),-yaw,Math.atan2(bank,2),'YXZ')
    model.update(dt,speed,run.steer,run.braking,run.boosting,motion)
    this.grass?.(dt,model,speed,false)
    this.spray?.(dt,model,speed,false)
    if(lit)this.beams(run)
    else this.beams.off()
    if(!lit||this.dark)this.lamps(lit?1:0,lit?1:0)
    this.dark=!lit
    this.clock+=dt
    this.cones?.frame(lit?.42:0,this.clock)
    const gap=wrap(yaw-this.bearing)
    this.bearing=dt&&motion?this.bearing-gap*Math.expm1(-dt*6):yaw
    this.wide=dt&&motion?this.wide-(wide-this.wide)*Math.expm1(-dt*2.6):wide
    const base=framing('rally'), k=this.wide
    chaseView({x,z,h,bearing:this.bearing,speed,motion},{boom:(base.boom+2.4*k)*(1+(zoom-1)*.9),rise:base.rise+1.7*k,lead:base.lead+3*k},ground,view)
    view.fov=T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(view.fov+3*k)/2)/zoom))
    if(own&&own.k>0) {
      view.eye.lerp(own.eye,own.k)
      view.aim.lerp(own.aim,own.k)
      view.fov=lerp(view.fov,own.fov,own.k)
    }
    ctx.draw(view.eye,view.aim,view.fov,dt,model,speed)
    ctx.motor?.(dt,Math.abs(speed),engine?this.gas:0,false,run.impact,false)
  }
}

// ------------------------------------------------- voices, pictures, a way out

export interface Call {readonly cue:string,readonly who:Line['who'],readonly is:string,readonly en:string,readonly hold:number,/** Said there and then, not over the radio. */readonly room?:boolean,/** Seconds into the recording where a second sentence takes over the caption. */readonly captionBreak?:number}
const art=(inside:string)=>`<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">${inside}</svg>`
export const pictures={
  bulb:art(`<path d="M32 8c-11 0-18 8-18 18 0 8 5 12 8 18h20c3-6 8-10 8-18 0-10-7-18-18-18Z" fill="#ffd24a" stroke="#5b3a0c" stroke-width="3"/><path d="M25 48h14M27 54h10" stroke="#d6e2ea" stroke-width="5"/><path d="M26 30l6 6 6-6" fill="none" stroke="#a8620c" stroke-width="3"/>`),
  bell:art(`<path d="M32 9c-12 0-14 12-15 22-1 8-4 10-7 14h44c-3-4-6-6-7-14-1-10-3-22-15-22Z" fill="#e9b23c" stroke="#5b3a0c" stroke-width="3"/><circle cx="32" cy="51" r="6" fill="#8a5a14" stroke="#5b3a0c" stroke-width="3"/><path d="M24 18c2-2 4-3 7-3" stroke="#fff3c4" stroke-width="3" fill="none"/>`),
  peg:art(`<path d="M25 8h6v48l-6-3-4-24Zm14 0h-6v48l6-3 4-24Z" fill="#e8b878" stroke="#5b3417" stroke-width="3"/><path d="M20 27h24" stroke="#9fb3c2" stroke-width="5"/>`),
  horn:art(`<path d="M8 26h10l22-13v38L18 38H8Z" fill="#ffc531" stroke="#17394c" stroke-width="3"/><path d="M47 22c5 5 5 15 0 20M53 15c9 9 9 25 0 34" fill="none" stroke="#7fe0ff" stroke-width="4"/>`),
  way:art(`<path d="M38 12 18 32l20 20" fill="none" stroke="#17394c" stroke-width="15"/><path d="M38 12 18 32l20 20" fill="none" stroke="currentColor" stroke-width="8"/>`),
} as const

/** Everything a drive says and shows besides the world: one recorded line at a
    time with its face and its words, a row of pictures that fills, and one hint. */
export class DriveCard {
  private readonly ui?:CutsceneUi
  private readonly shelf?:HTMLElement
  private readonly row?:HTMLElement
  private readonly hint?:HTMLElement
  private sound?:SceneAudio
  private readonly said=new Set<string>()
  private readonly waiting:Call[]=[]
  private line?:Line&{hold:number}
  private age=0
  private time=0
  private filled=-1
  private shown=''
  private held=0
  private rested=false
  constructor(private readonly ctx:FieldContext,private readonly slots:readonly string[],label:string) {
    const page=ctx.hud?.ownerDocument
    if(!page)return
    // On a shelf of its own: a film right under the telemetry hides everything beside it.
    this.shelf=page.createElement('div')
    this.shelf.style.display='contents'
    ctx.hud.append(this.shelf)
    this.ui=new CutsceneUi(this.shelf)
    const box=(css:string)=>{const node=page.createElement('div');node.style.cssText='position:absolute;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:1.4vmin;pointer-events:none;'+css;ctx.hud.append(node);return node}
    this.row=box('top:4.2vmin')
    this.row.setAttribute('role','img')
    this.row.setAttribute('aria-label',label)
    this.row.innerHTML=slots.map(s=>`<span style="width:8.4vmin;height:8.4vmin;padding:1.3vmin;box-sizing:border-box;border-radius:50%;background:#0b1c2ecc;border:.45vmin solid #ffffff55;opacity:.62;filter:grayscale(1) brightness(.75);transition:all .25s">${s}</span>`).join('')
    this.hint=box('bottom:16vmin;color:#ffc531')
    this.hint.setAttribute('aria-hidden','true')
  }
  /** Its words in front of whatever the drive has hung up since. */
  front() {if(this.shelf)this.ctx.hud.append(this.shelf)}
  /** Says a line once in the life of this drive. */
  call(line:Call) {
    if(this.said.has(line.cue))return
    this.said.add(line.cue)
    this.waiting.push(line)
  }
  get talking() {return !!this.line||this.waiting.length>0}
  /** Held brake in a standing car, long enough to be meant: true once the ring closes. */
  leaves(dt:number,input:StoryInput,standing:boolean) {
    if(input.brake<.3)this.rested=true
    this.held=this.rested&&standing&&input.brake>.45&&input.throttle<.1?this.held+dt:Math.max(0,this.held-3*dt)
    return this.held>=2.4
  }
  frame(dt:number,eye:T.Vector3,aim:T.Vector3,{filled=0,hint='',black=0}:{filled?:number,hint?:string,black?:number}={}) {
    this.time+=dt
    const {ctx,ui,row}=this
    // Its own shelf of sound: the wind for as long as it lasts, no songs, and a voice.
    this.sound??=ctx.film?.([{at:0,cue:'wind',until:900,gain:.8}],undefined,900,'valley')
    const x=aim.x-eye.x, z=aim.z-eye.z, l=Math.hypot(x,z)||1
    this.sound?.frame(this.time,eye,-z/l,x/l)
    this.age+=dt
    if(this.line&&this.age>this.line.hold+.35)this.line=undefined
    if(!this.line&&this.waiting.length) {
      const {hold,room,...next}=this.waiting.shift()!
      this.line={...next,t:0,via:room?'room':'radio',hold:storyVoiceClips[next.cue]?.duration??hold}
      this.age=0
      this.sound?.voice?.play(next.cue,undefined,!room)
    }
    if(!ui||!row||!this.hint)return
    const {line,age}=this, words=line?tr(line.en,line.is):'', late=!!line?.captionBreak&&age>=line.captionBreak, slide=line?smooth(age,0,.2)*(1-smooth(age,line.hold+.1,line.hold+.35)):0
    ui.show({bars:0,black,iris:1,veil:0,ghost:0,whip:0,badges:[],rivals:[],
      caption:line&&{line,text:captionParts(line,words)[Number(late)]??words,age:late?age-line.captionBreak!:age},radio:line?.via==='radio'?{line,slide}:undefined},
      {ring:Math.min(1,this.held/2.4),meter:this.sound?.voice?.level??.5,seen:false})
    if(this.filled!==filled) {
      this.filled=filled
      ;[...row.children].forEach((node,i)=>{
        const s=(node as HTMLElement).style, on=i<filled
        s.opacity=on?'1':'.62'
        s.filter=on?'none':'grayscale(1) brightness(.75)'
        s.borderColor=on?'#ffc531':'#ffffff55'
        s.transform=on?'scale(1.12)':'none'
      })
    }
    const ringing=this.held>.4?`<b style="font:800 3.2vmin/1 var(--display,sans-serif);color:#fff;text-shadow:0 .3vmin 1vmin #000">${tr('Hold the brake to skip','Haltu bremsunni inni til að sleppa')}</b>`:hint
    if(this.shown!==ringing)this.hint.innerHTML=this.shown=ringing
  }
  dispose() {
    this.sound?.voice?.clear()
    this.sound?.stop()
    this.ui?.remove()
    this.shelf?.remove()
    this.row?.remove()
    this.hint?.remove()
  }
}

// -------------------------------------------------------------- the way there

/** From the verge of the airstrip inland, off the road where the lights leave
    it, and up to the rocks at Álfadalur. Every fork turns 36 degrees. */
const split=.63, start=marksA5['astun.vaktin.ut']
const stations:readonly {at:P,from:P,good:1|-1,next:readonly P[]}[]=[
  {at:[-492,-1166],from:[-488,-1214],good:1,next:[[-556,-1096],[-592,-1050],[-603,-1000]]},
  {at:[-586,-925],from:[-600,-976],good:-1,next:[[-536,-862],[-519,-812],[-528,-762],[-552,-716]]},
  {at:[-590,-664],from:[-564,-702],good:-1,next:[[-586,-596],[-566,-556],[-572,-516],[-606,-489],[-642,-481]]},
]
const slip:P=[-671,-480.2]
interface Fork {readonly at:number,readonly good:1|-1,readonly pose:Pose,readonly wrong:Track,readonly rejoin:number,
  /** Middle of the island between the two ways. */ readonly island:P}
export interface Chase {readonly lane:Track,readonly forks:readonly Fork[],readonly drops:readonly number[]}
/** Metres of the lane a car covers before it stands at a fork again after a wrong turn. */
const back=14
function lay():Chase {
  const legs:Track[]=[], forks:Fork[]=[]
  let points:P[]=[[start.x,start.z],[start.x+16*Math.sin(start.yaw),start.z-16*Math.cos(start.yaw)],[-520,-1400],[-512,-1330],[-498,-1265]], sum=0
  for(const {at:[x,z],from,good,next} of stations) {
    const l=Math.hypot(x-from[0],z-from[1]), f:P=[(x-from[0])/l,(z-from[1])/l], r:P=[-f[1],f[0]]
    // u ahead, v to the side the bell is not on.
    const out=(u:number,v:number,side=-good):P=>[x+f[0]*u+r[0]*v*side,z+f[1]*u+r[1]*v*side]
    const leg=track([...points,out(-30,0),out(-14,0),[x,z]])
    legs.push(leg)
    sum+=leg.length
    const c=Math.cos(split), s=Math.sin(split)
    forks.push({at:sum,good,pose:{x,z,yaw:Math.atan2(f[0],-f[1])},rejoin:sum-back,island:out(13.5,0),
      wrong:track([[x,z],out(6,1.5),out(14,8),out(20,17),out(18,27),out(8,31),out(-6,28),out(-17,20),out(-26,9),out(-27,1.5),out(-21,-.6),out(-back,0)])})
    points=[[x,z],out(6,1.5,good),out(18*c,18*s,good),out(33*c,33*s,good),...next]
  }
  legs.push(track([...points,[-659,-479.6],slip,[-679,-481]]))
  const ends=legs.map((_,i)=>legs.slice(0,i+1).reduce((n,leg)=>n+leg.length,0)), length=ends.at(-1)!
  const lane:Track={length,at(s) {
    let i=0
    while(i<legs.length-1&&s>ends[i])i++
    return legs[i].at(s-(ends[i-1]??0))
  }}
  return {lane,forks,drops:forks.map((f,i)=>lerp(f.at,forks[i+1]?.at??length-34,.52))}
}
let laid:Chase|undefined
export const chaseLane=()=>laid??=lay()

export const chaseCalls={
  listen:{cue:'s07-play-1',who:'arelia',is:'Hlustið eftir bjöllunni! Snúið bílnum að hljóðinu.',en:'Listen for the bell! Turn the car toward the sound.',hold:3.7},
  horn:{cue:'s07-play-2',who:'brodir',is:'Flautaðu, Aron! Þá svarar bjallan.',en:'Sound the horn, Aron! Then the bell answers.',hold:2.5},
  wrong:{cue:'s07-play-3',who:'brodir',is:'Engin bjalla hérna megin. Snúið við!',en:'No bell on this side. Turn round!',hold:2.7},
  gone:{cue:'s07-play-4',who:'arelia',is:'Hún hvarf við Álfadal. Nú þurfum við gildru!',en:'She vanished at Álfadalur. Now we need a trap!',hold:3.3},
} as const satisfies Record<string,Call>

// ------------------------------------------------------------------- the rules

/** Where everybody is. It draws nothing and sounds nothing, so a test can drive it. */
export class ChasePlay {
  readonly course=chaseLane()
  stage:'run'|'fork'|'loop'|'gone'|'done'='run'
  time=0
  /** Metres along the lane, the car and the shape. */
  s=0
  ghost=34
  pace=6
  /** 1 while its lights are on. */
  lights=1
  /** Seconds its lights still answer for. */
  answer=0
  fork=0
  /** The way the car's nose is turned at a fork, radians, right positive. */
  turn=0
  waited=0
  misses=0
  wrongs=0
  readonly dropped:(number|undefined)[]=[undefined,undefined,undefined]
  readonly caught:(number|undefined)[]=[undefined,undefined,undefined]
  private lean=0
  private leaned=0
  private along=0
  private astray=0
  private wink=0
  private readonly body:LaneBody
  constructor(body:LaneBody,private readonly call:(line:Call)=>void=()=>{}) {this.body=body}

  get next():Fork|undefined {return this.course.forks[this.fork]}
  /** The bell, where it hangs. */
  get bell() {return this.course.lane.at(this.ghost)}
  get listening() {
    const next=this.next
    return this.stage==='fork'||!!next&&this.stage==='run'&&this.ghost>next.at-4
  }
  honk() {
    if(this.stage==='gone'||this.stage==='done')return
    this.answer=1.7
  }

  private choose(side:1|-1) {
    const next=this.next!
    this.lean=this.turn=this.waited=0
    if(side===next.good) {
      this.fork++
      this.misses=0
      this.stage='run'
    } else {
      this.misses++
      this.wrongs++
      this.along=this.astray=0
      this.stage='loop'
    }
  }

  update(dt:number,input:StoryInput) {
    const {course:{lane,forks,drops},body}=this
    this.time+=dt
    if(input.kvitta)this.honk()
    const steer=Math.abs(input.steer)>.3?Math.sign(input.steer) as 1|-1:0
    const next=this.next
    if(this.stage==='run') {
      const end=next?.at??lane.length-28, left=end-this.s
      if(steer) {this.lean=steer;this.leaned=.9} else if((this.leaned-=dt)<0)this.lean=0
      this.s=body.follow(dt,lane,this.s,input,Math.min(input.boost?15:13,Math.sqrt(7.4*Math.max(0,left-.2))+.25))
      if(next&&this.ghost>next.at-6)this.call(chaseCalls.listen)
      if(next&&this.lean&&left<6.5&&input.throttle>.12)this.choose(this.misses>1?next.good:this.lean as 1|-1)
      else if(next&&left<.9) {
        this.stage='fork'
        this.turn=this.waited=0
      }
    } else if(this.stage==='fork'&&next) {
      this.waited+=dt
      const push=input.throttle>.25
      // The wheel turns the car on the spot it stands on, a metre or two along
      // its own steering circle, and the bell comes round to the middle.
      if(steer)this.turn+=clamp(steer*.8-this.turn,-.9*dt,.9*dt)
      // Only the pedal, and long enough to have heard the answer: afi knows the way.
      const shown=push&&(this.waited>(this.fork?7.5:9.5)||this.misses>1)
      if(shown&&!steer)this.turn+=clamp(next.good*.68-this.turn,-.9*dt,.9*dt)
      body.pivot(next.pose,this.turn,dt)
      if(this.waited>6) {
        this.call(chaseCalls.horn)
        if((this.wink-=dt)<0) {this.wink=3.2;this.answer=Math.max(this.answer,1.1)}
      } else this.wink=2.6
      if(push&&Math.abs(this.turn)>.2)this.choose(this.misses>1?next.good:Math.sign(this.turn) as 1|-1)
    } else if(this.stage==='loop'&&next) {
      this.astray+=dt
      this.along=body.follow(dt,next.wrong,this.along,{...input,steer:.45*input.steer},14.5)
      if(this.astray>1)this.call(chaseCalls.wrong)
      if(this.along>next.wrong.length-1) {
        this.s=next.rejoin
        this.stage='run'
      }
    } else if(this.stage==='gone') {
      this.waited+=dt
      this.s=body.follow(dt,lane,this.s,input,Math.sqrt(7.4*Math.max(0,lane.length-28-this.s))+.1)
      if(this.waited>.9)this.call(chaseCalls.gone)
    }

    // ---------- the shape ----------
    // Thirty-one metres ahead whatever the car does; past a fork it stands and waits.
    const stop=this.next?this.next.at+33:lane.length, want=Math.min(stop,this.s+31)
    const pull=this.stage==='loop'?0:clamp(Math.max(0,body.speed)+1.5*(want-this.ghost-1.2),0,19)
    this.pace+=(pull-this.pace)*-Math.expm1(-dt*6)
    this.ghost=Math.min(stop,this.ghost+this.pace*dt)
    this.answer=Math.max(0,this.answer-dt)
    const hidden=!!this.next&&this.ghost>this.next.at-9||this.ghost>lane.length-7
    const on=hidden?(this.answer>0&&this.stage!=='loop'&&this.ghost<lane.length-9?1:0):1
    this.lights+=(on-this.lights)*-Math.expm1(-dt*(on?5:4))
    drops.forEach((at,i)=>{
      if(this.dropped[i]===undefined&&this.ghost>at)this.dropped[i]=this.time
      if(this.dropped[i]!==undefined&&this.caught[i]===undefined&&this.fork>i&&this.s>at-3.2)this.caught[i]=this.time
    })
    if(this.stage==='run'&&this.fork===forks.length&&this.ghost>lane.length-.4) {
      this.stage='gone'
      this.waited=0
    }
  }
}
/** What the rules need of a car. */
export interface LaneBody {
  readonly speed:number
  follow(dt:number,lane:Track,s:number,input:StoryInput,cap:number):number
  pivot(at:Pose,turn:number,dt:number):void
}

// ------------------------------------------------------------------- the world

const jagged=(x:number,y:number,z:number,w:number,h:number,d:number,seed:number)=>{
  const g=new T.DodecahedronGeometry(1,0), at=g.attributes.position
  for(let i=0;i<at.count;i++) {
    const k=.86+.24*Math.sin(at.getX(i)*9+at.getY(i)*7+at.getZ(i)*5+seed*3)
    at.setXYZ(i,at.getX(i)*w*k,at.getY(i)*h*k,at.getZ(i)*d*k)
  }
  fastNormals(g)
  return g.rotateY(seed*2.1).translate(x,y,z)
}
const stones=[0x5c5f63,0x6b6d6c,0x4b5057,0x64635c]

/** Yellow stakes with a reflector, one like the next on both ways of a fork, and a cairn between them. */
function markWays(ctx:FieldContext,{lane,forks}:Chase) {
  const {ground}=ctx, root=new T.Group(), at:T.Vector3[]=[], turnTo:number[]=[]
  root.name='Eltingaleikur · stikur og vörður'
  const line=(way:Track,from:number,to:number,step=9)=>{
    for(let s=from;s<=to;s+=step)for(const side of [-1,1]) {
      const p=way.at(s), x=p.x+side*3.3*Math.cos(p.yaw), z=p.z-side*3.3*Math.sin(p.yaw)
      if(at.some(q=>Math.hypot(q.x-x,q.z-z)<3.2))continue
      at.push(new T.Vector3(x,ground(x,z),z))
      turnTo.push(p.yaw)
    }
  }
  const rocks=new Parts()
  for(const f of forks) {
    line(lane,f.at-42,f.at-6)
    line(lane,f.at+9,f.at+48)
    line(f.wrong,9,50)
    const [x,z]=f.island, y=ground(x,z)
    // The cairn: an old way of saying that somebody has stood here before.
    for(let i=0;i<9;i++)rocks.add(stones[i%4],jagged(x+.1*(hash(i)-.5),y+.12+i*.23,z+.1*(hash(i+.4)-.5),.62-.05*i,.19,.55-.045*i,i))
    for(let i=0;i<8;i++) {
      const a=i*.785+hash(i+x)*.4, r=1.3+1.2*hash(i+z), u=x+r*Math.sin(a), v=z+r*Math.cos(a), size=.35+.5*hash(i*3+x)
      rocks.add(stones[(i+1)%4],jagged(u,ground(u,v)+.12,v,size,size*.7,size*.8,i+x))
    }
  }
  // Two old stones at Álfadalur, with room for a sheep between them.
  for(const [side,h] of [[-1,2.5],[1,3.1]] as const) {
    const x=slip[0]+.35*side, z=slip[1]+2.15*side, y=ground(x,z)
    rocks.add(stones[1],jagged(x,y+h*.42,z,1.15,h*.62,1.05,side+3))
    rocks.add(stones[2],jagged(x-.9,ground(x-.9,z+side)+.4,z+side,.95,.7,.9,side+7))
    rocks.add(stones[0],jagged(x+1.1,ground(x+1.1,z+.7*side)+.25,z+.7*side,.7,.5,.62,side+11))
  }
  rocks.finish(root,'Eltingaleikur · vörður',new T.MeshLambertMaterial({vertexColors:true}))
  const post=new T.InstancedMesh(new T.BoxGeometry(.075,1.15,.035).translate(0,.52,0),new T.MeshLambertMaterial({color:0xf2b413,emissive:0x2a1c00}),at.length)
  const eye=new T.InstancedMesh(new T.PlaneGeometry(.06,.13).translate(0,.94,-.021).rotateY(0),new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide}),at.length)
  const m=new T.Matrix4(), q=new T.Quaternion(), one=new T.Vector3(1,1,1), up=new T.Vector3(0,1,0), c=new T.Color()
  at.forEach((p,i)=>{
    m.compose(p,q.setFromAxisAngle(up,turnTo[i]),one)
    post.setMatrixAt(i,m)
    eye.setMatrixAt(i,m)
    eye.setColorAt(i,c.setHex(0x000000))
  })
  for(const mesh of [post,eye]) {mesh.frustumCulled=false;root.add(mesh)}
  ctx.root.add(root)
  return (run:Pose)=>{
    // A reflector only knows about the lamps that look at it.
    const fx=Math.sin(run.yaw), fz=-Math.cos(run.yaw)
    at.forEach((p,i)=>{
      const dx=p.x-run.x, dz=p.z-run.z, d=Math.hypot(dx,dz)||1, ahead=(dx*fx+dz*fz)/d
      eye.setColorAt(i,c.setHex(0xfff1c4).multiplyScalar(.06+1.5*smooth(ahead,.72,.97)*smooth(d,1,5)*(1-smooth(d,30,58))))
    })
    eye.instanceColor!.needsUpdate=true
  }
}

/** The shape in the fog: a duvet cover with somebody trotting inside it. */
export class Shape {
  readonly kolla=new Kolla()
  readonly cover=new DuvetCover()
  private readonly glows=new Glows(8,'Brekkuskotta · ljós')
  private readonly wisps
  private readonly shine
  private readonly wool
  private readonly p=new T.Vector3()
  constructor(root:T.Group,private readonly ground:Ground) {
    this.kolla.root.name='Brekkuskotta'
    this.kolla.dress({lights:true,bells:2,glow:1})
    this.wisps=[0xffd54a,0x54e08a,0xff6a5a].map((hex,i)=>({off:[(i-1)*.45,.82+.16*(i%2)] as const,i:this.glows.add(hex,.95,.017,0,0,0,0,.6)}))
    this.shine=this.glows.add(0xe6efff,3.4,.03,0,0,0,0,0)
    this.wool=this.glows.add(0xf4f2ff,1.25,0,0,0,0,0,0)
    root.add(this.kolla.root,this.cover.mesh,this.glows.mesh)
  }
  /** eye: a lens behind it. The lights then hang on the side of the cover that lens can see. */
  frame(t:number,way:Track,s:number,pace:number,level:number,eye?:T.Vector3,acts:Parameters<typeof kollaAt>[0]=[]) {
    const {kolla,cover,glows,p,ground}=this, there=level>.03
    kolla.root.visible=cover.mesh.visible=there
    const k=kollaAt(acts,t,{track:way,distance:q=>s+(q-t)*pace,covered:true})
    if(there) {
      kolla.pose(k,ground,t)
      cover.haunt(kolla,{t,speed:pace,beat:s*4,glow:2.1*level,eyes:.4*level})
    }
    const away=eye?Math.hypot(eye.x-k.x,eye.z-k.z)||1:1, back=eye?1.15:0, bx=eye?(eye.x-k.x)/away:0, bz=eye?(eye.z-k.z)/away:0
    for(const {i,off:[along,high]} of this.wisps) {
      const ax=eye?-bz:Math.sin(k.yaw), az=eye?bx:Math.cos(k.yaw)
      glows.move(i,p.set(k.x+ax*along+bx*back,ground(k.x,k.z)+high,k.z+az*along+bz*back))
      glows.dim(i,level*(.85+.15*Math.sin(t*7+i)))
    }
    glows.move(this.wool,p.set(k.x+bx*back,ground(k.x,k.z)+.72,k.z+bz*back))
    glows.dim(this.wool,eye?.75*level:0)
    glows.move(this.shine,p.set(k.x,ground(k.x,k.z)+.8,k.z))
    glows.dim(this.shine,.34*level)
    return k
  }
}

/** The bell as a thing in the world: beside you it is dull and to the side, ahead of you it is clear. */
export class RingingBell {
  private readonly ringing=new Set<HeldCue>()
  private wait=0
  private burst=0
  private pan=0
  private gain=0
  private far=0
  private clear=false
  constructor(private readonly ctx:FieldContext) {
    ctx.prepareCue?.('bell',{room:'valley'})
    ctx.prepareCue?.('bell',{room:'valley',pitch:1.5})
  }
  /** Three quick strokes: it heard you. */
  answer() {this.burst=3;this.wait=.42}
  stop() {for(const cue of this.ringing)cue.stop(.4)}
  frame(dt:number,run:Pose,bell:{x:number,z:number},{every=.7,level=1}:{every?:number,level?:number}={}) {
    const dx=bell.x-run.x, dz=bell.z-run.z, side=wrap(Math.atan2(dx,-dz)-run.yaw), front=Math.max(0,Math.cos(side))
    this.pan=clamp(Math.sin(side)*1.25,-.85,.85)
    this.far=Math.hypot(dx,dz)
    // Straight ahead is three times as loud as straight to the side.
    this.gain=level*(.55+1.35*front**4)
    this.clear=front>.96
    const at={pan:this.pan,distance:this.far,gain:this.gain}
    for(const cue of this.ringing)cue.move(at)
    if((this.wait-=dt)>0||level<=0)return
    this.wait=this.burst>0?.3:every
    if(this.burst>0)this.burst--
    this.ring('bell',at)
    if(this.clear)this.ring('bell',{...at,gain:.42*this.gain},1.5)
  }
  private ring(name:'bell',at:{pan:number,distance:number,gain:number},pitch=1) {
    const cue=this.ctx.sceneCue?.(name,{...at,room:'valley',pitch})
    if(!cue)return
    this.ringing.add(cue)
    void cue.done.then(()=>this.ringing.delete(cue))
  }
}

/** What it loses on the way: a bulb, a bell and a clothes peg, each with a light of its own. */
function lost(ctx:FieldContext,{lane,drops}:Chase) {
  const root=new T.Group(), glows=new Glows(6,'Eltingaleikur · fundir'), metal=new T.MeshStandardMaterial({vertexColors:true,roughness:.35,metalness:.3,emissive:0x2c2314,side:T.DoubleSide})
  root.name='Eltingaleikur · það sem datt'
  const things=drops.map((at,i)=>{
    const g=new T.Group(), p=new Parts(), {x,z}=lane.at(at)
    if(i===0) {
      p.oval(0xffd54a,[.17,.21,.17],[0,.12,0])
      p.bar(0xb9c6d0,.08,[0,-.03,0],[0,-.16,0],12)
    } else if(i===1) {
      p.add(0xd9a441,new T.LatheGeometry(([[.02,.2],[.09,.18],[.13,.06],[.15,-.07],[.21,-.15],[.19,-.16]] as const).map(([r,h])=>new T.Vector2(r,h)),20))
      p.oval(0x8a6320,[.05,.05,.05],[0,-.17,0])
    } else {
      for(const s of [-1,1])p.box(0xe8b878,[.06,.5,.09],[s*.045,0,0],.015)
      p.bar(0x9fb3c2,.03,[-.1,.05,0],[.1,.05,0],8)
    }
    p.finish(g,['Ljósapera','Bjalla','Þvottaklemma'][i],metal)
    g.visible=false
    root.add(g)
    return {g,x,z,y:ctx.ground(x,z),glow:glows.add([0xffd54a,0xffb347,0x9fe8ff][i],.95,.013,x,0,z,0,.3)}
  })
  root.add(glows.mesh)
  ctx.root.add(root)
  return (play:ChasePlay,car:T.Vector3)=>things.forEach(({g,x,z,y,glow},i)=>{
    const born=play.dropped[i], got=play.caught[i]
    g.visible=born!==undefined&&(got===undefined||play.time-got<.45)
    if(!g.visible||born===undefined) {glows.dim(glow,0);return}
    const age=play.time-born, u=clamp(age/.55,0,1), hop=age<.55?1.1*4*u*(1-u):age<.9?.28*Math.sin((age-.55)/.35*Math.PI):0
    const take=got===undefined?0:smooth(play.time-got,0,.4)
    g.position.set(lerp(x,car.x,take),lerp(y+.42+hop+.06*Math.sin(age*3),car.y+1.9,take),lerp(z,car.z,take))
    g.rotation.set(.25*Math.sin(age*2.1),age*2.4,.2)
    g.scale.setScalar(1.5*(1-.8*take))
    glows.move(glow,g.position)
    glows.dim(glow,.8*(1-take))
  })
}

// ----------------------------------------------------------------- the drive

export class GhostChase implements FamilyField {
  readonly phase='drive'
  readonly play:ChasePlay
  private readonly car:LaneCar
  private readonly shape:Shape
  private readonly bell:RingingBell
  private readonly card:DriveCard
  private readonly ways
  private readonly things
  private readonly banks
  private readonly around={x:0,z:0}
  private readonly clear:()=>void
  private music?:HeldCue
  private spare=0
  private ended=false
  constructor(private readonly ctx:FieldContext) {
    this.clear=thickFog(ctx.root,60)
    const car=this.car=new LaneCar(ctx,start,6,{fog:true})
    this.card=new DriveCard(ctx,[pictures.bulb,pictures.bell,pictures.peg],tr('Three things it dropped','Þrennt sem hann missti'))
    this.play=new ChasePlay(car.body,line=>this.card.call(line))
    this.ways=markWays(ctx,this.play.course)
    this.things=lost(ctx,this.play.course)
    this.shape=new Shape(ctx.root,ctx.ground)
    this.bell=new RingingBell(ctx)
    this.banks=fogBanks(ctx.ground,this.around,46,38,true)
    ctx.root.add(this.banks.mesh)
    ctx.prepareCue?.('chase')
    this.draw(0)
  }
  advance() {}

  private tune(dt:number) {
    const {play,ctx}=this, runs=play.stage==='run'&&!play.listening
    // The chase holds its breath at a fork, so an ear has the night to itself.
    if(runs&&!this.music&&(this.spare+=dt)>.35)this.music=ctx.sceneCue?.('chase',{gain:.62,hold:true})
    if(!runs) {
      this.music?.stop(.5)
      this.music=undefined
      this.spare=0
    }
  }
  private lens=1.7
  private draw(dt:number) {
    const {car,play,ctx,card}=this, {run}=car, {next}=play, fork=play.stage==='fork'
    const wide=fork||!!next&&play.stage==='run'&&next.at-play.s<16
    // A long lens for the chase, and the whole choice in view at a fork.
    this.lens-=((wide?1.2:1.7)-this.lens)*Math.expm1(-dt*1.6)
    car.frame(dt,{wide:Number(wide),zoom:this.lens})
    const {eye,aim}=car.view
    this.ways(run)
    this.things(play,car.model.root.position)
    this.shape.frame(play.time,play.course.lane,play.ghost,play.pace,play.lights,eye)
    this.around.x=run.x+18*Math.sin(run.yaw)
    this.around.z=run.z-18*Math.cos(run.yaw)
    this.banks.frame(play.time,eye,play.listening?1.9:1.1)
    const gone=play.stage==='gone'||play.stage==='done'
    this.bell.frame(dt,run,play.bell,{every:play.listening?.95:.72,level:gone?0:play.stage==='loop'?.5:play.listening?1.5:.8})
    const arrow=(side:1|-1)=>{
      const on=fork&&play.turn*side>.12, hot=play.waited>6&&next?.good===side&&play.answer>0
      return `<span style="width:13vmin;height:13vmin;${side>0?'transform:scaleX(-1);':''}color:${on?'#8dffb0':hot?'#fff':'#ffc531'};opacity:${on||hot?1:.72}">${pictures.way}</span>`
    }
    const horn=play.waited>5.5?`<span style="position:relative;width:11vmin;height:11vmin">${pictures.horn}<b style="position:absolute;right:-1vmin;bottom:-1vmin;padding:.5vmin 1.1vmin;border-radius:1vmin;background:#0b1c2ee6;color:#fff;font:800 2.6vmin/1 var(--display,sans-serif)">${ctx.hint?.('reset')??''}</b></span>`
      :`<span style="width:9vmin;height:9vmin">${pictures.bell}</span>`
    card.frame(dt,eye,aim,{filled:play.caught.filter(c=>c!==undefined).length,hint:fork?arrow(-1)+horn+arrow(1):''})
  }
  update(dt:number,input:StoryInput) {
    if(this.ended)return
    const {play,ctx,card}=this, found=play.caught.filter(c=>c!==undefined).length
    if(input.kvitta)this.bell.answer()
    play.update(dt,input)
    // It has gone in among the rocks: from here on the hunt only rolls out.
    if(play.stage==='gone')ctx.kit?.won()
    if(play.caught.filter(c=>c!==undefined).length>found) {
      ctx.chime?.([659.26,783.99,987.77][found])
      ctx.sceneCue?.('glint',{gain:.6})
    }
    this.tune(dt)
    this.draw(dt)
    const told=play.stage==='gone'&&play.waited>1.4&&!card.talking
    if(told&&play.waited>5||card.leaves(dt,input,Math.abs(this.car.run.speed)<.5)) {
      this.ended=true
      play.stage='done'
      this.quiet()
      ctx.end(tr('It slipped between the rocks at Álfadalur.','Hann smaug á milli steinanna við Álfadal.'))
    }
  }
  private quiet() {
    this.music?.stop(.3)
    this.music=undefined
    this.bell.stop()
  }
  dispose() {
    this.ended=true
    this.quiet()
    this.clear()
    this.card.dispose()
  }
}

export const chase:SagaDrive={
  title:()=>tr('The chase','Eltingaleikurinn'),
  errand:()=>tr('Drive after Brekkuskotta','Keyrið á eftir Brekkuskottu'),
  car:'cx30',
  light:'nightFog',
  build:ctx=>new GhostChase(ctx),
}