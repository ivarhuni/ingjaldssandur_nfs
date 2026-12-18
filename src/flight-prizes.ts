import { courseCard, type BadgeMotif } from './course-cards'
import { airCues } from './piece-air'
import { jumpLip, rampArcs } from './race-jumps'
import type { PieceSpec } from './set-piece'
import { isFullRace, raceLaps } from './tracks'
import type { Track } from './types'

export interface FlightPrize {
  readonly distance: number
  readonly lateral: number
  readonly reach: number
  readonly motif: BadgeMotif
}

interface SilkJump {
  readonly start: number
  readonly end: number
  readonly lip: number
  // The lip as a share of the span, and the piece the game rides.
  readonly launch: number
  readonly piece: PieceSpec
  // Metres off centre where the outer lanes begin; 0 splits the deck in two.
  readonly split: number
  // The mask of every lane: one colour a lap, so a full race can win them all.
  readonly full: number
}

// Three laps choose from three lanes; two laps from the two outer ones.
const silkLanes = raceLaps === 3 ? {split:2.4, full:7} : {split:0, full:5}

interface Flight {
  lip: number
  edge: number
  prizes: readonly FlightPrize[]
  silk?: SilkJump
}
const empty: Flight = {lip:0, edge:0, prizes:[]}
const layouts = new WeakMap<Track['at'],Flight>()

// Fictional festival silhouettes. Each card picks the ramp with the most
// room on its tighter end. The three middle offsets give each string its
// own shape. The pins ride the ramp's arc, a big jump's included; a piece
// of another air profile has no lip there, so it carries no pins. The silk
// game uses the card's other air piece of any profile, and picks a colour
// where the car leaves the road: the kind's launch cue, which is the
// ramp's lip on a ramp or a big jump.
const section = (track:Track, id:string) => {
  const piece = courseCard(track)?.pieces.find(p=>p.id===id)
  return piece && rampArcs(track).find(arc=>arc.start===piece.start && arc.end===piece.start+piece.span)
}
const silkSection = (track:Track, id:string) => {
  const piece = courseCard(track)?.pieces.find(p=>p.id===id)
  if (piece?.kind!=='air') return
  const ramp = section(track,id)
  const launch = ramp ? jumpLip : airCues(piece,0).find(cue=>cue.name==='launch')?.at
  if (launch===undefined) return
  const start = piece.start, end = piece.start+piece.span
  return {start, end, lip:start+launch*(end-start), launch, piece}
}

function flight(track:Track): Flight {
  const card = courseCard(track)
  if (!card) return empty
  const known = layouts.get(track.at)
  if (known) return known
  const {motif,offsets:[a,b,c]} = card.badge
  // A card whose badge or silk names no piece races without that prize.
  const badge = section(track,card.badge.piece), other = silkSection(track,card.silk)
  const silk = other && {...other,...silkLanes}
  if (!badge) {
    const layout = {...empty, silk}
    layouts.set(track.at,layout)
    return layout
  }
  const {start,end} = badge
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
  const layout = {lip,edge,prizes,silk}
  layouts.set(track.at,layout)
  return layout
}

export function flightPrizes(track:Track): readonly FlightPrize[] {
  return flight(track).prizes
}

// Timed and network layouts can share the same track sampler. Check the
// lap count outside the cache so only a full race gets the colours.
export function silkJump(track:Track): SilkJump | undefined {
  return isFullRace(track) ? flight(track).silk : undefined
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
