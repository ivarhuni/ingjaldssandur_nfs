import { DeckItems, arenaDeck, coneTarget, deckTime, gatlingTarget, hitStrength, type DeckCar, type DeckSite } from './deck-items'
import { exposedSeat, itemKinds, poseFor, reactionSpec, type ItemHostEvent, type ItemKind, type ReactionClass,
  type ReactionPose } from './item-core'
import type { ArenaRound } from './arena-sim'
import type { Drive } from './types'

// Kassabíla Karmageddon consumes the shared item system (decision K9).
// DeckItems decides who holds, fires and is hit; this adapter turns its
// three host events into the round's own entry points (blast, shot and
// launch), so the town decides what breaks and what scores. Pure: no
// three.js and no DOM, so the round and its tests run headless.

// What each shared kind does on the town deck, or why it is not dealt.
// Every kind in item-core has a row; the test holds the map exhaustive.
export type ArenaItemEffect =
  | {deal:true, entries:readonly ('blast'|'shot'|'launch')[], does:string}
  | {deal:false, exclusion:string}
export const arenaItemEffects:Readonly<Record<ItemKind,ArenaItemEffect>> = {
  bazooka: {deal:true, entries:['launch','blast'],
    does:'Three rockets along the nose; each bursts on the first car, solid or taped crate it meets'},
  homing: {deal:true, entries:['launch','blast'],
    does:'One rocket that chases a car after a 1.25 s warning; a wall or crate in its way sets it off early'},
  gatling: {deal:true, entries:['shot','launch'],
    does:'A 1.2 s burst: every ball breaks the first taped crate on its line and pelts a car in the cone'},
  mine: {deal:true, entries:['blast','launch'],
    does:'Lobbed ahead or dropped behind; any car sets it off and the blast breaks what it reaches'},
  shockwave: {deal:true, entries:['blast','launch'],
    does:'A ring round the car after a short wind-up: breaks crates and pushes cars away'},
  shield: {deal:true, entries:[],
    does:'A 7 s bubble that soaks one blast or eight balls. The perfect block that sends a rocket back is not built'},
  turbo: {deal:true, entries:[],
    does:'A full boost tank held for 2.2 s, with a push along the nose'},
  ride: {deal:false, exclusion:'Rides back to the pack along a track; the deck has no track'},
  firework: {deal:false, exclusion:'Bursts over the race leader far ahead on a track; the deck has no leader to chase'},
  balebomb: {deal:false, exclusion:'Brekka home special: bowls down a lane of a track'},
  wave: {deal:false, exclusion:'Sæból home special: surfs along a track'},
  jet: {deal:false, exclusion:'Flugvöllur home special: a boost tuned to a straight'},
  egg: {deal:false, exclusion:'Rolls down a lane of a track and hatches for the next car on it'},
  slurry: {deal:false, exclusion:'Spreads over the lane behind; the deck has no lane'},
  waffle: {deal:false, exclusion:'Comes down over the next car on a track'},
  crane: {deal:false, exclusion:'Lifts the next car on a track so that others drive under it'},
  ram: {deal:false, exclusion:'Runs along a track from one car to the next'},
  jumper: {deal:false, exclusion:'The deck guards with its bubble'},
  umbrella: {deal:false, exclusion:'Guards the tail of a car on a track; the deck has every side'},
  balloon: {deal:false, exclusion:'The deck guards with its bubble'},
  elf: {deal:false, exclusion:'Drives through the others on a track'},
  geyser: {deal:false, exclusion:'Throws the car along a track'},
}
export const arenaItemDeck:readonly ItemKind[] = itemKinds.filter(kind=>arenaItemEffects[kind].deal)

