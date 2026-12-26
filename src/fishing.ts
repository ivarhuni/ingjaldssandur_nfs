import { write } from './party/album'
import * as T from 'three'
import type { FieldContext, FieldMode } from './field'
import { tr } from './i18n'
import type { Drive } from './types'
import { Shadows } from './shadows'
import { skyDirection } from './sky'
import { terrainFor } from './terrain-height'
import { Ask } from './fishing-ask'
import { campAt, CampFire, logTop, panHigh, type Camp } from './fishing-camp'
import { Crew } from './fishing-crew'
import { Deep, Inside, Matter, rooted, type Bed } from './fishing-deep'
import { Fight, nearest, type Foe } from './fishing-fight'
import { Shoal, type Species } from './fishing-fish'
import { Lens, round, type About, type View } from './fishing-lens'
import { Line, stone } from './fishing-line'
import { Swimmer } from './fishing-mind'
import { looseStones, Place, River, type Spot } from './fishing-river'
import { WaterSound } from './fishing-sound'
import { Spray } from './fishing-spray'
import { Float, makePail, pail, Worm, wormSize } from './fishing-tackle'
import { doneLine, lines } from './fishing-words'
import { missionKit, type MissionKit } from './mission-kit'
import { wet, wetFrame } from './fishing-wet'
import { storyVoiceClips } from './story-voices'
import { tidy } from './meadow-tidy'
import { closing } from './closing'

// Three fish at Áin. Hold and the line goes out; the lens goes down with the
// worm and one sees who comes. Hold and he comes in, hold and the net lifts him
// into the pail. The salmon is too fine to keep. In the end there is a small
// fire on the bank, and trout for two. The lens travels, and between two places
// one picture goes over into the next.

type Kind=Exclude<Species,'sili'>
/** far: where the worm lands, in metres. */
interface Stop { readonly spot:Spot, readonly bed:Bed, readonly far:number, readonly fish:Kind, readonly cm:number, readonly foe:Foe }
const day:readonly Stop[]=[
  {spot:{id:'hylur',s:4049.94,dir:-1,bank:1},bed:{seed:3,depth:2.5,weed:170,stones:[[-2.1,13.4,1.7],[1.9,12.2,1.3,.16],[-.2,16.5,2.0,.34],[2.7,6.4,.9],[-2.9,8,.8],[.9,20,1.5]]},
    far:10,fish:'urridi',cm:44,foe:{power:.30,seconds:19,leaps:0,seed:11}},
  {spot:{id:'bridge',s:4378.66,dir:1,bank:1,out:4.7},bed:{seed:7,depth:2.2,weed:90,stones:[[-1.6,12.6,2.1,.42],[1.8,13.6,1.8,.22],[.2,17,1.6,.2],[-2.8,7.6,1.1,.1],[2.6,9,1.0],[-.6,21,2.2,.5]]},
    far:10,fish:'bleikja',cm:40,foe:{power:.34,seconds:19,leaps:0,seed:23}},
  {spot:{id:'bend',s:5256.47,dir:-1,bank:-1,out:4.75},bed:{seed:12,depth:2.7,weed:120,stones:[[2.2,13.2,1.9,.2],[-1.9,14.6,1.6],[.3,18,2.1,.3],[-2.7,7.2,1.0],[2.9,9.4,1.0]]},
    far:9,fish:'lax',cm:94,foe:{power:.8,seconds:20.5,leaps:1,seed:71}},
]
/** What he does, one after the other: cast, let it bite, lift the net, and all three twice more. */
export const fishingParts=4
/** Where somebody comes back to: the four parts, and the last of the three places. */
const places=5
export type FishingScene='film'|'ready'|'load'|'cast'|'wait'|'under'|'take'|'tug'|'fight'|'net'|'pail'|'free'|'travel'|'fire'
type Store=Pick<Storage,'getItem'|'setItem'|'removeItem'>
const storage=():Store|undefined=>{try{return window.localStorage}catch{return undefined}}
/** Where they are: 1 to 4 are scenes. Until 1.6.0 the same word counted fish, and nothing in it tells the two apart: it is read as a scene, and no win is ever made out of it. */
export const saveKey='sandur.wildlife.v1.fishing'
/** How many of the places are behind them. */
export function fishingAt(store:Pick<Storage,'getItem'>|undefined=storage()) {
  try {const n=Number(store?.getItem(saveKey));return Number.isInteger(n)&&n>0&&n<places?n:0} catch {return 0}
}
const ease=(u:number)=>{const k=Math.max(0,Math.min(1,u));return k*k*(3-2*k)}
const clamp=T.MathUtils.clamp
/** Seconds of river and nothing else, once the worm is in the water. */
const quiet=8
/** Seconds round to behind Aron, where the next place comes up about him. */
const swing=1.7
/** Seconds in which the worm goes into his mouth and the line comes straight, from the float to him. */
const gulp=.34
/** How far he goes to the sides on the line: in radians while one is beside him, in metres when one sees him from above. */
const close=.14, wideOut=1
/** How near the lens comes to anybody. */
const room=2.6
/** Metres of line from the float to the worm, in the water and while it hangs from the rod. */
const deepLine=.98, shortLine=.24
/** How tired he is when the lens comes up with him: the salmon leaps after that. */
const up=(one:Swimmer)=>one.long>.7?.72:.5

export class Fishing implements FieldMode {
  phase:'intro'|'drive'|'outro'|'done'='intro'
  readonly play={index:0}
  readonly parts=fishingParts
  scene:FishingScene='film'
  get errand() {
    switch(this.scene) {
      case 'wait':case 'under':case 'take':return tr('Wait for a fish to bite','Bíðið eftir að fiskur bíti á')
      case 'tug':case 'fight':return tr('Reel the fish in','Dragið fiskinn inn')
      case 'net':case 'pail':return tr('Lift the fish out with the net','Lyftið fiskinum upp með háfnum')
      case 'free':return tr('Let the salmon go','Sleppið laxinum')
      case 'fire':return tr('Fry the trout','Steikið silunginn')
      default:return tr('Cast the line','Kastið út línunni')
    }
  }
  age=0
  private readonly site=new T.Group()
  private readonly live=new T.Group()
  private readonly places:{place:Place,deep:Deep,stop:Stop}[]
  private readonly river:River
  private stop=0
  private readonly crew=new Crew()
  private readonly rope=new Line()
  private readonly leader=new Line()
  private readonly float=new Float()
  private readonly worm=new Worm()
  private readonly spray=new Spray()
  private readonly inside=new Inside()
  private readonly pail=makePail()
  private readonly camp:Camp
  private readonly fire:CampFire
  private readonly lens:Lens
  private readonly shoals:Record<Species,Shoal>
  private readonly fishes:Swimmer[]=[]
  /** What is in the pail, and later in the pan. */
  private readonly kept:Swimmer[]=[]
  private hooked?:Swimmer
  private fight?:Fight
  private readonly ask=new Ask()
  private readonly want:View={eye:new T.Vector3(),look:new T.Vector3(),fov:46}
  private readonly eye=new T.Vector3()
  private readonly look=new T.Vector3()
  private follow=6
  private readonly lure=new T.Vector3()
  private readonly fly={from:new T.Vector3(),to:new T.Vector3(),seconds:1}
  private readonly catchAt=new T.Vector3()
  private readonly from=new T.Vector3()
  /** Where the lens looked, and how wide, as it left. */
  private readonly saw=new T.Vector3()
  private sawFov=46
  private power=0
  private aim=0
  /** How far the net is up, or open: 0 to 1. */
  private raise=0
  private held=false
  private armed=false
  /** The worm is on its hook. */
  private worm_=true
  /** How far under the float it hangs. */
  private leaderLong=shortLine
  /** How the small one lies in the net: across the handle, his head to one side. */
  private lies=1
  private readonly wormAt=new T.Vector3()
  private stopped=false
  private seen=0
  private readonly hidden:T.Object3D[]=[]
  /** So many steps are done, for the strip. */
  private steps=0
  private readonly kit:MissionKit
  private readonly store=storage()
  /** What has happened in this scene already. */
  private once=0
  /** Seconds since he took it. */
  private bitten=gulp
  private wide=close
  /** How often the line of this scene has been heard. */
  private said=0
  /** 0 to 1: it has its nose at the bait. */
  private nigh=0
  /** Where they celebrate, and the short grass there: no bush stands before that lens. */
  private readonly feast:{x:number,z:number,yaw:number}
  private readonly lawn:()=>void
  /** Puts the loose stones of the land back where they lay. */
  private stones?:()=>void

