import type { StuntStudio } from './audio'
import type { ImpactKind, SetPieceKind } from './impact-kit'
import { fordDepth } from './race-ford-depth'
import { makeJumpPose } from './race-jumps'
import { pieceKinds } from './set-piece'
import { crossedCue, cueGap, pieceCues } from './set-piece-cues'
import { coursePieces, levelPose } from './set-piece-director'
import type { Racer, Track } from './types'

type Driver = Pick<Racer,'distance'|'lateral'|'speed'>
type Contact = 'launch' | 'landing' | 'splash' | {pitch:number, delay:number, brightness:number}
const clamp = (x:number) => Math.min(1,Math.max(0,x))
// The layered landing and the set-piece rush, played on the race's impact bus.
export type StuntLayers = {
  impact(t:number, kind:ImpactKind, intensity:number):void
  setPiece(t:number, kind:SetPieceKind, seconds:number, strength:number):void
  // The car going into water. Without it only the spray below is heard.
  splash?(t:number, intensity:number, pan:number):void
}
const noKeys:readonly {at:number,pitch:number}[] = []
// A landing reaches full weight after this long in the air.
const fullAirtime = 1.2
export const landingWeight = (airtime:number, pace:number) =>
  Number.isFinite(airtime) && Number.isFinite(pace)
    ? clamp((.35 + .65*clamp(airtime/fullAirtime)) * Math.sqrt(clamp(pace))) : 0

// The highest bar is always overhead. The line on the road changes only
// the short upper partial, never the pitch or the stereo position.
const phrases:Record<string,number[]> = {
  brekka: [784,1046.5,784],
  hraun: [880,1174.66,880],
  alfadalur: [784,1174.66,880],
  airport: [880,1046.5,784],
}

// The same station drives the car, the tyre mix and the wind. A seek can
// restore steady air or spray, but cannot reconstruct a missed impact.
export class StuntMix {
  private readonly pose = makeJumpPose()
  private readonly keys
  private readonly rings
  private readonly crossing:{cue?:{at:number,pitch:number}, key:number} = {key:NaN}
  private previous = NaN
  private clock = -Infinity
  private launchedAt = NaN
  private wet = false
  wind = 0
  sweep = 0
  water = 0
  pace = 0
  discontinuity = false
  // Seconds in the air, set on the frame that reports a landing.
  airtime = 0
  // Loop length in metres, set only on the frame the car enters a loop.
  entered = 0
  get airborne() { return this.pose.airborne }

  constructor(private readonly track:Track) {
    // The cue table: each ring's keys, struck with the circuit's phrase,
    // and the pieces whose kind cues a rush of air over their span.
    const phrase = phrases[track.id] ?? phrases.brekka
    this.keys = pieceCues(track).filter(c=>c.name==='key').map(c=>({at:c.at,pitch:phrase[c.ordinal]}))
    this.rings = coursePieces(track).filter(p=>pieceKinds[p.kind].cues?.some(c=>c.name==='rush'))
      .map(p=>({start:p.start,end:p.start+p.span}))
  }

  reset() {
    this.previous = NaN
    this.clock = -Infinity
    this.discontinuity = false
    this.launchedAt = NaN
    this.airtime = this.entered = 0
    this.pose.airborne = this.wet = false
    this.wind = this.water = this.sweep = this.pace = 0
  }

