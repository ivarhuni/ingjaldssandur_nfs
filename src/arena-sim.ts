import { cars, isTractor } from './cars'
import type { Trick } from './field'
import type { Car, Drive } from './types'
import { BreakLedger, Breakables, touchReach } from './arena-breakables'
import { ArenaWorld, loopPoint, penetration } from './arena-world'
import { loopLane, townPlan, type BoxShape, type TownPlan } from './arena-town-plan'

export const arenaRadius = 74
export const arenaDuration = 90
export const arenaReady = 3
export const arenaRate = 120
export const reentry = 1.38
export type { Trick }
export type Burst = {
  id:number, kind:Trick, slot:number, x:number, z:number, tx:number, tz:number, at:number
}
// Foam popper, bouncing bale and spinning tedder. The animation and the
// physical response share the same clock, including on a spectating client.
export const trickDelay = [.16, .32, .08] as const
export const trickCooldown = 5
export const foamRadius = 3.6
export const tedderRadius = 13
export const baleRadius = 7
const trickReach = [48, 36, tedderRadius] as const
const nextTrick = (n:Trick):Trick => n===2 ? 0 : n+1 as Trick
const burstLifetime = 1
const netLimit = (arenaRadius+4)*100
const dt = 1 / arenaRate
const tau = 2 * Math.PI
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max))
export const wrapHeading = (r: number) => r - tau * Math.floor((r + Math.PI) / tau)
const stockBots: Car['id'][] = ['massey-rod', 'lancer', 'volvo', 'massey-rally', 'legacy01', 'cx3', 'corolla']

/**
 * The two arena layouts: Hringurinn, the open ring with ring-outs, and
 * Kassaveisla in the walled crate town. A LAN room always plays the ring
 * until the town has its own protocol (guard G6); locally the town is the
 * default (owner decision D3).
 */
export type ArenaLayout = 'ring' | 'town'
export const arenaLayouts: readonly ArenaLayout[] = ['town', 'ring']
export function arenaLayout(requested: ArenaLayout | undefined, lan: boolean): ArenaLayout {
  return lan ? 'ring' : requested ?? 'town'
}
/** Kassaveisla points: every unit broken, and a bonus for each tower toppled. */
export const unitPoints = 50
export const towerPoints = 250
/** A solid met faster than this flashes and sounds; a resting push does not. */
export const solidHitSpeed = 1.5
/** Kassaveisla gravity for cars in the air, m/s². Snappier than real, like the race jumps. */
export const townGravity = 24
/** Cars whose heights differ by more than this, or with either in the air, never touch. */
export const contactHeight = 1.2
/**
 * The keep is the castle's crown. From half time, once a driver's first
 * four G4 tower shapes are full (keepReady towers), toppling it fills the
 * last one: the tower count rises to keepTowers. Both are steps of
 * townTowerSteps in src/arena-guidance.ts. Otherwise it counts as any
 * other tower, so the goal still lasts the round (review B1). Before half
 * time the count stops one short of keepTowers, so the last shape never
 * fills in the first 45 s.
 */
export const keepReady = 22, keepTowers = 34
/**
 * The loop takes a car heading in at loopEntry m/s or faster. The ride is
 * on rails: it slows with height at half gravity, never below loopCrawl,
 * and always goes round.
 */
export const loopEntry = 12, loopCrawl = 8
/**
 * A finished stunt scores through the chain, like a bump: the big jump
 * once landed after a flight over the castle, a loop once round, a spring
 * hop once it lands on the loft. Each has its own value, so the HUD names it.
 */
export const stuntPoints = { jump: 300, loop: 400, spring: 200 } as const
/** A big jump counts when its flight peaks above this, in metres: over the keep. */
export const jumpPeak = 3.3
/** Most a town car is moved apart from another in one tick; deeper overlaps part over a few ticks. */
export const townPart = .3
/** Goal codes at or below this are stunt pads: stuntGoal - k drives pad k of the plan. */
const stuntGoal = -100
/** Metres of straight run-up a stunt is lined up on before its pad. */
const stuntRun = 5
/** Seconds after a stunt before another one pulls, for a bot and for the centred-stick assist, and when the assist's first ones may. */
const stuntRest = { bot: 25, assist: 25, open: 6 }
/** How hard a stunt pulls against the nearest crate, in metres of path: base, per second of hunger, most, and the share for a spring pad. */
const stuntPull = { base: 10, rate: .8, most: 40, spring: .45, fresh: 20, keep: 30 }

/** Anything the centred-stick assist may steer towards. */
type Aim = { x:number, z:number, vx:number, vz:number, outUntil:number, readonly radial:number }

export function arenaRoster(players: readonly Car['id'][]) {
  const roster = players.slice(0, 8)
  if (!roster.length) roster.push('cx30')
  for (const car of stockBots) {
    if (roster.length >= 6) break
    if (!roster.includes(car)) roster.push(car)
  }
  return roster.map(id => cars.find(car => car.id === id) ?? cars[0])
}

export class ArenaDriver {
  x=0; z=0; vx=0; vz=0; yaw=0; spin=0
  steer=0; brake=false; boosting=false; charge=1
  score=0; chain=0; chainUntil=0; award=0; shoves=0
  impact=0; shoveUntil=0; lastBumper=-1; outUntil=0; resetReady=0
  trick:Trick
  readyAt=0
  /** Kassaveisla: units broken and towers toppled, credited to this driver. */
  units=0; towers=0; keeps=0
  /**
   * Kassaveisla height: metres above the deck, vertical speed, in the air,
   * and the body's pitch (nose up) and roll (right side up) in radians for
   * presentation. Always zero in the ring.
   */
  y=0; vy=0; air=false; pitch=0; roll=0
  /** Kassaveisla loop ride: on the rails, angle round, entry speed, lane offset, and loops completed. */
  looping=false; loopAngle=0; loopSpeed=0; loopSide=0; loops=0
  /** Round time the last loop ride ended, for the trackside camera. */
  loopOut=-Infinity
  /**
   * Kassaveisla stunts: the stunt a pad has armed (1 big jump, 2 spring
   * hop) and the flight's peak, stunts finished, and the round time of
   * the last one, which bots and the assist count their appetite from.
   */
  stunt=0; peak=0; stunts=0; stuntAt=0; jumps=0
  // Town bot state: the unit (>= 0) or rival (-2-slot) it is heading for.
  goal=-1; goalUntil=0; avoid=-1; avoidUntil=0; backUntil=0; backSteer=1; detour=0; detourUntil=0
  anchorX=0; anchorZ=0; anchorAt=0; escapes=0; escapeUntil=0
  private readonly pad: Drive = {
    steer:0, throttle:0, brake:0, handbrake:false, boost:false,
    shiftUp:false, shiftDown:false, reset:false, clutch:0,
  }
  readonly radius: number
  readonly mass: number
  constructor(readonly car: Car, readonly slot: number) {
    this.trick = slot%3 as Trick
    this.radius = isTractor(car) ? 1.22 : 1.03
    this.mass = isTractor(car) ? 1.12 : 1
  }
  get speed() { return this.vx * Math.sin(this.yaw) - this.vz * Math.cos(this.yaw) }
  get radial() { return Math.hypot(this.x,this.z) }

  ai(field: ArenaDriver[], time: number) {
    const pad = this.pad
    const pace = Math.max(0,this.speed)
    const forwardX = Math.sin(this.yaw), forwardZ = -Math.cos(this.yaw)
    const aim = Math.sin(time*1.1+this.slot*5.6)
    // Prefer drivers already in view. Aim ahead of a moving car, but let a
    // good dodge beat a committed sprint in the last few metres.
    let x = -this.x, z = -this.z, best = Infinity
    for (const other of field) {
      if (other === this || other.outUntil) continue
      const dx = other.x - this.x, dz = other.z - this.z
      const d = Math.hypot(dx,dz)
      const dot = (dx*forwardX+dz*forwardZ)/Math.max(d,.1)
      const cost = d + (1-dot)*12 + Math.sin(this.slot*3.5+other.slot*4.1)*3.2
      if (cost < best) {
        best = cost
        const lead = Math.min(.65,d*.019)
        x=dx+other.vx*lead
        z=dz+other.vz*lead
      }
    }
    const radial = this.radial
    const leaving = (forwardX*this.x+forwardZ*this.z)/Math.max(radial,.1)
    const outside = radial + pace*Math.max(0,leaving)*.65 > arenaRadius-4
    if (outside) { x=-this.x; z=-this.z }
    else if (aim>.57) {
      // Leave room to line up a hit. Drivers peel off in sequence to
      // circle away from a scrum before rejoining from another angle.
      x=Math.sin(this.slot*2+time*.14)*arenaRadius*.61-this.x
      z=Math.cos(this.slot*2+time*.14)*arenaRadius*.61-this.z
    }
    const error = wrapHeading(Math.atan2(x,-z)-this.yaw+.24*aim)
    const turn = Math.abs(error)
    pad.steer = clamp(1.9*error, -1, 1)
    const target = turn>.9 ? 7 : turn>.38 ? 13 : 17+this.slot*.45+aim*1.4
    pad.brake = pace > target+1 ? .72 : 0
    pad.throttle = pad.brake ? 0 : pace<target ? .85 : .33
    pad.handbrake = turn>1.45 && pace>8
    pad.boost = !outside && turn<.21 && best>12 && best<55 && this.charge>.55 && aim<-.55
    // The pack gets staggered chances to use its powers. A driver hanging
    // back at the rim still comes in to play instead of spamming the centre.
    pad.shiftUp = time>1.6+this.slot*.34 && time>=this.readyAt && time>this.shoveUntil &&
      !outside && (this.trick===2 || turn<.4) && aim<-.15
    return pad
  }

