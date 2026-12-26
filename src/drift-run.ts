import { write } from './party/album'
import { tracks } from './tracks'
import { performance as buildSpec } from './performance'
import type { Car, Drive, Track, Tune } from './types'

export const driftVenues = [
  {name:'Flugstöðin Ingjaldssandi', track:tracks.find(t=>t.id==='airport')!, length:570, target:5000},
  {name:'Fjaran', track:tracks.find(t=>t.id==='saebol')!, length:576, target:5000},
]

export type DriftVenue = typeof driftVenues[number]
const clamp = (n:number, low:number, high:number) => Math.max(low,Math.min(high,n))
const ease = (v:number, goal:number, rate:number, dt:number) => v+(goal-v)*-Math.expm1(-rate*dt)
const key = (track:Track) => 'need-for-sandur.drift.v1.'+track.id
const session = new Map<string,number>()

export function driftBest(track:Track) {
  const id=key(track)
  const best=session.get(id) ?? 0
  if(typeof window==='undefined') return best
  try {
    const stored=Number(window.localStorage.getItem(id))
    if(Number.isSafeInteger(stored) && stored>best) {
      session.set(id,stored)
      return stored
    }
  } catch { /* Offline privacy settings can make even the getter throw. */ }
  return best
}

export function saveDrift(track:Track, score:number) {
  if(!Number.isSafeInteger(score) || score<=driftBest(track)) return false
  const id=key(track)
  session.set(id,score)
  if(typeof window!=='undefined') {
    try { write(window.localStorage,id,String(score)) } catch { /* Keep the in-session best. */ }
  }
  return true
}

export const driftGateHalfWidth = 3.7
export const slideWindow = 2.65 // seconds to cross through straight on a direction change
type Gate = { at:number, side:number, result:'waiting'|'linked'|'passed'|'missed' }

// The planted front axle follows a bounded arc. Direction input transfers
// weight to that side, rear traction returns when the car settles. A child
// can hold a direction to line up a gate instead of needing to feather it.
export class DriftRun {
  readonly gates:Gate[]
  private readonly spec
  private readonly limit
  private readonly accel
  private readonly response
  private readonly reach
  private tank=1
  private dry=false
  private points=0
  private remainder=0
  private swing=0
  private previousSide=0
  private lastSlide=-Infinity
  private lastDirection=-Infinity
  private linkedTurns=0
  private armed=true
  private resetHeld=false
  distance=0
  lateral=0
  speed=0
  sideSpeed=0
  steer=0
  yaw=0
  slip=0
  boost=false
  sliding=false
  started=false
  elapsed=0
  next=0
  hits=0
  linked=0
  multiplier=1
  notice?: {result:Gate['result'], bonus:number, broke:boolean}
  noticeUntil=0
  constructor(readonly venue:DriftVenue, car:Car, tune:Tune) {
    this.spec=buildSpec(tune)
    const sand=venue.track.id==='saebol'
    this.limit=clamp(car.topSpeed*this.spec.top*.117,24.5,30.4)*(sand?.95:1)
    this.accel=car.acceleration*this.spec.power
    this.response=clamp(car.grip*this.spec.grip,.82,1.17)
    this.reach=sand?7.3:6.4
    const line=sand ? [-4.4,5,-5.2,4.6,-5.4,4.8,-5.1,5.3,-4.2,5] :
      [3.8,-4.1,4.6,-4.3,4.8,-4.1,4.3,-4.8,4,-4.6]
    this.gates=line.map((side,i)=>({at:55+i*(venue.length-90)/9,side,result:'waiting'}))
  }
  get score() { return Math.floor(this.points) }
  get nitrous() { return this.tank }
  get finished() { return this.distance>=this.venue.length }
  get angle() { return Math.abs(this.slip)*180/Math.PI }
  get chain() { return !this.armed ? 0 : Math.max(0,1-(this.elapsed-this.lastSlide)/slideWindow) }

  advance(dt:number, drive:Drive) {
    if(this.finished || !(dt>0)) return
    if(drive.reset && !this.resetHeld) {
      this.lateral=this.sideSpeed=this.steer=this.yaw=this.swing=this.slip=0
      this.sliding=false
      this.lastSlide=-Infinity
      this.multiplier=1
      this.previousSide=this.linkedTurns=0
    }
    this.resetHeld=drive.reset
    if(!this.started && drive.throttle<.05) return
    this.started=true
    this.remainder+=Math.min(dt,.1)
    while(this.remainder>=1/120-1e-10 && !this.finished) {
      this.step(1/120,drive)
      this.remainder-=1/120
    }
  }

