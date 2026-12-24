// What a machine on the roof does with itself: it lies folded, throws itself
// open when it is fired, takes the kick, and folds away again. The shot has
// left on its own tick; the machine only catches up. It moves on the clock of
// the picture and never tells the race anything.

export interface Act {
  /** Driven by the race. Otherwise a model's pose follows the fire it is given. */
  live:boolean
  /** 0 folded, 1 open; a little beyond as it hits its stop. */
  open:number
  /** How hard it is thrown back right now, 0..1. */
  kick:number
  /** Seconds since the last shot, Infinity before the first. */
  since:number
  /** 0..1 as it lands on the rack out of the prize box. */
  arrive:number
  speed:number
  push:number
  time:number
  seen:boolean
  /** The machine itself flies off: nothing stays behind to fold away. */
  leaves?:boolean
}
export const rest = ():Act => ({live:false,open:0,kick:0,since:Infinity,arrive:1,speed:0,push:0,time:NaN,seen:false})

/** How open a model stands: by the race, or as posed. */
export const openness = (act:Act, fire:number) => act.live ? act.open : fire
export const thrown = (act:Act, fire:number) => act.live ? act.kick : fire

export interface Cue {
  /** In the pocket this item is up, or still at work. */
  carried:boolean
  running:boolean
  /** Age in seconds of its newest shot, if that is still news. */
  shot?:number
  /** Another machine on the same rack is still folding away. */
  wait:boolean
  /** The next one waits for this one's place: fold smartly. */
  rush?:boolean
  time:number
}
/** Seconds it stays up after a shot, and with the next machine waiting. */
export const hold = .55, haste = .26
const step = 1/240

/** One step of the picture. Returns whether the machine shows. */
export function perform(act:Act, {carried,running,shot,wait,rush,time}:Cue) {
  const dt=time-act.time, first=!act.live
  act.time=time
  const firing=running || (shot!==undefined && shot<(rush ? haste : hold))
  if(first || !(dt>=0 && dt<.5)){
    // A new race, a rewind or a cut: it is simply where it belongs.
    act.live=true
    act.open=firing ? 1 : 0
    act.speed=act.kick=act.push=0
    act.arrive=1
    act.since=shot ?? Infinity
    act.seen=carried || firing
    return act.seen
  }
  if(shot!==undefined && shot<act.since-1e-4 && shot<=Math.max(.05,dt*1.5)){
    act.push=1
    act.since=shot
  }else act.since+=dt
  const lingering=act.seen && !act.leaves && !carried && (firing || act.arrive>0)
  const shows=(carried && !(wait && !act.seen)) || firing || lingering
  if(!shows){
    act.seen=false
    act.open=act.speed=act.kick=act.push=0
    return false
  }
  if(!act.seen){
    act.seen=true
    act.arrive=firing ? 1 : 0
    act.open=act.speed=0
  }
  // Folded and done with, it goes down into the rack as it came up out of it.
  if(!carried && !firing && act.open<.2)act.arrive=Math.max(0,act.arrive-dt/.2)
  else act.arrive=Math.min(1,act.arrive+dt/.3)
  for(let left=dt;left>1e-6;left-=step){
    const d=Math.min(step,left)
    // A gas strut throws it open against its stop. It sinks shut on its own.
    const [w,z]=firing ? [24,.62] : [rush ? 24 : 13,1]
    act.speed+=((firing ? 1 : 0)-act.open)*w*w*d-2*z*w*act.speed*d
    act.open+=act.speed*d
    if(act.open<0){act.open=0;act.speed*=-.18}
    // The blow: there at once, taken up by the spring.
    if(act.push>0){
      act.kick+=(1-act.kick)*Math.min(1,d/.012)
      if(act.kick>.93)act.push=0
    }else act.kick*=Math.exp(-d/.085)
  }
  return true
}

/** As it lands on the rack: up from nothing, a little too big, then itself. */
export function landing(arrive:number) {
  if(arrive>=1)return 1
  const t=arrive-1
  return Math.max(.02,1+2.4*t*t*t+1.4*t*t)
}