  // Kassaveisla bot: head for the best standing unit or a nearby rival,
  // steer round solids, and back off a wall or a pile it cannot push.
  townAi(town:TownField, field:readonly ArenaDriver[], time:number, assisted=false) {
    const pad=this.pad
    pad.shiftUp=pad.shiftDown=pad.reset=pad.handbrake=pad.boost=false
    const pace=this.speed
    if(time<this.backUntil) {
      // Straight out of a pocket first, then swing the nose round.
      pad.throttle=0
      pad.brake=1
      pad.steer=time<this.backUntil-.4 ? 0 : this.backSteer
      return pad
    }
    if(this.backUntil) {
      // Backed out: measure progress from here, once the car has had time
      // to stop and pull away, or it would only ever back out again.
      this.backUntil=0
      this.anchorX=this.x
      this.anchorZ=this.z
      this.anchorAt=time+.4
    }
    // Progress, not speed: a car rocking against a solid still has speed.
    if(Math.hypot(this.x-this.anchorX,this.z-this.anchorZ)>2.5) {
      this.anchorX=this.x
      this.anchorZ=this.z
      this.anchorAt=time
      this.escapes=0
    }
    if(time-this.anchorAt>.7 && time>=this.escapeUntil) {
      // Pinned: give up on this target for a while and get clear. If one
      // way out fails, the next try takes the other.
      this.avoid=this.goal
      this.avoidUntil=time+4
      // Each way out is measured from where it starts.
      this.anchorX=this.x
      this.anchorZ=this.z
      this.anchorAt=time
      const back=!town.blocked(this.x,this.z,this.yaw+Math.PI,3,this.radius)
      this.escapeUntil=time+1
      // Out to the open lane round the castle, not into its middle.
      const centre=townLane(this.x,this.z)
      const forward=!town.blocked(this.x,this.z,centre,3,this.radius)
      if(back && (this.escapes++%2===0 || !forward)) {
        // Reversing turns the nose the other way: swing it to the middle.
        const home=wrapHeading(centre-this.yaw)
        this.backSteer=Math.abs(home)<.3 ? ((this.slot+Math.floor(time*1.7))%2 ? 1 : -1) : home>0 ? -1 : 1
        this.backUntil=time+1
        this.goalUntil=0
        pad.throttle=0
        pad.brake=1
        pad.steer=0
        return pad
      }
      // Drive out towards the middle.
      this.goal=-1
      this.goalUntil=time+1
    }
    if(time>=this.goalUntil || this.goal!==-1 && !town.valid(this.goal,field)) {
      if(this.goal<=stuntGoal) {
        // A stunt not taken in its time is left alone for a while.
        this.avoid=this.goal
        this.avoidUntil=time+6
      } else if(time>=this.avoidUntil) this.avoid=-1
      this.goal=town.choose(this,field,time,assisted)
      // A stunt, once picked, is driven until taken or given up as pinned.
      this.goalUntil=time+(this.goal<=stuntGoal ? (assisted ? 5 : 8) : .45+.25*((this.slot*7+Math.floor(time))%3))
    }
    if(this.goal<=stuntGoal) {
      const stunt=this.stuntAim(town,time)
      if(stunt) return stunt
    }
    const lane=18/Math.max(1,Math.hypot(this.x,this.z))-1
    let tx=this.x*lane, tz=this.z*lane
    if(this.goal>=0) { tx=town.units[this.goal].x-this.x; tz=town.units[this.goal].z-this.z }
    else if(this.goal<=-2 && this.goal>stuntGoal) {
      const rival=field[-this.goal-2]
      const lead=Math.min(.5,Math.hypot(rival.x-this.x,rival.z-this.z)*.02)
      tx=rival.x+rival.vx*lead-this.x
      tz=rival.z+rival.vz*lead-this.z
    }
    if(this.goal<=stuntGoal) {
      // A stunt's run-up out of sight: follow the grid there.
      const p=town.world.pads[stuntGoal-this.goal], run=p.hz+stuntRun
      tx=p.x-Math.sin(p.yaw)*(run+3)-this.x; tz=p.z-Math.cos(p.yaw)*(run+3)-this.z
    }
    let distance=Math.hypot(tx,tz)
    const route=this.goal>=0 ? town.units[this.goal].site : this.goal<=stuntGoal ? town.stuntField(stuntGoal-this.goal) : -1
    if(route>=0 && distance>3 && town.blocked(this.x,this.z,Math.atan2(tx,-tz),Math.min(distance,30),this.radius)) {
      // No clear line: follow the grid round whatever is in the way.
      const via=town.waypoint(route,this.x,this.z)
      if(via) { tx=via.x-this.x; tz=via.z-this.z; distance=Math.max(distance,Math.hypot(tx,tz)) }
    }
    let heading=Math.atan2(tx,-tz)
    if(time>=this.detourUntil) {
      // Look ahead along the line to the target and swing round a solid.
      this.detour=0
      const look=Math.min(distance,3+Math.max(0,pace)*.75)
      if(town.blocked(this.x,this.z,heading,look,this.radius)) {
        const side=this.slot%2 ? 1 : -1
        for(const turn of [.45,-.45,.9,-.9,1.4,-1.4]) {
          if(!town.blocked(this.x,this.z,heading+turn*side,look,this.radius)) { this.detour=turn*side; break }
        }
        this.detourUntil=time+.25
      }
    }
    heading+=this.detour
    const error=wrapHeading(heading-this.yaw)
    const turn=Math.abs(error)
    pad.steer=clamp(1.9*error,-1,1)
    // Bots cruise well below the ring's pace, so a child keeps up.
    const target=turn>.9 ? 6 : turn>.38 ? 9 : 11.5+this.slot*.4
    pad.brake=pace>target+1 ? .72 : 0
    pad.throttle=pad.brake ? 0 : pace<target ? .9 : .35
    // The handbrake also swings a car round on the spot out of a corner.
    pad.handbrake=turn>1.45 && pace>8 || turn>.7 && Math.abs(pace)<2
    pad.boost=turn<.2 && distance>18 && this.charge>.6 && Math.sin(time*.9+this.slot*2.3)<-.4
    return pad
  }

  // Drive a stunt on purpose: round to its run-up, then straight along the
  // pad's centre line at full throttle; the pad does the rest. Undefined
  // while the car is still finding its way to the run-up.
  private stuntAim(town:TownField, time:number) {
    const pad=this.pad, k=stuntGoal-this.goal, p=town.world.pads[k]
    const ux=Math.sin(p.yaw), uz=Math.cos(p.yaw)
    const dx=this.x-p.x, dz=this.z-p.z, along=dx*ux+dz*uz, side=dx*uz-dz*ux
    if(this.air || this.looping || along>p.hz && Math.abs(side)<p.hx+1 && this.y<.05) {
      // Taken, or driven past: pick again, and rest before the next one.
      this.goal=-1
      this.goalUntil=0
      this.stuntAt=time
      return undefined
    }
    const facing=Math.sin(this.yaw)*ux-Math.cos(this.yaw)*uz
    const run=p.hz+stuntRun, pace=this.speed
    let tx:number, tz:number
    // Behind the pad and heading its way, merge onto its centre line by
    // pursuing a point ahead on it; on the pad or the ramp, hold the line.
    const merging=(along<-p.hz-.5 ? facing>.2 && Math.abs(side)<6-along*.5 : facing>.5 && Math.abs(side)<p.hx+.6)
    const lined=merging && Math.abs(side)<p.hx+.6 && facing>.75
    if(merging) {
      const ahead=Math.min(along+5+Math.max(0,pace)*.3,p.hz+8)
      tx=p.x+ux*ahead; tz=p.z+uz*ahead
    } else {
      // Round to well behind the run-up, the long way if it is not in sight.
      tx=p.x-ux*(run+3); tz=p.z-uz*(run+3)
      if(Math.hypot(tx-this.x,tz-this.z)<2.5) { tx=p.x; tz=p.z }
      else if(town.blocked(this.x,this.z,Math.atan2(tx-this.x,-(tz-this.z)),Math.min(30,Math.hypot(tx-this.x,tz-this.z)),this.radius)) return undefined
    }
    const error=wrapHeading(Math.atan2(tx-this.x,-(tz-this.z))-this.yaw)
    pad.steer=clamp(1.9*error,-1,1)
    // Lined up, it is all gas: the pad and the ramp want speed.
    const turn=Math.abs(error), target=lined ? Infinity : turn>.9 ? 6 : turn>.38 ? 9 : 14
    pad.brake=pace>target+1 ? .72 : 0
    pad.throttle=pad.brake ? 0 : 1
    pad.handbrake=turn>1.45 && pace>8
    pad.boost=false
    return pad
  }

