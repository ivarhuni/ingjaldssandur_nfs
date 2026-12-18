import { blastRadius, bucketFor, drawItem, edgeBurst, eligibleKinds, reactionFor, reactionSpec, shockwaveClear,
  type ItemHostEvent, type ItemKind, type ReactionClass } from './item-core'
import { reelStrip, revealTime, slam } from './item-reveal'

// Items on an open deck: Karmageddon's arena has no track, so aim is free
// along the car's heading with a forward cone assist, and pickups sit where
// the mode places them. Pure simulation: it reports what happened through
// three host events and leaves breaking, scoring and drawing to the mode.

// The kinds that need no track and no leader. The rocket ride, the New Year
// rocket and the three home specials are not dealt on a deck.
export const arenaDeck:readonly ItemKind[] = ['bazooka','homing','gatling','mine','shockwave','shield','turbo']

// Degrees either side of the nose, and the farthest lock in metres.
export const deckAim = {cone:18, assistedCone:35, reach:60} as const
// Anything that homes warns its target this long before it can land; the
// circuits' itemTime.warning.
export const homingWarning = 1.25
// An air drop's shadow and whistle start this long before it lands.
export const airDropLead = 2
// A bot spares a human it saw hit; an assisted human flipped by a bot is
// spared for the whole cool-off.
export const botSpare = {human:3, assistedFlip:12} as const
export const deckTime = {
  rocketGap:.25, rocketLife:.9, rocketBack:45, rocketSpawn:2.4, rocketCatch:1.83+.35,
  homingLife:7, homingSpeed:45, homingTurn:4,
  gatlingTicks:12, gatlingTick:.1, gatlingReach:35, gatlingBack:.6,
  mineThrow:22, mineCast:.85, mineArm:.6, mineLife:15, mineTrigger:2.6, minesPerSeat:3, minesOnDeck:10,
  shockwaveWindup:.25, shield:7, turbo:2.2, pickupReach:3, reticle:20,
  // Pelts a guard soaks before it pops.
  guardPelts:8,
  // Bots wait a seeded moment after the reveal, and use a held mine or
  // guard anyway after this long.
  botWait:[.3,1.2], botHoldMax:10, botNear:6, botWake:[7,35], botLob:[15,40],
  // A bot fires at an assisted human on this share of its opportunities.
  botAssistedShare:.35,
  // An assisted human takes a projectile hit only after this long warned of it.
  assistedWarned:1,
  // A car's path is forecast this far ahead when lighting a mine's warning.
  mineForecast:1.5,
} as const
// The carHit strength each reaction class reports.
export const hitStrength:Readonly<Record<ReactionClass,number>> = {wobble:.15, bounce:.4, spin:.7, flip:1}

export interface DeckCar {
  x:number
  z:number
  // Forward is (sin yaw, -cos yaw), as in the arena simulation.
  yaw:number
  // Forward speed in m/s.
  speed:number
  bot:boolean
  assisted:boolean
  // False while a car is out of play: it neither takes, aims nor is hit.
  active?:boolean
}

// The circuits' seat timers, so the reel and HUD read both the same way.
export interface ItemState {
  held:ItemKind|null
  rolling:number
  shield:number
  magnet:number
  turbo:number
  pad:number
  slow:number
  slip:number
  hit:number
  immune:number
  warning:number
  // Rockets left in a bazooka's rack.
  charges:number
  // The pickup serial the reel strip hashes; 0 before the first pickup.
  draw:number
  // Seconds left of a gatling burst and of a shockwave's wind-up.
  firing:number
  windup:number
}

export interface DeckSite {x:number; z:number; drop:'ground'|'air'; respawn:number}
export interface DeckPickup {
  readonly id:number
  readonly x:number
  readonly z:number
  readonly drop:'ground'|'air'
  readonly respawn:number
  state:'falling'|'ready'|'cooling'
  // Seconds until ready; an air drop is 'falling' for its last airDropLead.
  eta:number
}

export interface DeckShot {
  readonly id:number
  readonly kind:ItemKind
  readonly owner:number
  x:number
  z:number
  // Height for the picture only: a mine's lob arc.
  y:number
  dx:number
  dz:number
  speed:number
  age:number
  life:number
  // The seat a homing rocket chases, or -1.
  target:number
  phase:'flying'|'lobbed'|'arming'|'armed'|'stream'
}