export const arenaItemTuning = {
  // One rocket emptied the prototype yard (decision §1): blasts shrink here.
  blastScale:.75,
  // A ground prize is back this long after it is taken; an air drop later.
  groundRespawn:7, airRespawn:11,
  // Speed a car takes from a hit, m/s through ArenaRound.launch.
  launch:{wobble:0, bounce:14, spin:22, flip:30} as Readonly<Record<ReactionClass,number>>,
  // A pelt only nudges: no launch, no lost grip.
  pelt:1.6,
  // Spin rates in rad/s for the spin and flip classes.
  spin:{spin:3.6, flip:2.4},
  // Turbo: a push along the nose when it starts.
  turboPush:7,
  // Height a rocket flies at and the crate padding it meets.
  rocketHeight:.8, rocketPad:.3,
  // A person's seat is assisted, as a rookie's on the circuits: a held
  // prize fires on its own after the circuits' itemTime.autoUse, an aimed
  // kind only with a car in its cone. Any prize fires anyway once held
  // this long, so a child who only holds the gas keeps getting prizes.
  autoUse:4, autoAnyway:10,
  // Hvellur fires on its own with a car this close.
  autoNear:8,
  // A mine, and the reticle that shows where it lands, stop this far short
  // of the first solid on their line, so they stay on the deck.
  landMargin:1.2,
} as const

// A reaction the view draws: the class, the pose chosen from the item and
// the vehicle, and when it began on the round clock.
export interface ArenaReaction {kind:ReactionClass; pose:ReactionPose; soft:boolean; at:number}
// One host event with its round time and, for a blast, the units it broke.
export type ArenaItemEvent = ItemHostEvent & {id:number; at:number; broken:number}

const classOf = (strength:number):ReactionClass => {
  let best:ReactionClass='wobble'
  for(const kind of ['wobble','bounce','spin','flip'] as const) if(strength>=hitStrength[kind]-1e-9) best=kind
  return best
}

export interface ArenaItemsOptions {
  // Seats a person drives; every other seat is a bot.
  humans:readonly number[]
  // False is "Bumps only": no pickups at all.
  pickups:boolean
  seed?:number
  deck?:readonly ItemKind[]
  sites?:readonly DeckSite[]
  // A person's seat takes the assisted cone and bot rules unless false.
  assisted?:boolean
}

export class ArenaItems {
  readonly deck:DeckItems
  readonly reactions:(ArenaReaction|null)[]
  /** Recent host events, oldest first, for the view and its sounds. */
  readonly events:ArenaItemEvent[] = []
  readonly pickups:boolean
  private readonly humans:Set<number>
  private readonly cars:DeckCar[]
  /** Gatling balls each seat has fired, for the sounds. */
  readonly balls:Int32Array
  private readonly presses:{use:boolean, back:boolean, manual:boolean}[]
  private readonly pending:ItemHostEvent[] = []
  private readonly emit = (e:ItemHostEvent)=>{this.pending.push(e)}
  private readonly input = (seat:number)=>this.presses[seat]
  private readonly rank = (seat:number)=>this.round.place(seat)
  // Where each flying rocket was last frame, pooled by shot id (-1 free).
  private readonly trails:{id:number, x:number, z:number, seen:number}[] = []
  private readonly streams:{ticks:number, clock:number}[]
  private readonly turbo:Float64Array
  // Round time each person's prize became usable (NaN while none), the
  // draw it belongs to, and whether the automatic press was down.
  private readonly readyAt:Float64Array
  private readonly readyDraw:Int32Array
  private readonly autoDown:Uint8Array
  // One reused drive per seat with the boost held, so two people's Túrbó
  // never share an object.
  private readonly boosted:Drive[]
  private readonly mark = {x:0, z:0, locked:-1}
  private boundMine=0
  private frame=0
  private serial=0