  constructor(private readonly ctx:FieldContext,resume:boolean) {
    this.kit=missionKit(ctx)
    this.kit.words(lines)
    const {kit}=this, {theatre,house}=kit
    kit.wipes('surface','fade')
    this.lens=new Lens(theatre,()=>{
      let kept=false
      if(house.again?.())house.over?.(r=>{theatre?.keep(r);kept=true})
      return kept
    })
    const land=terrainFor(ctx.track), river=this.river=River.of(land), matter=new Matter()
    this.site.name='A day at Áin'
    this.shoals={bleikja:new Shoal('bleikja',5),urridi:new Shoal('urridi',5),lax:new Shoal('lax',2),sili:new Shoal('sili',16)}
    this.places=day.map(stop=>{
      const place=new Place(river,stop.spot), deep=new Deep(place,stop.bed,matter)
      const slab=stone(stop.bed.seed,1,5), p=slab.attributes.position, b=stop.spot.bank
      // The stone they stand on, worn flat by everybody who ever fished here.
      slab.scale(3.5,1.5,2.5).translate(place.stand+b*.35,-.34,-.1)
      for(let i=0;i<p.count;i++)if(p.getY(i)>.2)p.setY(i,.2+(p.getY(i)-.2)*.07)
      rooted(slab,place.stand+b*.35,-.1,-.34,deep.floor(place.stand,0)-.15)
      const under=matter.stand('The stone',slab)
      under.children[0].castShadow=true
      place.frame.add(deep.low,deep.stones,under)
      place.frame.visible=false
      this.site.add(place.frame)
      return {place,deep,stop}
    })
    const last=this.places[day.length-1].place
    this.camp=campAt(last)
    this.feast=this.floor(last)
    this.lawn=tidy.keep(this.feast.x+Math.sin(this.feast.yaw)*3.1,this.feast.z-Math.cos(this.feast.yaw)*3.1,8.5,.2)
    this.fire=new CampFire(last,this.camp)
    last.frame.add(this.fire.root)
    this.site.add(this.fire.light)
    this.live.name='Everybody'
    const {live,spray,inside,rope,leader,float,worm,crew,shoals,lens}=this
    live.add(crew.root,this.pail,rope.mesh,leader.mesh,float.root,worm.root,spray.root,inside.root)
    for(const s of Object.values(shoals))live.add(s.mesh)
    this.site.add(live)
    Shadows.prepare(crew.root)
    if(spray.foam)this.site.add(spray.foam.root)
    ctx.root.add(this.site)
    ctx.stand?.([this.fire.root])
    ctx.bare?.(this.fire.earth)
    const saved=resume?fishingAt(this.store):0
    if(!resume)this.save(0)
    if(saved)this.reach(saved)
    else {
      this.settle(0)
      this.go('film')
      this.show()
      lens.set(this.want)
    }
    this.draw(0)
  }
  private get here() { return this.places[this.stop] }
  /** He is too fine to keep. */
  private get goes() { return this.here.stop.fish==='lax' }
  private get water() { return this.ctx.soundKit?.('fishing',(ctx,out)=>new WaterSound(ctx,out)) }
  get cue() { return this.phase==='drive'?'both' as const:'none' as const }
  private save(n:number) {
    try {
      if(n){if(this.store)write(this.store,saveKey,String(n))}
      else this.store?.removeItem(saveKey)
    } catch { /* An unavailable save never prevents play. */ }
  }
  private step(n:number) {
    this.play.index=Math.min(fishingParts-1,n)
    this.steps=this.kept.length
    this.save(n)
  }
  /** The first look round has a line of its own. */
  get sagaBusy() { return this.scene==='film' }
  /** A line is heard. One that nobody has spoken yet is not written on the glass either. */
  private tell(id:keyof typeof lines) { if(storyVoiceClips[id])this.kit.say(id) }
  /** Everybody moves to another place on the river. */
  private settle(stop:number) {
    this.stop=stop
    for(const [i,p] of this.places.entries())p.place.frame.visible=i===stop
    const {place}=this.here, {crew}=this, b=place.spot.bank
    place.frame.add(this.live)
    wetFrame(skyDirection(this.ctx.track,this.ctx.light),place.frame.matrix)
    wet.wetFlow.value=place.current
    this.spray.from(place.frame.matrix)
    crew.reset()
    crew.visibleRod=true
    crew.at.aron.set(place.stand-b*.55,slab,-.35)
    crew.at.joi.set(place.stand+b*.50,slab,-.28)
    crew.turn.aron=-b*.22
    crew.turn.joi=-b*.38
    this.pail.position.set(place.stand+b*1.12,slab-.01,.30)
    this.pail.rotation.set(0,b*.7,0)
    this.spray.clear()
    this.worm_=true
    this.hooked=this.fight=undefined
    this.people()
    // The bait hangs from the rod as it did at the last place.
    crew.update(0,undefined,0)
    this.lure.copy(crew.rod.tip).y-=.95
    this.rope.reset(crew.rod.tip,this.lure)
  }
  /** What was caught before this place, in the pail. */
  private fill(count:number) {
    this.kept.length=0
    for(const {fish,cm} of day.slice(0,count))this.kept.push(new Swimmer(fish,cm,.3+.4*this.kept.length,new T.Vector3()))
  }
  /** The fish of this place, each behind its stone. */
  private people() {
    const {deep,place,stop}=this.here, flow=Math.sign(place.current), {fishes}=this
    fishes.length=0
    const add=(species:Species,cm:number,x:number,y:number,z:number)=>{
      const f=new Swimmer(species,cm,(fishes.length*.618+.21)%1,new T.Vector3(x,Math.max(deep.floor(x,z)+.18,y),z))
      f.yaw=flow>0?Math.PI:0
      f.update(0,undefined,place.current,0)
      fishes.push(f)
      return f
    }
    const [,a,c]=deep.rocks, b=place.spot.bank
    // He comes from beside a stone near the bank, the lens is on the other side of the bait: one sees him all the way.
    add(stop.fish,stop.cm,a.x-b*.5,-1.35,a.z+1.3).approach.set(b*.06,-.06,.99)
    add('bleikja',28,c.x+.5,-1.6,c.z-1.4)
    for(let i=0;i<14;i++) {
      const s=add('sili',5+i%3,place.mid(6)+1.6+.5*Math.sin(i*2.4)*Math.sqrt(i/6),-.55-.22*Math.cos(i*1.9),6.2+.55*Math.cos(i*2.4)*Math.sqrt(i/5))
      s.pose.lot=i/14
    }
  }
  private go(scene:FishingScene) {
    this.scene=scene
    this.age=this.once=this.said=this.raise=0
    this.ask.begin()
    const {crew,lens}=this
    switch(scene) {
      case 'ready':
        this.power=0
        this.armed=false
        this.worm_=true
        this.hooked=this.fight=undefined
        crew.set('stand')
        this.step(this.stop?this.stop+2:0)
        break
      case 'wait':this.leaderLong=shortLine;if(!this.stop)this.step(1);break
      // Down at once, well before the float.
      case 'under':this.nigh=0;lens.go(1.15,-.9);break
      case 'take':this.bitten=0;this.wide=close;break
      case 'tug':lens.go(1.1);break
      // The picture beside him goes over into the one from above the water, before the fight up there begins.
      case 'fight':
        this.show()
        lens.place(this.want,false,.7)
        break
      case 'net':if(!this.stop)this.step(2);this.from.copy(this.catchAt);lens.go(1.4);break
      // The line comes free of him and hangs from the rod again.
      case 'pail':this.loose();lens.go(1.3);break
      case 'free':lens.go(1.4);break
      case 'travel':this.leave();break
      case 'fire':
        // The win is written before the place is cleared: they may leave while the trout are in the pan.
        this.kit.won()
        this.save(0)
        this.play.index=fishingParts
        this.steps=day.length
        this.sit()
        this.show()
        lens.place(this.want,false,1.2)
        break
    }
  }
  /** The hook is out of him, and swings back to the rod. */
  private loose() {
    this.lure.copy(this.float.root.position)
    this.leaderLong=deepLine
  }
  /** The way over the river, past Aron, in the metres of the valley. */
  private roundHim():About {
    const {place}=this.here, m=place.frame.matrix
    return {mid:place.world(this.crew.at.aron.clone()),side:new T.Vector3(-place.spot.bank,0,0).transformDirection(m),ahead:new T.Vector3(0,0,1).transformDirection(m)}
  }
  /** From here the lens goes its own way, round somebody. */
  private leave() {
    const {lens,here:{place}}=this
    place.local(this.from.copy(lens.eye))
    place.local(this.saw.copy(lens.look))
    this.sawFov=lens.fov
  }
  /** Both by the fire, and what they caught in the pan. */
  private sit() {
    const {crew,camp:{fire,out,along,aron,joi},pail,kept}=this, face=Math.atan2(out.x,out.z)
    crew.reset()
    crew.set('sit')
    crew.visibleRod=false
    crew.seat=Math.round(logTop*100)
    crew.at.aron.copy(aron)
    crew.at.joi.copy(joi)
    // Each a little inwards, to the pan.
    crew.turn.aron=face+Math.sign(along.x*out.z-along.z*out.x)*-.22
    crew.turn.joi=face+Math.sign(along.x*out.z-along.z*out.x)*.22
    crew.sight.copy(fire).y+=panHigh
    pail.position.copy(aron).addScaledVector(along,.95).addScaledVector(out,.25)
    pail.position.y=this.here.place.ground(pail.position.x,pail.position.z)
    if(kept.length<2)this.fill(2)
    for(const [i,f] of this.kept.entries()) {
      const p=f.pose, s=i?1:-1
      p.beat=p.jaw=p.gill=p.fins=0
      p.bend=.10*s
      f.place(way.copy(fire).addScaledVector(out,s*.085).setY(fire.y+panHigh+.032),Math.atan2(along.x,along.z)+(i?Math.PI:0),0,Math.PI/2)
      f.settle()
    }
  }
  advance() {
    if(this.stopped||this.phase!=='intro')return
    this.phase='drive'
    this.lens.go(1.2)
    this.go('ready')
  }
  /** To one of the parts, with everything before it done; 4 is the salmon's place. For the save, the tests and the picture tool. */
  skipTo(part:number) { this.reach(clamp(Math.trunc(part),0,places-1)) }
  private reach(n:number) {
    this.phase='drive'
    const stop=Math.max(0,n-2)
    this.settle(stop)
    this.fill(stop)
    this.power=.85
    this.aim=0
    if(n===1||n===2) {
      this.landing(this.lure)
      this.crew.update(0,undefined,0)
      this.rope.reset(this.crew.rod.tip,this.lure)
    }
    if(n===2) {
      const {aron}=this.crew.at, b=this.here.place.spot.bank, f=this.hooked=this.fishes[0]
      this.worm_=false
      this.catchAt.set(aron.x-b*.5,-.16,aron.z+2.2)
      f.place(this.catchAt,0,0,0)
      f.thrash(0,.3)
      this.edge(9)
    }
    this.go(n===1?'wait':n===2?'net':'ready')
    this.show()
    this.lens.set(this.want)
  }

