import { isDescent } from './descent'
import { FlightChain } from './flight-prizes'
import { poseLength } from './reaction-pose'
import type { Race } from './race'

// An immutable result can stay on screen while a separate four-second excerpt
// plays. Only recording the last straight keeps the cost off the rest of the lap.
type Pose = { -readonly [K in keyof Race['player']]: Race['player'][K] }
export type SceneState = Pick<Race, 'track'|'countdown'|'time'|'impact'|'drifting'> & {
  racers: Pose[], player: Pose, rpm?: number, flight?: FlightChain,
  // The camera glides between ticks. The lights use the exact countdown.
  introCountdown?: number
  // The seat's item boost (Túrbó, Alda, Þotuhreyfill) for the chase lens.
  // Only the live view carries it, never a replay sample.
  itemBoost?: boolean
  // Who sits in which car (race-cast.ts).
  crew?: Race['crew']
}

/** A copy that nothing else holds: the finished race itself never moves again. */
export function snapshot(race:SceneState):SceneState {
  const racers = race.racers.map(r=>({...r,limit:r.limit}))
  return {racers,player:racers[0],track:race.track,time:race.time,countdown:0,impact:race.impact,drifting:race.drifting}
}
const capacity = 121
export class FinishReplay {
  private buffer: SceneState[] = []
  private start = 0
  private interval = 0
  private work?:SceneState
  get frames() {return this.buffer.length}
  private at(index:number) {return this.buffer[(index+this.start)%capacity]}
  get duration() {
    if(!this.frames) return 0
    const end = this.at(this.frames-1)
    return end.time - this.at(0).time + (isDescent(end.track) && end.player.finished!==null ? .8 : 0)
  }

  // Called at the fixed 120 Hz simulation rate. Save one sample every four ticks.
  record(race:SceneState) {
    if(race.track.length*race.track.laps-race.player.distance>400 || race.countdown>0) return
    this.interval = (this.interval+1)%4
    if(this.interval && race.player.finished===null) return
    if(this.frames<capacity) this.buffer.push(snapshot(race))
    else {
      const frame = this.at(0)
      frame.time = race.time
      frame.impact = race.impact
      frame.drifting = race.drifting
      frame.racers.forEach((r,i)=>Object.assign(r,race.racers[i],{limit:race.racers[i].limit}))
      this.start = (this.start+1)%capacity
    }
  }
  sample(elapsed:number) {
    if(!this.frames) return
    const now = this.at(0).time+Math.min(this.duration,Math.max(0,elapsed))
    const time = Math.min(now,this.at(this.frames-1).time)
    let high=this.frames-1,low=0
    while(high-low>1) {
      const pivot=(high+low)>>1
      if(this.at(pivot).time<=time) low=pivot
      else high=pivot
    }
    const a=this.at(low), b=this.at(high)
    const factor = a.time===b.time?1:(time-a.time)/(b.time-a.time)
    const result = this.work ??= snapshot(a)
    result.time = time
    const nearest = factor<.5?a:b
    result.drifting = nearest.drifting
    result.impact = nearest.impact
    result.racers.forEach((r,i)=>{
      const from=a.racers[i], to=b.racers[i]
      Object.assign(r,nearest.racers[i])
      for(const k of ['distance','lateral','yaw','steer','speed','sideSpeed','air'] as const) r[k]=from[k]+(to[k]-from[k])*factor
      if(from.stand!==undefined && to.stand!==undefined) r.stand=from.stand+(to.stand-from.stand)*factor
      // A clip saves only every fourth tick. Reconstruct the time of a
      // strike between samples, even if another spin was already playing.
      if(from.reaction || to.reaction) {
        if(from.reaction===to.reaction && to.react>=from.react) {
          r.react=from.react+(to.react-from.react)*factor
        } else if(to.reaction && time>=b.time-to.react) {
          r.reaction=to.reaction
          r.react=time-(b.time-to.react)
        } else {
          const age=from.react+(time-a.time)
          r.reaction=from.reaction && time<b.time && age<poseLength(from.reaction) ? from.reaction : null
          r.react=r.reaction ? age : 0
        }
      }
    })
    if(now > time) {
      // Cinematic roll-out down the surveyed straight. The final timed pose
      // stays intact for results, retries and the session ghost.
      const coast = now-time, player = result.player
      result.time = now
      result.drifting = false
      result.impact = 0
      player.boost = false
      player.brake = true
      const endSpeed = Math.max(0,player.speed-6*coast)
      player.distance += (player.speed+endSpeed)*coast*.5
      player.speed = endSpeed
      player.steer *= Math.exp(-6*coast)
      player.yaw *= Math.exp(-6*coast)
    }
    return result
  }
}

