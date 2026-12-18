import type { ItemKind } from './item-core'

// The pickup reveal, as maths only. The simulation, the HUD strip and the
// sound ticks all read these functions, so picture and sound cannot drift.

// One constant for every seat. Tiers change the show, never its length.
export const revealTime = 1.5
// A press during the reel slams it to the result: at most this much left...
export const slamLeft = .25
// ...and the whole draw never runs under this.
export const slamFloor = .4
export const reelLength = 12
// Seconds from touching the cog.
export const reelPhases = {spin:.05, settle:1.15, hang:.12, stamp:revealTime, equip:1.85} as const
// The window grows by this during the reel.
export const reelScale = 1.6

// The rolling time left after a press, given the time left before it.
export function slam(rolling:number) {
  const elapsed=revealTime-rolling
  return Math.min(rolling,Math.max(slamLeft,slamFloor-elapsed))
}

// The spin slows exponentially from about 20 icons a second to 3, crossing
// ten icons at the settle. Solve the decay once so both ends hold exactly.
const spinTime=reelPhases.settle-reelPhases.spin
const spinIcons=10, endSpeed=3
const decay=(()=>{
  // The end speed of a decay that covers spinIcons in spinTime.
  const end=(k:number)=>spinIcons*k*Math.exp(-k*spinTime)/(1-Math.exp(-k*spinTime))
  let lo=1e-3, hi=20
  for(let i=0;i<80;i++){const mid=(lo+hi)/2; if(end(mid)>endSpeed) lo=mid; else hi=mid}
  return (lo+hi)/2
})()
const spinScale=spinIcons/(1-Math.exp(-decay*spinTime))
export const reelSpeeds = {start:spinScale*decay, end:spinScale*decay*Math.exp(-decay*spinTime)} as const
const clickStart=reelPhases.settle+reelPhases.hang

// The strip position in icons at a time from touching the cog. Monotone:
// 0 at the smash, 10 (the tease neighbour) at the settle, then a hang and
// a click that lands on 11, the result, exactly at the stamp.
export function reelPosition(elapsed:number) {
  if(!(elapsed>reelPhases.spin)) return 0
  if(elapsed<reelPhases.settle) return spinScale*(1-Math.exp(-decay*(elapsed-reelPhases.spin)))
  if(elapsed<clickStart) return spinIcons
  if(elapsed>=revealTime) return reelLength-1
  // Ease in: a slow lean, then the click onto the result.
  const u=(elapsed-clickStart)/(revealTime-clickStart)
  return spinIcons+u*u*u
}

// The times at which an icon crosses the window, for the sound lane's ticks.
export function reelTicks():number[] {
  const ticks:number[]=[]
  for(let n=1;n<=spinIcons;n++) ticks.push(reelPhases.spin-Math.log(1-n/spinScale)/decay)
  ticks[spinIcons-1]=reelPhases.settle
  ticks.push(revealTime)
  return ticks
}

const mix=(seed:number)=>{
  let n=seed|0
  n=Math.imul(n ^ n>>>16,0x7feb352d)
  n=Math.imul(n ^ n>>>15,0x846ca68b)
  return (n ^ n>>>16)>>>0
}

// Twelve kinds that end on the result, with a tease neighbour before it.
// The order is a hash of the pickup event and the seat, so a guest builds
// the host's strip. Only eligible kinds appear besides the result.
export function reelStrip<K extends string = ItemKind>(eventId:number, seat:number, eligible:readonly K[], result:K):K[] {
  const pool=eligible.length ? [...eligible] : [result]
  let seed=mix(eventId*0x9e3779b1+seat*0x85ebca6b+0x27d4eb2f)
  const next=()=>(seed=mix(seed+0x6d2b79f5))
  // Shuffle once, then walk the cycle so neighbours rarely repeat.
  for(let i=pool.length-1;i>0;i--){
    const j=next()%(i+1)
    ;[pool[i],pool[j]]=[pool[j],pool[i]]
  }
  const strip:K[]=[]
  const start=next()%pool.length
  for(let i=0;i<reelLength-1;i++) strip.push(pool[(start+i)%pool.length])
  // The tease differs from the result whenever anything else is eligible.
  const others=pool.filter(kind=>kind!==result)
  if(others.length && strip[reelLength-2]===result) strip[reelLength-2]=others[next()%others.length]
  if(others.length>1 && strip[reelLength-3]===strip[reelLength-2]) {
    strip[reelLength-3]=others.find(kind=>kind!==strip[reelLength-2])!
  }
  strip.push(result)
  return strip
}

// Motion off: a cross-fade through four icons, 0.3 s each, then the stamp.
export const crossFade = {icons:4, step:.3} as const
export function crossFadeIndex(elapsed:number) {
  return Math.min(crossFade.icons-1,Math.max(0,Math.floor(elapsed/crossFade.step)))
}