  constructor(private readonly round:ArenaRound, opts:ArenaItemsOptions) {
    const seats=round.field.length
    this.pickups=opts.pickups
    this.humans=new Set(opts.humans)
    this.deck=new DeckItems({seats,seed:opts.seed ?? 624,deck:opts.deck ?? arenaItemDeck,
      blastScale:arenaItemTuning.blastScale,pickups:opts.pickups})
    const prizes=round.town?.plan.prizes ?? []
    this.deck.place(opts.sites ?? prizes.map((p,i)=>i%2 ?
      {x:p.x,z:p.z,drop:'air',respawn:arenaItemTuning.airRespawn} :
      {x:p.x,z:p.z,drop:'ground',respawn:arenaItemTuning.groundRespawn}))
    this.cars=round.field.map(d=>({x:d.x,z:d.z,yaw:d.yaw,speed:d.speed,bot:!this.humans.has(d.slot),
      // The town already steers a child's centred stick (townPad), so a
      // person's seat takes the assisted cone and the gentler bot rules.
      assisted:this.humans.has(d.slot) && opts.assisted!==false,active:true}))
    this.presses=round.field.map(()=>({use:false,back:false,manual:false}))
    this.reactions=round.field.map(()=>null)
    this.streams=round.field.map(()=>({ticks:0,clock:0}))
    this.turbo=new Float64Array(seats)
    this.balls=new Int32Array(seats)
    this.readyAt=new Float64Array(seats).fill(NaN)
    this.readyDraw=new Int32Array(seats)
    this.autoDown=new Uint8Array(seats)
    this.boosted=round.field.map(()=>({steer:0,throttle:0,brake:0,clutch:0,boost:true,handbrake:false,shiftUp:false,shiftDown:false,reset:false}))
  }

  /**
   * The person's drive for this frame: items read the circuit "Use item"
   * and "Aim behind" actions, never the ring's shift taps. Turbo holds
   * the boost; nothing else in a held item, a reveal or a hit changes it.
   */
  drive(seat:number, drive:Drive):Drive {
    const press=this.presses[seat]
    if(press) { press.use=press.manual=!!drive.item; press.back=!!drive.itemBack }
    if(!(this.deck.states[seat]?.turbo>0) || drive.boost) return drive
    // One object per seat, reused every frame: the drive with the boost held.
    const boosted=Object.assign(this.boosted[seat],drive)
    boosted.boost=true
    return boosted
  }

  /** Metres along a line from x/z to the first solid or wall, at most range. */
  reach(x:number, z:number, dx:number, dz:number, range:number) {
    const hit=this.round.town?.world.ray(x,z,dx,dz,range)
    return hit ? hit.distance : range
  }

  /**
   * The floor mark for a seat's aimed prize: DeckItems' reticle, with a free
   * aim or a mine's landing point stopped short of the first solid on its
   * line, as the mine itself is. One object, rewritten by every call.
   */
  reticle(seat:number):{x:number, z:number, locked:number}|undefined {
    const aim=this.deck.reticle(seat), car=this.cars[seat]
    if(!aim || !car) return undefined
    const mark=this.mark
    mark.x=aim.x; mark.z=aim.z; mark.locked=aim.locked
    if(aim.locked>=0 && this.deck.states[seat].held!=='mine') return mark
    this.shorten(mark,car.x,car.z)
    return mark
  }

  // Moves a point from x/z back along its line to just short of the first
  // solid or wall before it.
  private shorten(point:{x:number, z:number}, x:number, z:number) {
    const dx=point.x-x, dz=point.z-z, length=Math.hypot(dx,dz), margin=arenaItemTuning.landMargin
    if(length<1e-6) return
    const land=this.reach(x,z,dx/length,dz/length,length+margin)-margin
    if(land>=length) return
    const t=Math.max(0,land)/length
    point.x=x+dx*t
    point.z=z+dz*t
  }

