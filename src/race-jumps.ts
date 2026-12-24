import { courseCard } from './course-cards'
import { raceStunts } from './race-stunts'
import type { PieceSpec } from './set-piece'
import type { Track, TrackFrame } from './types'

export interface JumpPose {
  lift: number        // metres above the road
  pitch: number       // radians above the road tangent, nose up positive
  airborne: boolean
  compression: number // suspension travel at touchdown, 0–1
}

export function makeJumpPose(): JumpPose {
  return {lift:0, pitch:0, airborne:false, compression:0}
}

export const minJumpSpeed = 28 // m/s while clear of the ramp
export const jumpLip = .235
const touchdown = .9
const launchSlope = .41
const flare = .14

// The deck and every vehicle share this parabola. Its toe is flush with
// the existing road and its last tangent sets the initial rate of climb.
export function rampRise(along:number, deckLength:number) {
  return .5 * launchSlope * along * along / deckLength
}

// The air pieces that ride the ramp's arc: today's ramps, and big jumps
// scaled to their apex. Every other air profile has its own curve, which
// its kind answers through the set-piece registry (src/piece-air.ts).
export interface RampArc { readonly start: number, readonly end: number, readonly size?: number }
const arcLayouts = new WeakMap<Track['at'], readonly RampArc[]>()
export function rampArcs(track:Track): readonly RampArc[] {
  const known = arcLayouts.get(track.at)
  if (known) return known
  // raceStunts lists every air piece in card order; pair each with its spec.
  const air = courseCard(track)?.pieces.filter(p => p.kind === 'air') ?? []
  const arcs = raceStunts(track).jumps.flatMap((jump, i) => {
    const profile = air[i]?.profile
    if (profile === 'ramp') return [jump]
    return profile === 'big' ? [{...jump, size:bigJumpSize(air[i])}] : profile === 'cod' ? [{...jump, size:codSize(air[i])}] : []
  })
  arcLayouts.set(track.at, arcs)
  return arcs
}

function region(track:Track, d:number) {
  for (const jump of rampArcs(track)) {
    if (d >= jump.start - 1e-9 && d < jump.end - 1e-9) return jump
  }
}

// Wrapping a later lap loses a few low bits. Resolve the same side of
// each contact boundary when seeking a ghost to its exact recorded lip.
function progress(along:number, span:number) {
  return Math.max(0, Math.round(along / span * 1e11)) / 1e11
}

function station(track:Track, distance:number) {
  const d = distance % track.length
  return d < 0 ? d + track.length : d
}

export function isAirborne(track:Track, distance:number) {
  const d = station(track,distance)
  const jump = region(track,d)
  if (!jump) return false
  const u = progress(d - jump.start,jump.end - jump.start)
  return u > jumpLip && u < touchdown
}

// At an inside wheel the same rise takes less horizontal travel. Resolve
// the resulting incline relative to the road basis, before vehicle yaw.
function pitch(slope:number, lift:number, frame:TrackFrame | undefined, lateral:number) {
  if (!frame) return Math.atan(slope)
  const grade = frame.forward.y
  const run = Math.sqrt(1 - grade * grade)
  const bend = lateral * frame.curvature * Math.min(1, lift / .1)
  return Math.atan2(grade + slope,run - bend) - Math.atan2(grade,run)
}

// Sample by station, including for rewinds, ghosts and remote cars. Braking
// or a collision can change traversal time without moving the landing spot.
export function sampleJump(track:Track, distance:number, speed:number, out:JumpPose,
                           frame?:TrackFrame, lateral=0):boolean {
  out.lift = out.pitch = out.compression = 0
  out.airborne = false
  const d = station(track,distance)
  const jump = region(track,d)
  if (!jump) return false
  return jumpArc(d - jump.start,jump.end - jump.start,speed,out,frame,lateral,jump.size)
}

// The ramp's arc at a distance along a span. `size` scales every height
// and slope of the arc and the deck; 1 is today's festival ramp.
export function jumpArc(along:number, span:number, speed:number, out:JumpPose,
                        frame?:TrackFrame, lateral=0, size=1):boolean {
  out.lift = out.pitch = out.compression = 0
  out.airborne = false
  const u = progress(along,span)
  if (u <= jumpLip) {
    out.lift = rampRise(u * span, jumpLip * span) * size
    out.pitch = pitch(launchSlope * u / jumpLip * size,out.lift,frame,lateral)
  } else if (u < touchdown) {
    // A ballistic arc relative to the road. Ease its final tangent to
    // horizontal over the last few car lengths, with no step in velocity.
    const flight = touchdown - jumpLip - flare / 2
    const left = touchdown - u
    const t = left < flare ? 1 - left * left / (2 * flare * flight) : (u - jumpLip) / flight
    const lip = rampRise(jumpLip,jumpLip)
    const drop = lip + launchSlope * flight
    const slope = (launchSlope - 2 * drop * t / flight) * Math.min(1, left / flare) * size
    out.lift = span * (1 - t) * (lip + drop * t) * size
    // Level the chassis before the front axle reaches the surface.
    const attitude = slope >= 0 ? slope : slope * .6 * Math.min(1, out.lift / .95)
    out.pitch = pitch(attitude,out.lift,frame,lateral)
    out.airborne = true
  } else {
    const t = (u - touchdown) / (1 - touchdown)
    const settle = 4 * t * (1 - t)
    out.compression = settle * settle * Math.min(1, Math.max(0,speed) / 44)
  }
  return true
}

// The ramp's apex as a share of its span, from the arc itself.
const apexShare = (() => {
  const pose = makeJumpPose()
  let peak = 0
  for (let i = 0; i <= 4000; i++) {
    jumpArc(i / 40, 100, 30, pose)
    peak = Math.max(peak, pose.lift)
  }
  return peak / 100
})()

// The leap through the great cod: its mouth and its gullet are built round this arc.
const codApex = 12.5
export const codSize = ({span}: Pick<PieceSpec, 'span'>) => codApex / (apexShare * span)

// A big jump keeps the ramp's arc and scales it to its apex: 18 m unless
// the card names another.
export function bigJumpSize(spec: Pick<PieceSpec, 'span' | 'params'>) {
  const natural = apexShare * spec.span
  const apex = spec.params?.apex
  return (typeof apex === 'number' ? apex : Math.min(natural, 18)) / natural
}
