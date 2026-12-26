import * as T from 'three'
import type { FieldContext } from '../../field'
import type { Drive } from '../../types'
import type { MissionField } from '../mission'
import { tr } from '../../i18n'
import { landAt } from '../../terrain-height'
import { Company } from '../../cutscene-cast'
import { missionKit, type MissionKit } from '../../mission-kit'
import { skyDirection } from '../../sky'
import { speedo, type Speedo, type SpeedoState } from '../../speedo'
import { clamp, mix, smooth } from './course'
import { Cart, bump, idle, type Urge } from './cart'
import { Shelf } from './kit'
import { swing } from './art-built'
import { CartModel } from './art-cart'
import { RivalModel, rivals, type RivalId } from './art-kids'
import { Crew, type Riding } from './crew'
import { FingerPaint } from './fingers'
import { Fx } from './fx'
import { Hud } from './hud'
import { Noise } from './sound'
import { speakers, type LineId } from './lines'
import { Pace } from './pace'
import { Place, Soil } from './place'
import { activeGraphics } from '../../graphics'
import { Straw } from './straw'
import { Ram } from './ram'
import type { Lean3, Runner, Show } from './scene'
import { Sheet } from './sheet'
import { Shop, type Press } from './shop'
import { Sky } from './sky'
import { Treats } from './treats'
import { keepShed, paints, readShed, slots, traitsOf } from './parts'
import { closing } from '../../closing'

/** The party in the hay begins here on its own clock: they are out of it at once, and nobody waits for them. */
const out=2.35

// Kassabílarallið. Build it at the bench, roll out past the others on the deck,
// push off and let the mountain do the rest. Nothing on the way can go wrong.

type Stage='film'|'shop'|'board'|'meet'|'count'|'run'|'party'|'over'
/** Where everybody waits on the deck. */
const grid:Record<RivalId,readonly [s:number,d:number]>={twins:[20.6,-3.8],glider:[20.2,3.9],fishtub:[17.4,-3.8],mangle:[16.4,3.7],potty:[14.6,-3.4]}
/** Where he waits for the start, in front of them all. */
const line=27.2
/** Where the five stop at the feast, beyond the stack: metres past it and to the right of it. */
const homes:Record<RivalId,readonly [ds:number,d:number]>={twins:[4.2,-5.9],potty:[6.8,-4.9],fishtub:[4.2,-8.8],mangle:[6.8,-7.6],glider:[6.6,-11.2]}
/** Seconds of the opening, and of its first look at the stack. */
const film=9.6, look=3
const v0=new T.Vector3(), v1=new T.Vector3(), v2=new T.Vector3()

export function begin(ctx:FieldContext,_resume:boolean,confirm:()=>string):MissionField {return new Kassabill(ctx,confirm)}

export class Kassabill implements MissionField, Show {
  phase:'intro'|'drive'|'outro'|'done'='intro'
  get errand() {
    const {stage}=this
    return stage==='film'||stage==='shop'?tr('Build the soap box','Smíðið kassabílinn'):stage==='board'||stage==='meet'?tr('Roll to the starting line','Rúllið að rásmarkinu'):
      tr('Race down the mountain','Keppið niður fjallið')
  }
  readonly parts=7
  readonly recovers=true
  score=0
  stage:Stage='film'
  readonly cart:Cart
  readonly runners:Runner[]=[]
  readonly shelf=new Shelf()
  readonly model:CartModel
  readonly crew:Crew
  readonly company:Company
  readonly fx:Fx
  readonly hud:Hud
  readonly kit:MissionKit
  private readonly dial:Speedo
  readonly noise:Noise
  readonly eye=new T.Vector3()
  t=0
  private readonly place:Place
  private readonly soil:Soil
  private readonly shed=readShed()
  private readonly paint:FingerPaint
  private readonly shop:Shop
  private readonly treats:Treats
  private readonly ram:Ram
  private readonly sheet:Sheet
  private readonly straw:Straw
  private readonly sky:Sky
  private readonly pace:Pace
  private readonly time={value:0}
  private readonly lean:Lean3={pitch:0,roll:0,yaw:0}
  private readonly gaze=new T.Vector3()
  private fov=52
  private fresh=true
  private at=0
  private still=0
  private was={item:false,go:false,left:false,right:false,other:false}
  private readonly said=new Set<LineId>()
  private joy=0
  private camD=0
  private camY=0
  private readonly reflect?:(x:number,z:number)=>void

  constructor(readonly ctx:FieldContext,private readonly confirm:()=>string) {
    const {shelf,time}=this
    this.kit=missionKit(ctx)
    this.kit.words(speakers)
    this.paint=new FingerPaint(this.shed.marks)
    shelf.lend('coat',this.paint.material)
    this.soil=new Soil(time)
    this.place=new Place(landAt(ctx.track),ctx.root.parent??ctx.root,'heath',shelf,this.soil,time)
    const {course}=this
    this.cart=new Cart(course,traitsOf(this.shed.build))
    this.model=new CartModel(shelf)
    this.crew=new Crew(shelf)
    this.crew.board(this.model)
    this.fx=new Fx(ctx)
    this.company=new Company(['gauja','una','arelia','kristjan'],(x,z)=>this.ground(x,z))
    ctx.root.add(this.place.root,this.model.root,this.crew.pair.root,this.company.root,this.fx.root)
    for(const rival of rivals) {
      const model=new RivalModel(rival,shelf,this.company.material), cart=new Cart(course,rival.traits)
      ctx.root.add(model.root)
      this.runners.push({rival,model,cart,urge:idle(),lean:{pitch:0,roll:0,yaw:0},home:grid[rival.id][1],done:0})
    }
    this.lineUp()
    this.pace=new Pace(course)
    this.hud=new Hud(ctx)
    this.dial=speedo(ctx,'bike');this.dial.show(false)
    this.noise=new Noise(ctx)
    this.crew.helmets(false)
    this.treats=new Treats(course)
    ctx.root.add(this.treats.root)
    this.sheet=new Sheet(this)
    this.straw=new Straw(activeGraphics().shader==='high'?3200:1100);ctx.root.add(this.straw.mesh)
    this.sky=new Sky(this)
    this.ram=new Ram(this)
    this.built.doors.forEach((door,i)=>{door.rotation.y=i?1.9:-1.9})
    // The gates of the barn stand open from the first second.
    {const {barn}=course, w=course.way(barn.from);this.built.gates.forEach((g,i)=>{g.rotation.y=-Math.atan2(w.x,-w.z)+(i?-1:1)*1.9})}
    this.shop=new Shop(this,this.shed,this.paint,this.place)
    this.reflect=ctx.prepareCraft?.(this.model.root)??undefined
    this.cart.put(6.4,0)
    this.setBuild()
    // Nothing on the car yet but the frame and the chair.
    for(const slot of slots)this.model.wear(slot,undefined,0)
  }
  get course() {return this.place.course}
  get built() {return this.place.built}
  private lineUp() {for(const r of this.runners){const [s,d]=grid[r.rival.id];r.cart.put(s,d);r.done=0;r.parked=undefined}}