type Input = (seat:number) => {use:boolean, back:boolean}
const supported = new Set<ItemKind>(arenaDeck)
const degrees = Math.PI/180
const clamp = (x:number, min:number, max:number) => Math.max(min,Math.min(max,x))
const mix = (seed:number) => {
  let n=seed|0
  n=Math.imul(n ^ n>>>16,0x7feb352d)
  n=Math.imul(n ^ n>>>15,0x846ca68b)
  return (n ^ n>>>16)>>>0
}
const forward = (car:DeckCar, back=false) => {
  const sign=back ? -1 : 1
  return {x:Math.sin(car.yaw)*sign, z:-Math.cos(car.yaw)*sign}
}
const live = (car:DeckCar|undefined) => !!car && car.active!==false
// Items a press during the reel fires at once under a warning.
const defensive = (kind:ItemKind) => kind==='shield' || kind==='shockwave'
// Metres from a point to a segment.
const toSegment = (px:number, pz:number, ax:number, az:number, bx:number, bz:number) => {
  const sx=bx-ax, sz=bz-az, length=sx*sx+sz*sz
  const u=length>0 ? clamp(((px-ax)*sx+(pz-az)*sz)/length,0,1) : 0
  return Math.hypot(px-ax-sx*u,pz-az-sz*u)
}

// The car the cone assist snaps to: the smallest angle off the aim line
// within the cone and reach, nearest on a tie; -1 for free aim.
export function coneTarget(cars:readonly DeckCar[], seat:number, back=false, reach:number=deckAim.reach,
  skip:(seat:number)=>boolean=()=>false) {
  const car=cars[seat], aim=forward(car,back)
  const limit=(car.assisted ? deckAim.assistedCone : deckAim.cone)*degrees
  let best=-1, bestAngle=Infinity, bestDistance=Infinity
  cars.forEach((other,i)=>{
    if(i===seat || !live(other) || skip(i)) return
    const dx=other.x-car.x, dz=other.z-car.z, distance=Math.hypot(dx,dz)
    if(distance>reach || distance<1e-6) return
    const angle=Math.acos(clamp((dx*aim.x+dz*aim.z)/distance,-1,1))
    if(angle>limit+1e-12) return
    if(angle<bestAngle-1e-12 || (angle<bestAngle+1e-12 && distance<bestDistance)){best=i; bestAngle=angle; bestDistance=distance}
  })
  return best
}

// The gatling's cone: the nearest car ahead within reach and within
// ±(1.4 + 0.04 gap) m of the muzzle line, ±(2.2 + 0.05 gap) m when assisted.
export function gatlingTarget(cars:readonly DeckCar[], seat:number, back=false, skip:(seat:number)=>boolean=()=>false) {
  const car=cars[seat], aim=forward(car,back)
  const reach=deckTime.gatlingReach*(back ? deckTime.gatlingBack : 1)
  let best=-1, bestGap=Infinity
  cars.forEach((other,i)=>{
    if(i===seat || !live(other) || skip(i)) return
    const dx=other.x-car.x, dz=other.z-car.z
    const gap=dx*aim.x+dz*aim.z, lateral=Math.abs(dx*aim.z-dz*aim.x)
    const width=car.assisted ? 2.2+.05*gap : 1.4+.04*gap
    if(gap>0 && gap<=reach && lateral<=width && gap<bestGap){best=i; bestGap=gap}
  })
  return best
}

export class DeckItems {
  readonly states:ItemState[]
  readonly shots:DeckShot[] = []
  readonly pickups:DeckPickup[] = []
  private readonly seats:number
  private readonly seed:number
  private readonly deck:readonly ItemKind[]
  private readonly scale:number
  private readonly withPickups:boolean
  private sites:readonly DeckSite[] = []
  private time=0
  private rolls=0
  private serial=0
  private draws=0
  private cars:readonly DeckCar[] = []
  private pressed:boolean[]
  private previous:(ItemKind|null)[]
  private eligible:ItemKind[][]
  private lastRocket:number[]
  private botReady:number[]
  private heldSince:number[]
  private spareUntil:number[]
  private soaked:number[]
  private pelts = new Map<number,number>()
  private gatling:{ticks:number, next:number, back:boolean}[]
  // A press during the reel waits here until the reveal ends.
  private queued:({back:boolean}|null)[] = []
  // Per bot: each assisted human in view and whether this opportunity fires.
  private views:Map<number,boolean>[] = []
  // When each human seat's warning for each shot was lit, keyed shot:seat.
  private lit = new Map<string,number>()

  constructor(opts:{seats:number, seed:number, deck:readonly ItemKind[], blastScale?:number, pickups?:boolean}) {
    const unsupported=opts.deck.filter(kind=>!supported.has(kind))
    if(unsupported.length) throw new Error('DeckItems cannot deal '+unsupported.join(', ')+': it needs a track or a leader')
    if(!opts.deck.length) throw new Error('DeckItems needs a deck')
    this.seats=opts.seats
    this.seed=opts.seed
    this.deck=[...opts.deck]
    this.scale=opts.blastScale ?? 1
    this.withPickups=opts.pickups ?? true
    this.states=[]
    this.pressed=[]; this.previous=[]; this.eligible=[]; this.lastRocket=[]; this.botReady=[]; this.heldSince=[]
    this.spareUntil=[]; this.soaked=[]; this.gatling=[]
    this.reset()
  }

