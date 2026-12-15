import { cars, isTractor } from './cars'
import type { Trick } from './field'
import type { Car, Drive } from './types'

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

  move(input: Drive, time:number, humans: ArenaDriver[] | undefined) {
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
    if (humans && !shoved && radial>arenaRadius*.55 && speed>0 && Math.abs(input.steer)<.28) {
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
  constructor(roster: readonly Car['id'][]) {
    this.field = arenaRoster(roster).map((car,i)=>new ArenaDriver(car,i))
    this.field.forEach(d=>this.spawn(d,d.slot*tau/this.field.length))
  }
  get time() { return this.tick/arenaRate-arenaReady }
  get done() { return this.time>=arenaDuration }
  place(slot:number) {
    let rank=1
    for (const d of this.field) if (d.score>this.field[slot].score) rank++
    return rank
  }
  private spawn(d:ArenaDriver, angle?:number) {
    const radius=arenaRadius-7
    if (angle===undefined) {
      // Pick the least occupied sector using predicted positions, including
      // other drivers that re-entered earlier in this same tick.
      let best=-1
      for (let i=0; i<16; i++) {
        const a=tau*i/16
        let nearest=Infinity
        for (const b of this.field) if (d!==b && !b.outUntil) {
          const dx=radius*Math.sin(a)-b.x-b.vx*.21, dz=radius*Math.cos(a)-b.z-b.vz*.21
          nearest=Math.min(nearest,dx*dx+dz*dz)
        }
        if (nearest>best) { best=nearest; angle=a }
      }
    }
    d.yaw=wrapHeading(-(angle??0))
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
  private contact(a:ArenaDriver,b:ArenaDriver) {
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
    const moveA=(radius-distance)*b.mass/total, moveB=(radius-distance)*a.mass/total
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
    if(!value || typeof value!=='object') return false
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