  // ---------- what the others ask for ----------
  /** Hands in the air. */
  cheer(seconds:number) {this.joy=Math.max(this.joy,seconds)}
  /** What stands under a foot, the tower's deck too. */
  private ground(x:number,z:number) {
    const near=this.course.near(x,z,30)
    if(near&&!this.course.gapAt(near.s)&&Math.abs(near.d)<=this.course.edge(near.s)+(near.s<this.course.deckEnd?.8:0))return this.course.height(near.s,near.d)
    return this.ctx.ground(x,z)
  }
  private setBuild() {this.cart.traits=traitsOf(this.shed.build)}
  say(id:LineId) {
    if(this.said.has(id))return
    this.said.add(id)
    this.kit.say('kassabill-'+id,this.stage==='run')
  }
  private go(stage:Stage) {this.stage=stage;this.at=0;this.still=0}

  // ---------- the clock ----------
  advance() {
    if(this.stage==='film')this.kit.cuts.leave()
    else if(this.stage==='party'&&this.partyAge>4.5)this.finish()
  }
  get sagaBusy() {return this.stage==='film'||this.stage==='party'}
  /** Whoever leaves goes on from here: the workshop, the tower, the barn or the wing. */
  get reached() {
    const {stage,cart,course}=this
    return stage==='film'?0:stage==='shop'?1:stage==='board'||stage==='meet'?2:stage==='run'&&cart.s>course.flight.from-130?5:stage==='run'&&cart.s>course.barn.from-190?4:stage==='party'||stage==='over'?0:3
  }
  skipTo(part:number) {
    this.kit.cuts.leave();this.rolled=part>0
    this.fresh=true;this.racing(false)
    this.sheet.reset();this.sky.reset();this.treats.reset()
    this.model.dress(part>1?this.shed.build:{},paints[this.shed.paint])
    this.crew.helmets(part>1)
    if(part>1)this.crew.board(this.model)
    this.lineUp();this.cart.put(6.4,0)
    if(part<=0){this.shop.close();this.go('film');this.phase='intro';return}
    if(part===1){this.openShop();return}
    this.setBuild();this.shop.close()
    this.phase='drive'
    const {course}=this, start=part===2?6.4:part===3?line:part===4?course.barn.from-190:part===5?course.flight.from-130:course.mark('finish',-90)
    this.cart.put(start,0,part<4?0:14)
    if(part===2){this.go('meet');return}
    if(part===3){this.go('count');return}
    this.runners.forEach((r,i)=>r.cart.put(start-16-i*4,r.home*.8,14))
    this.treats.skip(start)
    if(start>course.mark('wash'))this.sheet.roll()
    this.go('run');this.racing(true)
  }
  private racing(on:boolean) {this.dial.show(on)}
  private openShop() {
    this.phase='drive'
    this.go('shop');this.shop.open()
  }

  update(real:number,input:Drive) {
    if(this.phase==='done'&&!this.kit.winning)return
    const dt=Math.min(.05,real), seats=this.ctx.pedals?.()
    this.t+=dt;this.at+=dt;this.time.value=this.t
    const go=input.throttle>.3||input.boost, item=!!input.item||input.boost, left=input.steer<-.4, right=input.steer>.4, other=!!seats?.[1], {was}=this
    const press:Press={go:go&&!was.go,item:item&&!was.item,left:left&&!was.left,right:right&&!was.right,other:other&&!was.other,held:go||item,steer:clamp(input.steer,-1,1)}
    Object.assign(was,{go,item,left,right,other})
    this.still=go||item||left||right||other?0:this.still+dt
    this.fx.begin(dt)
    this.joy=Math.max(0,this.joy-dt)
    if(this.stage==='film')this.film(dt)
    else if(this.stage==='shop')this.build(dt,press)
    else if(this.stage==='board')this.board(dt)
    else if(this.stage==='meet')this.meet(dt,go)
    else if(this.stage==='count')this.count(dt,go)
    else if(this.stage==='run')this.run(dt,input,press)
    else this.party(dt,real)
    this.scenery(dt)
    this.treats.update(this.t,this.cart.s,this.stage!=='film',this.eye,this.model.root.position)
    // While the kit holds the pedal down for nobody, the key stays with the hand.
    if(this.kit.alone&&this.kit.playing&&(this.stage==='shop'||this.stage==='meet'||this.stage==='run'))this.hud.hint(true,this.stage==='meet'?'driver':undefined)
    this.hud.update()
    // The strip counts the finds while he builds, and then it is the way down the hill.
    if(this.stage==='shop') {if(this.shop.total)this.kit.steps(this.shop.done,this.shop.total,{title:this.shop.find})}
    else if(this.stage!=='film'&&this.stage!=='party')this.kit.steps(0,1,{part:this.cart.s/this.course.length})
    // A soap box is no car: the dial tells half of what the picture says.
    if(this.stage==='run'){this.gauge.speed=this.cart.v*.5;this.gauge.steer=this.cart.lean;this.dial.update(dt,this.gauge)}
    this.fx.end(dt,innerHeight)
    this.reflect?.(this.model.root.position.x,this.model.root.position.z)
    this.ctx.draw(this.eye,this.gaze,this.fov,dt,undefined,this.stage==='run'?this.cart.v:0)
  }
  private readonly gauge:SpeedoState={speed:0}

