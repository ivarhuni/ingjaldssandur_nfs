import { makeTune } from './cars'
import type { DriftExit } from './circuit-drift'
import rules from '../desktop/lan-rules.json'
import { readTrick, validTrick, wireTrick, type TrickWire } from './race-tricks'
import type { Handicap } from './handicap'
import { Race, passes } from './race'
import { makeWay } from './contact'
import { RaceItems } from './race-items'
import { readPowers, roundForWire, samplePowers, showPowers, validPowers, type PowerFrame } from './network-powers'
import { readRough, readWild, showRough, validRough, validWild, type RoughFrame, type WildSeat } from './network-rough'
import { RoughRun } from './rough-run'
import type { Car, Drive, Track } from './types'

// One transponder per human. The host runs the real one-lap driving model
// for every seat. Clients send controls only, never positions or results.
export const tickRate = 120
export const snapshotTicks = 5
const gridTicks = 3 * tickRate
const maxSeconds = 1800
const capTicks = gridTicks + maxSeconds * tickRate
const validCount = (count:number)=>Number.isInteger(count) && count>=2 && count<=rules.capacity.circuit
function checkGrid(count:number, local=0) {
  if(!validCount(count)) throw new RangeError('Circuit needs 2–'+rules.capacity.circuit+' drivers')
  if(!Number.isInteger(local) || local<0 || local>=count) throw new RangeError('Invalid driver slot')
}
// Long farm loops need more than the original six minutes. Budget a
// 43 km/h average, including grass, spins and a few trips back to the road.
const lapLimit = (length:number)=>Math.min(maxSeconds,Math.max(360,Math.ceil(length/12)))
// Give assisted family members time to get home after a fast unassisted
// rider wins. A fixed 75 seconds cut off even full throttle on Háls.
const finishWindow = (length:number)=>Math.max(125,Math.ceil(length/70))*tickRate
const clamp = (x:number, lo:number, hi:number) => Math.min(hi,Math.max(lo,x))
const idle: Drive = {
  steer:0, throttle:0, brake:0, clutch:0,
  shiftUp:false, shiftDown:false, handbrake:false, boost:false, reset:false,
}

export interface CircuitSeat {
  distance:number
  lateral:number
  speed:number
  sideSpeed:number
  steer:number
  yaw:number
  brake:boolean
  boost:boolean
  gear:number
  rpm:number
  nitro:number
  drifting:boolean
  autoDrift:boolean
  driftCharge:number
  driftTier:number
  driftExit?:DriftExit
  miniTurbo:number
  miniTurboTier:number
  hop:number
  grass:number
  assist:number
  throttle:number
  impact:number
  impactSide:number
  impactKind:Race['impactKind']
  finished:number|null
  left:boolean
  wild?:WildSeat
  trick?:TrickWire
}

export interface CircuitSnapshot {
  tick:number
  deadline:number
  done:boolean
  seats:CircuitSeat[]
  powers:PowerFrame
  rough?:RoughFrame
}

// Only round presentation values. The standings use the original distance
// and fractional crossing time, even for a finish closer than one millisecond.
function readSeat(r:Race, left:boolean):CircuitSeat {
  const p = r.player, wild = readWild(p)
  return {
    ...(wild && {wild}),
    ...(p.trick && {trick:wireTrick(p.trick)}),
    distance:p.distance, lateral:roundForWire(p.lateral), speed:roundForWire(p.speed), sideSpeed:roundForWire(p.sideSpeed),
    steer:roundForWire(p.steer), yaw:roundForWire(p.yaw), brake:p.brake, boost:p.boost, gear:r.gear,
    rpm:roundForWire(r.rpm), nitro:roundForWire(r.nitro), drifting:r.drifting, assist:roundForWire(r.assistBraking),
    driftCharge:roundForWire(r.driftCharge), driftTier:r.driftTier, miniTurbo:roundForWire(r.miniTurbo),
    ...(r.driftExit && !left && p.finished===null && {
      driftExit:{...r.driftExit,fill:Math.max(.001,roundForWire(r.driftExit.fill))},
    }),
    miniTurboTier:r.miniTurboTier, hop:roundForWire(r.hop), grass:roundForWire(r.grass),
    autoDrift:r.autoDrift, impactSide:roundForWire(r.impactSide), impactKind:r.impactKind,
    throttle:roundForWire(r.throttle), impact:roundForWire(r.impact), finished:p.finished, left,
  }
}