  // Replaces every pickup. With pickups off the deck keeps none.
  place(sites:readonly DeckSite[]) {
    this.sites=sites.map(site=>({...site}))
    this.pickups.length=0
    if(!this.withPickups) return
    this.sites.forEach((site,id)=>this.pickups.push({id,x:site.x,z:site.z,drop:site.drop,respawn:site.respawn,
      state:site.drop==='air' ? 'falling' : 'ready', eta:site.drop==='air' ? airDropLead : 0}))
  }

  // Back to the start of a round with the same seed and sites.
  reset() {
    this.time=0; this.rolls=0; this.serial=0; this.draws=0; this.cars=[]
    this.shots.length=0
    this.pelts.clear()
    this.lit.clear()
    this.states.length=0
    for(let seat=0;seat<this.seats;seat++){
      this.states.push({held:null,rolling:0,shield:0,magnet:0,turbo:0,pad:0,slow:0,slip:0,hit:0,immune:0,warning:0,
        charges:0,draw:0,firing:0,windup:0})
      this.pressed[seat]=false; this.previous[seat]=null; this.eligible[seat]=[]; this.lastRocket[seat]=-Infinity
      this.botReady[seat]=Infinity; this.heldSince[seat]=0; this.spareUntil[seat]=-Infinity; this.soaked[seat]=0
      this.gatling[seat]={ticks:0,next:0,back:false}
      this.queued[seat]=null; this.views[seat]=new Map()
    }
    this.place(this.sites)
  }

  // The floor mark for a seat holding an aimed item: the locked car, or a
  // point ahead on the heading (the landing point for a mine).
  reticle(seat:number):{x:number, z:number, locked:number}|undefined {
    const car=this.cars[seat], state=this.states[seat]
    if(!live(car) || !state?.held || state.rolling>0 || state.firing>0) return
    const kind=state.held
    if(kind!=='bazooka' && kind!=='homing' && kind!=='gatling' && kind!=='mine') return
    const locked=kind==='gatling' ? gatlingTarget(this.cars,seat) : coneTarget(this.cars,seat)
    const target=this.cars[locked]
    if(target && kind!=='mine') return {x:target.x,z:target.z,locked}
    const aim=this.aim(seat,false,locked)
    const reach=kind==='mine' ? deckTime.mineThrow : deckTime.reticle
    return {x:car.x+aim.x*reach,z:car.z+aim.z*reach,locked}
  }

  // The reel strip for the seat's current pickup, ending on what it holds.
  reel(seat:number) {
    const state=this.states[seat]
    return state?.held ? reelStrip(state.draw,seat,this.eligible[seat],state.held) : undefined
  }

  // Bursts a shot where it is, for a mode whose solids stop projectiles.
  detonate(id:number, emit:(e:ItemHostEvent)=>void) {
    const index=this.shots.findIndex(shot=>shot.id===id)
    if(index<0) return
    const [shot]=this.shots.splice(index,1)
    if(shot.kind==='mine') this.burst('mine',shot.x,shot.z,shot.owner,emit,{source:shot.id})
    else if(shot.kind==='bazooka' || shot.kind==='homing') this.burst(shot.kind,shot.x,shot.z,shot.owner,emit,{edge:true,source:shot.id})
  }

  step(dt:number, cars:readonly DeckCar[], input:Input, rank:(seat:number)=>number, emit:(e:ItemHostEvent)=>void) {
    if(cars.length!==this.seats) throw new Error('DeckItems expects '+this.seats+' cars, got '+cars.length)
    this.cars=cars
    this.time+=dt
    for(const state of this.states){
      for(const key of ['rolling','shield','turbo','hit','immune','warning'] as const) state[key]=Math.max(0,state[key]-dt)
      state.firing=Math.max(0,state.firing-dt)
    }
    this.coolPickups(dt)
    this.takePickups(rank)
    const launched=this.serial
    for(let seat=0;seat<this.seats;seat++){
      const car=cars[seat]
      if(!live(car)){this.pressed[seat]=false; continue}
      const press=car.bot ? this.botPress(seat) : input(seat)
      const edge=press.use && !this.pressed[seat]
      this.pressed[seat]=press.use
      const state=this.states[seat]
      // The first press of a reveal slams the reel once and stays queued;
      // later presses during the reel change nothing.
      if(edge && state.held && !state.firing && !state.windup && !this.queued[seat]){
        this.queued[seat]={back:press.back}
        if(state.rolling>0) state.rolling=slam(state.rolling)
      }
      const queued=this.queued[seat]
      if(!queued || !state.held) continue
      // A guard or Hvellur drawn under a warning fires at once.
      if(state.rolling>0 && defensive(state.held) && state.warning>0 && !state.shield && !state.immune) state.rolling=0
      if(state.rolling<=0 && this.use(seat,queued.back,emit)) this.queued[seat]=null
    }
    this.runItems(dt,emit)
    this.moveShots(dt,emit,launched)
    this.lightWarnings(dt)
  }

