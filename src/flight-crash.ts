import * as T from 'three'
import type { FieldContext } from './field'
import type { FlightKind } from './flight-craft'
import { CrashAir } from './flight-crash-air'
import { makeFilms, type CrashFilm, type Shot } from './flight-crash-films'
import { CrashCast, joy, poses, reunion } from './flight-crash-heroes'
import { Hold, HoldButton } from './flight-crash-hold'
import { choose, keepBook, readBook, seen, waysOut, type CrashBook, type CrashId, type WayId } from './flight-crash-plan'
import { CloudWipe, CrashBarn, SnowTongue } from './flight-crash-set'
import { makeWays, type WayOut, type WaySound } from './flight-crash-ways'
import { Wreck } from './flight-crash-wreck'
import { Shadows } from './shadows'
import type { Drive } from './types'

// Five glorious crashes on purpose, and five ways to walk away. Hold the big
// red button in anything that flies: a film takes over, made of the machine
// that was really flown, and hands the mission back at the very spot and
// moment where it took it. Nothing else in the valley can crash a machine.
//
// While it is held only its ring fills: no sound, no shaking, nothing jumps.
// Let go, and nothing has happened.
//
// One lever, one crash, one way out, and back in the flight: twenty-five
// seconds at most, and few sounds.

const {lerp,smoothstep}=T.MathUtils
export interface Flown {
  readonly x:number, readonly y:number, readonly z:number, readonly yaw:number, readonly pitch:number, readonly bank:number
  readonly speed:number, readonly height:number
  readonly craft:T.Group
  readonly kind:FlightKind
}
type Phase='fly'|'alarm'|'film'
const alarmFor=1.6
const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3(), q=new T.Quaternion(), turn=new T.Euler(0,0,0,'YXZ'), Y=new T.Vector3(0,1,0)

