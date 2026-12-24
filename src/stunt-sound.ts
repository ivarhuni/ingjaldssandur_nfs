import type { StuntStudio } from './audio'
import type { ImpactKind, SetPieceKind } from './impact-kit'
import { roundTheStunt } from './open-track'
import type { Race } from './race'
import { fordDepth, fordLip } from './race-ford-depth'
import { makeJumpPose } from './race-jumps'
import { pieceKinds } from './set-piece'
import { crossedCue, cueGap, pieceCues } from './set-piece-cues'
import { coursePieces, levelPose } from './set-piece-director'
import type { Track } from './types'

type Driver = Pick<Race['player'],'distance'|'lateral'|'speed'|'yaw'|'halfWidth'|'halfLength'|'car'>
type Contact = 'launch' | 'landing' | 'splash' | {delay:number, side:number}
const clamp = (x:number) => Math.min(1,Math.max(0,x))
// The layered landing and the set-piece rush, played on the race's impact bus.
export type StuntLayers = {
  impact(t:number, kind:ImpactKind, intensity:number):void
  setPiece(t:number, kind:SetPieceKind, seconds:number, strength:number):void
  // The car going into water. Without it only the spray below is heard.
  splash?(t:number, intensity:number, pan:number):void
}
const noKeys:readonly {at:number}[] = []
// A landing reaches full weight after this long in the air.
const fullAirtime = 1.2
export const landingWeight = (airtime:number, pace:number) =>
  Number.isFinite(airtime) && Number.isFinite(pace)
    ? clamp((.35 + .65*clamp(airtime/fullAirtime)) * Math.sqrt(clamp(pace))) : 0

// One fan per side. Let the leading tyre start it and the trailing tyre
// release it. A little hysteresis keeps a skim along a bank from chattering.
class FordSide {
  depth = 0
  wet = false
  hit = false
  runoff = 0
  delay = 0
  private load = 0
  private front = 0
  private nose = 0
  private rear = 0
  private tail = 0

  reset() {
    this.wet = this.hit = false
    this.depth = this.runoff = this.load = this.delay = 0
  }

  update(track:Track, front:number, nose:number, rear:number, tail:number, dt:number) {
    const a = fordDepth(track,front,nose), b = fordDepth(track,rear,tail)
    this.depth = (a+b)*.5
    const threshold = this.wet ? .04 : .18
    const wet = Math.max(a,b)>threshold
    this.hit = dt>0 && wet && !this.wet
    this.runoff = dt>0 && !wet ? this.load : 0
    this.delay = 0
    if (this.hit || this.runoff) {
      // Locate this tyre's crossing within the step, even in a slide.
      // Schedule the two sides a frame behind with their real separation.
      // Eight halvings resolve 0.33 ms at 12 Hz, only at the bank.
      let lo = 0, hi = 1
      for (let i=0; i<8; i++) {
        const u = (lo+hi)*.5
        const f = fordDepth(track,this.front+(front-this.front)*u,this.nose+(nose-this.nose)*u)
        const r = fordDepth(track,this.rear+(rear-this.rear)*u,this.tail+(tail-this.tail)*u)
        if ((Math.max(f,r)>threshold)===wet) hi = u
        else lo = u
      }
      this.delay = dt*hi
    }
    this.load = wet ? Math.max(this.load,this.depth) : 0
    this.wet = wet
    this.front = front
    this.nose = nose
    this.rear = rear
    this.tail = tail
  }
}

// The same station drives the car, the tyre mix and the wind. A seek can
// restore steady air or spray, but cannot reconstruct a missed impact.
export class StuntMix {
  private readonly pose = makeJumpPose()
  private readonly keys
  private readonly rings
  private readonly crossing:{cue?:{at:number}, key:number} = {key:NaN}
  private previous = NaN
  private clock = -Infinity
  private launchedAt = NaN
  readonly left = new FordSide()
  readonly right = new FordSide()
  splashPan = 0
  splashDepth = 0
  wind = 0
  sweep = 0
  water = 0
  pace = 0
  discontinuity = false
  // Seconds in the air, set on the frame that reports a landing.
  airtime = 0
  // Loop length in metres, set only on the frame the car enters a loop.
  entered = 0
  // Quiet before size: 0 to 1 while the car hangs in the air or tips over the top.
  quiet = 0
  private hang = 0
  get airborne() { return this.pose.airborne }