  // ---- Pickups ------------------------------------------------------------

  private coolPickups(dt:number) {
    for(const pickup of this.pickups){
      if(pickup.state==='ready') continue
      pickup.eta=Math.max(0,pickup.eta-dt)
      if(pickup.eta<=1e-9){pickup.eta=0; pickup.state='ready'}
      else if(pickup.drop==='air' && pickup.state==='cooling' && pickup.eta<=airDropLead+1e-9){
        pickup.state='falling'; pickup.eta=airDropLead
      }
    }
  }

  private takePickups(rank:(seat:number)=>number) {
    for(let seat=0;seat<this.seats;seat++){
      const car=this.cars[seat], state=this.states[seat]
      if(!live(car) || state.held || state.firing || state.windup) continue
      const pickup=this.pickups.find(p=>p.state==='ready' && Math.hypot(p.x-car.x,p.z-car.z)<=deckTime.pickupReach)
      if(!pickup) continue
      pickup.state='cooling'
      // An air site is back no sooner than its fall takes.
      pickup.eta=pickup.drop==='air' ? Math.max(pickup.respawn,airDropLead) : pickup.respawn
      if(pickup.drop==='air' && pickup.eta<=airDropLead) pickup.state='falling'
      this.deal(seat,rank)
    }
  }

  private deal(seat:number, rank:(seat:number)=>number) {
    const count=this.seats, place=clamp(Math.round(rank(seat)),1,count)
    const bucket=bucketFor(place,count,false,false)
    let kind=drawItem({deck:this.deck,bucket,lane:'mix',rank:place,count,behindLeader:0,separatedLast:false,
      fireworkInFlight:false,previous:this.previous[seat]},this.roll())
    // A deck whose kinds all weigh nothing in this bucket deals its first.
    if(!this.deck.includes(kind)) kind=this.deck[0]
    const state=this.states[seat]
    state.held=kind
    state.rolling=revealTime
    state.charges=kind==='bazooka' ? 3 : 1
    state.draw=++this.draws
    this.previous[seat]=kind
    this.eligible[seat]=eligibleKinds(this.deck,bucket,'mix')
    this.heldSince[seat]=this.time
    const [low,high]=deckTime.botWait
    this.botReady[seat]=this.time+revealTime+low+(high-low)*this.roll()
  }

  private roll() {
    return mix(Math.imul(this.seed,0x9e3779b1) ^ Math.imul(++this.rolls,0x85ebca6b))/2**32
  }

  // ---- Using an item ------------------------------------------------------

  // The aim direction: at the locked car, else along the heading.
  private aim(seat:number, back:boolean, locked:number) {
    const car=this.cars[seat], target=this.cars[locked]
    if(!target) return forward(car,back)
    const dx=target.x-car.x, dz=target.z-car.z, distance=Math.hypot(dx,dz)
    return {x:dx/distance,z:dz/distance}
  }

  // A bot aims past every car it would not choose to fire at.
  private aimSkip(seat:number) {
    return this.cars[seat].bot ? this.botSkip(seat) : undefined
  }