export class FlightCrash {
  private readonly root=new T.Group()
  private readonly air:CrashAir
  private readonly cast=new CrashCast()
  private readonly wreck:Wreck
  private readonly barn:CrashBarn
  private readonly snow=new SnowTongue()
  private readonly wipe:CloudWipe
  private readonly films:Record<CrashId,CrashFilm>
  private readonly ways:Record<WayId,WayOut>
  private readonly hold=new Hold()
  private readonly button:HoldButton
  private readonly bars=document.createElement('div')
  /** What has been heard of this crash: each of them comes once. */
  private readonly heard=new Set<string>()
  private phase:Phase='fly'
  private book:CrashBook=readBook()
  private film!:CrashFilm
  private way!:WayOut
  private shots:readonly Shot[]=[]
  private crash:CrashId='hay'
  private out:WayId='chutes'
  /** Seconds of this phase, and the film's own clock. */
  private s=0
  private t=0
  private real=0
  private cloud=0
  private wantCloud=0
  private run=0
  private leaving=false
  private left=false
  private readonly eye=new T.Vector3()
  private readonly aim=new T.Vector3()
  private fov=50
  private readonly lastEye=new T.Vector3()
  private readonly lastAim=new T.Vector3()
  private lastFov=53
  private readonly p=new T.Vector3()
  private readonly v=new T.Vector3()
  private readonly pose={yaw:0,pitch:0,bank:0}
  private smoke
  private shakes=0
  private skipping=false
  private readonly away:T.Object3D[]=[]
  constructor(private readonly ctx:FieldContext,private readonly flown:Flown) {
    const {root}=this
    root.name='Crash'
    this.air=new CrashAir(ctx)
    this.smoke=this.air.end_()
    this.wreck=new Wreck(flown.craft,flown.kind)
    this.barn=new CrashBarn(flown.kind)
    this.wipe=new CloudWipe(ctx.light)
    // One crash is one boom, the opening of whatever carries them, one thump on
    // the grass, the one joke of the wreck and one cheer. The rest is only seen.
    const once=(what:string,go:()=>void)=>{if(!this.heard.has(what)){this.heard.add(what);go()}}
    const quake=(power:number,at?:T.Vector3)=>{
      const d=at?this.eye.distanceTo(at):0
      this.shakes=Math.max(this.shakes,power*(d<60?1:.4))
      return d
    }
    const wreckage:WaySound={
      cue:(name,at)=>{if(this.film.since>=this.film.joke.from-.3)once('joke',()=>ctx.sceneCue?.(name,at))},
      boom:(kind,power,at)=>{const d=quake(power,at);if(power>=.7)once('boom',()=>ctx.impact?.('crash',power,{pan:0,distance:d}))},
      cry:()=>{},
    }
    const falling:WaySound={
      cue:(name,at)=>{if(name==='sheet'||name==='steam')once('open',()=>ctx.sceneCue?.(name,at));if(name==='thump'&&this.left&&this.t-this.film.leave>=this.way.arc.leap.seconds-.1)once('thump',()=>ctx.sceneCue?.(name,at))},
      boom:(_kind,power,at)=>{quake(power,at)},
      cry:()=>{},
    }
    root.add(this.wreck.root,this.cast.root,this.barn.root,this.snow.root,this.wipe.mesh)
    const world={ground:ctx.ground,wreck:this.wreck,air:this.air,barn:this.barn,snow:this.snow,root,cast:this.cast}
    this.films=makeFilms({...world,sound:wreckage})
    this.ways=makeWays({...world,sound:falling})
    this.barn.root.visible=this.snow.root.visible=false
    ctx.root.add(root,this.air.root)
    Shadows.prepare(root)
    this.bars.className='crash-ui crash-bars'
    this.bars.innerHTML='<b><kbd></kbd><svg viewBox="0 0 28 20"><path d="M1 1 13 10 1 19ZM14 1l12 9-12 9Z"/></svg></b>'
    ctx.hud.append(this.bars)
    this.button=new HoldButton(ctx)
    for(const name of ['thunk','thump','sheet','steam','creak'] as const)ctx.prepareCue?.(name)
    this.air.sleep()
  }
  /** A film owns the picture: nobody talks over it and no menu key means anything but skip. */
  get busy(){return this.phase!=='fly'}
  /** The button is not for the mission. A tap of it is, for whoever has a use for one. */
  tapped=false
  /** Call it before anything else in the frame. True while the film has the machine, the lens and ctx.draw. */
  update(dt:number,input:Drive,ready=true):boolean {
    this.real+=dt
    this.tapped=false
    this.clouds(dt)
    if(this.phase==='fly') {
      const event=this.hold.step(dt,input.handbrake&&ready)
      this.button.update(this.hold.full,this.hold.held,ready)
      this.tapped=event==='tap'
      if(event==='press')this.ctx.sceneCue?.('switch',{gain:.8})
      if(event==='sigh')this.ctx.sceneCue?.('winddown',{gain:.8})
      if(event==='crash')this.begin()
      // The cut into the film is a plain cut: the kit draws no curtain over it.
      if(this.hold.full>0||this.busy)this.ctx.kit?.filming()
      if(this.busy)return true
      return false
    }
    this.button.update(0,false,false)
    // The kit round every mission leaves the lens of a film alone.
    this.ctx.kit?.filming()
    const skip=!!input.item&&!this.skipping&&this.maySkip
    this.skipping=!!input.item
    this.s+=dt
    if(skip)this.leaving=true
    if(this.leaving)this.wantCloud=1
    if(this.phase==='alarm')this.alarm(dt)
    else this.play(dt)
    // One cloud is enough: the mission draws once more in this very frame, behind it.
    if(this.leaving&&this.cloud>=1){this.home();this.ctx.kit?.filming()}
    return this.busy
  }
  /** From half a second on, the first time too. */
  private get maySkip(){return this.phase==='film'||this.s>.5}
  /** The mission's own lens, just before it draws: it moves in a little while the button is down. Gives the angle of the lens. */
  lens(eye:T.Vector3,aim:T.Vector3,fov:number):number {
    eye.lerp(aim,.40*smoothstep(this.hold.full,0,1))
    this.lastEye.copy(eye);this.lastAim.copy(aim);this.lastFov=fov
    return fov
  }
  /** Straight to one of the twenty-five, for tests and for the book. */
  show(crash:CrashId,way:WayId){this.begin(crash,way)}

