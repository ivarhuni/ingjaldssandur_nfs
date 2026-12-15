import { jumpLip } from './race-jumps'
import { raceStunts } from './race-stunts'
import { isRacingTrack } from './tracks'
import type { Track } from './types'

// Fictional festival silhouettes. Pick the ramp with the most room on its
// tighter end. The three middle offsets give each string its own shape.
const flights = {
  brekka:        ['roof',    0,  1.4,  0,    1.4],
  astun:         ['bunting', 1, -1.6,  1.6, -1.6],
  saebol:        ['shell',   1,  1.8,  0,   -1.8],
  hraun:         ['lava',    0, -1.2,  1.7,  0],
  vonarland:     ['flower',  1,  1.3, -1.7,  1.3],
  'saebol-1':    ['churn',   0,  0,    0,    0],
  alfadalur:     ['lantern', 0, -1.5,  0,    1.5],
  'saebol-3':    ['post',    1,  1.6, -1.6,  1.6],
  villingadalur: ['turf',    0,  0,   -1.6,  0],
  hals:          ['kite',    0,  1.9,  0,   -1.3],
  airport:       ['plane',   1, -1.7,  1.2, -1.7],
} as const

export interface FlightPrize {
  readonly distance: number
  readonly lateral: number
  readonly reach: number
  readonly motif: (typeof flights)[keyof typeof flights][0]
}

interface SilkJump {
  readonly start: number
  readonly end: number
  readonly lip: number
  readonly split: number
}

interface Flight {
  lip: number
  edge: number
  prizes: readonly FlightPrize[]
  silk?: SilkJump
}
const empty: Flight = {lip:0, edge:0, prizes:[]}
const layouts = new WeakMap<Track['at'],Flight>()

function flight(track:Track): Flight {
  if (!isRacingTrack(track) || !Object.hasOwn(flights,track.id)) return empty
  const known = layouts.get(track.at)
  if (known) return known
  const [motif,ramp,a,b,c] = flights[track.id as keyof typeof flights]
  const {jumps} = raceStunts(track)
  const {start,end} = jumps[ramp]
  const span = end-start
  const lip = start+jumpLip*span
  // Include the shoulder. Both ends ask for the inside of the launch
  // bend, at least two metres off centre. Never require steering in air.
  const edge = track.width/2+1.19
  const offset = Math.sign(track.at(lip).curvature)*(edge+2)/2
  const prizes = [offset,a,b,c,offset].map((lateral,i)=>({
    distance:start+span*(.31+.13*i), lateral, motif,
    reach:i===0 || i===4 ? (edge-2)/2 : edge+Math.abs(lateral),
  }))
  const other = jumps[1-ramp]
  const silk = {...other,lip:other.start+jumpLip*(other.end-other.start),split:2.4}
  const layout = {lip,edge,prizes,silk}
  layouts.set(track.at,layout)
  return layout
}

export function flightPrizes(track:Track): readonly FlightPrize[] {
  return flight(track).prizes
}

// Timed and network layouts can share the same track sampler. Check the
// lap count outside the cache so only a full race gets the three colours.
export function silkJump(track:Track): SilkJump | undefined {
  return track.laps===3 ? flight(track).silk : undefined
}

// Local feedback only. Sample cumulative race metres, never a wrapped
// station or a replay. A retry starts a new run with reset().
export class FlightChain {
  private readonly layout: Flight
  private readonly silk?: SilkJump
  private previous = NaN
  private lateral = 0
  private furthest = -Infinity
  private eligible = 0
  mask = 0
  count = 0
  silkMask = 0
  silkLane: -1 | 0 | 1 | undefined

  constructor(private readonly track:Track) {
    this.layout = flight(track)
    this.silk = silkJump(track)
  }

  get pending() { return this.eligible }

  reset() {
    this.previous = NaN
    this.furthest = -Infinity
    this.eligible = this.mask = this.count = 0
    this.silkMask = 0
    this.silkLane = undefined
  }

  // Display the completed ticks plus only the visible part of this tick.
  // Render samples never feed back into the next takeoff or pickup.
  present(completed:FlightChain,distance:number,lateral:number,speed:number) {
    const shown = this.count
    this.previous = completed.previous
    this.lateral = completed.lateral
    this.furthest = completed.furthest
    this.eligible = completed.eligible
    this.mask = completed.mask
    this.count = completed.count
    this.silkMask = completed.silkMask
    this.silkLane = completed.silkLane
    this.step(distance,lateral,speed)
    return Math.max(0,this.count-shown)
  }

  step(distance:number,lateral:number,speed:number): number {
    const {lip,edge,prizes} = this.layout
    if (!prizes.length) return 0
    if (!Number.isFinite(distance) || !Number.isFinite(lateral) || !Number.isFinite(speed)) {
      this.reset()
      return 0
    }

    const before = this.previous, from = this.lateral, high = this.furthest
    this.previous = distance
    this.lateral = lateral
    this.furthest = Math.max(high,distance)
    const length = this.track.length, lap = Math.floor(distance/length)
    const move = distance-before
    // The renderer can advance 125 ms at once, with at most 1/.7
    // distance correction on the inside. Allow a small contact nudge.
    const changedLap = lap!==Math.floor(before/length)
    if (changedLap) this.silkLane = undefined
    if (changedLap || move>Math.min(24,1+speed*.2) || move < -3) {
      this.eligible = this.mask = this.count = 0
      return 0
    }
    if (speed<0 || (speed===0 && move>0)) this.eligible = 0
    if (lap<0 || lap>=this.track.laps || speed<=0 || move<=0) return 0
    const base = lap*length
    // One colour per lap on the other ramp. Leave the pin count and the
    // return value alone, as both drive the pin chimes and celebration.
    if (this.silk && this.silkLane===undefined) {
      const station = base+this.silk.lip
      if (high<=station && distance>station) {
        // Recovery moves sideways before advancing at most 10 m/s. A
        // jump over a metre in that slow tick is a snap in Motion.view,
        // not a drive through every lane between the two positions.
        const snapped = speed<11 && Math.abs(lateral-from)>1
        const lane = from+(lateral-from)*(station-before)/move
        if (!snapped && Math.abs(lane)<=edge) {
          this.silkLane = lane<=-this.silk.split ? -1 : lane>=this.silk.split ? 1 : 0
          this.silkMask |= 1 << (this.silkLane+1)
        }
      }
    }
    const launch = base+lip
    if (high<=launch && distance>launch) {
      const lane = from+(lateral-from)*(launch-before)/move
      if (Math.abs(lane)<=edge) {
        for (const [i,p] of prizes.entries()) {
          if (Math.abs(lane-p.lateral)<=p.reach) this.eligible |= 1<<i
        }
      }
    }
    if (!this.eligible) return 0
    let collected = 0
    for (let i=0;i<prizes.length;i++) {
      const station = base+prizes[i].distance, bit = 1<<i
      if ((this.eligible & bit) && before<station && distance>=station) {
        this.mask |= bit
        this.eligible &= ~bit
        collected++
      }
    }
    this.count += collected
    return collected
  }
}