  // ---------- the lens ----------
  private aim(eye:T.Vector3,gaze:T.Vector3,fov:number,dt:number,rate=5) {
    const k=this.fresh?1:1-Math.exp(-dt*rate)
    this.eye.lerp(eye,k);this.gaze.lerp(gaze,k);this.fov+=(fov-this.fov)*k
    this.fresh=false
  }
  private inShed(x:number,y:number,z:number,out:T.Vector3) {this.built.shed.updateMatrixWorld();return this.built.shed.localToWorld(out.set(x,y,z))}

  /** From the stack on the valley floor up the whole run, in through the doors of the workshop. */
  private readonly flight={eye:new T.Vector3(),aim:new T.Vector3()}
  private rolled=false
  private filmAt(t:number,dt:number) {
    const {course,flight}=this, end=course.mark('finish'), u=clamp((t-look)/(film-look),0,1)
    if(t>.35)this.say('chair')
    if(t<look) {
      // Adda Langamma beside the stack, with nothing to sit on. Then up, until the mountain stands over her.
      const k=smooth(t/look,.25,1)
      course.spot(end+mix(9.4,24,k),mix(-1.1,-5,k),v0);v0.y+=mix(1.35,9.5,k**1.3)
      course.spot(end+mix(3.4,-46,k),mix(2.2,0,k),v1);v1.y+=mix(1.25,5,k)
      if(!dt){flight.eye.copy(v0);flight.aim.copy(v1)}
      const e=1-Math.exp(-dt*7);flight.eye.lerp(v0,e);flight.aim.lerp(v1,e)
      return
    }
    // Two thirds of the time up the hill, then in at the door.
    const climb=smooth(u,0,.78), s=mix(end+24,34,climb**1.02), high=mix(9.5,20,Math.sin(Math.PI*clamp(climb,0,1)))*(1-smooth(climb,.93,1))+mix(0,3.2,smooth(climb,.93,1))
    course.spot(s,mix(-5,0,smooth(climb,0,.2)),v0);v0.y=Math.max(v0.y,course.gapAt(s)?course.glide(s)-4:v0.y)+high
    course.spot(Math.max(4,s-70),0,v1);v1.y+=mix(5,1.4,climb)
    if(u>.7) {
      const k=smooth(u,.72,1)
      v0.lerp(this.inShed(1.7,1.78,-11.9,v2),k);v1.lerp(this.inShed(-.1,1.12,-6.4,v2),smooth(u,.7,.94))
    }
    const k=dt?1-Math.exp(-dt*(u>.7?9:5)):1
    flight.eye.lerp(v0,k);flight.aim.lerp(v1,k)
  }
  private film(dt:number) {
    const {shop,flight:{eye,aim}}=this
    if(!this.rolled) {
      this.rolled=true;this.said.delete('chair');this.filmAt(0,0)
      this.kit.film([{secs:film,ease:'in',from:{eye:()=>eye,aim:()=>aim,fov:66},to:{eye:()=>eye,aim:()=>aim,fov:52},act:(t,step)=>this.filmAt(t,step)}],{land:.8,after:()=>{if(this.stage==='film')this.openShop()}})
    }
    shop.crew(dt,0);shop.look();this.wave(dt)
    this.fresh=true;this.aim(shop.eye,shop.gaze,shop.fov,dt)
  }
  /** At the bench. */
  private build(dt:number,press:Press) {
    const {shop,noise}=this
    noise.tick(dt)
    const ready=shop.update(dt,press,this.joy)
    this.aim(shop.eye,shop.gaze,shop.fov,dt,shop.rate)
    if(!ready)return
    shop.close();this.setBuild()
    this.go('board')
  }

  /** In they jump, and the lens goes round to the back. */
  private board(dt:number) {
    const {crew,model}=this, u=clamp(this.at/2.7,0,1), k=smooth(u,.08,1)
    this.noise.tick(dt)
    if(crew.aron.parent===this.built.shed) {crew.board(model);crew.helmets(true);this.noise.play('clatter',.8);model.jolt(5);this.say('meet')}
    this.cart.put(6.4,0);this.seat(this.cart,model.root,this.lean,dt)
    this.ride(dt,idle(),0)
    const a=mix(.38,Math.PI,k), r=mix(4.9,4.3,k)
    this.inShed(Math.sin(a)*Math.min(r,3.9),mix(1.72,1.55,k),-6.4-Math.cos(a)*r,v0);this.inShed(0,mix(.95,1.05,k),mix(-6.4,-9.4,k),v1)
    this.aim(v0,v1,mix(52,60,k),dt,7)
    if(u>=1)this.go('meet')
  }

