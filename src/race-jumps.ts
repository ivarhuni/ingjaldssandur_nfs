import { raceStunts } from './race-stunts'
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

function region(track:Track, d:number) {
  for (const jump of raceStunts(track).jumps) {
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
  const span = jump.end - jump.start
  const u = progress(d - jump.start,span)
  if (u <= jumpLip) {
    out.lift = rampRise(u * span, jumpLip * span)
    out.pitch = pitch(launchSlope * u / jumpLip,out.lift,frame,lateral)
  } else if (u < touchdown) {
    // A ballistic arc relative to the road. Ease its final tangent to
    // horizontal over the last few car lengths, with no step in velocity.
    const flight = touchdown - jumpLip - flare / 2
    const left = touchdown - u
    const t = left < flare ? 1 - left * left / (2 * flare * flight) : (u - jumpLip) / flight
    const lip = rampRise(jumpLip,jumpLip)
    const drop = lip + launchSlope * flight
    const slope = (launchSlope - 2 * drop * t / flight) * Math.min(1, left / flare)
    out.lift = span * (1 - t) * (lip + drop * t)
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