  move(input: Drive, time:number, humans: readonly Aim[] | undefined, rim=true) {
    const fx = Math.sin(this.yaw), fz = -Math.cos(this.yaw)
    let speed = fx*this.vx + fz*this.vz
    let lateral = -fz*this.vx + fx*this.vz
    const radial = this.radial
    let steer = clamp(input.steer,-1,1)
    let brake = clamp(input.brake,0,1)
    const throttle = clamp(input.throttle,0,1)
    const shoved = time < this.shoveUntil
    if (humans && !shoved && throttle>.1 && speed>=0 && Math.abs(steer)<.12 && !input.handbrake) {
      // Soft steering help when the stick is centred. Keep aiming through a
      // close pass rather than abruptly following a car over the edge.
      let best=Infinity, nudge=0
      for(const b of humans) {
        if(b===this || b.outUntil || b.radial>arenaRadius-3) continue
        const x=b.x-this.x+b.vx*.15, z=b.z-this.z+b.vz*.15
        const ahead=x*fx+z*fz
        if(ahead<2) continue
        const turn=wrapHeading(Math.atan2(x,-z)-this.yaw)
        const cost=ahead+Math.abs(turn)*12
        if(Math.abs(turn)<.62 && cost<best) { best=cost; nudge=clamp(turn*1.8,-.65,.65) }
      }
      steer=nudge
    }
    if (rim && humans && !shoved && radial>arenaRadius*.55 && speed>0 && Math.abs(input.steer)<.28) {
      // A child can hold the gas and still turn back into the action.
      // Steering deliberately overrides the guard, as does a rival's push.
      const toward = wrapHeading(Math.atan2(-this.x,this.z)-this.yaw)
      if (Math.abs(toward)>1.25 && radial+speed*.62>arenaRadius-4) {
        steer = Math.sign(toward)
        if (speed>8) brake=1
      }
    }
    this.steer += (steer-this.steer)*.119
    this.boosting = input.boost && throttle>.15 && brake<.1 && !shoved && this.charge>0
    if (this.boosting) this.charge=Math.max(0,this.charge-dt*.61)
    else if (!input.boost || this.charge>0) this.charge=Math.min(1,this.charge+dt*.115)
    this.brake = brake>.1 || input.handbrake
    const power = this.car.acceleration*.8+7.4
    const ceiling = this.boosting ? 36 : 26
    const grip = shoved ? .1 : 1
    if (brake>.05) {
      if (speed > -9) speed=Math.max(-9,speed-dt*(speed>0?30:12)*brake*grip)
    } else if (speed<ceiling && throttle) {
      speed=Math.min(ceiling, speed+dt*throttle*(power+(this.boosting?19:0))*grip)
    }
    speed *= 1-dt*(input.handbrake ? 1.32 : throttle || brake ? .12 : .68)*grip
    lateral *= 1-dt*(shoved ? 1.1 : input.handbrake ? 2.65 : 6.8)
    const steering = this.steer * (speed<-.5?-1:1) * (input.handbrake?3.15:2.42) *
      clamp(Math.abs(speed)*.16+.43,.43,1) * (shoved?.3:1)
    this.yaw = wrapHeading(this.yaw + (steering + this.spin) * dt)
    this.spin *= .968
    const nx = Math.sin(this.yaw), nz = -Math.cos(this.yaw)
    const hold = shoved ? 1 : input.handbrake ? .78 : .25
    const dx = nx+(fx-nx)*hold, dz = nz+(fz-nz)*hold
    this.vx = dx*speed-dz*lateral
    this.vz = dz*speed+dx*lateral
    this.x += this.vx*dt
    this.z += this.vz*dt
  }
}

/** Heading from x/z to the nearest point of the open lane 18 m round the castle. */
function townLane(x:number, z:number) {
  const k=18/Math.max(1,Math.hypot(x,z))-1
  return Math.atan2(x*k,-z*k)
}

// A coarse grid of 2 m cells over the town, and for every restock site the
// number of steps from each free cell to the ring around it, so a bot can
// find its way round a solid instead of pushing into a corner.
const navCell=2, unreachable=65535
type Nav = { n:number, origin:number, free:Uint8Array, fields:Uint16Array[] }
const navs=new WeakMap<TownPlan,Nav>()
function townNav(plan:TownPlan, world:ArenaWorld, breakables:Breakables):Nav {
  const cached=navs.get(plan)
  if(cached) return cached
  const origin=-(plan.apothem+2), n=Math.ceil(-2*origin/navCell)
  const centre=(i:number)=>origin+(i+.5)*navCell
  const free=new Uint8Array(n*n)
  // Raised surfaces count as blocked: bots plan on the deck and reach the
  // jump only through its pads.
  for(let iz=0;iz<n;iz++) for(let ix=0;ix<n;ix++) free[iz*n+ix]=world.open(centre(ix),centre(iz),1.1) ? 1 : 0
  const queue=new Int32Array(n*n)
  // One field per restock site, then one per pad: to the start of its run-up.
  const goals=[...breakables.sites.map((site,s)=>{ const e=breakables.extent(s); return {x:site.x,z:site.z,hx:e.hx+1.6,hz:e.hz+1.6} }),
    ...plan.pads.map(p=>{ const run=p.hz+stuntRun; return {x:p.x-Math.sin(p.yaw)*run,z:p.z-Math.cos(p.yaw)*run,hx:1.5,hz:1.5} })]
  const fields=goals.map(goal=>{
    const field=new Uint16Array(n*n).fill(unreachable)
    let head=0, tail=0
    for(let iz=0;iz<n;iz++) for(let ix=0;ix<n;ix++) {
      const c=iz*n+ix
      if(free[c] && Math.abs(centre(ix)-goal.x)<=goal.hx && Math.abs(centre(iz)-goal.z)<=goal.hz) {
        field[c]=0
        queue[tail++]=c
      }
    }
    while(head<tail) {
      const c=queue[head++], ix=c%n, iz=(c-ix)/n
      for(let dz=-1;dz<=1;dz++) for(let dx=-1;dx<=1;dx++) {
        const x=ix+dx, z=iz+dz
        if((!dx && !dz) || x<0 || z<0 || x>=n || z>=n) continue
        const next=z*n+x
        // A diagonal step may not cut the corner of a blocked cell.
        if(!free[next] || field[next]!==unreachable || (dx && dz && (!free[iz*n+x] || !free[z*n+ix]))) continue
        field[next]=field[c]+1
        queue[tail++]=next
      }
    }
    return field
  })
  const nav={n,origin,free,fields}
  navs.set(plan,nav)
  return nav
}

export type SolidHit = { id:number, tick:number, slot:number, solid:string, speed:number }
type SolidBounds = { x:number, z:number, c:number, s:number, hx:number, hz:number, r:number, circle:boolean }

/**
 * Kassaborgin as one round sees it: the walls and solids, the breakable
 * units with their scoring ledger, and the helpers bots and the centred
 * stick use to find something yellow. Pure and seeded, like the ring.
 */