  update(dt:number,input:Drive) {
    if(this.stopped)return
    // Never a jump: the lens always travels, so the kit has nothing to catch.
    this.kit.filming()
    const {kit,scene}=this, pair=this.ctx.pedals?.(), playing=kit.playing&&this.phase!=='done'
    this.age+=dt
    wet.wetTime.value+=dt
    // Two hands do one work: whoever of the two has the pedal down.
    const own=playing&&input.throttle>.4, mate=playing&&!!pair?.[1], reel=own||mate, press=reel&&!this.held
    // A key that was down before they were there is no wish to begin.
    this.held=reel||!playing
    if(this.phase==='drive'&&scene!=='travel'&&scene!=='fire')kit.steps(this.steps,day.length)
    if(kit.playing||this.phase==='done')this.act(dt,{reel,both:own&&mate,press,side:playing?-input.steer:0,steer:playing?input.steer:0})
    this.show()
    if(this.scene==='travel')this.lens.set(this.want)
    else this.lens.update(dt,this.want,this.follow)
    this.apart()
    this.draw(dt)
    this.water?.update({reel:this.crew.hand.reel?1:0,under:this.lens.wet})
  }
  /** The lens keeps its distance: whoever it would come too near, it goes round. */
  private apart() {
    const {lens:{eye},crew:{at},here:{place}}=this
    place.local(eye)
    if(eye.y>0)for(const {x,z} of [at.joi,at.aron]) {
      const dx=eye.x-x, dz=eye.z-z, d=Math.hypot(dx,dz)
      if(d>=room)continue
      const k=room/(d||1)
      eye.x=x+(d?dx*k:room)
      eye.z=z+dz*k
    }
    place.world(eye)
  }
  /** The key, while there is something to do with it. True when it is done: by him, or after a long while by itself. always: the sign stays, whatever he does. */
  private asks(dt:number,reel:boolean,helper=false,always=false) {
    const {ask,kit,ctx}=this
    ask.update(dt,reel)
    // The two of them take turns; the sign belongs to whoever has the tool.
    if(always||ask.sign)kit.guide.step(helper?'fish-net':'fish',{key:'throttle',press:'hold',seat:helper&&ctx.pedals?.()?'helper':'driver',after:[1e3,1e3]})
    else kit.guide.clear()
    return reel||ask.alone
  }