  /** One frame after the round advanced. Items run only while it plays. */
  step(dt:number) {
    const round=this.round, town=round.town
    if(!town || round.done || round.time<=0 || !(dt>0)) return
    const field=round.field
    for(let i=0;i<field.length;i++) {
      const d=field[i], car=this.cars[i]
      car.x=d.x; car.z=d.z; car.yaw=d.yaw; car.speed=d.speed; car.active=!d.outUntil
    }
    for(let seat=0;seat<this.presses.length;seat++) this.autoPress(seat)
    this.deck.step(dt,this.cars,this.input,this.rank,this.emit)
    this.apply()
    this.land()
    this.detonate()
    this.apply()
    this.fireStreams(dt)
    this.runTurbo()
    for(let seat=0;seat<this.reactions.length;seat++) {
      const mark=this.reactions[seat]
      if(mark && round.time-mark.at>reactionSpec[mark.kind].pose+.5) this.reactions[seat]=null
    }
  }

  /** One host event, applied as if DeckItems had raised it this frame. */
  take(e:ItemHostEvent) {
    this.pending.push(e)
    this.apply()
  }

  // Each host event through the round's entry points, in the order DeckItems
  // raised them: a blast first, then the cars it reached.
  private apply() {
    const round=this.round
    let blast:{x:number, z:number}|undefined
    for(const e of this.pending) {
      let broken=0
      if(e.type==='blast') {
        // The round breaks every standing unit the circle meets; cars take
        // their own carHit from DeckItems, so the blast throws none here.
        broken=round.blast(e.x,e.z,e.radius,e.owner,0)
        blast=e
      } else if(e.type==='shot') {
        if(e.kind==='gatling') this.streams[e.owner]={ticks:deckTime.gatlingTicks,clock:0}
      } else this.hit(e.victim,e.owner,e.kind,e.strength,blast)
      this.log(e,broken)
    }
    this.pending.length=0
  }

  // An assisted person's held prize fires on its own after autoUse: an
  // aimed kind when a car is in its cone, a mine at a car ahead or behind,
  // Hvellur with a car close or a warning lit, the guard under a warning,
  // Túrbó at once; anything once held autoAnyway. Each firing is a fresh
  // press, down one frame and up the next, as a person's would be.
  private autoPress(seat:number) {
    const press=this.presses[seat], car=this.cars[seat], state=this.deck.states[seat]
    press.use=press.manual
    if(!car || car.bot || !car.assisted) return
    if(!state.held || state.rolling>0 || state.firing>0 || state.windup>0) {
      this.readyAt[seat]=NaN
      this.autoDown[seat]=0
      return
    }
    const time=this.round.time
    if(this.readyDraw[seat]!==state.draw || Number.isNaN(this.readyAt[seat])) {
      this.readyDraw[seat]=state.draw
      this.readyAt[seat]=time
    }
    const held=time-this.readyAt[seat]
    const back=held<arenaItemTuning.autoUse-1e-9 ? null :
      this.opportunity(seat,state.held,state.warning>0,held>=arenaItemTuning.autoAnyway-1e-9)
    if(back===null) { this.autoDown[seat]=0; return }
    const down=!this.autoDown[seat]
    this.autoDown[seat]=down ? 1 : 0
    if(down && !press.manual) { press.use=true; press.back=back }
  }

  // Whether to fire now, and aimed behind (true) or ahead (false); null waits.
  private opportunity(seat:number, kind:ItemKind, warned:boolean, anyway:boolean):boolean|null {
    const cars=this.cars
    switch(kind) {
      case 'bazooka': case 'homing':
        return coneTarget(cars,seat)>=0 || anyway ? false : null
      case 'gatling':
        return gatlingTarget(cars,seat)>=0 || anyway ? false : null
      case 'mine':
        if(coneTarget(cars,seat,true,deckTime.botWake[1])>=0) return true
        if(coneTarget(cars,seat,false,deckTime.mineThrow+deckTime.mineTrigger)>=0) return false
        return anyway ? true : null
      case 'shockwave': {
        const car=cars[seat]
        let near=warned || anyway
        for(let i=0;i<cars.length && !near;i++) {
          const other=cars[i]
          near=i!==seat && other.active!==false && Math.hypot(other.x-car.x,other.z-car.z)<=arenaItemTuning.autoNear
        }
        return near ? false : null
      }
      case 'shield':
        return warned || anyway ? false : null
      default:
        return false
    }
  }