const unit=(n:number)=>Number.isFinite(n) && n>=0 && n<=1
const tier=(n:number)=>Number.isInteger(n) && n>=0 && n<=3
const validExit=(e?:DriftExit)=>e===undefined || e && (e.stage==='catch' || e.stage==='banked') &&
  tier(e.tier) && e.tier>0 && unit(e.fill) && e.fill>0
function validSeat(s:CircuitSeat) {
  return s && Number.isFinite(s.distance) && Math.abs(s.distance)<100000 &&
    Number.isFinite(s.lateral) && Math.abs(s.lateral)<72 && validWild(s.wild) && validTrick(s.trick) &&
    Number.isFinite(s.speed) && s.speed>=0 && s.speed<200 &&
    Number.isFinite(s.sideSpeed) && Math.abs(s.sideSpeed)<100 &&
    Number.isFinite(s.steer) && Math.abs(s.steer)<=1 &&
    Number.isFinite(s.yaw) && Math.abs(s.yaw)<=2 &&
    Number.isFinite(s.rpm) && s.rpm>=0 && s.rpm<20000 &&
    Number.isInteger(s.gear) && s.gear>=1 && s.gear<=6 &&
    Number.isFinite(s.nitro) && s.nitro>=0 && s.nitro<=1 &&
    Number.isFinite(s.throttle) && s.throttle>=0 && s.throttle<=1 &&
    Number.isFinite(s.impact) && s.impact>=0 && s.impact<=1 &&
    Number.isFinite(s.impactSide) && Math.abs(s.impactSide)<=1 &&
    (s.impactKind==='car' || s.impactKind==='steel' || s.impactKind==='fence') && typeof s.autoDrift==='boolean' &&
    Number.isFinite(s.assist) && s.assist>=0 && s.assist<=1 &&
    unit(s.driftCharge) && tier(s.driftTier) && validExit(s.driftExit) && unit(s.hop) && unit(s.grass) &&
    tier(s.miniTurboTier) && Number.isFinite(s.miniTurbo) && s.miniTurbo>=0 && s.miniTurbo<10 &&
    (s.finished===null || (Number.isFinite(s.finished) && s.finished>=0 && s.finished<=maxSeconds+.01)) &&
    typeof s.left==='boolean' && typeof s.brake==='boolean' && typeof s.boost==='boolean' && typeof s.drifting==='boolean'
}

export function validCircuitFrame(data:unknown, count:number, gates:RaceItems['gates'],
  available?:RaceItems['availableKinds']):data is CircuitSnapshot {
  const f = data as CircuitSnapshot
  return validCount(count) && !!f && Number.isInteger(f.tick) && f.tick>=0 && f.tick<=capTicks &&
    Number.isInteger(f.deadline) && f.deadline>=f.tick && f.deadline<=capTicks &&
    typeof f.done==='boolean' && Array.isArray(f.seats) && f.seats.length===count &&
    f.seats.every(validSeat) && validRough(f.rough,count) && validPowers(f.powers,count,gates,available)
}

// Keep finish times after a disconnect. A car which left mid-lap cannot
// block a live driver, take a place, or strand everyone on the results screen.
export function circuitOrder(frame:CircuitSnapshot) {
  const seats = frame.seats
  return seats.map((_,i)=>i).sort((a,b)=>{
    const x = seats[a], y = seats[b]
    if(x.finished!==null || y.finished!==null) {
      if(x.finished===null) return 1
      if(y.finished===null) return -1
      return x.finished-y.finished || a-b
    }
    return Number(x.left)-Number(y.left) || y.distance-x.distance || a-b
  })
}

export function lapPercent(distance:number, length:number) {
  // Multiplying a lap by .87 can divide back to just below the boundary.
  // Correct floating-point roundoff without promoting unfinished drivers.
  return clamp(Math.floor((distance/length+Number.EPSILON)*100),0,99)
}

// The same rules as in a race on one machine (bump.ts): both drivers are people here.
function contact(first:Race, second:Race, dt:number) {
  const a = first.player, b = second.player
  const gap = a.distance - b.distance
  const overlap = a.halfLength + b.halfLength - Math.abs(gap)
  if(overlap<=0) return
  const width = a.halfWidth + b.halfWidth + Math.min(.45,Math.abs(a.yaw-b.yaw)) - Math.abs(a.lateral-b.lateral)
  if(width<=0) return
  // Over the roof of the other one: nobody touches anybody.
  if(passes(a,b)) return
  if(a.parting || b.parting) makeWay(a,b,gap,width,dt)
  else first.bumped(second,gap,width,overlap,dt)
  first.keepLane()
  second.keepLane()
}