// At 120 and 144 Hz a small timing difference can put two renders in one
// physics tick and none in the next. Keep the render clock one tick behind
// and interpolate the moving parts, including the camera's tracking anchor.
// Speed and the race clock are interpolated too. Above 120 Hz most renders
// fall between ticks, and render-side rates (skid marks, the chase camera's
// pitch, rain streaks, the ghost's pose) would otherwise see no change on one
// frame and twice the change on the next.
// The live simulation, race times, input and event edges stay authoritative.
export class Motion {
  private previous: SceneState
  private visible: SceneState
  constructor(private race:Race, private sharedGrid=false) {
    this.previous=snapshot(race)
    this.visible=snapshot(race)
    if(race.items.competitive) this.visible.flight=new FlightChain(race.track)
  }
  beforeTick() {
    // Resolve every completed tick before a recovery can replace the
    // launch line. Only the live view carries this history, never a replay.
    const {distance,lateral,speed}=this.race.player
    this.visible.flight?.step(distance,lateral,speed)
    this.previous.time=this.race.time
    this.previous.countdown=this.race.countdown
    for(let i=0;i<this.previous.racers.length;i++) {
      const a=this.previous.racers[i], b=this.race.racers[i]
      a.distance=b.distance
      a.lateral=b.lateral
      a.yaw=b.yaw
      a.steer=b.steer
      a.speed=b.speed
      a.sideSpeed=b.sideSpeed
      a.air=b.air
      a.stand=b.stand
      a.reaction=b.reaction
      a.react=b.react
      a.small=b.small
    }
  }
  view(alpha:number):SceneState {
    const {race,visible,previous}=this
    // A solo replay starts at the exact finish pose. On a shared grid the
    // other car still needs the same interpolated transform as its camera.
    if(!this.sharedGrid && race.player.finished!==null) return race
    visible.countdown=race.countdown
    const remaining=previous.countdown-race.countdown
    visible.introCountdown=remaining>0 && remaining<.05 ? previous.countdown-remaining*alpha : race.countdown
    visible.rpm=race.rpm
    visible.impact=race.impact
    visible.drifting=race.drifting
    visible.itemBoost=race.items.player.turbo>0
    // The clock holds during the countdown and moves one tick at a time.
    const tick=race.time-previous.time
    visible.time=tick>0 && tick<.05 ? previous.time+tick*alpha : race.time
    for(let i=0;i<visible.racers.length;i++) {
      const r=visible.racers[i],a=previous.racers[i],b=race.racers[i]
      // Recoveries jump to a safe line, so never interpolate across traffic.
      const t=Math.abs(b.lateral-a.lateral)>1 || Math.abs(b.distance-a.distance)>2?1:alpha
      r.distance=a.distance+(b.distance-a.distance)*t
      r.lateral=a.lateral+(b.lateral-a.lateral)*t
      r.steer=a.steer+(b.steer-a.steer)*t
      r.yaw=a.yaw+(b.yaw-a.yaw)*t
      r.limit=b.limit
      r.speed=a.speed+(b.speed-a.speed)*t
      r.sideSpeed=a.sideSpeed+(b.sideSpeed-a.sideSpeed)*t
      r.boost=b.boost
      r.brake=b.brake
      r.finished=b.finished
      if(b.wake!==undefined) r.wake=b.wake
      if(b.scars) r.scars=b.scars
      if(b.open) {
        r.filmLeft=b.filmLeft
        r.filmRight=b.filmRight
      }
      r.air=(a.air ?? 0)+((b.air ?? 0)-(a.air ?? 0))*t
      r.stand=a.stand!==undefined && b.stand!==undefined ? a.stand+(b.stand-a.stand)*t : b.stand
      r.tilt=b.tilt
      r.climb=b.climb
      r.heath=b.heath
      r.heave=b.heave
      r.trick=b.trick
      // How large the elves let it be.
      r.small=a.small+(b.small-a.small)*t
      // Each hit owns a distinct mark. Never rewind a new one into the
      // previous hit or carry a spin over a recovery or release.
      r.reaction=b.reaction
      r.react=b.reaction && b.reaction===a.reaction && b.react>=a.react && t<1
        ? a.react+(b.react-a.react)*t : b.react
    }
    return visible
  }
}