  // A mine lands on the deck: a lob stops short of the first solid on its
  // line (it lands in front of a wall, never beyond it), and a mine dropped
  // behind a car backed against a wall is set down on this side of it.
  // DeckItems moves a lob at a fixed speed for a fixed time, so a shorter
  // lob is a slower one.
  private land() {
    const shots=this.deck.shots, field=this.round.field, margin=arenaItemTuning.landMargin
    for(let i=0;i<shots.length;i++) {
      const shot=shots[i]
      if(shot.kind!=='mine' || shot.id<=this.boundMine) continue
      this.boundMine=shot.id
      if(shot.phase==='lobbed') {
        const flight=shot.speed*shot.life
        const land=this.reach(shot.x,shot.z,shot.dx,shot.dz,flight+margin)-margin
        if(land<flight) shot.speed=Math.max(0,land)/shot.life
      } else {
        const car=field[shot.owner]
        if(car) this.shorten(shot,car.x,car.z)
      }
    }
  }

  private log(e:ItemHostEvent, broken:number) {
    this.events.push({...e,id:++this.serial,at:this.round.time,broken})
    if(this.events.length>96) this.events.shift()
  }

  private hit(victim:number, owner:number, kind:ItemKind, strength:number, from?:{x:number, z:number}) {
    const round=this.round, d=round.field[victim], by=round.field[owner]
    if(!d) return
    const reaction=classOf(strength)
    let dx=0, dz=0
    if(from) { dx=d.x-from.x; dz=d.z-from.z }
    if(Math.hypot(dx,dz)<.5 && by) { dx=d.x-by.x; dz=d.z-by.z }
    if(Math.hypot(dx,dz)<.5 && by) { dx=Math.sin(by.yaw); dz=-Math.cos(by.yaw) }
    const length=Math.hypot(dx,dz) || 1
    if(reaction==='wobble') {
      // A pelt nudges and wobbles; grip and steering stay.
      d.vx+=dx/length*arenaItemTuning.pelt
      d.vz+=dz/length*arenaItemTuning.pelt
      d.impact=Math.max(d.impact,.35)
    } else if(round.launch(victim,dx,dz,arenaItemTuning.launch[reaction],owner)) {
      const side=victim%2 ? 1 : -1
      if(reaction==='spin' || reaction==='flip') d.spin=side*arenaItemTuning.spin[reaction]
    }
    this.reactions[victim]={kind:reaction,pose:poseFor(kind,reaction,exposedSeat(d.car.id)),
      soft:this.cars[victim]?.assisted ?? false,at:round.time}
  }

  // A rocket meets the town before its reach ends: the first solid or
  // standing taped crate along the path it flew this frame sets it off
  // there. A blast breaks crates and never a solid. A rocket seen for the
  // first time left its car this frame, ahead of the nose (DeckItems'
  // rocketSpawn), so its first sweep starts at the owner's centre: a wall
  // or a bollard between the car and the spawn point still stops it.
  private detonate() {
    const town=this.round.town!, shots=this.deck.shots, field=this.round.field
    const {units}=town.breakables, height=arenaItemTuning.rocketHeight, pad=arenaItemTuning.rocketPad
    const frame=++this.frame
    for(let s=shots.length-1;s>=0;s--) {
      const shot=shots[s]
      if(shot.kind!=='bazooka' && shot.kind!=='homing') continue
      let trail=this.trail(shot.id)
      if(!trail) {
        const owner=field[shot.owner]
        trail=this.trail(-1) ?? this.trails[this.trails.push({id:-1,x:0,z:0,seen:0})-1]
        trail.id=shot.id
        trail.x=owner ? owner.x : shot.x
        trail.z=owner ? owner.z : shot.z
      }
      trail.seen=frame
      const fx=trail.x, fz=trail.z
      const sx=shot.x-fx, sz=shot.z-fz, span=Math.sqrt(sx*sx+sz*sz)
      trail.x=shot.x
      trail.z=shot.z
      if(span<1e-6) continue
      const ux=sx/span, uz=sz/span
      const wall=town.world.ray(fx,fz,ux,uz,span)
      let nearest=wall ? wall.distance : Infinity
      for(let i=0;i<units.length;i++) {
        const u=units[i]
        if(!town.breakables.standing(i) || height<u.y || height>=u.y+u.h) continue
        const t=slab(u.x-fx,u.z-fz,u.w/2+pad,u.d/2+pad,ux,uz)
        if(t>=0 && t<=span && t<nearest) nearest=t
      }
      if(nearest===Infinity) continue
      shot.x=fx+ux*nearest
      shot.z=fz+uz*nearest
      this.deck.detonate(shot.id,this.emit)
      trail.id=-1
    }
    for(let i=0;i<this.trails.length;i++) if(this.trails[i].seen!==frame) this.trails[i].id=-1
  }