function setGrid(driver:Race['player'],slot:number) {
  driver.distance = -5-Math.floor(slot/2)*7.4
  driver.lateral = (slot%2 ? 1:-1)*2.45
}

export class CircuitHost {
  readonly drivers:Race[]
  readonly items:RaceItems
  readonly rough?:RoughRun
  private readonly left:boolean[]
  private readonly commands:(Drive & {active:boolean})[]
  private fraction=0
  tick=0
  deadline:number
  done=false

  constructor(track:Track, models:Car[], assisted:readonly boolean[] = [], seed=track.seed,
    handicaps:readonly Handicap[] = []) {
    checkGrid(models.length)
    this.deadline=gridTicks+lapLimit(track.length)*tickRate
    this.drivers = models.map((car,slot)=>{
      const race = new Race(track,car,makeTune(car),false,'rookie',1,assisted[slot]!==false,
        undefined,undefined,false,undefined,undefined,handicaps[slot])
      setGrid(race.player,slot)
      return race
    })
    this.left = models.map(()=>false)
    this.commands = models.map(()=>({...idle,active:true}))
    this.items = new RaceItems(this.drivers[0].track,this.drivers.map(d=>d.player),
      'rookie',true,this.drivers.map(d=>d.assisted))
    this.items.hosted=true
    this.items.setSeed(seed)
    this.drivers.forEach((d,i)=>d.bindNetworkItems(this.items,i))
    if(track.openSides) this.rough=new RoughRun(this.drivers[0].track,this.drivers.length)
  }

  advance(dt:number, commands:readonly (Drive|undefined)[], online:readonly boolean[]) {
    if(this.done) return
    for(let i=0;i<this.drivers.length;i++) {
      if(!online[i]) this.left[i]=true
      const input = commands[i]??idle
      const command = this.commands[i]
      command.active = !this.left[i]
      command.steer = input.steer
      command.throttle = input.throttle
      command.brake = input.brake
      command.boost = input.boost
      command.handbrake = input.handbrake
      command.itemNext ||= input.itemNext===true
      command.itemHold=input.itemHold===true
      command.itemAuto=input.itemAuto===true
      if(input.item && !command.item) {
        command.item=true
        command.itemBack=input.itemBack===true
      }
      command.reset ||= input.reset
    }
    this.fraction += clamp(dt,0,.125)*tickRate
    while(this.fraction>=1 && !this.done) {
      this.fraction--
      this.step()
    }
  }

  private step() {
    this.tick++
    let running=0
    for(let i=0;i<this.drivers.length;i++) {
      const driver = this.drivers[i]
      if(this.left[i] || driver.player.finished!==null) continue
      const command = this.commands[i]
      // Race.recover sees no AI traffic in this mode. Reserve a safe lane
      // among the real players before committing a reset.
      const lane = command.reset && !driver.countdown ? this.recoveryLane(i) : undefined
      command.reset = lane !== undefined
      driver.step(1/tickRate, command)
      if(lane!==undefined) driver.player.lateral = lane
      command.reset=false
      if(driver.player.finished!==null) this.deadline=Math.min(this.deadline,this.tick+finishWindow(driver.track.length))
      else running++
    }
    // All cars advance before contact so the host has no ordering advantage.
    for(const driver of this.drivers) driver.player.land(1/tickRate)
    for(let i=0;i<this.drivers.length;i++) {
      if(this.left[i] || this.drivers[i].player.finished!==null) continue
      for(let j=i+1;j<this.drivers.length;j++) {
        if(!this.left[j] && this.drivers[j].player.finished===null) contact(this.drivers[i],this.drivers[j],1/tickRate)
      }
    }
    if(this.rough && this.tick>gridTicks) {
      const time=(this.tick-gridTicks)/tickRate
      this.drivers.forEach((d,i)=>{ if(!this.left[i]) d.playHosted(this.rough!,1/tickRate,time) })
      this.rough.roll(1/tickRate,time,this.drivers.map(d=>d.player),this.drivers.length)
    }
    // Advance pickups once for the whole track. No seat, even the host's,
    // may simulate independently or consume the same press twice.
    if(this.tick>gridTicks) this.items.stepAll(1/tickRate,this.commands)
    for(const command of this.commands) command.item=command.itemBack=command.itemNext=false
    this.done = running===0 || this.tick>=this.deadline
  }

