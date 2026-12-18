import { featureAnchor } from './course-cards'

// The two feather trails start at the outside cogs and curve back towards
// the centre pad. Stations and lateral offsets are in metres. Credit runs
// from start to end; the paint begins at the feathers.
const feathers = featureAnchor('airport.formation', 'formation.feathers')
const start = featureAnchor('airport.formation', 'formation.start')
const end = featureAnchor('airport.formation', 'formation.end')

function ease(start:number,end:number,d:number) {
  const t = Math.max(0,Math.min(1,(d-start)/(end-start)))
  return t*t*(3-2*t)
}

export function wingLine(d:number):number {
  return 4.25 + 1.65*ease(feathers,feathers+70,d) - 4.15*ease(end-113,end,d)
}

const goal = 88
const epsilon = 1e-9

// Sweep the car and the guide together over this tick. Only credit the
// part of the segment inside the band, including both painted edges.
function overlap(a:number,b:number) {
  const low = Math.min(a,b), high = Math.max(a,b)
  const edge = 1.65+epsilon
  if (low>=-edge && high<=edge) return 1
  if (low>=edge || high<=-edge) return 0
  return (Math.min(high,edge)-Math.max(low,-edge))/(high-low)
}

export class RunwayFormation {
  private previous = NaN
  private lateral = 0
  private furthest = 0
  left = 0
  right = 0
  salute: -1 | 0 | 1 = 0
  lap = 0

  constructor(private readonly lapLength:number) {}

  // Recovery moves the car before the next sample. Keep any metres
  // already flown, but never award the jump into the new lane.
  breakPath():void {
    this.previous = NaN
  }

  reset() {
    this.breakPath()
    this.lateral = this.furthest = this.lap = 0
    this.left = this.right = this.salute = 0
  }

  // Sample cumulative race metres once per physics tick. Keep the grid
  // on lap zero. A retreat, even across the seam, cannot replay a pass.
  step(distance:number,lateral:number):void {
    if (!Number.isFinite(distance) || !Number.isFinite(lateral)) {
      this.breakPath()
      return
    }
    const before = this.previous, from = this.lateral, high = this.furthest
    this.previous = distance
    this.lateral = lateral
    if (distance<=high) return
    this.furthest = distance
    const lap = Math.floor(distance/this.lapLength)
    if (lap!==this.lap) {
      this.lap = lap
      this.left = this.right = this.salute = 0
    }

    const base = lap*this.lapLength
    if (distance<=base+start || high>=base+end) return
    // As in Motion.view, never interpolate through recovery or a seek.
    const move = distance-before
    if (!Number.isFinite(before) || move>2 || Math.abs(lateral-from)>1) return
    const a = Math.max(high,base+start), b = Math.min(distance,base+end)
    const slope = (lateral-from)/move
    const x = from+(a-before)*slope, y = from+(b-before)*slope
    const first = wingLine(a-base), last = wingLine(b-base)
    this.left = Math.min(goal,this.left+(b-a)*overlap(x+first,y+last))
    this.right = Math.min(goal,this.right+(b-a)*overlap(x-first,y-last))
    // The bands never overlap and 2 × 88 m cannot fit in the 151 m run.
    if (b===base+end && Math.abs(y)<=3.4+epsilon) {
      if (this.left>=goal-epsilon) this.salute = -1
      else if (this.right>=goal-epsilon) this.salute = 1
    }
  }
}