export class TownField {
  readonly world: ArenaWorld
  readonly breakables: Breakables
  readonly ledger: BreakLedger
  readonly units: Breakables['units']
  /** Next town event the round has not scored yet. */
  cursor=1
  /** Recent solid hits, oldest first; presentation reads those after its last id. */
  readonly hits: SolidHit[]=[]
  private serial=0
  /** Units whose base a grounded car can reach. */
  private readonly reachable: number[]=[]
  private readonly boxes: BoxShape[]
  private readonly solids: SolidBounds[]
  private readonly normals: {x:number,z:number}[]
  private readonly apothem: number
  private readonly nav: Nav
  /** Site index of the castle keep, or -1. */
  private readonly keep: number
  constructor(readonly plan:TownPlan=townPlan, readonly seed=0) {
    this.keep=plan.sites.findIndex(s=>s.id==='castle-keep')
    this.world=new ArenaWorld(plan)
    this.breakables=new Breakables(plan,arenaRate)
    this.nav=townNav(plan,this.world,this.breakables)
    this.units=this.breakables.units
    this.ledger=new BreakLedger(this.units.length)
    this.apothem=plan.apothem
    this.normals=Array.from({length:8},(_,n)=>({x:Math.cos(n*tau/8),z:Math.sin(n*tau/8)}))
    this.boxes=this.units.map(u=>({kind:'box',x:u.x,z:u.z,hx:u.w/2,hz:u.d/2,yaw:0,height:u.h}))
    // Hoops hang over the jump: they are for cars in the air, not a goal to chase.
    this.units.forEach((u,i)=>{ if(u.y<touchReach && plan.sites[u.site].kind!=='hoop') this.reachable.push(i) })
    // Bots steer round the raised set-pieces as round solids; they drive
    // straight across the turntable and the quarter-pipes.
    this.solids=[...this.world.solids,...this.world.surfaces.filter(s=>!s.open).map(s=>s.shape)].map(s=>s.kind==='circle'
      ? {x:s.x,z:s.z,c:1,s:0,hx:s.r,hz:s.r,r:s.r,circle:true}
      : {x:s.x,z:s.z,c:Math.cos(s.yaw),s:Math.sin(s.yaw),hx:s.hx,hz:s.hz,r:Math.hypot(s.hx,s.hz),circle:false})
  }
  /** Start pose of a slot: spread over the plan's eight, each facing a castle tower (G3). */
  start(slot:number, drivers:number) {
    return this.plan.starts[Math.round(slot*this.plan.starts.length/Math.max(1,drivers))%this.plan.starts.length]
  }
  /** The start pose farthest from every other car, for a reset. */
  respawn(d:ArenaDriver, field:readonly ArenaDriver[]) {
    let best=this.plan.starts[0], room=-1
    for(const s of this.plan.starts) {
      let nearest=Infinity
      for(const b of field) if(b!==d) nearest=Math.min(nearest,Math.hypot(s.x-b.x-b.vx*.21,s.z-b.z-b.vz*.21))
      if(nearest>room) { room=nearest; best=s }
    }
    return best
  }
  private cell(x:number, z:number) {
    const {n,origin}=this.nav
    const ix=clamp(Math.floor((x-origin)/navCell),0,n-1), iz=clamp(Math.floor((z-origin)/navCell),0,n-1)
    return iz*n+ix
  }
  /** Nav field of pad k's run-up, for steps and waypoint. */
  stuntField(k:number) { return this.breakables.sites.length+k }
  /** Steps from x/z to the ring round a site (or a stunt field), or unreachable. */
  steps(site:number, x:number, z:number) {
    const field=this.nav.fields[site], c=this.cell(x,z)
    if(this.nav.free[c]) return field[c]
    let best=unreachable
    const {n}=this.nav, ix=c%n, iz=(c-ix)/n
    for(let dz=-1;dz<=1;dz++) for(let dx=-1;dx<=1;dx++) {
      const x2=ix+dx, z2=iz+dz
      if(x2>=0 && z2>=0 && x2<n && z2<n) best=Math.min(best,field[z2*n+x2])
    }
    return best
  }
  /** A waypoint a few cells along the way to a site, or undefined when unreachable. */
  waypoint(site:number, x:number, z:number) {
    const {n,origin}=this.nav, field=this.nav.fields[site]
    let c=this.cell(x,z)
    for(let k=0;k<3;k++) {
      const ix=c%n, iz=(c-ix)/n
      let next=c, best=this.nav.free[c] ? field[c] : unreachable
      for(let dz=-1;dz<=1;dz++) for(let dx=-1;dx<=1;dx++) {
        const x2=ix+dx, z2=iz+dz
        if(x2<0 || z2<0 || x2>=n || z2>=n) continue
        const v=field[z2*n+x2]
        if(v<best) { best=v; next=z2*n+x2 }
      }
      if(best===unreachable) return undefined
      if(next===c) break
      c=next
    }
    const ix=c%n, iz=(c-ix)/n
    return {x:origin+(ix+.5)*navCell, z:origin+(iz+.5)*navCell}
  }
  hit(tick:number, slot:number, solid:string, speed:number) {
    this.hits.push({id:++this.serial,tick,slot,solid,speed})
    if(this.hits.length>64) this.hits.shift()
  }
  valid(goal:number, field:readonly ArenaDriver[]) {
    if(goal>=0) return this.breakables.standing(goal)
    if(goal<=stuntGoal) return true
    return goal<=-2 && !!field[-goal-2]
  }
  /**
   * Best target for a bot: value over distance. A unit in view scores best,
   * a unit behind a solid is a poor choice, and a rival is worth a detour
   * only when close and ahead.
   */
  choose(d:ArenaDriver, field:readonly ArenaDriver[], time:number, assisted=false) {
    const fx=Math.sin(d.yaw), fz=-Math.cos(d.yaw)
    const picks=[-1,-1,-1], costs=[Infinity,Infinity,Infinity]
    const avoid=d.avoid>=0 ? this.units[d.avoid].site : -1
    for(const i of this.reachable) {
      if(!this.breakables.standing(i) || this.units[i].site===avoid) continue
      const u=this.units[i], dx=u.x-d.x, dz=u.z-d.z, distance=Math.hypot(dx,dz)
      const steps=this.steps(u.site,d.x,d.z)
      if(steps===unreachable) continue
      const view=(dx*fx+dz*fz)/Math.max(distance,.1)
      // The assist goes for what is in front; bots vary their picks.
      // A bot keeps its current pick unless another is clearly better, so it
      // never circles between two.
      const cost=Math.max(distance,steps*navCell)+(1-view)*9+(assisted ? 0 : Math.sin(d.slot*3.7+u.site*1.31+this.seed*.917)*4-(i===d.goal ? 3 : 0))
      for(let k=0;k<3;k++) if(cost<costs[k]) {
        for(let m=2;m>k;m--) { costs[m]=costs[m-1]; picks[m]=picks[m-1] }
        costs[k]=cost; picks[k]=i
        break
      }
    }
    let goal=-1, best=Infinity
    for(let k=0;k<3;k++) {
      const i=picks[k]
      if(i<0) continue
      const u=this.units[i], dx=u.x-d.x, dz=u.z-d.z, distance=Math.hypot(dx,dz)
      const wall=distance>.5 ? this.world.ray(d.x,d.z,dx/distance,dz/distance,distance) : null
      const cost=costs[k]+(wall && wall.distance<distance-.8 ? 30 : 0)
      if(cost<best) { best=cost; goal=i }
    }
    // A stunt pulls harder the longer a driver has gone without one: the
    // big jump and the loop most, a spring hop less. The assist rests less
    // between stunts than a bot, so a child on the gas alone flies too.
    const hunger=time-d.stuntAt-(assisted ? stuntRest.assist : stuntRest.bot), opened=time>stuntRest.open
    // From half time with four shapes full, the assist flies for the keep:
    // it fills the last shape (G4).
    const keep=assisted && d.towers>keepReady && time>=arenaDuration/2-2 && this.keep>=0 && this.breakables.siteState(this.keep)==='standing'
    for(let k=0;k<this.world.pads.length;k++) {
      const p=this.world.pads[k], jump=p.setPiece==='big-jump', loop=p.setPiece==='loop'
      // The assist goes once for each of the jump and the loop it has not
      // done this round. Bots lean to the loop, so the keep is not always
      // down before a child gets there.
      const fresh=assisted && opened && (jump ? !d.jumps : loop && !d.loops)
      const weight=p.lift ? stuntPull.spring : loop ? (assisted ? 1.2 : 1.3) : assisted ? 1 : .4
      const pull=(hunger>0 ? Math.min(stuntPull.most,stuntPull.base+hunger*stuntPull.rate)*weight : 0)+(fresh ? stuntPull.fresh : 0)+
        (keep && jump ? stuntPull.keep : 0)
      if(pull<=0 || d.avoid===stuntGoal-k) continue
      const ux=Math.sin(p.yaw), uz=Math.cos(p.yaw), ox=d.x-p.x, oz=d.z-p.z, behind=-(ox*ux+oz*uz), heading=fx*ux+fz*uz
      // The assist cannot brake for a child on the gas: it takes a stunt
      // only from behind the pad and already heading its way. The loop,
      // tucked in a corner, gets a wider window than the jump.
      if(assisted && (behind<p.hz+2 || heading<(loop ? -.2 : .35) || Math.abs(ox*uz-oz*ux)>(loop ? 6+behind*.9 : 3+behind*.45))) continue
      const steps=this.steps(this.stuntField(k),d.x,d.z)
      if(steps===unreachable) continue
      const run=p.hz+stuntRun, dx=p.x-ux*run-d.x, dz=p.z-uz*run-d.z, distance=Math.hypot(dx,dz)
      const view=(dx*fx+dz*fz)/Math.max(distance,.1)
      // Better when already heading the pad's way: less turning to line up.
      const cost=Math.max(distance,steps*navCell)+(1-view)*9+(1-heading)*(assisted ? 8 : 4)-pull
      if(cost<best) { best=cost; goal=stuntGoal-k }
    }
    for(const b of field) {
      if(b===d || assisted) continue
      const dx=b.x-d.x, dz=b.z-d.z, distance=Math.hypot(dx,dz)
      const view=(dx*fx+dz*fz)/Math.max(distance,.1)
      // Chasing a car into a wall only ends in a scrum against it.
      if(distance>22 || view<.5 || this.nearWall(b.x,b.z,5)) continue
      const cost=distance+(1-view)*12+7+Math.sin(d.slot*2.9+b.slot*4.3+this.seed*1.37)*3
      if(cost<best && -2-b.slot!==d.avoid) { best=cost; goal=-2-b.slot }
    }
    return goal
  }
  nearWall(x:number, z:number, margin:number) {
    for(const w of this.normals) if(x*w.x+z*w.z>this.apothem-margin) return true
    return false
  }
  /** Would a car of this radius meet a wall or solid within look metres on this heading? */
  blocked(x:number, z:number, heading:number, look:number, radius:number) {
    const ux=Math.sin(heading), uz=-Math.cos(heading), margin=radius*.9
    for(const w of this.normals) {
      const along=ux*w.x+uz*w.z
      if(along>1e-6 && (this.apothem-margin-(x*w.x+z*w.z))/along<look) return true
    }
    for(const s of this.solids) {
      // Broad phase: the closest point of the look segment to the solid.
      const t=clamp((s.x-x)*ux+(s.z-z)*uz,0,look)
      if(Math.hypot(x+ux*t-s.x,z+uz*t-s.z)>s.r+margin) continue
      for(let step=.5;step<=look;step+=.75) {
        const dx=x+ux*step-s.x, dz=z+uz*step-s.z
        if(s.circle) { if(dx*dx+dz*dz<(s.r+margin)**2) return true; continue }
        const lx=dx*s.c-dz*s.s, lz=dx*s.s+dz*s.c
        if(Math.abs(lx)<s.hx+margin && Math.abs(lz)<s.hz+margin) return true
      }
    }
    return false
  }
  /**
   * A standing unit is a soft box: a touch too slow to break it pushes the
   * car out instead of letting it drive through.
   */
  block(d:ArenaDriver) {
    const b=this.breakables
    for(let s=0;s<b.sites.length;s++) {
      if(b.siteState(s)!=='standing') continue
      const site=b.sites[s], e=b.extent(s)
      if(Math.abs(d.x-site.x)>e.hx+d.radius || Math.abs(d.z-site.z)>e.hz+d.radius) continue
      for(const i of b.members[s]) {
        const u=this.units[i]
        if(!b.standing(i) || u.y-d.y>=touchReach || u.y+u.h<=d.y) continue
        const hit=penetration(this.boxes[i],d.x,d.z,d.radius)
        if(!hit) continue
        d.x+=hit.nx*hit.depth
        d.z+=hit.nz*hit.depth
        const along=d.vx*hit.nx+d.vz*hit.nz
        if(along<0) { d.vx-=along*hit.nx; d.vz-=along*hit.nz }
      }
    }
  }
}