  // ---------- the others ----------
  private shove=0
  private meet(dt:number,pressed:boolean) {
    const {cart,hud}=this, u=this.urge
    // One push rolls a good way, and nobody is left standing at the door.
    this.shove=pressed?1.8:Math.max(0,this.shove-dt)
    const go=this.shove>0||this.still>4||this.at>9
    Object.assign(u,idle(),{go:go?1:0,line:0})
    // The box that rolls by itself has shown nobody anything: only his own push takes the key away.
    if(this.at>1.2&&cart.s<9&&this.shove<=0)hud.hint(this.still>4,'driver')
    cart.update(dt,u)
    cart.v=Math.min(cart.v,Math.max(0,(line+.3-cart.s)*1.6),4.6)
    if(!go)cart.v*=Math.exp(-dt*1.2)
    this.seat(cart,this.model.root,this.lean,dt)
    this.ride(dt,u,0)
    this.wave(dt)
    this.follow(dt,0)
    if(cart.s>line-.3||cart.s>line-2&&cart.v<.2)this.go('count')
  }
  private wave(dt:number) {
    for(const r of this.runners) {
      this.seat(r.cart,r.model.root,r.lean,dt)
      const back=this.cart.s<r.cart.s+1, side=r.home<0?'R':'L'
      r.model.kids.forEach((k,i)=>k.feel(this.stage==='count'&&this.at<1.2?'cheer':back?(i%2?'cheer':'wave'):'ride',this.t,side))
      r.model.shake(dt,{v:0,lean:.2*Math.sin(this.t*2+r.home),rattle:0,air:false,open:0,psi:0,brake:0,snow:false,hold:false},0)
      r.model.pose(this.t,0,0,0)
    }
  }
  private counted=0
  private count(dt:number,go:boolean) {
    const {cart,hud}=this
    if(this.at-dt<=0){this.counted=0;this.say('start')}
    Object.assign(this.urge,idle())
    cart.v*=Math.exp(-dt*3)
    this.seat(cart,this.model.root,this.lean,dt);this.ride(dt,this.urge,0)
    this.wave(dt);this.noise.tick(dt)
    const beat=Math.min(4,Math.floor((this.at-1.1)/.85))
    if(beat>this.counted) {
      this.counted=beat
      if(beat<4){hud.count(String(4-beat));this.noise.play('bell',.5,{gap:.01,pitch:1});this.ctx.chime?.(392);this.ctx.grid?.(4-beat)}
      else {
        hud.count('');this.ctx.chime?.(587.33)
        this.racing(true);this.go('run');this.joy=.6;cart.v=go?3.4:1.2
        for(const r of this.runners) {r.cart.v=1.2;for(const k of r.model.kids)k.feel('ride',this.t)}
        return
      }
    }
    this.follow(dt,0)
  }