  private act(dt:number,{reel,both,press,side,steer}:{reel:boolean,both:boolean,press:boolean,side:number,steer:number}) {
    const {crew,lure,age,spray,water,kit,here:{place}}=this, time=wet.wetTime.value, hand=crew.hand
    const swim=()=>{for(const f of this.fishes)if(f!==this.hooked)f.update(dt,undefined,place.current,time)}
    const rest=()=>{const k=1-Math.exp(-dt*5);hand.up+=(.62-hand.up)*k;hand.side-=hand.side*k;hand.out-=hand.out*k;hand.reel=false}
    if(this.scene!=='fire')crew.sight.copy(lure)
    // He turns to the water; between two places he stands straight.
    if(this.scene!=='fire')crew.turn.aron+=((this.scene==='travel'||this.scene==='pail'?0:-place.spot.bank*.22)-crew.turn.aron)*(1-Math.exp(-dt*3))
    if(!(this.scene==='ready'||this.scene==='load'||this.scene==='tug'||this.scene==='fight'||this.scene==='net'||this.scene==='free'))kit.guide.clear()
    switch(this.scene) {
      case 'film': {
        rest()
        swim()
        this.dangle(dt,time)
        // Halli asks, and that is why they are here.
        if(!this.said&&age>3) {
          this.said=1
          this.tell('fishing-start')
        }
        if(age>6.5||press&&age>1)this.advance()
        break
      }
      case 'ready': {
        rest()
        swim()
        this.dangle(dt,time)
        this.aim+=(side*.42-this.aim)*(1-Math.exp(-dt*4))
        // Nobody starts with a finger that is still down from before.
        if(!reel)this.armed=true
        // Once more for somebody who has not begun.
        if(!this.stop&&!this.said&&this.ask.told) {
          this.said=1
          this.tell('fishing-start')
        }
        // The sign stands there from the first moment until the line is out.
        if(this.asks(dt,reel&&(this.armed||age>1.0),false,true))this.go('load')
        break
      }
      case 'load': {
        swim()
        this.dangle(dt,time)
        this.asks(dt,reel,false,true)
        this.power=Math.min(1,this.power+dt/1.2)
        this.aim=clamp(this.aim+side*dt*.9,-.42,.42)
        const k=ease(this.power)
        hand.up=.62+1.62*k
        hand.side=.12*k
        hand.out=0
        // Let go and it flies; hold on and it flies when the rod is all the way back.
        if(age>1.5||!reel&&age>.6)this.cast()
        break
      }
      case 'cast': {
        swim()
        const flick=Math.min(1,age/.16), {from,to,seconds}=this.fly, u=clamp((age-.13)/seconds,0,1)
        hand.up=T.MathUtils.lerp(hand.up,age<.5?.28:.55,1-Math.exp(-dt*(age<.16?30:6)))
        hand.out=ease(flick)*(1-ease((age-.4)/.6))
        hand.side*=Math.exp(-dt*9)
        if(age<.13) {
          this.dangle(dt,time)
          from.copy(lure)
        } else {
          lure.lerpVectors(from,to,u)
          lure.y+=4.9*seconds*seconds*u*(1-u)
          this.rope.length=crew.rod.tip.distanceTo(lure)*1.05+.25*Math.sin(Math.PI*u)
        }
        if(u>=1) {
          lure.copy(to)
          spray.splash(lure.x,lure.z,.24)
          water?.hit('plop')
          this.rope.length+=.4
          this.go('wait')
        }
        break
      }
      case 'wait': {
        rest()
        swim()
        this.bob(dt,time)
        if(age>quiet)this.go('under')
        break
      }
      case 'under': {
        rest()
        this.bob(dt,time)
        this.tempt(dt)
        break
      }
      case 'take': {
        // Down there still: it has the worm, and the line comes tight.
        swim()
        hand.up+=(1.05-hand.up)*(1-Math.exp(-dt*7))
        this.haul(dt,false,0,false)
        if(age>1.2)this.go('tug')
        break
      }
      // First beside him, with the line in his mouth; then up, and one sees who pulls.
      case 'tug':case 'fight': {
        swim()
        const fight=this.fight!, {lens}=this
        this.asks(dt,reel)
        place.world(was.copy(this.catchAt))
        this.haul(dt,reel,steer,both)
        if(this.scene==='tug'||lens.moving)lens.ride(place.world(way.copy(this.catchAt)).sub(was))
        hand.up+=((1.02+.18*fight.tension)-hand.up)*(1-Math.exp(-dt*7))
        hand.side+=(-steer*.6-hand.side)*(1-Math.exp(-dt*6))
        hand.out-=hand.out*(1-Math.exp(-dt*5))
        hand.reel=reel
        crew.sight.copy(this.catchAt)
        if(fight.dist<5.4)this.edge(dt)
        if(this.scene==='tug') {
          if(fight.stamina<up(this.hooked!))this.go('fight')
        } else if(fight.done||fight.stamina<=0&&fight.dist<nearest+.3&&fight.height<=0)this.go('net')
        break
      }
      case 'net':swim();rest();this.lift(dt,reel);break
      // He holds the rod away from afi, so that the line does not hang in his face.
      case 'pail':swim();rest();hand.up+=.83*(1-Math.exp(-dt*5));hand.side-=place.spot.bank*.45*(1-Math.exp(-dt*5));this.dangle(dt,time);this.pour(dt);break
      case 'free':rest();this.release(dt,reel);break
      case 'travel': {
        swim()
        rest()
        this.dangle(dt,time)
        if(age<swing)break
        // The lens stands behind him. It stands there still, at another place.
        const {lens,want}=this
        this.settle(this.stop+1)
        crew.turn.aron=0
        behindHim(crew.at.aron,want)
        this.here.place.world(want.eye)
        this.here.place.world(want.look)
        lens.set(want)
        lens.over('fade',.8)
        this.go('ready')
        lens.go(1.4)
        break
      }
      case 'fire': {
        // It smells good. One look at the pan, and she is heard out over the leap.
        if(!this.once&&age>.3) {
          this.once=1
          this.tell('fishing-pan')
        }
        if(this.once===1&&age>closing) {
          this.once=2
          this.phase='done'
          // They get up from the log, and that is the frame kit's end.
          const {aron,joi}=this.camp, from=(p:T.Vector3)=>place.world(p.clone())
          kit.win({summary:doneLine(),at:this.feast,from:{aron:from(aron),joi:from(joi)}})
        }
        break
      }
    }
  }
  /** The bait swings under the tip. */
  private dangle(dt:number,time:number) {
    const {crew,lure}=this, tip=crew.rod.tip
    aim.set(tip.x+.05*Math.sin(time*1.7),tip.y-.95,tip.z+.06*Math.cos(time*1.4))
    lure.lerp(aim,1-Math.exp(-dt*(this.scene==='pail'||this.scene==='free'?3:9)))
    this.leaderLong+=(shortLine-this.leaderLong)*(1-Math.exp(-dt*3))
    this.rope.length=Math.max(.97,crew.rod.tip.distanceTo(lure)*1.01)
  }
  private landing(out:T.Vector3) {
    const {place}=this.here, {aron}=this.crew.at, d=this.here.stop.far-4.4*(1-this.power), tx=place.mid(d), base=Math.atan2(tx-aron.x,d), a=base+this.aim
    out.set(aron.x+Math.sin(a)*d,0,aron.z+Math.cos(a)*d)
    out.x=clamp(out.x,place.mid(out.z)-3.2,place.mid(out.z)+3.2)
    return out
  }
  private cast() {
    const {fly,lens}=this
    this.landing(fly.to)
    this.station(fly.to)
    fly.from.copy(this.lure)
    fly.seconds=.62+.05*fly.from.distanceTo(fly.to)
    this.go('cast')
    lens.go(fly.seconds+1.0,.35,this.roundHim())
  }
  /** He stands not far from where the worm will hang, before anybody looks there. */
  private station({x,z}:T.Vector3) {
    const {place,deep}=this.here, one=this.fishes[0]
    probe.set(x,0,clamp(z+place.current*.10*quiet,4,13))
    way.subVectors(one.home,probe).setY(0)
    way.setLength(Math.min(way.length(),one.long>.7?3.3:2.5)).add(probe)
    one.home.set(way.x,Math.max(deep.floor(way.x,way.z)+.25,-1.35),way.z)
    one.at.copy(one.home)
  }
  private bob(dt:number,time:number) {
    const {lure,here:{place}}=this
    this.leaderLong=Math.min(deepLine,this.leaderLong+dt*.6)
    lure.z=clamp(lure.z+place.current*.10*dt,4,13)
    lure.y=.012*Math.sin(time*2.3)-.06*this.nigh
    this.rope.length=Math.max(this.rope.length-.3*dt*.8,this.crew.rod.tip.distanceTo(lure)*1.015)
  }
  private baitAt(out:T.Vector3) {
    return out.set(this.lure.x+.05*Math.sin(wet.wetTime.value*1.3),this.lure.y-this.leaderLong,this.lure.z+Math.sign(this.here.place.current)*.06)
  }
  /** Somebody has seen the worm: he looks, comes, thinks better of it, comes back and takes it. */
  private tempt(dt:number) {
    const {fishes,age,here:{place},spray}=this, time=wet.wetTime.value, bait=this.baitAt(aim), one=fishes[0]
    if(age>.5&&one.wish==='rest')one.want('look')
    for(const f of fishes)f.update(dt,f===one?bait:undefined,place.current,time,.25)
    this.nigh+=((one.wish==='nose'||one.wish==='take'?1:0)-this.nigh)*(1-Math.exp(-dt*2.2))
    this.wormAt.copy(bait)
    if(one.wish==='nose'&&one.keen>=.95||age>11)one.want('take')
    if(one.wish==='take'&&(one.mouth(probe).distanceTo(bait)<(one.long>.7?.10:.06)||one.age>.9)) {
      one.pose.jaw=.9
      spray.puff(bait.x,bait.y,bait.z,10,.6,.7)
      const {aron}=this.crew.at
      this.hooked=one
      this.worm_=false
      const dist=Math.hypot(one.at.x-aron.x,one.at.z-aron.z), fight=this.fight=new Fight(this.here.stop.foe,dist)
      // Pulled from the very place where it stands.
      fight.side=clamp((this.midway(dist)-Math.atan2(one.at.x-aron.x,one.at.z-aron.z))/close,-.9,.9)
      this.catchAt.copy(one.at)
      this.go('take')
    }
  }
  /** Where the catch is, by the fight. */
  private haul(dt:number,reel:boolean,steer:number,help:boolean) {
    const {crew,here:{place,deep},spray,water}=this, fight=this.fight!, {aron}=crew.at, f=this.hooked!, {power}=fight.foe, below=this.scene==='take'||this.scene==='tug'||this.lens.wet
    for(const e of fight.update(dt,{reel,steer,help,deep:this.scene!=='fight'||this.age<1.5})) {
      if(e==='leap')spray.splash(this.catchAt.x,this.catchAt.z,.4+.4*power)
      else if(e==='splash') {
        spray.splash(this.catchAt.x,this.catchAt.z,.5+.5*power)
        water?.hit('splash',.5+.5*power)
      }
    }
    // Tired, it comes to where afi has the net.
    const {side,dist,height,stamina,will}=fight, base=this.midway(dist), near=ease((5.2-dist)/2.2)
    this.wide+=((below?close:(f.long>.7?1.5:1)*wideOut/dist)-this.wide)*(1-Math.exp(-dt*1.2))
    this.dip(probe)
    const a=T.MathUtils.lerp(base-side*this.wide,Math.atan2(probe.x-aron.x,probe.z-aron.z),near), wide=3.3+1.6*near
    aim.set(aron.x+Math.sin(a)*dist,0,aron.z+Math.cos(a)*dist)
    aim.x=clamp(aim.x,place.mid(aim.z)-wide,place.mid(aim.z)+wide)
    // Down when he runs, up when the line has him; and near the surface, once the lens is up there.
    aim.y=height>0?height*(.55+.75*power):below?will==='run'?-1.30:-.85:-.07-.16*stamina*(will==='run'?1.4:1)
    aim.y=Math.max(aim.y,deep.floor(aim.x,aim.z)+.3)
    probe.copy(this.catchAt)
    this.catchAt.lerp(aim,1-Math.exp(-dt*(height>0?22:below?2.2:6)))
    if(!(dt>0))return
    const vx=(this.catchAt.x-probe.x)/dt, vy=(this.catchAt.y-probe.y)/dt, vz=(this.catchAt.z-probe.z)/dt, v=Math.hypot(vx,vz)
    // The line has him by the mouth: he can turn his head from it only so far. Beside him one sees his flank all the while.
    const pulled=Math.atan2(aron.x-this.catchAt.x,aron.z-this.catchAt.z), own=(v>.3?Math.atan2(vx,vz):f.yaw)-pulled, most=below?.7:1.2
    const yaw=will==='run'?pulled+clamp(Math.atan2(Math.sin(own),Math.cos(own)),-most,most):height>0?f.yaw+dt*2.5:pulled, d=Math.atan2(Math.sin(yaw-f.yaw),Math.cos(yaw-f.yaw))
    f.at.copy(this.catchAt)
    f.yaw+=d*(1-Math.exp(-dt*(below?3:5)))
    f.pitch+=((height>0?clamp(vy*.42,-1.15,1.15):0)-f.pitch)*(1-Math.exp(-dt*14))
    f.roll=height>0?.5*Math.sin(fight.willAge*13):.25*Math.sin(wet.wetTime.value*5)*(1-stamina)
    f.thrash(dt,will==='shake'?.9:height>0?.9:.35+.5*stamina,.22)
    // It draws its road on the water, and throws a little of it about.
    if(height<=0&&!below&&(this.seen+=dt*(1+v))>.2) {
      this.seen=0
      const wild=will==='shake'?1:will==='run'?.7:0, t=wet.wetTime.value
      spray.ring(this.catchAt.x,this.catchAt.z,.10+.08*power)
      if(wild)for(let i=0;i<3+5*wild;i++)spray.drop(this.catchAt.x+.2*Math.sin(t*71+i),.03,this.catchAt.z+.2*Math.cos(t*63+i),vx*.3+Math.sin(t*97+i*2.1)*1.0*wild,(.8+1.3*Math.abs(Math.sin(t*51+i)))*wild,vz*.3+Math.cos(t*83+i*2.7)*1.0*wild,.004+.004*Math.abs(Math.sin(i*3.1)))
    }
    if(height>.05)for(let i=0;i<2;i++)spray.drop(f.at.x,f.at.y,f.at.z,vx*.4+Math.sin(wet.wetTime.value*91+i)*.9,vy*.3+.4,vz*.4+Math.cos(wet.wetTime.value*77+i)*.9,.005)
  }
  /** From Aron to the middle of the water so many metres out. */
  private midway(far:number) { return Math.atan2(this.here.place.mid(far*.93)-this.crew.at.aron.x,far*.93) }
  /** Where the net goes into the water, off the edge of the stone. */
  private dip(out:T.Vector3) { return out.set(this.here.place.stand-this.here.place.spot.bank*.9,-.32,1.45) }
  /** Afi to the edge of the stone, for as long as there is something to land. */
  private edge(dt:number) { return this.walk(dt,this.here.place.stand+this.here.place.spot.bank*.10,.42,-.77) }
  private home(dt:number) { return this.walk(dt,this.here.place.stand+this.here.place.spot.bank*.50,-.28,-.38) }
  /** Over the stone, and round to the water. True when he is there. */
  private walk(dt:number,tx:number,tz:number,turn:number) {
    const {crew}=this, at=crew.at.joi, far=Math.hypot(tx-at.x,tz-at.z)
    this.face(dt,this.here.place.spot.bank*turn)
    if(far<=.02) {
      if(crew.job==='walk')crew.set('stand')
      return true
    }
    if(crew.job==='stand')crew.set('walk')
    const go=Math.min(far,dt*1.1)
    at.x+=(tx-at.x)/far*go
    at.z+=(tz-at.z)/far*go
    return false
  }
  private face(dt:number,yaw:number) { this.crew.turn.joi+=(yaw-this.crew.turn.joi)*(1-Math.exp(-dt*4)) }
  /** On his knees he puts the net under the fish and lifts it into the light. */
  private lift(dt:number,reel:boolean) {
    const {crew,age,here:{place},spray}=this, b=place.spot.bank, f=this.hooked!, t=wet.wetTime.value
    crew.sight.copy(this.catchAt)
    if(!this.edge(dt))return void this.drift(dt)
    crew.set('net')
    crew.low=true
    // Under him first, by itself. Then he lifts.
    const ready=age>1.9, on=this.asks(dt,reel,true)
    if(ready&&on)this.raise=Math.min(1,this.raise+dt/1.5)
    // The bow goes in under him and comes up round him. The salmon stays in the water, where he can swim off.
    const k=ease(this.raise), high=this.goes?lying:.66, into=ease((age-1.0)/.8)
    this.dip(crew.netAt)
    crew.netAt.y=T.MathUtils.lerp(this.goes?deepNet:crew.netAt.y,high,k)
    probe.copy(this.from).setY(0).lerp(aim.copy(this.goes?crew.bow:crew.bag).setY(0),into)
    // In the water, until the net has him.
    probe.y=this.goes?T.MathUtils.lerp(afloat,backOut,k):this.raise>0?Math.max(afloat,crew.bag.y):afloat
    this.catchAt.lerp(probe,1-Math.exp(-dt*(3+17*into)))
    // Along the river, or across the handle: whichever way he has his head already.
    const flap=.10+.45*Math.max(0,Math.sin(t*2.1))**8, lie=this.goes?b*.25:crew.turn.joi+Math.PI/2, off=Math.atan2(Math.sin(lie-f.yaw),Math.cos(lie-f.yaw)), back=Math.abs(off)>Math.PI/2
    this.lies=back?-1:1
    f.place(this.catchAt,f.yaw+(back?off-Math.sign(off)*Math.PI:off)*(1-Math.exp(-dt*3)),f.pitch*Math.exp(-dt*5),.16*Math.sin(t*3)*(1-k)+(this.goes?this.leant*k:-b*.25*k))
    f.thrash(dt,flap,.14+.06*Math.sin(t*3))
    if(this.goes)this.breathe(t,k)
    else this.curl(k)
    if(!this.once&&this.raise>.42) {
      this.once=1
      spray.splash(crew.bag.x,crew.bag.z,.35)
      this.water?.hit('splash',.6)
    }
    if(!this.goes&&this.raise>.42&&this.raise<1&&dt>0&&this.age%.12<dt)spray.drop(crew.bag.x+.14*Math.sin(t*50),crew.bag.y-.10,crew.bag.z+.14*Math.cos(t*60),0,-.1,0,.005)
    if(this.raise>=1) {
      // He shines in the sun for a moment.
      if(this.once===1) {
        this.once=2
        this.water?.hit('done')
      }
      this.seen+=dt
      if(this.seen>(this.goes?.5:1.7))this.go(this.goes?'free':'pail')
    } else this.seen=0
  }
  /** The salmon turns his back a little to whoever looks from the river. */
  private get leant() { return .34*this.here.place.spot.bank*Math.sign(Math.cos(this.hooked!.yaw)) }
  /** He is alive: his whole body goes slowly from side to side in the water. */
  private breathe(t:number,k:number) {
    const {pose}=this.hooked!
    pose.bend+=(.08+.30*Math.sin(t*1.1))*k
    pose.beat=Math.max(pose.beat,.42*k)
  }
  /** The small ones lie bent in the bottom of the bag. */
  private curl(k:number) { this.hooked!.pose.bend+=.55*this.lies*k }
  /** The tired fish waits at the end of the line. */
  private drift(dt:number) {
    const f=this.hooked!
    f.at.copy(this.catchAt)
    f.thrash(dt,.25,.15)
  }
  /** Back on the stone with him, and into the pail. */
  private pour(dt:number) {
    const {crew,pail:{position:at},spray}=this, f=this.hooked!, t=wet.wetTime.value, {joi}=crew.at
    // Up from his knees, and over to the pail.
    crew.low=false
    const there=crew.kneeling<.3&&this.home(dt)
    if(there&&crew.job==='net')this.face(dt*2,Math.atan2(at.x-joi.x,at.z-joi.z))
    const yaw=crew.turn.joi
    crew.sight.copy(this.catchAt)
    // Carried before him, then over the pail.
    if(!there)crew.netAt.lerp(probe.set(joi.x+Math.sin(yaw)*1.05,joi.y+.98,joi.z+Math.cos(yaw)*1.05),1-Math.exp(-dt*4))
    else crew.netAt.lerp(probe.set(at.x,at.y+.84,at.z),1-Math.exp(-dt*6))
    if(there&&!this.once&&crew.netAt.distanceTo(probe)<.05) {
      this.once=1
      this.raise=0
    }
    const across=yaw+this.lies*Math.PI/2
    // He turns the handle over: the bag comes up, and out goes the fish.
    if(this.once===1&&crew.tip<1)crew.tip=Math.min(1,crew.tip+dt/.7)
    if(!this.once||this.once===1&&crew.tip<.45) {
      this.catchAt.copy(crew.bag)
      f.place(this.catchAt,across,0,.2*Math.sin(t*3))
      f.thrash(dt,.12,.12)
      this.curl(1)
      this.from.copy(this.catchAt)
      return
    }
    if(this.once===1) {
      this.raise=Math.min(1,this.raise+dt/.45)
      const u=this.raise
      this.catchAt.lerpVectors(this.from,probe.set(at.x,at.y+pail.full,at.z),u*u)
      f.place(this.catchAt,across,-.9*Math.sin(Math.PI*u),0)
      f.thrash(dt,.3,.12)
      this.curl(1-u)
      if(u>=1) {
        this.once=2
        this.raise=this.age
        this.kept.push(f)
        this.steps=this.kept.length
        this.hooked=undefined
        this.fishes.splice(this.fishes.indexOf(f),1)
        spray.splash(at.x,at.z,.16,0,0,at.y+pail.full)
      }
      return
    }
    // The empty net comes up again, and he stands beside the pail with it.
    if(this.age>this.raise+.5) {
      crew.set('stand')
      crew.tip=Math.max(0,crew.tip-dt/.7)
    }
    if(this.age>this.raise+1.9)this.go('travel')
  }
  /** Two fish in a pail go round slowly, one behind the other. */
  private circle(dt:number) {
    const {kept,pail:{position:at}}=this, t=wet.wetTime.value
    for(const [i,f] of kept.entries()) {
      const a=t*.35+i*Math.PI, p=f.pose
      f.place(way.set(at.x+.075*Math.sin(a),at.y+pail.full-.030-.012*i+.004*Math.sin(t*1.3+i),at.z+.075*Math.cos(a)),a+Math.PI/2,0,0)
      f.thrash(dt,.08,.12+.08*Math.sin(t*2.4+i))
      // Curled along the wall, as they have to in there.
      p.bend=.9
      f.settle()
      f.matrix.scale(way.setScalar(.86))
    }
  }
  /** The salmon. Held W opens the net, and he swims off. */
  private release(dt:number,reel:boolean) {
    const {crew,age,spray,lens,kit,here:{place,deep}}=this, f=this.hooked!, b=place.spot.bank, time=wet.wetTime.value, {x,z}=this.dip(local)
    for(const o of this.fishes)if(o!==f)o.update(dt,undefined,place.current,time)
    crew.sight.copy(f.at)
    if(this.once<2) {
      crew.netAt.set(x,lying+.012*Math.sin(time*1.7),z)
      this.catchAt.lerp(probe.copy(crew.bow).setY(backOut+.012*Math.sin(time*1.3)),1-Math.exp(-dt*12))
      f.place(this.catchAt,f.yaw,0,this.leant+.08*Math.sin(time*1.4))
      f.thrash(dt,.14,.14+.08*Math.sin(time*2.6))
      this.breathe(time,1)
      if(!this.said&&age>.9||this.said===1&&this.ask.told) {
        this.said++
        this.tell('fishing-salmon')
      }
      // He is looked at first. Then he goes.
      if(age>4.6) {
        if(this.asks(dt,reel,true)) {
          this.once=2
          this.raise=0
          this.loose()
          kit.guide.clear()
          this.from.copy(crew.netAt)
          this.seen=0
          // The picture from the bank goes over into the one beside him: the glass never stands half in the water.
          this.show()
          lens.place(this.want,true,.7)
        }
      }
      return
    }
    // The net sinks away under him. He stands a moment, and then he is off.
    this.dangle(dt,time)
    const u=this.raise+=dt, k=ease((u-.5)/1.5)
    crew.netAt.set(this.from.x+b*.12*k,this.from.y-.42*ease(u/.7)-.22*k,this.from.z-.12*k)
    if(this.once===2) {
      f.at.lerp(probe.set(x,-.40,z),1-Math.exp(-dt*2.4))
      f.place(f.at,f.yaw,0,f.roll*Math.exp(-dt*2))
      f.thrash(dt,.16,.12)
      this.breathe(time,1-ease(u/2.3))
      if(u>2.3) {
        this.once=3
        f.speed=.2
        f.want('free')
        const px=place.mid(13)-b*.6
        f.goal.set(px,Math.max(-1.5,deep.floor(px,13)+.4),13)
      }
    } else {
      if(this.once===3&&f.age>.95) {
        this.once=4
        this.steps=day.length
        spray.puff(f.at.x,f.at.y,f.at.z,16,.8,.8)
      }
      f.update(dt,undefined,place.current,time)
      if(u>5.8) {
        this.hooked=undefined
        this.go('fire')
      }
    }
  }
  /** Flat, dry ground beside the fire, for whoever comes to the feast. */
  private floor(place:Place) {
    const {fire,out,along}=this.camp
    let best=Infinity
    const at=new T.Vector3()
    for(let k=-26;k<=26;k+=2)for(let j=-2;j<=10;j+=2) {
      if(Math.abs(k)<5)continue
      const x=fire.x+along.x*k+out.x*j, z=fire.z+along.z*k+out.z*j, h=place.ground(x,z)
      if(h<.5)continue
      let rough=0
      for(let i=0;i<6;i++)rough=Math.max(rough,Math.abs(place.ground(x+2.6*Math.cos(i*1.047),z+2.6*Math.sin(i*1.047))-h))
      const cost=rough*3+.05*Math.hypot(k,j)
      if(cost<best) {
        best=cost
        at.set(x,0,z)
      }
    }
    place.world(at)
    way.copy(out).transformDirection(place.frame.matrix)
    return {x:at.x,z:at.z,yaw:Math.atan2(way.x,-way.z)}
  }