// Snapshots use centimetres, milliradians and fixed tick times. No client
// reports points or transforms. Only controls enter the host's simulation.
export type ArenaSnapshot = { tick:number, drivers:number[][], bursts:number[][] }

export class ArenaRound {
  readonly field: ArenaDriver[]
  readonly bursts: Burst[] = []
  tick = 0
  private serial = 0
  private nextHit = new Float64Array(64)
  private fraction = 0
  private taps = new Uint8Array(8)
  private readonly assist:Drive={steer:0,throttle:0,brake:0,handbrake:false,boost:false,
    shiftUp:false,shiftDown:false,reset:false,clutch:0}
  /** The crate town of a Kassaveisla round; undefined in the ring. */
  readonly town: TownField | undefined
  constructor(roster: readonly Car['id'][], readonly layout: ArenaLayout = 'ring', seed = 0) {
    this.field = arenaRoster(roster).map((car,i)=>new ArenaDriver(car,i))
    this.field.forEach(d=>this.spawn(d,d.slot*tau/this.field.length))
    if (layout==='town') {
      const town=this.town=new TownField(townPlan,seed)
      for (const d of this.field) this.placeTown(d,town.start(d.slot,this.field.length))
    }
  }
  private placeTown(d:ArenaDriver, at:{x:number,z:number,yaw:number}) {
    d.x=at.x; d.z=at.z; d.yaw=at.yaw
    d.y=d.vy=d.pitch=d.roll=0
    d.air=d.looping=false
    d.loopOut=-Infinity
    d.stunt=d.peak=0
    d.steer=d.spin=d.vx=d.vz=d.impact=d.shoveUntil=0
    d.charge=Math.max(d.charge,.65)
    d.lastBumper=-1
    d.brake=d.boosting=false
    d.chain=0
    d.goal=d.avoid=-1
    d.goalUntil=d.avoidUntil=d.backUntil=d.detour=d.detourUntil=0
    d.anchorX=d.x; d.anchorZ=d.z; d.anchorAt=Math.max(0,this.time); d.escapes=d.escapeUntil=0
    for(let i=0;i<this.field.length;i++) this.nextHit[Math.min(i,d.slot)*8+Math.max(i,d.slot)]=0
  }
  get time() { return this.tick/arenaRate-arenaReady }
  get done() { return this.time>=arenaDuration }
  place(slot:number) {
    let rank=1
    for (const d of this.field) if (d.score>this.field[slot].score) rank++
    return rank
  }
  /** Where a car would come back into the ring now. The picture flies it there. */
  sector(d:ArenaDriver) {
    // Pick the least occupied sector using predicted positions, including
    // other drivers that re-entered earlier in this same tick.
    const radius=arenaRadius-7
    let best=-1, angle=0
    for (let i=0; i<16; i++) {
      const a=tau*i/16
      let nearest=Infinity
      for (const b of this.field) if (d!==b && !b.outUntil) {
        const dx=radius*Math.sin(a)-b.x-b.vx*.21, dz=radius*Math.cos(a)-b.z-b.vz*.21
        nearest=Math.min(nearest,dx*dx+dz*dz)
      }
      if (nearest>best) { best=nearest; angle=a }
    }
    return angle
  }
  private spawn(d:ArenaDriver, angle=this.sector(d)) {
    const radius=arenaRadius-7
    d.yaw=wrapHeading(-angle)
    d.x=-Math.sin(d.yaw)*radius
    d.z=Math.cos(d.yaw)*radius
    d.steer=d.spin=d.vx=d.vz=d.impact=d.shoveUntil=d.outUntil=0
    d.charge=Math.max(d.charge,.65)
    d.lastBumper=-1
    d.brake=d.boosting=false
    d.chain=0
    for(let i=0;i<this.field.length;i++) this.nextHit[Math.min(i,d.slot)*8+Math.max(i,d.slot)]=0
  }
  private award(d:ArenaDriver, base:number, out=false) {
    if(!d.outUntil && this.time<d.chainUntil) d.chain = Math.min(4,d.chain+1)
    else d.chain=1
    d.chainUntil=this.time+4.5
    d.award=base*d.chain
    d.score+=d.award
    if(out) d.shoves++
    d.charge=Math.min(1,d.charge+.22)
  }
  private play(d:ArenaDriver, human:boolean) {
    const kind=d.trick, reach=trickReach[kind]
    const fx=Math.sin(d.yaw), fz=-Math.cos(d.yaw)
    let tx=d.x, tz=d.z, best=Infinity
    for(const b of this.field) {
      if(b===d || b.outUntil) continue
      const x=b.x-d.x, z=b.z-d.z, distance=Math.hypot(x,z)
      if(distance>reach) continue
      if(kind===2) { best=0; break }
      // Prefer an easy, visible match. Bales have a longer hang time, so
      // aim a little ahead. Changing direction can still dodge a burst.
      const view=(x*fx+z*fz)/Math.max(distance,.01)
      if(view<.65) continue
      const cost=distance+(1-view)*48
      if(cost>=best) continue
      best=cost
      tx=b.x+b.vx*trickDelay[kind]
      tz=b.z+b.vz*trickDelay[kind]
    }
    if(best===Infinity) {
      if(!human) return
      if(kind!==2) { tx+=fx*reach; tz+=fz*reach }
    }
    // Keep the show on the play surface even if the driver is facing out.
    const k=Math.min(1,arenaRadius/Math.max(1,Math.hypot(tx,tz)))
    this.bursts.push({id:++this.serial,slot:d.slot,kind,x:d.x,z:d.z,tx:tx*k,tz:tz*k,at:this.time})
    d.trick=nextTrick(kind)
    d.readyAt=this.time+trickCooldown
  }
  private resolveBursts() {
    const time=this.time
    while(this.bursts.length && time-this.bursts[0].at>=burstLifetime) this.bursts.shift()
    for(const b of this.bursts) {
      // Both times originate at integer ticks. Resolve exactly once on the
      // first step at or after the animation reaches its destination.
      const age=Math.round((time-b.at)*arenaRate)
      if(age!==Math.ceil(trickDelay[b.kind]*arenaRate)) continue
      const owner=this.field[b.slot]
      const reach=b.kind===0 ? foamRadius : b.kind===1 ? baleRadius : tedderRadius
      for(const d of this.field) {
        if(d===owner || d.outUntil) continue
        const dx=d.x-b.tx, dz=d.z-b.tz
        const gap=Math.hypot(dx,dz)
        if(gap>reach) continue
        // A foam pop sends one car sailing ahead. The bale and tedder
        // scatter a pack, with a stronger nudge near the centre.
        const radial=b.kind!==0 && gap>1
        const x=radial ? dx : d.x-b.x, z=radial ? dz : d.z-b.z
        const distance=Math.max(.01,Math.hypot(x,z))
        const force=(b.kind===0 ? 23 : b.kind===1 ? 28 : 32)*(1-.47*gap/reach)/d.mass
        d.vx+=x/distance*force
        d.vz+=z/distance*force
        // Multiple powers landing at once should still leave room for a
        // recovery and fit the guest's bounded velocity representation.
        const limit=Math.min(1,48/Math.max(1,Math.hypot(d.vx,d.vz)))
        d.vx*=limit
        d.vz*=limit
        d.spin=b.kind===2 ? 3.8 : (d.slot%2 ? 1.8 : -1.8)
        d.impact=1
        d.shoveUntil=time+.52
        d.lastBumper=b.slot
        this.award(owner,b.kind===0 ? 90 : b.kind===1 ? 100 : 65)
        if(b.kind===0) break
      }
    }
  }
  private contact(a:ArenaDriver,b:ArenaDriver,part=Infinity) {
    if(Math.abs(a.x-b.x)>5.1 || Math.abs(a.z-b.z)>5.1) return
    const ax=Math.sin(a.yaw), az=-Math.cos(a.yaw), bx=Math.sin(b.yaw), bz=-Math.cos(b.yaw)
    // Three overlapping circles per chassis put the bumper and rear corners
    // in play while still letting drivers rub doors without a box snag.
    const radius=a.radius+b.radius
    let near=radius*radius, x=0,z=0, leverA=0,leverB=0
    for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) {
      const u=i*1.18, v=j*1.18
      const dx=b.x+bx*v-a.x-ax*u, dz=b.z+bz*v-a.z-az*u
      const ds=dx*dx+dz*dz
      if(ds<near) { near=ds; x=dx; z=dz; leverA=u; leverB=v }
    }
    if(near===radius*radius) return
    const distance=Math.sqrt(near)
    const nx=distance>.0001?x/distance:1, nz=distance>.0001?z/distance:0
    const total=a.mass+b.mass
    const moveA=Math.min(part,(radius-distance)*b.mass/total), moveB=Math.min(part,(radius-distance)*a.mass/total)
    a.x-=nx*moveA; a.z-=nz*moveA
    b.x+=nx*moveB; b.z+=nz*moveB
    const speedA=a.vx*nx+a.vz*nz, speedB=-b.vx*nx-b.vz*nz
    const closing=speedA+speedB
    if(closing<=0) return
    const key=a.slot*8+b.slot
    const score=closing>4.25 && this.time>=this.nextHit[key]
    const attackA=speedA+.21*Math.max(0,ax*nx+az*nz)*Math.max(speedA,0)+(a.boosting?2:0)
    const attackB=speedB+.21*Math.max(0,-bx*nx-bz*nz)*Math.max(speedB,0)+(b.boosting?2:0)
    const tied=Math.abs(attackA-attackB)<2.5
    const power=score ? Math.min(40,1.7*closing+1.6) : 1.13*closing
    const kickA=power*b.mass/total, kickB=power*a.mass/total
    a.vx-=nx*kickA; a.vz-=nz*kickA
    b.vx+=nx*kickB; b.vz+=nz*kickB
    a.spin=clamp(a.spin+leverA*(ax*nz-az*nx)*kickA*.125,-4,4)
    b.spin=clamp(b.spin-leverB*(bx*nz-bz*nx)*kickB*.125,-4,4)
    if (!score) return
    this.nextHit[key]=this.time+.7
    a.impact=b.impact=Math.min(1,.1+closing/31)
    // A scoring contact gives both drivers a chance to get back into play.
    // A full second between tricks also bounds the queue at one per car.
    for(const d of [a,b]) if(d.readyAt>this.time+1.1) d.readyAt=Math.max(this.time+1.1,d.readyAt-1.3)
    const base=closing>18?150:100
    if(attackA>=attackB || tied) {
      this.award(a,base)
      b.shoveUntil=this.time+.58
      b.lastBumper=a.slot
    }
    if(attackB>=attackA || tied) {
      this.award(b,base)
      a.shoveUntil=this.time+.58
      a.lastBumper=b.slot
    }
  }

  advance(seconds:number, controls:readonly (Drive | undefined)[]) {
    if(this.done || !Number.isFinite(seconds) || seconds<=0) return
    this.fraction += Math.min(.1,seconds)*arenaRate
    // Keep edge-triggered controls across render frames shorter than a tick,
    // but consume them just once if a slow frame covers several ticks.
    for(let i=0;i<this.field.length;i++) {
      const pad=controls[i]
      if(pad) this.taps[i]|=+pad.reset | (+pad.shiftDown<<1) | (+pad.shiftUp<<2)
    }
    while(this.fraction>=1 && !this.done) {
      this.fraction--
      ++this.tick
      const time=this.time
      if(time<=0) { this.taps.fill(0); continue }
      if(this.town) { this.stepTown(time,controls,this.town); continue }
      this.resolveBursts()
      for (const d of this.field) {
        d.impact=Math.max(0,d.impact-dt*2.7)
        if (d.chain && time>=d.chainUntil) d.chain=0
        if(d.outUntil && time>=d.outUntil) this.spawn(d)
        if(d.outUntil) continue
        // Reset cannot deny a rival points during the push to the edge.
        const taps=this.taps[d.slot]
        if((taps&1) && time>d.resetReady && time>d.shoveUntil+1.5) {
          this.spawn(d)
          d.resetReady=time+4
        }
        const human=controls[d.slot]
        const pad=human ?? d.ai(this.field,time)
        // Switching is free during the reload. Only using the power waits.
        if(taps&2) d.trick=nextTrick(d.trick)
        if(time>=d.readyAt && ((taps&4) || (!human && pad.shiftUp))) this.play(d,!!human)
        d.move(pad,time,human ? this.field : undefined)
      }
      this.taps.fill(0)
      for(let i=0;i<this.field.length;i++) {
        if(this.field[i].outUntil) continue
        for(let j=i+1;j<this.field.length;j++) if(!this.field[j].outUntil) this.contact(this.field[i],this.field[j])
      }
      for (const d of this.field) if(!d.outUntil && d.radial>arenaRadius) {
        if(d.lastBumper>=0 && time<d.shoveUntil+1.5) this.award(this.field[d.lastBumper],350,true)
        d.outUntil=(this.tick+Math.floor(reentry*arenaRate))/arenaRate-arenaReady
        d.chain=0
      }
    }
  }
  // Kassaveisla tick: bumps only. Cars bounce off the walls and solids,
  // break what they touch and score through the ledger, once per unit and
  // generation (guard G2). No ring-outs: the town has a wall.
  private stepTown(time:number, controls:readonly (Drive | undefined)[], town:TownField) {
    for (const d of this.field) {
      d.impact=Math.max(0,d.impact-dt*2.7)
      if (d.chain && time>=d.chainUntil) d.chain=0
      if((this.taps[d.slot]&1) && time>d.resetReady && time>d.shoveUntil+1.5) {
        this.placeTown(d,town.respawn(d,this.field))
        d.resetReady=time+4
      }
      const pad=this.townPad(d,controls[d.slot],time,town)
      if(d.looping) this.ride(d,town)
      else if(d.air) this.glide(d)
      else d.move(pad,time,undefined,false)
    }
    this.taps.fill(0)
    for(let i=0;i<this.field.length;i++) {
      const a=this.field[i]
      for(let j=i+1;j<this.field.length;j++) {
        // A car in the air flies over the pack; one on the mound is above it.
        const b=this.field[j]
        if(a.air || b.air || Math.abs(a.y-b.y)>contactHeight) continue
        this.contact(a,b,townPart)
      }
    }
    for (const d of this.field) {
      if(!d.air) this.enterLoop(d,town)
      if(d.looping) continue
      const solids=town.world.collide(d,d.radius)
      for (let k=0;k<solids.length;k++) if(solids[k].speed>solidHitSpeed) town.hit(this.tick,d.slot,solids[k].solid,solids[k].speed)
      // Sides after the landing, so a car that touched down this tick is
      // held to a grounded car's sides at once.
      this.lift(d,town)
      const sides=town.world.edges(d,d.radius,d.air)
      for (let k=0;k<sides.length;k++) if(sides[k].speed>solidHitSpeed) town.hit(this.tick,d.slot,sides[k].solid,sides[k].speed)
      // A grounded car moved off a side stays on the ground where it ends up.
      if(sides.length && !d.air) d.y=town.world.ground(d.x,d.z).height
      town.breakables.touch(this.tick,d)
      town.block(d)
    }
    town.breakables.step(this.tick,this.field)
    this.scoreTown(town)
  }
  // A child can hold the gas with the stick centred and still find the
  // next yellow thing: the bot's steering takes over, including backing out
  // of a corner. Any deliberate steer, brake or handbrake overrides it.
  private townPad(d:ArenaDriver, human:Drive|undefined, time:number, town:TownField):Drive {
    if(!human) return d.townAi(town,this.field,time)
    if(Math.abs(human.steer)>=.12 || human.throttle<=.1 || human.brake>.05 || human.handbrake) {
      d.anchorX=d.x; d.anchorZ=d.z; d.anchorAt=time; d.backUntil=0
      return human
    }
    const auto=d.townAi(town,this.field,time,true), pad=this.assist
    Object.assign(pad,human)
    // In the air, on a pad, a ramp or the mound the assist holds the line:
    // a child on the gas alone always makes the whole jump. On the loft, a
    // quarter-pipe or the turntable it keeps steering.
    const kind=d.y>.05 ? town.world.ground(d.x,d.z).kind : undefined
    const on=town.world.pad(d.x,d.z)
    const hold=d.air || kind==='ramp' || kind==='mound' || !!on && Math.sin(d.yaw)*Math.sin(on.yaw)-Math.cos(d.yaw)*Math.cos(on.yaw)>.5
    pad.steer=hold ? 0 : auto.steer
    pad.handbrake=hold ? false : auto.handbrake
    if(time<d.backUntil) { pad.throttle=0; pad.brake=1; pad.boost=false }
    return pad
  }
  // In the air a car keeps its momentum and spin: no grip, no throttle,
  // no steering, until it lands. It falls before the solids are checked,
  // so it meets any solid it drops beside.
  private glide(d:ArenaDriver) {
    d.x+=d.vx*dt
    d.z+=d.vz*dt
    d.vy-=townGravity*dt
    d.y+=d.vy*dt
    d.peak=Math.max(d.peak,d.y)
    d.yaw=wrapHeading(d.yaw+d.spin*dt)
    d.spin*=.968
    d.steer*=.9
    d.brake=d.boosting=false
  }
  // Height for one tick: follow the ground, leave it at a lip or a crest
  // that falls away faster than gravity, land where the ground meets the
  // fall. A boost pad sends a grounded car along it at jump speed.
  private lift(d:ArenaDriver, town:TownField) {
    const g=town.world.ground(d.x,d.z)
    if(d.air) {
      if(d.y<=g.height) {
        const hard=-d.vy
        d.y=g.height
        d.vy=g.gx*d.vx+g.gz*d.vz
        d.air=false
        if(hard>4) d.impact=Math.max(d.impact,Math.min(.6,hard/24))
        // A stunt counts once it is landed.
        if(d.stunt===1 && d.peak>jumpPeak) { d.jumps++; this.stunted(d,stuntPoints.jump) }
        else if(d.stunt===2 && g.kind==='ledge') this.stunted(d,stuntPoints.spring)
        d.stunt=0
      }
    } else {
      // Leave the ground where it drops away below a free fall, or where
      // it stops rising faster than gravity could bend the path: a lip, or
      // the crest at the top of a ramp.
      const fall=d.y+d.vy*dt-townGravity*dt*dt/2, rising=g.gx*d.vx+g.gz*d.vz
      // A quarter-pipe only curves up: it has no lip or crest to leave from.
      // A centimetre of give keeps a car speeding up down a slope on it.
      if(g.kind!=='pipe' && (g.height<fall-.01 || rising<d.vy-townGravity*dt-.1)) {
        d.air=true
        d.peak=d.y
        d.vy-=townGravity*dt
        d.y=Math.max(fall,g.height)
      } else {
        d.y=g.height
        // The mound's cap holds a car climbing it, but never takes away the
        // lift a car brings onto it, as off the top of a ramp.
        d.vy=Math.min(rising,Math.max(g.launch,d.vy))
      }
    }
    if(!d.air && g.kind==='pipe') {
      // A quarter-pipe pulls a car back down its slope: up the wall, lean,
      // roll back into the town.
      d.vx-=townGravity*g.gx*dt
      d.vz-=townGravity*g.gz*dt
    }
    if(!d.air && g.kind==='turntable') this.turn(d,town,g.surface!)
    if(!d.air) {
      const p=town.world.pad(d.x,d.z)
      if(p?.lift) {
        // A spring pad hops a car facing along it up and forward.
        const ux=Math.sin(p.yaw), uz=Math.cos(p.yaw)
        if(Math.sin(d.yaw)*ux-Math.cos(d.yaw)*uz>.5) {
          d.vx=ux*p.speed
          d.vz=uz*p.speed
          d.yaw=Math.atan2(ux,-uz)
          d.spin=d.steer=0
          d.vy=p.lift
          d.air=true
          d.peak=d.y
          d.stunt=2
        }
      } else if(p) {
        const ux=Math.sin(p.yaw), uz=Math.cos(p.yaw)
        if(Math.sin(d.yaw)*ux-Math.cos(d.yaw)*uz>.5) {
          const along=Math.max(d.vx*ux+d.vz*uz,p.speed)
          d.vx=ux*along
          d.vz=uz*along
          d.yaw=Math.atan2(ux,-uz)
          d.spin=d.steer=0
          if(p.setPiece==='big-jump') d.stunt=1
          // The pad also draws the car onto its centre line, like a rail.
          const off=(d.x-p.x)*uz-(d.z-p.z)*ux
          d.x-=uz*off*.12
          d.z+=ux*off*.12
        }
      }
    }
    // The body leans with the ground, or with its flight path in the air.
    const fx=Math.sin(d.yaw), fz=-Math.cos(d.yaw)
    const pitch=d.air ? clamp(Math.atan2(d.vy,Math.max(4,Math.hypot(d.vx,d.vz)))*.8,-.5,.5) : Math.atan(g.gx*fx+g.gz*fz)
    const roll=d.air ? 0 : Math.atan(g.gx*-fz+g.gz*fx)
    d.pitch+=(pitch-d.pitch)*.2
    d.roll+=(roll-d.roll)*.2
  }
  // The turntable carries a car round with it and slings it outward.
  private turn(d:ArenaDriver, town:TownField, id:string) {
    let s=town.world.surfaces[0]
    for(let i=0;i<town.world.surfaces.length;i++) if(town.world.surfaces[i].id===id) s=town.world.surfaces[i]
    const w=s.spin ?? 0, a=w*dt
    const c=Math.cos(a), n=Math.sin(a), dx=d.x-s.shape.x, dz=d.z-s.shape.z
    d.x=s.shape.x+dx*c-dz*n
    d.z=s.shape.z+dx*n+dz*c
    const vx=d.vx*c-d.vz*n, vz=d.vx*n+d.vz*c
    d.vx=vx+w*w*dx*dt*.6
    d.vz=vz+w*w*dz*dt*.6
    d.yaw=wrapHeading(d.yaw+a)
  }
  // A car on the loop's mouth, heading in fast enough, takes the rails.
  private enterLoop(d:ArenaDriver, town:TownField) {
    const loop=town.world.loop
    const ux=Math.sin(loop.yaw), uz=Math.cos(loop.yaw), sx=Math.cos(loop.yaw), sz=-Math.sin(loop.yaw)
    const dx=d.x-loop.x, dz=d.z-loop.z, along=dx*ux+dz*uz, side=dx*sx+dz*sz
    if(Math.abs(along)>.6 || Math.abs(side)>loopLane) return
    const forward=d.vx*ux+d.vz*uz
    if(forward<loopEntry || Math.sin(d.yaw)*ux-Math.cos(d.yaw)*uz<.5) return
    Object.assign(d,{looping:true,air:true,loopAngle:0,loopSpeed:forward,loopSide:side,yaw:Math.atan2(ux,-uz),spin:0,steer:0})
    this.ride(d,town,0)
  }
  // Once round the loop on rails. The car's yaw never changes, so the
  // camera behind it keeps the horizon level all the way round.
  private ride(d:ArenaDriver, town:TownField, step=dt) {
    const loop=town.world.loop, ux=Math.sin(loop.yaw), uz=Math.cos(loop.yaw), sx=Math.cos(loop.yaw), sz=-Math.sin(loop.yaw)
    const here=loopPoint(loop,d.loopAngle)
    const v=Math.sqrt(Math.max(d.loopSpeed**2-townGravity*here.y,loopCrawl**2))
    d.loopAngle+=v*step/here.rate
    if(d.loopAngle>=tau) {
      const out=loopPoint(loop,tau)
      Object.assign(d,{x:out.x+sx*d.loopSide,z:out.z+sz*d.loopSide,y:0,vy:0,air:false,looping:false,pitch:0,
        vx:ux*d.loopSpeed,vz:uz*d.loopSpeed})
      d.loops++
      d.loopOut=this.time
      this.stunted(d,stuntPoints.loop)
      return
    }
    const p=loopPoint(loop,d.loopAngle), flat=v*Math.cos(p.pitch)
    Object.assign(d,{x:p.x+sx*d.loopSide,z:p.z+sz*d.loopSide,y:p.y,pitch:p.pitch,roll:0,
      vx:ux*flat,vz:uz*flat,vy:v*Math.sin(p.pitch),spin:0,steer:0})
  }
  private stunted(d:ArenaDriver, points:number) {
    d.stunts++
    d.stuntAt=this.time
    this.award(d,points)
  }
  private scoreTown(town:TownField) {
    for (const e of town.breakables.events.since(town.cursor)) {
      const d=e.kind==='break' || e.kind==='tower' ? this.field[e.driver] : undefined
      if(!d) continue
      if(e.kind==='break') {
        if(!town.ledger.claim(e)) continue
        d.units++
        d.score+=d.award=unitPoints
      } else {
        // The last shape fills from half time at the earliest (G4).
        if(d.towers<keepTowers-1 || this.time>=arenaDuration/2) d.towers++
        d.score+=d.award=towerPoints
        if(town.plan.sites[e.site].id==='castle-keep') {
          d.keeps++
          if(d.towers>keepReady && this.time>=arenaDuration/2) d.towers=Math.max(d.towers,keepTowers)
        }
      }
    }
    town.cursor=town.breakables.events.head
  }

  // Entry points for the shared item system (K9). The mode decides what
  // breaks and what scores; radii are metres on the deck.
  /** A blast breaks every standing unit in its radius and throws other cars outward. Returns units broken. */
  blast(x:number, z:number, radius:number, owner:number, strength=28) {
    let broken=0
    if(this.town) {
      broken=this.town.breakables.blast(this.tick,x,z,radius,owner)
      this.scoreTown(this.town)
    }
    for(const d of this.field) {
      if(d.slot===owner || d.outUntil) continue
      const dx=d.x-x, dz=d.z-z, gap=Math.hypot(dx,dz)
      if(gap>radius) continue
      this.launch(d.slot,dx,dz,strength*(1-.47*gap/radius),owner)
    }
    return broken
  }
  /** A shot breaks the first standing unit along its line, never through a solid. Returns the unit or -1. */
  shot(x:number, z:number, dx:number, dz:number, owner:number, range=60) {
    const town=this.town, length=Math.hypot(dx,dz)
    if(!town || !(length>0)) return -1
    const ux=dx/length, uz=dz/length
    const wall=town.world.ray(x,z,ux,uz,range)
    const unit=town.breakables.shot(this.tick,x,z,ux,uz,wall ? wall.distance : range,owner)
    this.scoreTown(town)
    return unit
  }
  /** Throws one car along dx/dz. It spins and lands with control back well within 1.5 s (A8). */
  launch(victim:number, dx:number, dz:number, strength:number, owner=-1) {
    const d=this.field[victim], length=Math.hypot(dx,dz)
    if(!d || d.outUntil || !Number.isFinite(strength) || strength<=0) return false
    const nx=length>1e-6 ? dx/length : Math.sin(d.yaw), nz=length>1e-6 ? dz/length : -Math.cos(d.yaw)
    const force=Math.min(strength,40)/d.mass
    d.vx+=nx*force
    d.vz+=nz*force
    const limit=Math.min(1,48/Math.max(1,Math.hypot(d.vx,d.vz)))
    d.vx*=limit
    d.vz*=limit
    d.spin=d.slot%2 ? 1.8 : -1.8
    d.impact=1
    d.shoveUntil=this.time+.52
    const by=this.field[owner]
    if(by && by!==d) {
      d.lastBumper=owner
      this.award(by,100)
    }
    return true
  }

  snapshot(): ArenaSnapshot {
    return {tick:this.tick,drivers:this.field.map(d=>[
      Math.round(d.x*100),Math.round(d.z*100),Math.round(d.yaw*1000),
      Math.round(d.vx*100),Math.round(d.vz*100),Math.round(d.steer*1000),
      +d.brake,+d.boosting,Math.round(d.charge*1000),d.score,d.chain,
      Math.round(d.chainUntil*100),d.award,d.shoves,Math.round(d.impact*1000),Math.round(d.outUntil*100),
      d.trick,Math.round(d.readyAt*arenaRate)
    ]),bursts:this.bursts.map(b=>[
      b.id,b.kind,b.slot,Math.round(b.x*100),Math.round(b.z*100),
      Math.round(b.tx*100),Math.round(b.tz*100),Math.round(b.at*arenaRate)
    ])}
  }
  receive(value:unknown) {
    // The town has no protocol yet (guard G6): only a ring round replicates.
    if(this.town || !value || typeof value!=='object') return false
    const {tick,drivers,bursts}=value as Partial<ArenaSnapshot>
    if(typeof tick!=='number' || !Number.isInteger(tick) || tick<=this.tick || tick>(arenaDuration+arenaReady)*arenaRate ||
       !Array.isArray(drivers) || drivers.length!==this.field.length ||
       !Array.isArray(bursts) || bursts.length>this.field.length) return false
    const elapsed=tick-arenaReady*arenaRate
    for (const row of drivers) {
      if(!Array.isArray(row) || row.length!==18) return false
      for(const v of row) if(!Number.isSafeInteger(v) || Math.abs(v)>=1e8) return false
      if(Math.abs(row[0])>netLimit || Math.abs(row[1])>netLimit || Math.abs(row[2])>3142 ||
         Math.abs(row[3])>12000 || Math.abs(row[4])>12000 || Math.abs(row[5])>1000 ||
         row[6]<0 || row[6]>1 || row[7]<0 || row[7]>1 || row[8]<0 || row[8]>1000 ||
         row[9]<0 || row[10]<0 || row[10]>4 || row[11]<0 || row[11]>(arenaDuration+4.5)*100 ||
         row[12]<0 || row[12]>1400 || row[13]<0 || row[14]<0 || row[14]>1000 ||
         row[15]<0 || row[15]>(arenaDuration+reentry)*100 ||
         row[16]<0 || row[16]>2 || row[17]<0 || row[17]>elapsed+trickCooldown*arenaRate) return false
    }
    let last=0, seen=0, previousAt=0
    for(const row of bursts) {
      if(!Array.isArray(row) || row.length!==8) return false
      for(const v of row) if(!Number.isSafeInteger(v) || Math.abs(v)>=1e8) return false
      const [id,kind,slot,x,z,tx,tz,at]=row
      if(id<=last || kind<0 || kind>2 || slot<0 || slot>=drivers.length || (seen&(1<<slot)) ||
         Math.abs(x)>netLimit || Math.abs(z)>netLimit || Math.abs(tx)>netLimit || Math.abs(tz)>netLimit ||
         at<1 || at<previousAt || at>elapsed || elapsed-at>arenaRate*burstLifetime) return false
      seen|=1<<slot
      previousAt=at
      last=id
    }
    this.tick=tick
    this.field.forEach((d,i)=>{
      const a=drivers[i]
      d.x=a[0]/100; d.z=a[1]/100; d.yaw=a[2]/1000
      d.vx=a[3]/100; d.vz=a[4]/100; d.steer=a[5]/1000
      d.brake=!!a[6]; d.boosting=!!a[7]; d.charge=a[8]/1000
      d.score=a[9]; d.chain=a[10]; d.chainUntil=a[11]/100
      d.award=a[12]; d.shoves=a[13]; d.impact=a[14]/1000; d.outUntil=a[15]/100
      d.trick=a[16] as Trick; d.readyAt=a[17]/arenaRate
    })
    this.bursts.length=0
    for(const [id,kind,slot,x,z,tx,tz,at] of bursts) {
      this.bursts.push({id,kind:kind as Trick,slot,x:x/100,z:z/100,tx:tx/100,tz:tz/100,at:at/arenaRate})
    }
    return true
  }
}