  constructor(private readonly track:Track) {
    // The cue table: each ring's bars, and the pieces whose kind cues a
    // rush of air over their span.
    this.keys = pieceCues(track).filter(c=>c.name==='key').map(c=>({at:c.at}))
    this.rings = coursePieces(track).filter(p=>pieceKinds[p.kind].cues?.some(c=>c.name==='rush'))
      .map(p=>({start:p.start,end:p.start+p.span}))
  }

  reset() {
    this.previous = NaN
    this.clock = -Infinity
    this.discontinuity = false
    this.launchedAt = NaN
    this.airtime = this.entered = 0
    this.pose.airborne = false
    this.left.reset()
    this.right.reset()
    this.splashPan = this.splashDepth = 0
    this.wind = this.water = this.sweep = this.pace = this.quiet = this.hang = 0
  }

  private ford({distance,lateral,yaw,halfWidth,halfLength,car}:Driver, dt:number) {
    const {left,right,track} = this
    this.splashPan = this.splashDepth = 0
    if (this.airborne) {
      left.reset()
      right.reset()
      this.water = 0
      return
    }
    // Match the wheel offsets and rotation of the bow waves in race-fords.
    const bike = car.id==='motorbike'
    const half = bike ? 0 : halfWidth*.81, axle = bike ? .735 : halfLength*.58
    const cs = Math.cos(yaw), sn = Math.sin(yaw)
    const front = distance+axle*cs, rear = distance-axle*cs
    const nose = lateral+axle*sn, tail = lateral-axle*sn
    const x = half*cs, d = half*sn
    left.update(track,front+d,nose-x,rear+d,tail-x,dt)
    right.update(track,front-d,nose+x,rear-d,tail+x,dt)
    this.water = (left.depth+right.depth)*.5
    if (left.hit || right.hit) {
      // Measure the channel one lip ahead. A skim gets a smaller bow wave
      // even on a slow frame that missed the shallows altogether.
      const at = front+fordLip
      this.splashDepth = (fordDepth(track,at+d,nose-x)+fordDepth(track,at-d,nose+x))*.5
      this.splashPan = left.hit!==right.hit ? (left.hit ? -.53 : .53)
        : Math.max(-.53,Math.min(.53,(left.delay-right.delay)*26))
    }
  }

  update(player:Driver, dt:number, t:number):Contact | undefined {
    const {distance,lateral,speed} = player
    const previous = this.previous, moved = distance - previous
    this.discontinuity = cueGap(previous,distance,speed,dt,t,this.clock)
    const continuous = !this.discontinuity && speed>0 && moved>0
    this.previous = distance
    this.clock = t
    this.pace = clamp(speed/58)
    const wasAirborne = this.airborne, wasWet = this.left.wet || this.right.wet
    // Whoever drives round it over the grass passes under no bar and leaves no
    // ramp: he hears his own wheels, and coming back on is no landing.
    const round = roundTheStunt(this.track,player)
    const jump = !round && levelPose(this.track,distance,lateral,speed,this.pose)
    if (round) {
      this.pose.airborne = false
      this.launchedAt = NaN
    }
    if (this.discontinuity) {
      this.left.reset()
      this.right.reset()
    }
    this.ford(player,continuous && speed>=1 && !wasAirborne ? dt : 0)
    this.wind = this.sweep = this.entered = this.quiet = 0
    if (jump && this.airborne) {
      this.wind = .58 + .42*clamp(this.pose.lift/7)
      this.sweep = clamp(.53-this.pose.pitch*1.43)
      this.hang += dt
      this.quiet = clamp((this.hang-.1)*5)
    } else {
      this.hang = 0
      const base = Math.floor(distance/this.track.length)*this.track.length
      const station = distance-base
      if (!round) for (const loop of this.rings) {
        if (station<=loop.start || station>=loop.end) continue
        const u = (station-loop.start)/(loop.end-loop.start)
        if (continuous && previous-base<=loop.start) this.entered = loop.end-loop.start
        // A low rush up the wall, opening out as the nose tips downhill.
        this.wind = Math.sin(Math.PI*u)**2
        this.sweep = u
        this.quiet = clamp((u-.3)*9)*clamp((.62-u)*12)
        const {cue,key} = crossedCue(continuous ? this.keys : noKeys,previous,distance,this.track.length,this.crossing)
        if (cue) {
          // Subtract the fraction of this frame already past the bar.
          // Keep a stable short lead on fast displays. Only slower
          // frames need a longer window to preserve the rhythm.
          const lead = Math.min(1/12, Math.max(1/30,dt))
          const delay = Math.max(0,lead-dt*(distance-key)/moved)
          return {delay,side:Math.max(-1,Math.min(1,2*lateral/this.track.width))}
        }
        break
      }
    }
    if (!continuous) return
    if (!round && this.airborne !== wasAirborne) {
      if (this.airborne) this.launchedAt = t
      else this.airtime = Number.isFinite(this.launchedAt) ? Math.max(0,t-this.launchedAt) : 0
      return this.airborne ? 'launch' : 'landing'
    }
    if (!wasWet && (this.left.hit || this.right.hit)) return 'splash'
  }
}