  /** Every view, first in the metres of the place, then in those of the valley. */
  private show() {
    const {want:{eye,look},want,scene,age,crew,lure,here:{place}}=this, b=place.spot.bank, s=place.stand
    this.follow=6
    switch(scene) {
      case 'film': {
        // Low over the pool to the two on the stone, round them, and in behind the rod.
        const v=ease((age-1.1)/5.2)
        round(eye,probe.set(T.MathUtils.lerp(s,place.mid(8.4),.75),1.15,8.4),behind(place,b,local),{mid:crew.at.aron,side:{x:-b,z:0},ahead:forth},v)
        eye.y+=.35*Math.sin(v*Math.PI)
        ahead(place,b,local)
        look.set(s,.85,0).lerp(local,ease((age-3.1)/3.2))
        want.fov=T.MathUtils.lerp(40,46,v)
        break
      }
      case 'ready':case 'load': {
        behind(place,b,eye)
        ahead(place,b,look)
        look.x+=this.aim*3
        eye.z-=.35*this.power
        want.fov=46+4*this.power
        break
      }
      case 'cast': {
        // After it to where it lands: there the lens stays.
        const {to}=this.fly
        beside(to,b,eye)
        look.copy(lure).lerp(to,.5).lerp(way.copy(to).setY(.02),ease(age/this.fly.seconds))
        want.fov=38
        break
      }
      case 'wait': {
        beside(lure,b,eye)
        look.set(lure.x,.02,lure.z)
        want.fov=38
        this.follow=3
        break
      }
      case 'under': {
        // Beside the bait, so that whoever comes shows a whole flank and a mouth.
        this.baitAt(look)
        const one=this.fishes[0], k=ease(this.nigh), big=one.long>.7?1:0
        eye.set(look.x-b*(.86+.42*big),look.y+.06,look.z-(.27+.20*big)*(1-k))
        look.x+=b*.02
        look.y-=.03
        look.z+=.24+.20*big
        // Closer, when it opens its mouth.
        one.mouth(probe).lerp(this.wormAt,.35)
        look.lerp(probe,(big?.20:.45)*k)
        eye.lerp(probe,(big?.06:.26)*k)
        want.fov=T.MathUtils.lerp(47,42,k)
        this.follow=5
        break
      }
      case 'take': {
        // The lens stays where it was, and turns after him.
        eye.copy(place.local(local.copy(this.lens.eye)))
        look.copy(this.catchAt)
        want.fov=48
        this.follow=4
        break
      }
      case 'tug': {
        // Beside him: his whole flank, the line out of his mouth, and where it goes.
        const c=this.catchAt, a=crew.at.aron, dx=c.x-a.x, dz=c.z-a.z, d=Math.hypot(dx,dz)||1, big=this.hooked!.long>.7?1:0, r=.90+.95*big, on=.14+.22*big
        eye.set(c.x-b*dz/d*r-dx/d*on,Math.min(-.35,c.y+.10),c.z+b*dx/d*r-dz/d*on)
        look.set(c.x-dx/d*on,c.y+.06+.06*big,c.z-dz/d*on)
        want.fov=45
        this.follow=3
        break
      }
      case 'fight': {
        // Over the water beside him: he splashes in front, and behind him they stand and pull.
        // The lens goes along the middle of his way and is calm while he runs from side to side.
        const {aron}=crew.at, {dist}=this.fight!, base=this.midway(dist), big=this.hooked!.long>.7?1:0
        eye.set(aron.x+Math.sin(base)*dist-b*(2.9+1.7*big),.95+.15*big,aron.z+Math.cos(base)*dist+1.0+.9*big)
        // In the end it is where the net comes up.
        eye.lerp(river(s,b,probe),ease((5-dist)/2.4))
        this.both(want)
        this.follow=2.4
        break
      }
      case 'net': {
        // From the river: the fish in front, both of them behind it.
        // Nearer, as it comes up into the light.
        const k=ease(this.raise)
        river(s,b,eye).lerp(probe.set(s-b*2.95,.92,2.75),this.goes?.4*k:k)
        look.set(s-b*.35,.55,.55).lerp(way.copy(crew.bow).setY(this.goes?.42:.80),this.goes?.5*k:.85*k)
        want.fov=36-(this.goes?5:6)*k
        this.follow=4
        break
      }
      case 'pail': {
        eye.set(s-b*1.75,1.25,3.0)
        look.set(s+b*.40,.80,-.2)
        want.fov=42
        break
      }
      case 'free': {
        if(this.once<2) {
          eye.set(s-b*4.2,.70,2.4)
          look.set(s-b*.60,.36,.95)
          want.fov=36
        } else {
          const f=this.hooked, u=this.raise
          eye.set(s-b*3.4,-.55,.8)
          if(f)look.copy(f.at)
          if(u<2.4)look.lerp(this.dip(probe).setY(-.42),.5)
          want.fov=54
          this.follow=2.6
        }
        break
      }
      case 'travel': {
        // Low over the river, round to behind him: he is in the picture all the way.
        const a=crew.at.aron, u=age/swing, k=ease(u)
        behindHim(a,want)
        round(eye,this.from,local.copy(eye),{mid:a,side:{x:-b,z:0},ahead:forth},k)
        eye.y-=.5*Math.sin(Math.PI*k)
        way.copy(look)
        look.copy(this.saw).lerp(probe.set(a.x,.9,a.z),ease(u*2)).lerp(way,ease(u*2-1))
        want.fov=T.MathUtils.lerp(this.sawFov,46,k)
        break
      }
      case 'fire': {
        const {fire,out,along}=this.camp
        // A little nearer to the warmth, and then the lens rests.
        eye.copy(fire).addScaledVector(out,2.65+.55*(1-ease(age/4.2))).addScaledVector(along,-.50)
        eye.y=Math.max(fire.y+1.05,place.ground(eye.x,eye.z)+.7)
        look.copy(fire).addScaledVector(out,-.65)
        look.y+=.55
        want.fov=42
        break
      }
    }
    // Over the ground, never through it.
    if(eye.y>=0)eye.y=Math.max(eye.y,place.ground(eye.x,eye.z)+.35,.12)
    place.world(eye)
    place.world(look)
  }