  private clouds(dt:number) {
    this.cloud=T.MathUtils.clamp(this.cloud+(this.wantCloud>this.cloud?dt:-dt)/.46,0,1)
    if(this.wantCloud===this.cloud&&!this.cloud){this.wipe.mesh.visible=false;this.run=0;if(this.busy)this.air.root.visible=true;return}
    this.run+=dt*.55
    // Smoke is laid over everything else, so inside the cloud there is none.
    this.air.root.visible=this.busy&&this.cloud<.72
    this.wipe.show(smoothstep(this.cloud,0,1),this.run,globalThis.innerWidth?innerWidth/innerHeight:1.78)
  }

  private begin(crash?:CrashId,way?:WayId) {
    const {flown,ctx}=this, {x,y,z,yaw,pitch,bank,height,speed}=flown
    const picked=choose({x,y,z,height,speed,pitch},this.book,Math.random)
    this.crash=crash??picked.crash
    this.out=way&&waysOut.includes(way)?way:picked.way
    this.heard.clear()
    this.stageSet(false)
    this.film=this.films[this.crash]
    this.way=this.ways[this.out]
    this.phase='alarm'
    this.s=this.t=0
    this.leaving=this.left=false
    this.skipping=true
    this.hold.reset()
    this.air.wake()
    this.wreck.whole()
    this.wreck.root.visible=this.cast.root.visible=true
    flown.craft.visible=false
    this.p.set(x,y,z)
    const fast=Math.max(16,Math.min(40,speed))
    this.v.set(Math.sin(yaw)*fast,0,-Math.cos(yaw)*fast)
    Object.assign(this.pose,{yaw,pitch,bank})
    this.smoke=this.air.end_()
    ctx.hud.classList.add('crash-film')
    this.bars.dataset.on=''
    this.bars.querySelector('kbd')!.textContent=ctx.hint?.('item')??'V'
    this.shakes=.5
  }
  /** Still over the mission: the big lever, a cough of smoke, and down it goes. */
  private alarm(dt:number) {
    const {s,p,v,pose,wreck,air,ctx}=this, {frame}=wreck
    this.toggleSkip()
    air.begin(dt)
    pose.bank=lerp(pose.bank,s>1.1?.95:0,1-Math.exp(-2.2*dt))+.035*Math.sin(s*31)
    pose.pitch=lerp(pose.pitch,s>1.0?-.55:.02,1-Math.exp(-2.6*dt))+.012*Math.sin(s*37)
    v.y=lerp(v.y,s>1.0?-15:0,1-Math.exp(-2.4*dt))
    p.addScaledVector(v,dt)
    // From the runway it takes one great hop first.
    const free=Math.max(0,ctx.ground(p.x,p.z))+8
    if(p.y<free)p.y=p.y+(free-p.y)*(1-Math.exp(-5*dt))
    frame.quaternion.setFromEuler(turn.set(pose.pitch,-pose.yaw,-pose.bank))
    frame.position.copy(a.copy(wreck.middle).applyQuaternion(frame.quaternion).add(p))
    wreck.spin(dt,s<1?7+5*Math.sin(s*23):4)
    a.set(.2,wreck.half.y*.4,-wreck.half.z*.5).applyQuaternion(frame.quaternion).add(frame.position)
    air.trail(this.smoke,a.x,a.y,a.z,.42,0x4a4543,2.4,.35)
    if(Math.floor(s*8)!==Math.floor((s-dt)*8)&&s<2){air.cloud(a.x,a.y+.2,a.z,v.x*.8,2.4,v.z*.8,1.1,.7,1.1,[.16,.15,.14])}
    const pull=smoothstep(s,.45,.85)
    this.aboard(s,(who,t)=>s<1.15?poses.lever(who,t,pull):poses.ride(who,t,.2))
    if(s>=.8&&s-dt<.8){ctx.sceneCue?.('thunk',{gain:1.2});this.shakes=.7}
    const heads=wreck.heads, h=heads[0]??a.set(0,1,0), mid=heads.reduce((n,x)=>n+x.z,0)/Math.max(1,heads.length)
    // Their two faces at the lever, and the cloud: the crash itself has one place.
    this.from(1.25,h.y+.45,mid-2.5,this.eye);this.from(-.05,h.y-.12,mid+.05,this.aim)
    this.fov=46
    if(s>alarmFor-.46)this.wantCloud=1
    this.show_(dt,dt,v.length())
    if(s>=alarmFor&&this.cloud>=1&&!this.leaving)this.start()
  }
  private start() {
    const {film}=this, {x,y,z,height,speed,pitch}=this.flown
    this.phase='film'
    this.s=this.t=0
    this.left=false
    this.air.sleep();this.air.wake()
    film.begin({x,y,z,height,speed,pitch})
    this.shots=film.shots
    this.wantCloud=0
  }
  /** The rings, the boxes and the passers-by of the mission have no part in the film. */
  private stageSet(on:boolean) {
    if(on){for(const o of this.away)o.visible=true;this.away.length=0;return}
    for(const o of this.ctx.root.children) {
      if(!o.visible||o===this.root||o===this.air.root||o===this.flown.craft||(o as T.Light).isLight)continue
      let own=false
      this.flown.craft.traverseAncestors(up=>{own||=up===o})
      if(!own){o.visible=false;this.away.push(o)}
    }
  }
  private leaveNow() {
    const {film,way,wreck}=this
    this.left=true
    const h=wreck.heads[0]??a.set(0,1,0)
    const from=this.from(0,h.y-.5,wreck.heads.reduce((n,x)=>n+x.z,0)/Math.max(1,wreck.heads.length),new T.Vector3())
    const seconds=Math.max(film.flight,film.over-film.leave+1,film.glideFrom-film.leave+2.2)
    way.begin({from,velocity:film.pace.clone(),to:film.land,seconds})
    film.due=film.leave+way.down+.25
    way.drift=0
  }
  private play(dt:number) {
    const {film,way,cast,air}=this, step=dt*film.rate(this.t)
    this.t+=step
    const {t}=this
    air.begin(step)
    film.step(t,step)
    const w=t-film.leave
    if(w>=0&&!this.left)this.leaveNow()
    if(!this.left)this.aboard(t,(who,u)=>poses.ride(who,u,film.mood(u)))
    else if(film.since<0) {
      way.update(w,step)
      if(w>=way.down+.25)this.meet()
    } else {
      way.ring(w,step)
      way.linger(w,step)
      const u=film.since, {to}=way.arc.leap, floor=(x:number,z:number)=>Math.max(0,this.ctx.ground(x,z))
      if(u>=film.flat&&u-step<film.flat)way.flatten()
      for(const [i,f] of cast.both.entries()) {
        const side=(i?1:-1)*.40, x=to.x+Math.cos(to.yaw)*side, z=to.z-Math.sin(to.yaw)*side
        f.stand(x,floor(x,z)+joy(f.who,u),z,to.yaw,reunion(f.who,u,80,who=>({yaw:who==='aron'?-1.15:1.15,pitch:.04}),Math.min(4.2,film.flat)))
      }
      this.fuss(u,step)
      // The wreck has had its joke: back to the flight.
      if(u>film.joke.to-.4)this.leaving=true
    }
    this.toggleSkip()
    this.frame(t,w)
    this.show_(dt,step,film.drift_)
  }
  /** Both feet of both of them are on the grass. */
  private meet() {
    this.film.since=0
    this.book=seen(this.book,this.crash,this.out)
    keepBook(this.book)
  }
  /** Hay out of the hair, and a clap that can be seen. */
  private fuss(u:number,dt:number) {
    const {air}=this, {to}=this.way.arc.leap, once=(at:number)=>u>=at&&u-dt<at, floor=Math.max(0,this.ctx.ground(to.x,to.z)), rx=Math.cos(to.yaw), rz=-Math.sin(to.yaw)
    for(const at of [1.12,1.32,1.52,1.7])if(once(at)) {
      const x=to.x-rx*.4, z=to.z-rz*.4
      air.clods(x,floor+1.08,z,0,1.6,0,7,[.72,.55,.26],1,1.8,.06,1.6)
    }
    if(once(2.5)) {
      this.ctx.sceneCue?.('cheer',{gain:.45});this.shakes=Math.max(this.shakes,.12)
      air.sparks(to.x,floor+1.24,to.z,22,2.6)
    }
  }
  /** Where the lens stands at this moment of the film. */
  private frame(t:number,w:number) {
    const {film,way,eye,aim}=this
    let shot:Shot|undefined
    for(const s of this.shots)if(t>=s.from)shot=s
    const landing=this.left&&w>way.arc.leap.seconds-1.25
    const {joke}=film
    if(film.since>=joke.from&&film.since<joke.to)this.fov=film.gag(film.since-joke.from,eye,aim)
    else if(film.since>=0||landing) {
      this.fov=way.lens('land',w,eye,aim,film.rest)
      if(film.since>=0) {
        const u=film.since, {to}=way.arc.leap, fx=Math.sin(to.yaw), fz=Math.cos(to.yaw), k=smoothstep(u,0,.7), far=3.7-.15*Math.min(6,u)
        b.set(to.x+fx*far+fz*.55,0,to.z+fz*far-fx*.55)
        b.y=Math.max(0,this.ctx.ground(b.x,b.z))+1.05
        c.set(to.x,Math.max(0,this.ctx.ground(to.x,to.z))+1.02,to.z)
        eye.lerp(b,k);aim.lerp(c,k);this.fov=lerp(this.fov,41,k)
      }
    } else if(shot?.slot&&this.left)this.fov=way.lens(shot.slot,w,eye,aim,film.rest)
    else if(shot?.lens)this.fov=shot.lens(t,eye,aim)
    else this.fov=way.arc?way.lens('leave',w,eye,aim,film.rest):this.fov
  }
  private show_(dt:number,step:number,speed:number) {
    const {eye,aim,ctx}=this
    const floor=Math.max(0,ctx.ground(eye.x,eye.z))+.32
    if(eye.y<floor)eye.y=floor
    if(this.shakes>.004) {
      const k=.17*this.shakes, r=this.real
      eye.y+=k*Math.sin(r*63);eye.x+=k*.7*Math.sin(r*51+1);aim.y+=k*1.2*Math.sin(r*57+2);aim.x+=k*Math.sin(r*45)
      this.shakes*=Math.exp(-3.4*dt)
    }
    this.air.end(step,eye)
    ctx.draw(eye,aim,this.fov,dt,undefined,speed*.4)
  }
  private toggleSkip(){if(this.maySkip)this.bars.dataset.skip='';else delete this.bars.dataset.skip}
  private aboard(t:number,pose:(who:'aron'|'joi',t:number)=>import('./story-acting').HeroPose) {
    const {wreck,cast,ctx}=this, pilot=ctx.driverHero?.()??'aron'
    if(this.phase==='film'&&this.film.seat(0,t,b,q)) {
      for(const [i,f] of cast.both.entries()){const n=f.who===pilot?0:1;this.film.seat(n,t,b,q);f.rig.scale.setScalar(1);f.hang(b,q,poses.ride(f.who,t+i,this.film.mood(t),true))}
      return
    }
    q.setFromAxisAngle(Y,Math.PI).premultiply(wreck.frame.quaternion)
    for(const f of cast.both) {
      const h=wreck.heads[f.who===pilot?0:1]??wreck.heads[0]
      if(h)f.peek(this.from(h.x,h.y,h.z,a),q,pose(f.who,t))
    }
  }
  private from(x:number,y:number,z:number,out:T.Vector3){const {frame}=this.wreck;return out.set(x,y,z).applyQuaternion(frame.quaternion).add(frame.position)}
  /** Everything is put away, and the mission has its machine back where it was. */
  private home() {
    const {ctx,flown}=this
    // Pulled out before the film had begun, there is nothing of it to end.
    if(this.phase==='film'){this.film.end();if(this.left)this.way.end()}
    this.cast.reset()
    this.wreck.whole()
    this.wreck.root.visible=this.cast.root.visible=false
    this.air.sleep()
    flown.craft.visible=true
    this.hold.reset()
    this.shakes=this.s=0
    this.stageSet(true)
    // The lens is back over the mission before the cloud lets go of it.
    this.eye.copy(this.lastEye);this.aim.copy(this.lastAim);this.fov=this.lastFov
    this.phase='fly'
    this.wantCloud=0
    this.leaving=false
    delete this.bars.dataset.on;delete this.bars.dataset.skip
    ctx.hud.classList.remove('crash-film')
  }
  dispose() {
    this.air.dispose()
    this.button.dispose()
    this.bars.remove()
    this.ctx.hud.classList.remove('crash-film')
  }
}

/** The one door to all of it. */
export const flightCrash=(ctx:FieldContext,flown:Flown)=>new FlightCrash(ctx,flown)