// Two independent sides of the shared noise buffer feed a moving pressure
// band and a finer spray. No new samples, timers or sources per render frame.
export class StuntSound {
  private readonly mix:StuntMix
  private readonly sources:AudioBufferSourceNode[] = []
  private readonly ears:AudioParam[] = []
  private bias = 0
  private readonly body:AudioParam
  private readonly edge:AudioParam
  private readonly pressure:AudioParam
  private readonly spray:AudioParam
  private transients?:GainNode
  private rushing = false
  private keyOnset = -Infinity

  static for(s:StuntStudio, out:AudioNode, track:Track, layers?:StuntLayers) {
    if (coursePieces(track).length) return new StuntSound(s,out,track,layers)
  }

  private constructor(private readonly s:StuntStudio, private readonly out:AudioNode, track:Track,
                      private readonly layers?:StuntLayers) {
    this.mix = new StuntMix(track)
    const {ctx} = s
    s.hits.prepare('tyre')
    const low = new BiquadFilterNode(ctx,{type:'bandpass',frequency:370,Q:.71})
    const high = new BiquadFilterNode(ctx,{type:'bandpass',frequency:2800,Q:.92})
    this.pressure = low.frequency
    this.spray = high.frequency
    const body = s.bus(out,0), edge = s.bus(out,0)
    this.body = body.gain
    this.edge = edge.gain
    low.connect(body)
    high.connect(edge)
    for (const side of [-1,1]) {
      const src = new AudioBufferSourceNode(ctx,{buffer:s.noise,loop:true,playbackRate:.87+.05*side})
      const ear = new StereoPannerNode(ctx,{pan:.67*side})
      src.connect(ear)
      this.ears.push(ear.pan)
      ear.connect(low)
      ear.connect(high)
      src.start(ctx.currentTime,side<0 ? .46 : 1.52)
      this.sources.push(src)
    }
  }

  private strike(kind:Contact, t:number, speed:number) {
    const {s} = this
    const out = this.transients ??= s.bus(this.out)
    const k = Math.sqrt(this.mix.pace)
    if (typeof kind==='object') {
      // The bar overhead goes past as a dull wooden knock and a puff of air,
      // the same at every bar of every ring: three bars in tune, a quarter of
      // a second apart, are a siren. Ease the wind bed under the attack.
      const {delay,side} = kind, at = t+delay
      this.keyOnset = at
      s.note(out,at,'triangle',165,.086,.12*k,0,.002,98,.037)
      s.burst(out,at,520,.8,.1,.16*k,-.3*side,.004)
    } else if (kind==='launch') {
      // Suspension unloading at the lip, followed by the open wheel arches.
      s.burst(out,t,660,.72,.13,.43*k,-.1)
      s.note(out,t+.006,'triangle',124,.194,.19*k,0,.009,82,.108)
      s.burst(out,t+.019,1820,.85,.31,.31*k,.18,.052)
      this.layers?.setPiece(t,'jump',0,k)
    } else if (kind==='landing') {
      // A weight thump and suspension clunk that grow with the airtime.
      const weight = landingWeight(this.mix.airtime,this.mix.pace)
      this.layers?.impact(t,'landing',weight)
      const rear = t+Math.min(.089,2.45/speed)
      s.hits.play(out,t,'tyre',.39*k,-.18,.91)
      s.note(out,t,'sine',133,.246,.28*k,0,.005,51,.079)
      s.hits.play(out,rear,'tyre',.27*k,.19,1.08)
      s.burst(out,rear,1260,.76,.209,.34*k,.12,.013)
      s.duckMusic?.(t,2+3*weight,.1,.5)
    } else {
      // One bow wave per crossing, aimed towards the first tyre in.
      const pan = this.mix.splashPan, bow = k*Math.sqrt(.2+.8*this.mix.splashDepth)
      this.layers?.splash?.(t,clamp(.25+.75*bow),pan)
      s.burst(out,t,410,.53,.36,.64*bow,pan,.024)
    }
  }