  private trail(id:number) {
    for(let i=0;i<this.trails.length;i++) if(this.trails[i].id===id) return this.trails[i]
    return undefined
  }

  // Each gatling ball breaks the first standing crate on the muzzle line,
  // never through a solid (ArenaRound.shot), on the burst's 0.1 s ticks.
  private fireStreams(dt:number) {
    const round=this.round, shots=this.deck.shots
    for(let seat=0;seat<this.streams.length;seat++) {
      const stream=this.streams[seat]
      if(stream.ticks<=0) continue
      const d=round.field[seat]
      let line
      for(let i=0;i<shots.length && !line;i++) if(shots[i].owner===seat && shots[i].phase==='stream') line=shots[i]
      while(stream.ticks>0 && stream.clock<=1e-9) {
        stream.ticks--
        stream.clock+=deckTime.gatlingTick
        this.balls[seat]++
        const fx=Math.sin(d.yaw), fz=-Math.cos(d.yaw)
        const dx=line ? line.dx : fx, dz=line ? line.dz : fz
        const back=dx*fx+dz*fz<0
        round.shot(d.x+dx*1.2,d.z+dz*1.2,dx,dz,seat,deckTime.gatlingReach*(back ? deckTime.gatlingBack : 1))
      }
      stream.clock-=dt
    }
  }

  private runTurbo() {
    const round=this.round, states=this.deck.states
    for(let seat=0;seat<states.length;seat++) {
      const state=states[seat], d=round.field[seat]
      if(state.turbo>0) {
        if(!(this.turbo[seat]>0)) {
          d.vx+=Math.sin(d.yaw)*arenaItemTuning.turboPush
          d.vz-=Math.cos(d.yaw)*arenaItemTuning.turboPush
        }
        if(d.charge<1) d.charge=1
      }
      this.turbo[seat]=state.turbo
    }
  }
}

// Distance along a ray from the origin to an axis-aligned box centred at
// (cx, cz) with half sizes hx, hz; -1 when it misses or lies behind.
function slab(cx:number, cz:number, hx:number, hz:number, ux:number, uz:number) {
  let near=-Infinity, far=Infinity
  if(Math.abs(ux)<1e-12) { if(Math.abs(cx)>hx) return -1 }
  else {
    const a=(cx-hx)/ux, b=(cx+hx)/ux
    near=Math.max(near,Math.min(a,b))
    far=Math.min(far,Math.max(a,b))
  }
  if(Math.abs(uz)<1e-12) { if(Math.abs(cz)>hz) return -1 }
  else {
    const a=(cz-hz)/uz, b=(cz+hz)/uz
    near=Math.max(near,Math.min(a,b))
    far=Math.min(far,Math.max(a,b))
  }
  if(near>far || far<0) return -1
  return Math.max(0,near)
}