  // Uses the held item; false when a bazooka's rack is not ready yet.
  private use(seat:number, back:boolean, emit:(e:ItemHostEvent)=>void):boolean {
    const state=this.states[seat], car=this.cars[seat], kind=state.held!
    const spent=()=>{state.held=null; state.charges=0; return true}
    const skip=this.aimSkip(seat)
    switch(kind){
      case 'bazooka': {
        if(this.time-this.lastRocket[seat]<deckTime.rocketGap-1e-9) return false
        this.lastRocket[seat]=this.time
        const aim=this.aim(seat,back,coneTarget(this.cars,seat,back,deckAim.reach,skip))
        const offset=back ? -3 : deckTime.rocketSpawn
        const heading=forward(car)
        const speed=back ? deckTime.rocketBack : Math.max(car.speed+60,100)
        this.launch(kind,seat,car.x+heading.x*offset,car.z+heading.z*offset,aim,speed,deckTime.rocketLife,-1,'flying',emit)
        return --state.charges<=0 ? spent() : true
      }
      case 'homing': {
        let target=coneTarget(this.cars,seat,false,deckAim.reach,skip)
        if(target<0) target=this.nearestAhead(seat,skip)
        const aim=this.aim(seat,false,target)
        const heading=forward(car)
        this.launch(kind,seat,car.x+heading.x*deckTime.rocketSpawn,car.z+heading.z*deckTime.rocketSpawn,aim,0,
          deckTime.homingLife,target,'flying',emit)
        if(target>=0) this.states[target].warning=Math.max(this.states[target].warning,homingWarning)
        return spent()
      }
      case 'gatling': {
        const aim=forward(car,back)
        this.gatling[seat]={ticks:deckTime.gatlingTicks,next:this.time,back}
        this.pelts.forEach((_,key)=>{if(Math.floor(key/this.seats)===seat) this.pelts.delete(key)})
        state.firing=deckTime.gatlingTick*(deckTime.gatlingTicks-1)+1e-6
        state.charges=0
        this.launch(kind,seat,car.x,car.z,aim,0,state.firing,-1,'stream',emit)
        this.gatlingTick(seat,emit)
        return true
      }
      case 'mine': {
        const mine=this.shots.filter(shot=>shot.kind==='mine' && shot.owner===seat)
        if(mine.length>=deckTime.minesPerSeat) this.remove(mine[0])
        // The whole deck holds at most ten; the oldest fizzles first.
        const mines=this.shots.filter(shot=>shot.kind==='mine')
        if(mines.length>=deckTime.minesOnDeck) this.remove(mines[0])
        if(back){
          const heading=forward(car)
          this.launch(kind,seat,car.x-heading.x*3,car.z-heading.z*3,forward(car,true),0,deckTime.mineArm,-1,'arming',emit)
        } else {
          const aim=this.aim(seat,false,coneTarget(this.cars,seat,false,deckAim.reach,skip))
          this.launch(kind,seat,car.x,car.z,aim,deckTime.mineThrow/deckTime.mineCast,deckTime.mineCast,-1,'lobbed',emit)
        }
        return spent()
      }
      case 'shockwave':
        state.windup=deckTime.shockwaveWindup
        state.charges=0
        return true
      case 'shield':
        state.shield=deckTime.shield
        this.soaked[seat]=0
        return spent()
      case 'turbo':
        state.turbo=deckTime.turbo
        return spent()
      default:
        return spent()
    }
  }

  private launch(kind:ItemKind, owner:number, x:number, z:number, aim:{x:number,z:number}, speed:number, life:number,
    target:number, phase:DeckShot['phase'], emit:(e:ItemHostEvent)=>void) {
    this.shots.push({id:++this.serial,kind,owner,x,z,y:0,dx:aim.x,dz:aim.z,speed,age:0,life,target,phase})
    emit({type:'shot',x,z,dx:aim.x,dz:aim.z,owner,kind})
  }

  // A homing rocket with no car in the cone chases the nearest car in
  // front within reach.
  private nearestAhead(seat:number, skip:(seat:number)=>boolean=()=>false) {
    const car=this.cars[seat], aim=forward(car)
    let best=-1, bestDistance=Infinity
    this.cars.forEach((other,i)=>{
      if(i===seat || !live(other) || skip(i)) return
      const dx=other.x-car.x, dz=other.z-car.z, distance=Math.hypot(dx,dz)
      if(dx*aim.x+dz*aim.z>0 && distance<=deckAim.reach && distance<bestDistance){best=i; bestDistance=distance}
    })
    return best
  }

  private runItems(dt:number, emit:(e:ItemHostEvent)=>void) {
    for(let seat=0;seat<this.seats;seat++){
      const state=this.states[seat], car=this.cars[seat]
      if(this.gatling[seat].ticks>0) this.gatlingTick(seat,emit)
      if(state.windup>0){
        state.windup=Math.max(0,state.windup-dt)
        if(state.windup<=1e-9){
          state.windup=0
          state.held=null
          if(live(car)) this.shockwave(seat,emit)
        }
      }
    }
  }

  private gatlingTick(seat:number, emit:(e:ItemHostEvent)=>void) {
    const burst=this.gatling[seat], car=this.cars[seat]
    const stream=this.shots.find(shot=>shot.owner===seat && shot.phase==='stream')
    while(burst.ticks>0 && burst.next<=this.time+1e-9){
      burst.ticks--
      burst.next+=deckTime.gatlingTick
      if(!live(car)) continue
      if(stream){const aim=forward(car,burst.back); stream.x=car.x; stream.z=car.z; stream.dx=aim.x; stream.dz=aim.z}
      const victim=gatlingTarget(this.cars,seat,burst.back,this.aimSkip(seat))
      if(victim>=0) this.pelt(victim,seat,emit)
    }
    if(burst.ticks<=0){
      this.states[seat].held=null
      this.states[seat].firing=0
      if(stream) this.shots.splice(this.shots.indexOf(stream),1)
    }
  }