  // ---------- the run ----------
  private readonly urge:Urge=idle()
  private run(dt:number,input:Drive,press:Press) {
    const {cart,course,urge:u,hud,noise,sheet,sky}=this, pedals=this.ctx.pedals?.(), river=course.flight
    // Back to the middle of the run, and on.
    if(input.reset){cart.d=0;cart.psi=cart.slide=0;cart.v=Math.max(cart.v,5)}
    u.aloft=cart.carried(input.item?2.1:0)
    const flying=u.aloft!==undefined, before=cart.s>river.from-112&&cart.s<=river.from+1
    u.steer=clamp(input.steer,-1,1);u.go=Math.max(input.throttle,cart.v<3&&this.still>2?.8:0);u.brake=Math.max(input.brake,input.handbrake?1:0)
    u.hop=press.item&&!cart.air;u.hold=!!input.item||input.boost;u.line=clamp(cart.d*.9,-course.width(cart.s)*.7,course.width(cart.s)*.7)*(cart.s<60?.3:1);u.help=1
    // Two who push in time push twice, and hear it.
    const both=!!pedals&&pedals[0]&&pedals[1]
    if(press.go)this.stroke[0]=this.t
    if(press.other)this.stroke[1]=this.t
    if(pedals&&(press.go||press.other)&&Math.abs(this.stroke[0]-this.stroke[1])<.22&&cart.v<13&&!cart.air){cart.surge=Math.max(cart.surge,.7);noise.play('boots',.6,{gap:.05});this.stroke[0]=-9}
    cart.wind=(both?1.2:0)+(cart.s>course.mark('valley',30)?3.4:0)+(before?5.5:0)
    if(before&&cart.s>river.from-46){this.say('wind');u.hold=true}
    if(flying){u.hold=true;u.hop=false;u.line=sky.next(cart.s)??0;u.help=.7}
    cart.update(dt,u)
    this.hear(cart)
    this.race(dt)
    this.seat(cart,this.model.root,this.lean,dt)
    this.ride(dt,u,flying?1:0)
    if(cart.s>course.mark('wash',13))sheet.roll()
    sheet.update(dt,flying,cart.s>river.from-46&&cart.s<=river.from+1)
    sky.update(dt,flying)
    this.throwUp(dt,cart,this.model.root,true)
    this.pick()
    noise.ride(dt,cart.v,cart.air,cart.rattle,course.floorAt(cart.s))
    if(cart.s>river.to+40&&cart.s<course.mark('finish',-40))this.say('field')
    if(this.at<4&&input.throttle<=0||this.still>6)hud.hint(this.still>6)
    this.follow(dt,flying?1:0)
    if(cart.s>=course.mark('finish',-3.2))this.burst()
  }
  private readonly stroke:[number,number]=[-9,-8]
  private hear(cart:Cart) {
    const {fx,noise,model}=this, p=model.root.position
    for(const n of cart.news) {
      const floor=this.course.floorAt(cart.s)
      if(n==='hop'){noise.play('thump',.4);model.jolt(-2)}
      else if(n==='kick'){noise.play('boots',.25,{gap:.2,pitch:1})}
      else if(n==='rim'){noise.play('crunch',.3,{gap:.6,pan:Math.sign(cart.d)*.5});model.jolt(1.5)}
      else if(n==='gap'||n==='thump'||n==='land') {
        const hard=cart.impact
        if(hard<1)continue
        noise.hit('landing',.16+hard*.05);model.jolt(1.5+hard*.7)
        fx.burst(floor,p.x,p.y,p.z,hard,this.vel.x,this.vel.z)
      }
    }
    cart.news.length=0
  }
  private readonly vel=new T.Vector3()
  private race(dt:number) {
    const {cart,course,runners}=this, end=course.mark('finish'), feast=this.stage==='party'
    for(const [i,r] of runners.entries()) {
      if(r.done){this.park(r,dt);continue}
      const c=r.cart, u=r.urge, turn=feast&&this.partyAge>2.5+.6*i
      if(turn){this.sendHome(r);continue}
      Object.assign(u,this.pace.urge(r.rival.id,i,c,cart,this.t))
      u.aloft=c.carried(1.5+i*1.1+Math.sin(this.t*.9+i*2)*1.4)
      if(u.aloft!==undefined)u.hold=true
      this.pace.keep(c,cart)
      // At the feast each waits up the hill until it is his turn to come.
      if(feast)c.v=Math.min(c.v,Math.max(0,(end-14-i*4-c.s)*1.2))
      c.update(dt,u)
      for(const n of c.news)if((n==='land'||n==='thump')&&c.impact>2){r.model.jolt(1.5+c.impact*.6);if(Math.abs(c.s-cart.s)<70)this.fx.burst(course.floorAt(c.s),r.model.root.position.x,r.model.root.position.y,r.model.root.position.z,c.impact*.8,0,0,14)}
      c.news.length=0
      if(!c.air&&!cart.air||Math.abs(c.y-cart.y)<.8)if(bump(cart,c)){this.noise.play('thunk',.5,{gap:.6});this.model.jolt(2);r.model.jolt(2)}
      for(let j=0;j<i;j++)if(!runners[j].done)bump(runners[j].cart,c)
      this.seat(c,r.model.root,r.lean,dt)
      if(Math.abs(c.s-cart.s)<130) {
        r.model.shake(dt,{v:c.v,lean:c.lean,rattle:c.rattle,air:c.air,open:c.open,psi:c.psi,brake:0,snow:false,hold:u.hold},0)
        for(const k of r.model.kids)k.feel(c.air&&c.airTime>.35?'cheer':Math.sin(this.t*.7+i*2)>.6?'wave':'ride',this.t,c.d>cart.d?'R':'L')
        r.model.pose(this.t,c.lean,c.v,c.air?.12:.03*c.rattle*Math.sin(this.t*31+i))
        this.throwUp(dt,c,r.model.root,false)
      }
    }
  }
  /** Where a cart stands, how it leans with the ground, and which way it spins. */
  private seat(c:Cart,root:T.Object3D,lean:Lean3,dt:number) {
    const {course}=this, w=course.way(c.s), p=course.spot(c.s,c.d,v0)
    const yaw=Math.atan2(w.x,-w.z)+c.psi
    let pitch:number, roll:number
    if(c.air) {pitch=clamp(Math.atan2(c.vy,Math.max(4,c.v))*.7,-.55,.6);roll=-c.lean*.3}
    else {
      const open=!!course.gapAt(c.s), a=open?course.height(c.s+.9,c.d):course.middle(c.s+.9), b=open?course.height(c.s-.9,c.d):course.middle(c.s-.9)
      pitch=clamp(Math.atan2(a-b,1.8),-.8,.8);roll=clamp(Math.atan2(course.height(c.s,c.d-.55)-course.height(c.s,c.d+.55),1.1),-.7,.7)-c.lean*.05
    }
    const k=dt?1-Math.exp(-dt*(c.air?6:22)):1
    lean.pitch+=(pitch-lean.pitch)*k;lean.roll+=(roll-lean.roll)*k
    root.position.set(p.x,c.y,p.z)
    root.rotation.set(lean.pitch,-(yaw+c.drift),lean.roll,'YXZ')
    if(c===this.cart)this.vel.set(w.x*c.v,c.vy,w.z*c.v)
  }
  private readonly riding:Riding={t:0,lean:0,v:0,tuck:0,push:0,stride:0,brake:0,air:false,open:0,rattle:0,joy:0}
  private lastV=0
  private ride(dt:number,u:Urge,fly:number) {
    const c=this.cart, r=this.riding, ease=1-Math.exp(-dt*7)
    r.t=this.t;r.lean+=(c.lean-r.lean)*ease;r.v=c.v;r.tuck+=((u.go>.3&&c.v>8.5&&!c.air?1:0)-r.tuck)*ease;r.push=c.pushing;r.stride=c.stride;r.brake+=(u.brake-r.brake)*ease;r.air=c.air&&c.airTime>.2
    r.open+=((c.air&&c.airTime>.35&&!fly?.8:0)-r.open)*ease;r.rattle=c.rattle;r.joy+=((this.joy>0?1:0)-r.joy)*ease
    this.model.shake(dt,{v:c.v,lean:c.lean,rattle:c.rattle,air:c.air,open:fly?.6:c.open,psi:c.psi,brake:u.brake,snow:this.course.floorAt(c.s)==='snow',hold:u.hold},clamp((c.v-this.lastV)*2,-4,4))
    this.lastV=c.v
    this.crew.ride(r)
  }
  private throwUp(dt:number,c:Cart,root:T.Object3D,player:boolean) {
    if(c.air||c.v<2.5)return
    const w=this.course.way(c.s), floor=this.course.floorAt(c.s), slip=clamp(Math.abs(c.slide)*.22+Math.abs(c.psi)*.6+Math.abs(c.drift)*1.6,0,1), vx=w.x*c.v-w.z*c.slide, vz=w.z*c.v+w.x*c.slide, p=root.position
    for(const side of [-1,1])this.fx.wheel(floor,p.x-w.z*side*.56-w.x*.85,p.y,p.z+w.x*side*.56-w.z*.85,vx,vz,slip,dt,player)
    this.fx.air?.car(p.x,p.z,.6,1.2,vx,vz)
  }
  private pick() {
    // A kleina is a tick and a puff of crumbs, whatever number it is.
    this.treats.take(this.cart,(_,at)=>{this.noise.play('plip',.35,{gap:.25,pitch:1});for(let i=0;i<4;i++)this.fx.puff(at.x,at.y,at.z,(Math.random()-.5)*3,1,(Math.random()-.5)*3,.1,.4,0xffd98a,.9)})
  }
  /** Low behind the car, close to the grass; higher when it flies. Never farther than this from it. */
  private readonly reach=9.4
  /** 0 to 1: farther back, with the car higher in the picture, while a key stands below it. */
  private low=0
  private follow(dt:number,fly:number) {
    const wanted=this.stage==='meet'||this.hud.asks?1:0
    this.low=this.fresh?wanted:this.low+(wanted-this.low)*(1-Math.exp(-dt*2.2))
    const {cart,course,low}=this, v=cart.v, back=mix(mix(3.7,5.2,clamp(v/28,0,1))+1.3*low,8.6,fly), high=mix(mix(1.85,1.16,clamp(v/20,0,1)),3.2,fly)
    // On the outer side of a bend, so the way ahead shows past the car.
    const past=fly?0:(clamp(-course.bendAt(cart.s+14)*70,-1,1)*1.15+.42)*clamp(v/10,0,1)
    this.camD+=(cart.d+past-this.camD)*(this.fresh?1:1-Math.exp(-dt*3.6))
    const s=Math.max(.6,cart.s-back), shake=cart.rattle*Math.min(1,v/16)*(cart.air?0:.02)
    course.spot(s,this.camD*.92,v0)
    const wish=cart.y+high+(cart.air?.3:0)+(course.gapAt(s)||cart.air?0:Math.max(0,course.middle(s)-course.middle(cart.s))*.82)
    this.camY=this.fresh?wish:this.camY+(wish-this.camY)*(1-Math.exp(-dt*9))
    const floor=course.gapAt(s)?-1e9:course.height(s,this.camD*.92)+.62
    // Under the lintels of the barn, never through the boards over them.
    const {barn}=course, roof=s>barn.from-2.5&&s<barn.to+1.5?course.middle(s)+2.45:1e9
    this.camY=Math.min(this.camY,roof)
    v0.y=Math.max(this.camY,floor)+Math.sin(this.t*47)*shake;v0.x+=Math.sin(this.t*39)*shake
    const ahead=mix(5,9,clamp(v/25,0,1)), q=course.spot(cart.s+ahead,mix(cart.d,cart.d*.8,.5),v1)
    q.y=fly?cart.y-1.4:mix(cart.y+.75,course.gapAt(cart.s+ahead)?cart.y:course.middle(cart.s+ahead)+.8,cart.air?.25:.62)
    q.y-=.055*low*(1-fly)*v0.distanceTo(q)
    // High over the river it flies round to the front, to look at the faces with the whole mountain behind them.
    const round=fly?this.sky.turn(cart.s):0, p=this.model.root.position
    if(round>.001) {
      const w=course.way(cart.s), a=round*Math.PI*.94, r=mix(9,5.6,round), x=-Math.cos(a)*w.x-Math.sin(a)*w.z, z=-Math.cos(a)*w.z+Math.sin(a)*w.x
      v2.set(p.x+x*r,p.y+mix(3.2,1.5,round),p.z+z*r);v0.lerp(v2,smooth(round,0,.12))
      v1.lerp(v2.set(p.x,p.y+mix(.6,1.75,round),p.z),smooth(round,0,.2))
    }
    this.aim(v0,v1,mix(58,82,clamp((v-4)/26,0,1))-26*round,dt,this.stage==='meet'&&this.at<1?6:round>.001?14:fly?6:26)
    const far=this.eye.distanceTo(p)
    if(far>this.reach&&this.stage==='run')this.eye.lerp(p,1-this.reach/far)
  }