  private recoveryLane(slot:number) {
    const p = this.drivers[slot].player
    const postResetSpeed = Math.min(10,p.speed*.55)
    const clear = (gap:number, speed:number, padding:number) =>
      gap>padding && gap+speed*.35>padding || gap< -padding && gap+speed*.35< -padding
    return [0,-2.8,2.8,-5.6,5.6,-8.4,8.4].find(lane =>
      this.drivers[slot].recoveryFits(lane) && Math.abs(lane)<=p.limit-1.19 && this.drivers.every(({player:q},j)=>
        j===slot || this.left[j] || q.finished!==null ||
        clear(q.distance-p.distance,q.speed-postResetSpeed,5) ||
        clear(q.lateral-lane,q.sideSpeed,p.halfWidth+q.halfWidth+.16+Math.min(.45,Math.abs(q.yaw)))))
  }

  snapshot():CircuitSnapshot {
    return {tick:this.tick,deadline:this.deadline,done:this.done,powers:readPowers(this.items),
      ...(this.rough && {rough:readRough(this.rough)}),
      seats:this.drivers.map((driver,i)=>readSeat(driver,this.left[i]))}
  }
}

// The stock race HUD and camera read a Race, with the local player first.
// This read-only presentation is separate from the authoritative simulation.
export class CircuitPlayback extends Race {
  readonly order:number[]
  standings:number[]
  readonly bySlot:Race['player'][]
  readonly hops:number[]
  private readonly seatOf:number[]
  private rank = 1
  private older?:CircuitSnapshot
  private newer?:CircuitSnapshot
  private cursor = 0
  private readonly delay:number
  private readonly local:number
  private elapsed = 0
  override get position() { return this.rank }
  get latest() { return this.newer }
  get stalled() { return this.elapsed>1 }
  get watching() {
    const frame=this.newer
    const finish=frame?.seats[this.local].finished
    if(!frame || finish==null || this.time-finish<2.5) return this.local
    return this.standings.find(i=>!frame.seats[i].left && frame.seats[i].finished===null) ?? this.local
  }

  get rivalGap() {
    const frame=this.newer
    if(!frame) return
    const ahead=this.rank>1
    const position=ahead?this.rank-1:2
    const slot=this.standings[position-1]
    const rival=frame.seats[slot]
    if(rival.left && rival.finished===null) return
    const distance=Math.round(Math.abs(frame.seats[this.local].distance-rival.distance))
    return {slot,position,distance,ahead,finished:rival.finished!==null}
  }

  constructor(track:Track, models:Car[], local:number, assisted=true, handicaps:readonly Handicap[] = []) {
    checkGrid(models.length,local)
    const car = models[local]
    super({...track,laps:1},car,makeTune(car),false,'rookie',0,assisted,
      undefined,undefined,false,undefined,undefined,handicaps[local])
    this.local = local
    this.delay = local===0?0:snapshotTicks
    this.standings = models.map((_,i)=>i)
    this.hops = models.map(()=>0)
    this.order = [local,...models.map((_,i)=>i).filter(i=>i!==local)]
    this.bySlot = models.map((model,i)=>{
      const player = i===local ? this.player : new Race(track,model,makeTune(model),false,'rookie',1,false,
        undefined,undefined,false,undefined,undefined,handicaps[i]).player
      setGrid(player,i)
      return player
    })
    this.racers.splice(0,this.racers.length,...this.order.map(i=>this.bySlot[i]))
    const items=new RaceItems(this.track,this.racers,'rookie',true,[assisted])
    items.guest=local!==0
    items.hosted=true
    this.bindNetworkItems(items,0)
    if(track.openSides) this.rough=new RoughRun(this.track,models.length)
    this.seatOf=models.map((_,i)=>this.order.indexOf(i))
    this.rank=local+1
  }