  // Steer the existing noise pair towards the wet tyres. Restore its
  // spread in deep water and before the same pair carries the wind.
  private steer(bias:number, t:number) {
    if (bias===this.bias || (bias!==0 && Math.abs(bias-this.bias)<.015)) return
    this.bias = bias
    const width = .67*(1-Math.abs(bias))
    this.ears[0].setTargetAtTime(.72*bias-width,t,.012)
    this.ears[1].setTargetAtTime(.72*bias+width,t,.012)
  }

  private fan(side:FordSide, pan:number, t:number) {
    if (!side.hit && !side.runoff) return
    t += side.delay
    const out = this.transients ??= this.s.bus(this.out)
    const k = Math.sqrt(this.mix.pace)
    if (side.hit) {
      this.s.burst(out,t,1640+1270*k+620*pan,.76,.43,.34*k,pan,.023)
    } else {
      // A sheet sliding off the arch, then the last few fine drops.
      const load = side.runoff*k
      this.s.burst(out,t,1020+520*k,.83,.23,.205*load,pan,.018)
      this.s.burst(out,t+.09+.022*pan,3200-410*pan,1.4,.105,.109*load,pan,.007)
    }
  }

  update(player:Driver, dt:number, t:number) {
    const cue = this.mix.update(player,dt,t)
    if (this.mix.discontinuity) this.cut(t)
    if (cue) this.strike(cue,t,player.speed)
    const {left,right} = this.mix
    this.steer((right.depth-left.depth)/Math.max(.28,right.depth+left.depth),t)
    if (player.car.id==='motorbike') this.fan(left,0,t)
    else {
      this.fan(left,-.68,t)
      this.fan(right,.68,t)
    }
    // The rush of air follows the car round the whole loop.
    if (this.mix.entered && player.speed>0)
      this.layers?.setPiece(t,'loop',this.mix.entered/player.speed,Math.sqrt(this.mix.pace))
    const {wind,water,sweep,pace} = this.mix
    const active = pace>0 && (wind>0 || water>0)
    if (active || this.rushing) {
      const strength = Math.sqrt(pace)
      // With the engine and the song out of the way, the air is what is left.
      const rush = (t>=this.keyOnset && t<this.keyOnset+.085 ? .124 : .235)*(1+1.1*this.mix.quiet)
      this.body.setTargetAtTime((rush*wind+.34*water)*strength,t,this.mix.discontinuity ? .014 : .044)
      if (typeof cue==='object' && t<this.keyOnset) {
        this.body.setTargetAtTime(.124*wind*strength,this.keyOnset,.044)
      }
      this.edge.setTargetAtTime((.052*wind*(1+1.4*this.mix.quiet)+.154*water)*strength,t,this.mix.discontinuity ? .014 : active ? .027 : .083)
      if (active) {
        this.pressure.setTargetAtTime(290+230*sweep+147*pace+475*water,t,.055)
        this.spray.setTargetAtTime(1330+1130*sweep+740*pace+1730*water,t,.046)
      }
      this.rushing = active
    }
    return this.mix
  }

  private cut(t:number) {
    if (!this.transients) return
    // The bar may still be queued. Silence it before its attack, but ease
    // out an already sounding note to avoid a click.
    if (t<=this.keyOnset) {
      this.body.cancelScheduledValues(this.keyOnset)
      this.transients.gain.setValueAtTime(0,t)
    } else {
      // Release a knock that has just struck at once, everything else softly,
      // and leave nothing under the next screen.
      this.transients.gain.setTargetAtTime(0,t,t<this.keyOnset+.11 ? .004 : .014)
    }
    this.keyOnset = -Infinity
    this.transients = undefined
  }

  reset(t:number) {
    this.mix.reset()
    this.steer(0,t)
    this.rushing = false
    this.cut(t)
    this.body.setTargetAtTime(0,t,.014)
    this.edge.setTargetAtTime(0,t,.014)
  }

  stop(t:number) {
    this.reset(t)
    for (const src of this.sources) src.stop(t+.12)
  }
}