  // ---------- the stack ----------
  private readonly blown:{o:T.Object3D,v:T.Vector3,spin:T.Vector3}[]=[]
  private burst() {
    const {cart,built,fx}=this, s=this.course.mark('finish'), p=this.course.spot(s,0,v0).y
    this.go('party');this.phase='outro'
    this.racing(false);this.noise.hush()
    this.noise.play('crunch',1.2,{gap:0})
    const w=this.course.way(s), x=v0.x, z=v0.z
    built.dome.visible=false
    for(const o of built.chunks) {
      o.visible=true
      const q=o.position, side=q.x, out=new T.Vector3(side*1.6+(Math.random()-.5)*2,3.5+q.y*1.1+Math.random()*3,-(6+cart.v*.35)*(1-Math.min(1,Math.abs(side)/5))-q.z*.8)
      this.blown.push({o,v:out,spin:new T.Vector3(Math.random()*5-2.5,Math.random()*5-2.5,Math.random()*5-2.5)})
    }
    for(let i=0;i<700;i++) {const a=Math.random()*6.283, k=Math.random()*7;fx.grain(3,x+Math.cos(a)*2*Math.random(),p+Math.random()*4.5,z+Math.sin(a)*2*Math.random(),Math.cos(a)*k+w.x*cart.v*.4,3+Math.random()*9,Math.sin(a)*k+w.z*cart.v*.4,.035+.05*Math.random(),[0xe8c866,0xf3dc8c,0xcaa24c][i%3],9)}
    fx.burst('hay',x,p+.5,z,14,w.x*8,w.z*8,60)
    built.heap.visible=true;built.heap.scale.set(1,.2,1)
    this.straw.burst(x,p,z,2.6,4.6,w.x,w.z,Math.min(15,7+cart.v*.35),(a,b)=>{const n=this.course.near(a,b,30);return n?this.course.height(n.s,n.d):p})
    this.shed.runs++;this.shed.wins++;keepShed(this.shed)
    // One descent, one rosette, one win: whoever leaves while the hay still flies has it.
    this.kit.won()
  }
  /** One after the other they come and stop beyond the stack, turned to those who climb out of the hay. */
  private sendHome(r:Runner) {
    const s=this.course.mark('finish'), [ds,d]=homes[r.rival.id], to=new T.Vector3()
    r.done=this.t
    if(r.cart.s<s-36){r.cart.put(s-34,-3.4);this.seat(r.cart,r.model.root,r.lean,0)}
    this.course.spot(s+ds,d,to)
    const lens=this.course.spot(s+14,1.5,v2), yaw=r.model.root.rotation.y, face=-Math.atan2(lens.x-to.x,-(lens.z-to.z))
    r.parked={from:r.model.root.position.clone(),to,t:0,yaw0:yaw,yaw1:yaw+Math.atan2(Math.sin(face-yaw),Math.cos(face-yaw))}
    for(const k of r.model.kids)k.feel('cheer',this.t)
  }
  private park(r:Runner,dt:number) {
    const p=r.parked!, g=r.model.root, before=p.t
    p.t=Math.min(1,p.t+dt/1.1)
    const u=p.t, k=1-(1-u)**2, side=Math.sin(Math.PI*k)
    // Round the far side of the stack, never over it.
    g.position.lerpVectors(p.from,p.to,k)
    const n=this.course.near(g.position.x,g.position.z,40)
    if(n){this.course.spot(n.s,Math.min(n.d,mix(n.d,-5.4,side)),v2);g.position.copy(v2)}
    if(before<1&&p.t>=1){this.fx.burst('hay',p.to.x,p.to.y+.2,p.to.z,3,0,0,16);r.model.jolt(3);for(const kid of r.model.kids)kid.feel('wave',this.t)}
    g.rotation.set(0,mix(p.yaw0,p.yaw1,smooth(u,.55,1)),0,'YXZ')
    r.model.shake(dt,{v:p.t<1?8*(1-u):0,lean:0,rattle:0,air:false,open:0,psi:0,brake:0,snow:false,hold:false},0)
    r.model.pose(this.t,0,0,0)
  }
  private readonly chairFrom=new T.Vector3()
  /** dt: what the straw and the car move by. real: what has gone by; the voices and the music go by that. */
  private party(dt:number,real=dt) {
    const {cart,course,built,crew,model}=this, s=course.mark('finish'), age=(this.partyAge+=real)
    this.noise.tick(dt)
    // The car ploughs on into the hay and stops with its nose out on the other side.
    cart.v*=Math.exp(-dt*3.4);cart.s=Math.min(s+2.2,cart.s+cart.v*dt);cart.d*=Math.exp(-dt*2);cart.psi*=Math.exp(-dt*3);cart.air=false;cart.y=course.height(cart.s,cart.d)+.32*smooth(age,.4,2);cart.lean*=Math.exp(-dt*4)
    this.seat(cart,model.root,this.lean,dt)
    this.joy=1;this.ride(dt,idle(),0)
    built.heap.scale.set(1,Math.min(1,.2+age*.5),1)
    for(const {o,v,spin} of this.blown) {
      if(!o.visible)continue
      v.y-=11*dt;o.position.addScaledVector(v,dt);o.rotation.x+=spin.x*dt;o.rotation.y+=spin.y*dt;o.rotation.z+=spin.z*dt
      if(o.position.y<-.4&&v.y<0)o.visible=false
    }
    this.straw.update(dt)
    this.race(dt)
    // Adda Langamma gets her chair back.
    if(age>2.6)this.say('found')
    // One child laughs, once.
    if(age>3&&!this.laughed){this.laughed=true;const r=this.runners[0];this.noise.child(r.model.kids[0].root.name,'laugh')}
    const chair=model.seatAfi.children[0]
    if(age>2.9&&chair&&chair.parent!==this.ctx.root&&!this.chair) {
      this.chair=chair as T.Group;this.ctx.root.attach(chair);this.chairFrom.copy(chair.position)
      crew.leave(this.ctx.root);crew.helmets(false)
    }
    if(this.chair) {
      const u=smooth(age,2.9,3.95);course.spot(s+3.4,3.1,v1)
      this.chair.position.lerpVectors(this.chairFrom,v1,u);this.chair.position.y+=2.4*Math.sin(Math.PI*u)
      const w=course.way(s);this.chair.rotation.set(0,mix(this.chair.rotation.y,-Math.atan2(w.x,-w.z)+.5,.1),Math.sin(Math.PI*u)*.6)
    }
    this.together(age)
    // The lens goes round to the side: his car comes out of the straw, and nobody stands between.
    const a=mix(.2,1.3,smooth(age,.3,3)), r=mix(6.4,9,smooth(age,.3,3)), w=course.way(s), c=course.spot(s+mix(1,3.6,smooth(age,2.2,4.4)),0,v1)
    v0.set(c.x-(w.x*Math.cos(a)+w.z*Math.sin(a))*r,c.y+mix(1.6,2.6,smooth(age,.6,3)),c.z-(w.z*Math.cos(a)-w.x*Math.sin(a))*r)
    v1.y+=1.1
    this.aim(v0,v1,mix(66,52,smooth(age,.6,3)),dt,4)
    if(age>out+closing)this.finish()
  }
  private laughed=false
  private partyAge=out
  private chair?:T.Group
  /** Which side the sun is on: there the lens of the feast stands. */
  private get sunSide():1|-1 {const sun=skyDirection(this.ctx.track,this.ctx.light), w=this.course.way(this.course.mark('finish'));return sun.x*-w.z+sun.z*w.x>=0?1:-1}
  private together(age:number) {
    const {crew,course,chair,sunSide:side}=this, s=course.mark('finish')
    if(!chair)return
    // They stand where the feast lets them leap from, both feet on the ground before it has them (out + closing).
    for(const [who,g,ds,d,start] of [['aron',crew.aron,7.6,.2-1.05*side,2.95],['joi',crew.afi,7.6,.2+1.2*side,3.1]] as const) {
      const u=smooth(age,start,start+.9), p=course.spot(s+ds,d,v0), w=course.way(s), from=this.model.root.position
      g.position.set(mix(from.x,p.x,u),mix(from.y+.4,p.y,u)+1.1*Math.sin(Math.PI*u),mix(from.z,p.z,u))
      g.rotation.set(0,Math.atan2(w.x,w.z)+(who==='aron'?.35:-.25)*-side,0)
      crew.act(who==='aron'?crew.pair.aron:crew.pair.joi,[{who,t:this.t-(age-start),do:'raise',dur:1.4,face:'grin'},{who,t:this.t-(age-start)+2,do:'hop',face:'grin'},{who,t:this.t-(age-start)+3.4,do:'wave',dur:4,face:'grin'}],this.t)
    }
  }