  private pelt(victim:number, owner:number, emit:(e:ItemHostEvent)=>void) {
    const state=this.states[victim]
    if(state.immune>0) return
    if(state.shield>0){
      if(++this.soaked[victim]>=deckTime.guardPelts){state.shield=0; this.soaked[victim]=0}
      return
    }
    const key=owner*this.seats+victim
    const pelts=(this.pelts.get(key) ?? 0)+1
    this.pelts.set(key,pelts)
    const {reaction}=reactionFor('gatling',0,this.cars[victim].assisted,false,{pelts})
    this.hit(victim,owner,'gatling',reaction!,emit,false)
  }

  private shockwave(seat:number, emit:(e:ItemHostEvent)=>void) {
    const car=this.cars[seat]
    // It clears every projectile nearby, harmlessly.
    const clear=shockwaveClear*this.scale
    for(let i=this.shots.length-1;i>=0;i--){
      const shot=this.shots[i]
      if(shot.phase!=='stream' && Math.hypot(shot.x-car.x,shot.z-car.z)<=clear) this.shots.splice(i,1)
    }
    this.burst('shockwave',car.x,car.z,seat,emit)
  }

  // ---- Projectiles --------------------------------------------------------

  // Shots launched this step start moving on the next, so a shot's age is
  // the time since its press.
  private moveShots(dt:number, emit:(e:ItemHostEvent)=>void, launchedBefore:number) {
    for(const shot of [...this.shots]){
      if(!this.shots.includes(shot) || shot.phase==='stream' || shot.id>launchedBefore) continue
      shot.age+=dt
      if(shot.kind==='mine') this.moveMine(shot,dt,emit)
      else this.moveRocket(shot,dt,emit)
    }
    // Homing rockets keep their target's warning lit until they land.
    for(const shot of this.shots){
      if(shot.kind!=='homing' || shot.target<0) continue
      const state=this.states[shot.target]
      state.warning=Math.max(state.warning,homingWarning-shot.age,2*dt)
    }
  }

  // Lights the warning of every human seat a projectile could reach, and
  // records since when, per shot, for the assisted one-second rule.
  private lightWarnings(dt:number) {
    const lit=new Map<string,number>()
    this.cars.forEach((car,seat)=>{
      if(!live(car) || car.bot) return
      for(const shot of this.shots){
        if(shot.phase==='stream' || !this.threatens(shot,seat)) continue
        const key=shot.id+':'+seat
        lit.set(key,this.lit.get(key) ?? this.time)
        this.states[seat].warning=Math.max(this.states[seat].warning,2*dt)
      }
    })
    this.lit=lit
  }

  // A homing rocket threatens its target; a rocket any car near its
  // remaining path; a mine any car whose next moments pass its blast.
  private threatens(shot:DeckShot, seat:number) {
    const car=this.cars[seat]
    if(shot.kind==='homing') return shot.target===seat
    if(shot.kind==='bazooka'){
      if(shot.owner===seat) return false
      const reach=shot.speed*Math.max(0,shot.life-shot.age)
      return toSegment(car.x,car.z,shot.x,shot.z,shot.x+shot.dx*reach,shot.z+shot.dz*reach)<=
        Math.max(deckTime.rocketCatch,edgeBurst*this.scale)+.5
    }
    if(shot.kind!=='mine') return false
    const flight=shot.phase==='lobbed' ? Math.max(0,shot.life-shot.age)*shot.speed : 0
    const aim=forward(car), travel=car.speed*deckTime.mineForecast
    return toSegment(shot.x+shot.dx*flight,shot.z+shot.dz*flight,car.x,car.z,car.x+aim.x*travel,car.z+aim.z*travel)<=
      Math.max(deckTime.mineTrigger,blastRadius('mine',this.scale))+.5
  }

  private remove(shot:DeckShot) {
    const index=this.shots.indexOf(shot)
    if(index>=0) this.shots.splice(index,1)
  }