  update({distance,lateral,speed}:Driver, dt:number, t:number):Contact | undefined {
    const previous = this.previous, moved = distance - previous
    this.discontinuity = cueGap(previous,distance,speed,dt,t,this.clock)
    const continuous = !this.discontinuity && speed>0 && moved>0
    this.previous = distance
    this.clock = t
    this.pace = clamp(speed/58)
    const wasAirborne = this.airborne, wasWet = this.wet
    const jump = levelPose(this.track,distance,lateral,speed,this.pose)
    this.water = this.airborne ? 0 : fordDepth(this.track,distance,lateral)
    this.wet = this.water > (this.wet ? .04 : .18)
    this.wind = this.sweep = this.entered = 0
    if (jump && this.airborne) {
      this.wind = .58 + .42*clamp(this.pose.lift/7)
      this.sweep = clamp(.53-this.pose.pitch*1.43)
    } else {
      const base = Math.floor(distance/this.track.length)*this.track.length
      const station = distance-base
      for (const loop of this.rings) {
        if (station<=loop.start || station>=loop.end) continue
        const u = (station-loop.start)/(loop.end-loop.start)
        if (continuous && previous-base<=loop.start) this.entered = loop.end-loop.start
        // A low rush up the wall, opening out as the nose tips downhill.
        this.wind = Math.sin(Math.PI*u)**2
        this.sweep = u
        const {cue,key} = crossedCue(continuous ? this.keys : noKeys,previous,distance,this.track.length,this.crossing)
        if (cue) {
          // Subtract the fraction of this frame already past the bar.
          // Keep a stable short lead on fast displays. Only slower
          // frames need a longer window to preserve the rhythm.
          const lead = Math.min(1/12, Math.max(1/30,dt))
          const delay = Math.max(0,lead-dt*(distance-key)/moved)
          return {pitch:cue.pitch,delay,brightness:clamp(.5+lateral/this.track.width)}
        }
        break
      }
    }
    if (!continuous) return
    if (this.airborne !== wasAirborne) {
      if (this.airborne) this.launchedAt = t
      else this.airtime = Number.isFinite(this.launchedAt) ? Math.max(0,t-this.launchedAt) : 0
      return this.airborne ? 'launch' : 'landing'
    }
    if (this.wet && !wasWet) return 'splash'
  }
}

// Two independent sides of the shared noise buffer feed a moving pressure
// band and a finer spray. No new samples, timers or sources per render frame.
export class StuntSound {
  private readonly mix:StuntMix
  private readonly sources:AudioBufferSourceNode[] = []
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
      const ear = src.connect(new StereoPannerNode(ctx,{pan:.67*side}))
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
      // A hollow mallet knock, then the ringing bar and its much shorter
      // inharmonic overtone. Ease the wind bed under the attack.
      const {pitch,delay,brightness} = kind, at = t+delay
      this.keyOnset = at
      s.note(out,at,'triangle',pitch*.49,.086,.104*k,0,.002,pitch*.29,.037)
      s.note(out,at,'sine',pitch,.295,.141*k,0,.004)
      s.note(out,at,'sine',pitch*2.76,.122,(.023+.021*brightness)*k,0,.002)
    } else if (kind==='launch') {
      // Suspension unloading at the lip, followed by the open wheel arches.
      s.burst(out,t,660,.72,.13,.43*k,-.1)
      s.note(out,t+.006,'triangle',124,.194,.19*k,0,.009,274,.108)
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
      // The hole the car makes, its bubbles and the rain back down.
      this.layers?.splash?.(t,clamp(.25+.75*k),0)
      // A bow wave, then two asymmetrical fans breaking off the tyres.
      s.burst(out,t,410,.53,.36,.64*k,0,.024)
      s.burst(out,t+.025,2130,.68,.43,.39*k,-.61,.046)
      s.burst(out,t+.043,3480,.9,.52,.29*k,.64,.058)
    }
  }

  update(player:Driver, dt:number, t:number) {
    const cue = this.mix.update(player,dt,t)
    if (this.mix.discontinuity && t<this.keyOnset+.31) this.cut(t)
    if (cue) this.strike(cue,t,player.speed)
    // The rush of air follows the car round the whole loop.
    if (this.mix.entered && player.speed>0)
      this.layers?.setPiece(t,'loop',this.mix.entered/player.speed,Math.sqrt(this.mix.pace))
    const {wind,water,sweep,pace} = this.mix
    const active = pace>0 && (wind>0 || water>0)
    if (active || this.rushing) {
      const strength = Math.sqrt(pace)
      const rush = t>=this.keyOnset && t<this.keyOnset+.085 ? .124 : .235
      this.body.setTargetAtTime((rush*wind+.34*water)*strength,t,.044)
      if (typeof cue==='object' && t<this.keyOnset) {
        this.body.setTargetAtTime(.124*wind*strength,this.keyOnset,.044)
      }
      this.edge.setTargetAtTime((.052*wind+.154*water)*strength,t,active ? .027 : .083)
      if (active) {
        this.pressure.setTargetAtTime(205+430*sweep+147*pace+475*water,t,.055)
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
      // A bar rings longer than the other hits. At reset, release its
      // attack smoothly but leave no ringing under the next screen.
      this.transients.gain.setTargetAtTime(0,t,t<this.keyOnset+.31 ? .004 : .014)
    }
    this.keyOnset = -Infinity
    this.transients = undefined
  }

  reset(t:number) {
    this.mix.reset()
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