  accept(data:unknown) {
    if(data===this.newer || !validCircuitFrame(data,this.bySlot.length,this.items.gates,this.items.availableKinds) ||
      (this.newer && data.tick<=this.newer.tick)) return false
    this.older = this.newer ?? data
    this.newer = data
    showPowers(this.items,data.powers,this.order)
    this.standings = circuitOrder(data)
    this.rank = this.standings.indexOf(this.local)+1
    this.elapsed = 0
    if(!this.delay || data.done) this.cursor=data.tick
    else {
      // Stay one packet behind real time. Gentle correction absorbs LAN
      // jitter without reversing the camera when a late packet turns up.
      const correction = data.tick-this.delay-this.cursor
      this.cursor = Math.max(this.older.tick, this.cursor + clamp(correction*.15,0,1))
    }
    return true
  }

  sample(dt:number) {
    this.elapsed+=dt
    const newer = this.newer, older = this.older
    if(!newer || !older) return
    if(this.delay) this.cursor=Math.min(newer.tick,this.cursor+dt*tickRate)
    const mix = newer.tick===older.tick?1:clamp((this.cursor-older.tick)/(newer.tick-older.tick),0,1)
    const blend = (a:number,b:number)=>a+(b-a)*mix
    if(this.delay && newer!==older)
      samplePowers(this.items,older.powers,newer.powers,(newer.tick-older.tick)/tickRate,mix)
    this.countdown=Math.max(0,(gridTicks-this.cursor)/tickRate)
    this.time=Math.max(0,(this.cursor-gridTicks)/tickRate)
    if(this.rough) showRough(this.rough,older.rough,newer.rough,mix,this.seatOf,this.time)
    for(let i=0;i<this.bySlot.length;i++) {
      const p=this.bySlot[i], a=older.seats[i], b=newer.seats[i]
      this.hops[i]=blend(a.hop,b.hop)
      const wa=a.wild, wb=b.wild, wild=(n:1|2|3|4|5)=>blend(wa?.[n]??0,wb?.[n]??0)
      p.stand=wa?.[0]!=null && wb?.[0]!=null ? blend(wa[0],wb[0]) : wb?.[0]??undefined
      p.air=wild(1); p.tilt=wild(2); p.climb=wild(3); p.heave=wild(4); p.heath=wild(5)
      p.distance=blend(a.distance,b.distance)
      p.lateral=Math.abs(b.lateral-a.lateral)>2?b.lateral:blend(a.lateral,b.lateral)
      p.speed=blend(a.speed,b.speed)
      p.sideSpeed=blend(a.sideSpeed,b.sideSpeed)
      p.yaw=blend(a.yaw,b.yaw)
      p.steer=blend(a.steer,b.steer)
      p.boost=b.boost
      p.brake=b.brake
      p.trick=readTrick(b.trick)
      p.finished=b.left?-10:b.finished
      p.rpm=blend(a.rpm,b.rpm)
      if(b.left) {
        p.speed=p.sideSpeed=0
        p.boost=p.brake=false
      } else if(b.finished!==null) {
        // Roll away from the beam while the other players finish.
        const t=clamp(this.time-b.finished+(newer.done?this.elapsed:0),0,b.speed/12)
        p.speed=Math.max(0,b.speed-12*t)
        p.distance=b.distance+(b.speed+p.speed)*.5*t
        p.sideSpeed=0
        p.steer*=Math.exp(-4*t)
        p.yaw*=Math.exp(-4*t)
        p.boost=false
        p.brake=p.speed>0
      }
      if(i===this.local) {
        this.nitro=blend(a.nitro,b.nitro)
        this.rpm=b.finished===null?blend(a.rpm,b.rpm):900+(b.rpm-900)*p.speed/Math.max(1,b.speed)
        this.gear=b.gear
        this.impact=b.finished===null?b.impact:0
        this.impactKind=b.impactKind
        this.impactSide=b.impactSide
        this.drifting=b.finished===null && b.drifting
        this.autoDrift=b.finished===null && b.autoDrift
        this.driftCharge=b.driftCharge
        this.driftTier=b.driftTier
        this.driftExit=b.finished===null && !b.left ? b.driftExit : undefined
        this.miniTurbo=b.miniTurbo
        this.miniTurboTier=b.miniTurboTier
        this.hop=this.hops[i]
        this.grass=blend(a.grass,b.grass)
        this.assistBraking=b.finished===null?b.assist:0
        this.throttle=b.finished===null?b.throttle:0
        this.tricks?.watch(dt,p)
      }
    }
  }
}