  private moveRocket(shot:DeckShot, dt:number, emit:(e:ItemHostEvent)=>void) {
    const target=this.cars[shot.target]
    let armed=true
    if(shot.kind==='homing'){
      armed=shot.age>=homingWarning-1e-9
      if(live(target)){
        const dx=target.x-shot.x, dz=target.z-shot.z, gap=Math.hypot(dx,dz)
        if(gap>1e-6){
          // Turn toward the target no faster than the rocket can.
          const want=Math.atan2(dx,dz), now=Math.atan2(shot.dx,shot.dz)
          let turn=want-now
          turn-=Math.round(turn/(2*Math.PI))*2*Math.PI
          const heading=now+clamp(turn,-deckTime.homingTurn*dt,deckTime.homingTurn*dt)
          shot.dx=Math.sin(heading); shot.dz=Math.cos(heading)
        }
        // Until the warning has run, it hangs back rather than arrive.
        const left=homingWarning-shot.age
        shot.speed=left>0 ? clamp((gap-deckTime.rocketCatch*.5)/Math.max(left,dt),0,deckTime.homingSpeed) : deckTime.homingSpeed
      } else shot.speed=deckTime.homingSpeed
    }
    const x0=shot.x, z0=shot.z
    const x1=x0+shot.dx*shot.speed*dt, z1=z0+shot.dz*shot.speed*dt
    if(armed){
      let victim=-1, along=Infinity, offset=0, hx=x1, hz=z1
      this.cars.forEach((car,i)=>{
        if(i===shot.owner || !live(car)) return
        const sx=x1-x0, sz=z1-z0, length=sx*sx+sz*sz
        const u=length>0 ? clamp(((car.x-x0)*sx+(car.z-z0)*sz)/length,0,1) : 0
        const px=x0+sx*u, pz=z0+sz*u
        const distance=Math.hypot(car.x-px,car.z-pz)
        if(distance>deckTime.rocketCatch || u>=along) return
        victim=i; along=u; hx=px; hz=pz
        // Metres from the car's centre to the rocket's line.
        offset=Math.abs((car.x-x0)*shot.dz-(car.z-z0)*shot.dx)
      })
      if(victim>=0){
        this.remove(shot)
        this.burst(shot.kind,hx,hz,shot.owner,emit,{victim,offset,source:shot.id})
        return
      }
    }
    shot.x=x1; shot.z=z1
    if(shot.age>=shot.life-1e-9){
      // The end of its reach is the deck's edge: it bursts there.
      this.remove(shot)
      this.burst(shot.kind,shot.x,shot.z,shot.owner,emit,{edge:true,source:shot.id})
    }
  }

  private moveMine(shot:DeckShot, dt:number, emit:(e:ItemHostEvent)=>void) {
    if(shot.phase==='lobbed'){
      const step=Math.min(dt,Math.max(0,shot.life-(shot.age-dt)))
      shot.x+=shot.dx*shot.speed*step; shot.z+=shot.dz*shot.speed*step
      const u=clamp(shot.age/shot.life,0,1)
      shot.y=4*deckTime.mineThrow*.25*u*(1-u)
      if(shot.age>=shot.life-1e-9){shot.phase='arming'; shot.y=0; shot.age=0; shot.life=deckTime.mineArm; shot.speed=0}
      return
    }
    if(shot.phase==='arming'){
      if(shot.age>=shot.life-1e-9){shot.phase='armed'; shot.age=0; shot.life=deckTime.mineLife}
      return
    }
    // Armed: any car's footprint sets it off, its owner's too.
    if(this.cars.some(car=>live(car) && Math.hypot(car.x-shot.x,car.z-shot.z)<=deckTime.mineTrigger)){
      this.remove(shot)
      this.burst('mine',shot.x,shot.z,shot.owner,emit,{source:shot.id})
      return
    }
    // A mine nobody touched fizzles out.
    if(shot.age>=shot.life-1e-9) this.remove(shot)
  }

  // ---- Blasts and hits ----------------------------------------------------

  // One blast event, then a reaction for every car its radii reach. A
  // rocket's direct victim takes the line offset; a rocket at the end of its
  // reach bounces cars within the edge burst. Only a mine catches its owner.
  private burst(kind:ItemKind, x:number, z:number, owner:number, emit:(e:ItemHostEvent)=>void,
    rocket:{victim?:number, offset?:number, edge?:boolean, source?:number}={}) {
    emit({type:'blast',x,z,radius:blastRadius(kind,this.scale),owner,kind})
    this.cars.forEach((car,i)=>{
      if(!live(car) || (i===owner && kind!=='mine')) return
      const distance=Math.hypot(car.x-x,car.z-z)/this.scale
      let reaction:ReactionClass|null
      if(i===rocket.victim) reaction=reactionFor(kind,rocket.offset!,car.assisted,false).reaction
      else if(kind==='bazooka' || kind==='homing'){
        // Bystanders of a rocket take the edge burst.
        reaction=distance<=edgeBurst ? 'bounce' : null
        if(kind==='homing' && !rocket.edge) reaction=reactionFor(kind,distance,car.assisted,false).reaction
      }
      else reaction=reactionFor(kind,distance,car.assisted,false).reaction
      if(reaction) this.hit(i,owner,kind,reaction,emit,true,rocket.source)
    })
  }