  /** Looks so that both ends of the line are in the picture: whoever pulls, and whoever is pulled. */
  private both({eye,look}:View) {
    const {crew:{at:{aron,joi}},catchAt:c,want}=this, view=this.ctx.lens?.()
    const angle=(x:number,z:number)=>Math.atan2(x-eye.x,z-eye.z), far=(x:number,z:number)=>Math.hypot(x-eye.x,z-eye.z)
    const x=T.MathUtils.lerp(aron.x,joi.x,.35), z=T.MathUtils.lerp(aron.z,joi.z,.35), from=angle(x,z), off=angle(c.x,c.z)-from, turn=Math.atan2(Math.sin(off),Math.cos(off)), way=Math.sign(turn)||1
    // Where the pause button hangs, at the top on the right, nobody stands.
    const mine=Math.atan((this.here.place.spot.bank<0?2.3:.85)/far(x,z)), his=Math.atan((.30+.5*this.hooked!.long)/far(c.x,c.z)), half=(Math.abs(turn)+mine+his)/2, mid=from+(turn+way*(his-mine))/2, on=(far(x,z)+far(c.x,c.z))/2
    // From over their heads down to the water in front of him.
    const top=Math.atan((2.35-eye.y)/far(x,z)), low=Math.atan((-.55-eye.y)/far(c.x,c.z))
    look.set(eye.x+Math.sin(mid)*on,eye.y+Math.tan((top+low)/2)*on,eye.z+Math.cos(mid)*on)
    want.fov=clamp(Math.max(2*Math.atan(Math.tan(half)/clamp(view?.aspect??1.6,1.3,1.8)),top-low)*T.MathUtils.RAD2DEG,26,52)
  }