  // ---------- everybody and everything along the way ----------
  private scenery(dt:number) {
    const {course,built,company,cart,t}=this, near=(s:number,far=90)=>Math.abs(cart.s-s)<far
    this.ram.update(dt)
    if(this.stage!=='run')this.sky.update(dt,false)
    for(const c of built.washing) {
      if(!near(c.s,80))continue
      if(!c.hit&&cart.s>c.s-1.2&&Math.abs(cart.d-c.d)<c.wide/2+.5&&cart.s<c.s+2){c.hit=t;c.speed+=3+cart.v*.5;this.noise.play('sheet',.6,{gap:.4,pitch:1})}
      for(const r of this.runners)if(Math.abs(r.cart.s-c.s)<.8&&Math.abs(r.cart.d-c.d)<c.wide/2+.4)c.speed+=r.cart.v*.12
      swing(c,t,dt)
    }
    const put=(s:number,d:number,turn:number)=>{const p=course.spot(s,d,v2), w=course.way(s);return {x:p.x,z:p.z,yaw:Math.atan2(-w.x,-w.z)+turn}}
    if(this.stage!=='film'&&near(24,60))company.play('gauja',t,[{do:this.stage==='count'?'raise':'wave',t:0,arm:'R'},{do:'smile',t:0}],{blocking:company.path('gauja',put(27.4,5.1,-.7))})
    else company.exit('gauja')
    const wash=course.mark('wash')
    if(near(wash,110))company.play('una',t,[cart.s<wash-14?{do:'wave',t:0,arm:'L'}:{do:'laugh',t:0},{do:'hips',t:0,amount:.4}],{blocking:company.path('una',put(wash,7.6,.8))})
    else company.exit('una')
    const end=course.mark('finish')
    if(near(end,150)||this.stage==='film'&&this.at<look+2) {
      const sits=this.chair&&this.partyAge>4.1
      company.play('arelia',t,this.stage==='film'?[{do:'look',t:t-this.at+.2},{do:'shrug',t:t-this.at+.9,dur:1.6},{do:'hips',t:t-this.at+2.6,amount:.8}]:sits?[{do:'smile',t:0},{do:'clap',t:0}]:this.partyAge>2.4?[{do:'point',t:0,toward:[this.model.root.position.x,this.model.root.position.y+1,this.model.root.position.z]},{do:'gasp',t:0}]:[{do:'look',t:0},{do:'wave',t:0}],{blocking:company.path('arelia',put(end+3.4,3.1,sits?Math.PI-.5:this.stage==='film'?Math.PI+.25:.5)),seat:sits?{height:.5,reach:.36,drop:.5}:undefined})
      if(this.stage==='film')company.exit('kristjan')
      else company.play('kristjan',t,[{do:'cheer',t:0}],{blocking:company.path('kristjan',put(end+4.4,-3.2,this.partyAge>2.4?Math.PI+.35:-.5))})
    } else {company.exit('arelia');company.exit('kristjan')}
  }