  // source is the projectile behind a blast. An assisted human it has not
  // warned for a full second is spared: the hit is spent, with no immunity.
  private hit(victim:number, owner:number, kind:ItemKind, reaction:ReactionClass, emit:(e:ItemHostEvent)=>void, blocks:boolean,
    source?:number) {
    const state=this.states[victim], car=this.cars[victim]
    if(state.immune>0) return
    if(blocks && state.shield>0){state.shield=0; return}
    if(source!==undefined && car.assisted && !car.bot){
      const since=this.lit.get(source+':'+victim)
      if(since===undefined || this.time-since<deckTime.assistedWarned-1e-9) return
    }
    emit({type:'carHit',victim,owner,kind,strength:hitStrength[reaction]})
    const spec=reactionSpec[reaction]
    state.hit=spec.pose
    state.immune=spec.immunity
    if(kind==='homing') state.warning=0
    if(!car.bot){
      const flippedByBot=reaction==='flip' && car.assisted && this.cars[owner]?.bot
      this.spareUntil[victim]=Math.max(this.spareUntil[victim],this.time+(flippedByBot ? botSpare.assistedFlip : botSpare.human))
    }
  }

  // ---- Bots ---------------------------------------------------------------

  // A bot decides with the same press a human makes. It never aims at a
  // guarded, immune or spared car.
  private botPress(seat:number):{use:boolean, back:boolean} {
    const idle={use:false,back:false}
    const state=this.states[seat]
    if(!state.held) this.views[seat].clear()
    if(!state.held || state.rolling>0 || state.firing || state.windup || this.time<this.botReady[seat]) return idle
    // Release between presses so each decision is a fresh press, and decide
    // only when the rack can fire, so the aim is the one chosen.
    if(this.pressed[seat] || (state.held==='bazooka' && this.time-this.lastRocket[seat]<deckTime.rocketGap-1e-9)) return idle
    this.watch(seat)
    const skip=this.botSkip(seat)
    const waited=this.time-this.heldSince[seat]>=deckTime.botHoldMax
    const press=(back=false)=>({use:true,back})
    switch(state.held){
      case 'bazooka':
        if(coneTarget(this.cars,seat,false,deckAim.reach,skip)>=0) return press()
        return this.inWake(seat,skip) ? press(true) : idle
      case 'homing':
        return coneTarget(this.cars,seat,false,deckAim.reach,skip)>=0 ? press() : idle
      case 'gatling':
        return gatlingTarget(this.cars,seat,false,skip)>=0 ? press() : idle
      case 'mine': {
        if(this.inWake(seat,skip)) return press(true)
        const ahead=coneTarget(this.cars,seat,false,deckTime.botLob[1],skip)
        if(ahead>=0 && this.distance(seat,ahead)>=deckTime.botLob[0]) return press()
        return waited ? press(true) : idle
      }
      case 'shockwave': {
        const crowded=this.cars.some((car,i)=>i!==seat && live(car) && !skip(i) && this.distance(seat,i)<=deckTime.botNear)
        return crowded || this.threatened(seat) ? press() : idle
      }
      case 'shield':
        return this.threatened(seat) || waited ? press() : idle
      default:
        return press()
    }
  }

  // Guarded, immune and spared cars, and assisted humans this opportunity
  // passes over.
  private botSkip(seat:number) {
    const views=this.views[seat]
    return (i:number)=>this.states[i].shield>0 || this.states[i].immune>0 || this.time<this.spareUntil[i] || views.get(i)===false
  }

  // One seeded roll per assisted human as it comes into any of the bot's
  // cones; the roll stands until it leaves them all.
  private watch(seat:number) {
    const views=this.views[seat]
    this.cars.forEach((car,i)=>{
      if(i===seat || !live(car) || car.bot || !car.assisted) return
      const only=(j:number)=>j!==i
      const seen=coneTarget(this.cars,seat,false,deckAim.reach,only)===i ||
        coneTarget(this.cars,seat,true,deckTime.botWake[1],only)===i || gatlingTarget(this.cars,seat,false,only)===i
      if(!seen) views.delete(i)
      else if(!views.has(i)) views.set(i,this.roll()<deckTime.botAssistedShare)
    })
  }

  private distance(a:number, b:number) {
    return Math.hypot(this.cars[a].x-this.cars[b].x,this.cars[a].z-this.cars[b].z)
  }

  // A pursuer in the rear cone at mine-dropping range.
  private inWake(seat:number, skip:(seat:number)=>boolean) {
    const behind=coneTarget(this.cars,seat,true,deckTime.botWake[1],skip)
    return behind>=0 && this.distance(seat,behind)>=deckTime.botWake[0]
  }

  // A homing rocket chasing this seat, or a rocket that passes within catch
  // range inside the next second.
  private threatened(seat:number) {
    const car=this.cars[seat]
    return this.shots.some(shot=>{
      if(shot.owner===seat) return false
      if(shot.kind==='homing' && shot.target===seat) return true
      if(shot.kind!=='bazooka') return false
      const rx=car.x-shot.x, rz=car.z-shot.z
      const t=clamp((rx*shot.dx+rz*shot.dz)/Math.max(shot.speed,1e-6),0,1)
      return Math.hypot(rx-shot.dx*shot.speed*t,rz-shot.dz*shot.speed*t)<=deckTime.rocketCatch
    })
  }
}