  private step(dt:number, drive:Drive) {
    this.elapsed+=dt
    const {boost}=this.spec
    if(!drive.boost || this.tank>.18) this.dry=false
    this.boost=drive.boost && this.speed>4 && drive.throttle>.2 && this.tank>0 && !this.dry
    this.tank=clamp(this.tank+dt*(this.boost?-boost.drain:boost.refill+(this.sliding?boost.slide:0)),0,1)
    if(!this.tank) this.dry=true
    const pull=this.accel+(this.boost?boost.thrust:0)
    const top=this.limit*(this.boost?boost.top:1)
    const drag=.95+this.speed*.028+(drive.handbrake?3.05:0)
    this.speed=clamp(this.speed+dt*(drive.throttle*pull*(1-.81*(this.speed/top)**2)-drive.brake*16-drag),
      0,Math.max(top,this.speed-6*dt))
    const traction=clamp(this.speed/13,0,1)
    this.steer=ease(this.steer,drive.steer,11*this.response,dt)
    // Let go to hold the current line. Brief steering taps shouldn't throw
    // the car back through the centre of the course when a key is released.
    const offset=(this.steer*this.reach-this.lateral)*clamp(Math.abs(this.steer)*5,0,1)
    const push=clamp(offset*.24,-1,1)
    const velocity=clamp(offset*2.35,-9,9)*traction
    this.sideSpeed=ease(this.sideSpeed,velocity,5.5*this.response,dt)
    this.sideSpeed=clamp(this.sideSpeed,-.53*this.speed,.53*this.speed)
    this.lateral+=this.sideSpeed*dt
    // Slip is the angle of the body relative to the direction of travel.
    // Keep braking momentum during a flick, then let the tyres hook up.
    const forward=Math.sqrt(Math.max(0,this.speed*this.speed-this.sideSpeed*this.sideSpeed))
    const course=Math.atan2(this.sideSpeed,forward)
    const grip=this.response*(drive.handbrake?.73:1)
    this.swing=ease(this.swing,push*traction*(drive.handbrake?.76:.55)/grip,3.55*grip,dt)
    this.yaw=clamp(course+this.swing,-1.06,1.06)
    this.slip=this.yaw-course
    const metres=Math.min(this.venue.length-this.distance,forward*dt)
    this.distance+=metres
    this.sliding=this.angle>6 && this.speed>5.8
    if(this.elapsed-this.lastSlide>slideWindow) {
      this.linkedTurns=this.previousSide=0
      this.multiplier=1
    }
    if(this.sliding) {
      this.lastSlide=this.elapsed
      const side=Math.sign(this.slip)
      if(side!==this.previousSide && this.elapsed-this.lastDirection>.25) {
        this.lastDirection=this.elapsed
        if(this.previousSide && this.armed) this.linkedTurns++
        this.previousSide=side
        this.multiplier=Math.min(3,1+.25*this.linkedTurns)
      }
      // Distance integrates speed over time. Reward controlled angle changes
      // and avoid stationary handbrake points or counting a boost as a drift.
      const quality=clamp((this.angle-6)/27,0,1)*clamp((61-this.angle)/15,0,1)
      const rate=(3+10*quality)*(.68+.32*this.speed/this.limit)*this.multiplier
      // After missing the opening gate, keep awarding basic slide points.
      // A first clean gate unlocks the full angle and speed bonus for good.
      // Even a boosted Redline weaving outside every flag stays below target.
      this.points+=metres*(!this.armed && !this.hits?Math.min(5,rate):rate)
    }
    const gate=this.gates[this.next]
    if(!gate || this.distance<gate.at) return
    const clean=Math.abs(this.lateral-gate.side)<driftGateHalfWidth
    const linked=clean && this.elapsed-this.lastSlide<1.4 && this.previousSide===Math.sign(gate.side)
    gate.result=linked?'linked':clean?'passed':'missed'
    if(clean) this.hits++
    if(linked) this.linked++
    const bonus=linked?Math.round(300*this.multiplier):clean?75:0
    this.points+=bonus
    // A miss breaks the chain and keeps banked points. Slides still score at
    // ×1, and turns link again only after the next clean gate.
    const broke=!clean && this.multiplier>1
    this.armed=clean
    if(!clean) {
      this.linkedTurns=0
      this.multiplier=1
    }
    this.notice={result:gate.result,bonus,broke}
    this.noticeUntil=this.elapsed+1
    this.next++
  }
}