  private draw(dt:number) {
    const {crew,rope,leader,lure,float,worm,scene,fight,here:{place}}=this, time=wet.wetTime.value
    const pulls=scene==='take'||scene==='tug'||scene==='fight', on=!!this.hooked&&(pulls||scene==='net'||scene==='free'&&this.once<2)
    // He takes it: the worm goes into his mouth, and the line comes straight from the float to him.
    if(pulls)this.bitten=Math.min(gulp,this.bitten+dt)
    const u=on?this.bitten/gulp:1, bent=u<1, jaws=on?this.hooked!.mouth(mouth):lure, end=bent?float.root.position:jaws
    // The rod answers to what hangs on it.
    const strain=!on?scene==='cast'?0:scene==='wait'||scene==='under'?.03+.08*this.nigh:.035:pulls?clamp(fight?.tension??.3,.25,1.0):scene==='net'?.25*(1-this.raise)+.03:.03
    way.subVectors(end,crew.rod.tip).normalize()
    crew.update(dt,way,strain)
    if(on)rope.length=crew.rod.tip.distanceTo(end)*(pulls?1:1.03+.04*this.raise)
    rope.strain=on&&pulls?clamp(fight?.tension??0,0,.5):0
    rope.mesh.visible=crew.rod.root.visible
    rope.update(dt,crew.rod.tip,end,place.current,scene==='cast')
    const baited=scene==='wait'||scene==='under'
    float.root.visible=crew.rod.root.visible
    if(on) {
      // He has pulled it under. It sits on the line as before, a metre from his mouth.
      if(bent)tipTo.subVectors(crew.rod.tip,jaws).setLength(deepLine).add(jaws)
      else rope.point(deepLine,tipTo)
      way.subVectors(crew.rod.tip,tipTo).normalize()
      const soft=1-Math.exp(-dt*(bent?9:12))
      float.root.position.lerp(tipTo,soft)
      float.root.quaternion.slerp(lean.setFromUnitVectors(upright,way),soft)
    } else float.root.position.copy(lure)
    if(baited) {
      way.subVectors(crew.rod.tip,lure).normalize()
      float.root.rotation.set(.12*Math.sin(time*1.9)+.25*this.nigh*way.z,0,.10*Math.sin(time*2.3)-.25*this.nigh*way.x)
      if(scene==='under')worm.root.position.copy(this.wormAt)
      else this.baitAt(worm.root.position)
    } else if(!on) {
      float.root.quaternion.slerp(lean.setFromEuler(tilt.set(.1*Math.sin(time*2),0,.1*Math.cos(time*1.7))),1-Math.exp(-dt*5))
      worm.root.position.copy(lure).y-=this.leaderLong
    }
    // It is gone in his mouth, and the hook comes back without it.
    if(bent)worm.root.position.lerpVectors(this.wormAt,jaws,ease(u*1.3))
    worm.root.scale.setScalar(wormSize*(bent?1-.75*ease(u*1.2):1))
    worm.bare(!this.worm_&&!bent)
    worm.root.visible=crew.rod.root.visible&&(!on||bent&&u<.8)
    worm.root.rotation.y=baited?place.spot.bank*2.2+.25*Math.sin(time*.9):time*.5
    worm.update(time,.2)
    leader.mesh.visible=crew.rod.root.visible&&(!on||bent)
    if(bent) {
      leader.reset(float.root.position,jaws)
      leader.update(0,float.root.position,jaws,0)
    } else if(leader.mesh.visible) {
      aim.copy(worm.root.position).y+=.030*wormSize
      leader.reset(float.root.position,aim)
      leader.update(0,float.root.position,aim,0)
    }
    const fireside=scene==='fire'
    if(!fireside)this.circle(dt)
    this.fire.update(dt,fireside)
    this.paint(dt)
  }
  private paint(dt:number) {
    const {lens,crew,shoals,here:{place,deep},ctx,inside,spray,scene,kit}=this
    const under=lens.world(place.local(this.eye.copy(lens.eye)).y<0)
    // Never with the glass in the line of the water itself: it would cut the surface open.
    this.eye.y=under?Math.min(this.eye.y,-.14):Math.max(this.eye.y,.12)
    place.world(this.eye)
    for(const k of ['bleikja','urridi','lax','sili'] as const) {
      const shoal=shoals[k]
      shoal.begin()
      // Who still waits down there is seen by the lens that is down with him. From above he was one bright leaf on a quiet river.
      for(const f of this.fishes)if(f.species===k&&(under||f===this.hooked))shoal.add(f.matrix,f.pose)
      if(!under)for(const f of this.kept)if(f.species===k)shoal.add(f.matrix,f.pose)
      shoal.end()
    }
    this.look.copy(lens.look)
    wet.wetUnder.value=under?1:0
    // The water lies over him while he lies in it. On the line one is to see him.
    wet.wetOver.value+=((scene==='free'||scene==='net'&&this.goes?1:.4)-wet.wetOver.value)*(1-Math.exp(-dt*2))
    inside.root.visible=deep.low.visible=under
    // The feast has the two of them itself.
    const away=kit.winning&&kit.winTime>.05
    this.pail.visible=!under
    crew.aron.rig.visible=crew.joi.rig.visible=!under&&!away
    if(under)crew.rod.root.visible=false
    crew.net.visible=crew.job!=='sit'&&(!under||scene==='free')
    this.fire.root.visible=this.fire.light.visible=!under
    // The world above is gone while the lens is below.
    const all=ctx.root.parent
    if(all)this.stones??=looseStones(all,this.places.map(p=>p.place))
    if(under&&!this.hidden.length&&all)for(const o of all.children)if(o!==ctx.root&&o.visible&&!(o as T.Light).isLight) {
      o.visible=false
      this.hidden.push(o)
    }
    if(!under&&this.hidden.length) {
      for(const o of this.hidden)o.visible=true
      this.hidden.length=0
    }
    spray.flush()
    ctx.draw(this.eye,this.look,lens.fov,dt)
  }
  dispose() {
    this.stopped=true
    for(const o of this.hidden)o.visible=true
    this.hidden.length=0
    this.kit.guide.clear()
    this.stones?.()
    this.lawn()
    this.fire.dispose()
    // The stage owns the field's geometry, materials and textures; the visit owns the sounds.
  }
}
/** How high the stone stands out of the water where they stand. */
const slab=.215
/** The middle of a tired fish at the surface, and of the salmon when his back is out. The net under him: where it goes in, and where it holds him. */
const afloat=-.10, backOut=-.045, deepNet=-.60, lying=-.42
/** Behind the two of them, and out over the pool: Aron with the rod, afi with the net. */
const behind=(p:Place,b:number,out:T.Vector3)=>out.set(p.stand-b*1.0,1.78,-3.8)
const ahead=(p:Place,_b:number,out:T.Vector3)=>out.set(p.stand+clamp((p.mid(8)-p.stand)*.6,-2.2,2.2),.42,8)
/** From the river back to the two of them, the net in front. */
const river=(s:number,b:number,out:T.Vector3)=>out.set(s-b*4.4,.90,2.2)
/** By the float, on the far side of it, so that the line does not run through the lens. */
const beside=({x,z}:T.Vector3,b:number,out:T.Vector3)=>out.set(x-b*1.0,.78,z-2.4)
/** Right behind Aron: the same picture of him at every place. */
const behindHim=({x,z}:T.Vector3,out:View)=>{
  out.eye.set(x,1.0,z-3.3)
  out.look.set(x,.85,z+6)
  out.fov=46
}
/** Out along the water. */
const forth={x:0,z:1}
const aim=new T.Vector3(), probe=new T.Vector3(), way=new T.Vector3(), local=new T.Vector3(), was=new T.Vector3(), mouth=new T.Vector3(), tipTo=new T.Vector3(), upright=new T.Vector3(0,1,0), lean=new T.Quaternion(), tilt=new T.Euler()