  private finish() {
    if(this.phase==='done')return
    this.phase='done';this.stage='over'
    const {crew,built}=this, flag=built.chunks.find(o=>o.name==='Finish flag')!, s=this.course.mark('finish'), w=this.course.way(s), p=this.course.spot(s+11,.2,v0), {aron,afi}=crew
    this.kit.win({
      summary:tr('You won the soap-box race!','Þið unnuð kassabílarallið!'),machine:this.model.root,
      // The stack stands again, only smaller, and its flag is on it: they fly straight at it once more.
      pile:{gone:()=>{
        built.heap.visible=false;flag.visible=true
        this.blown.splice(this.blown.findIndex(b=>b.o===flag),1)
        flag.position.set(.95,-1.75,.55);flag.rotation.set(.10,.5,-.20);flag.scale.setScalar(.62)
        return Object.assign(new T.Group(),{name:'Finish flag, again'}).add(flag)
      }},
      at:{x:p.x,z:p.z,yaw:Math.atan2(w.x,-w.z)},from:{aron:aron.position.clone(),joi:afi.position.clone()},
    })
    // The two of the feast stand where these stood.
    aron.visible=afi.visible=false
  }
  dispose() {
    this.noise.dispose();this.hud.dispose();this.dial.dispose();this.fx.dispose();this.place.leave();this.place.free()
    this.treats.dispose();this.straw.dispose();this.ram.dispose();this.soil.dispose();this.paint.dispose()
    this.shelf.dispose()
  }
}
