import { MathUtils, Vector3 } from 'three'
import { airstrip } from './airstrip'
import { raceStunts } from './race-stunts'
import type { Track, TrackFrame } from './types'

type Loop = {start:number, end:number}
const turn = 2 * Math.PI

// Both the steel inlays and tyre strikes use these base-road metres.
export function loopStations({start,end}:Loop) {
  return [.4,.5,.6].map(u=>start+u*(end-start))
}

// Chassis.limit includes the gravel shoulder and the entire 24 m runway.
// Keep a further metre between the widest possible vehicle and the kerb.
export function loopHalfWidth(track:Track) {
  return track.id === 'airport' ? airstrip.width / 2 + 1.3 : track.width / 2 + 2.5
}

// The speed floor in m/s that carries a car round the ring.
export const loopCarry = 24

function at(track:Track, d:number) {
  // Subtracting a whole lap may move an exact join a few ulps.
  for (const loop of raceStunts(track).loops) {
    if (d >= loop.start-1e-9 && d <= loop.end+1e-9) return loop
  }
}

function station(track:Track, distance:number) {
  const d = distance % track.length
  return d < 0 ? d + track.length : d
}

export function inRaceLoop(track:Track, distance:number) {
  return !!at(track, station(track, distance))
}

function radius(span:number) {
  return MathUtils.clamp(span * .106, 18, 22)
}

// Insert the extra circumference without changing any lap stations or the
// speed at either join. Integrate a smoothstep up to cruising speed and
// mirror the result on the return ramp. Units here are metres of deck.
function travel(progress:number, span:number, r:number) {
  const fade = .12
  const x = Math.min(progress, span - progress) / span
  const t = x / fade
  const extra = (t < 1 ? fade * t*t*t * (1 - .5*t) : x - fade/2) / (1 - fade)
  return progress + turn * r * (progress < span/2 ? extra : 1 - extra)
}

// A sideways sweep through the ring gives each ramp its own footprint even
// where the tangents coincide in the side elevation.
function deck(track:Track, loop:Loop, d:number, frame:TrackFrame) {
  const span = loop.end - loop.start, r = radius(span)
  const s = travel(d - loop.start, span, r)
  const angle = MathUtils.clamp((s - span/2) / r, 0, turn)
  const sin = Math.sin(angle), cos = Math.cos(angle)
  const road = s - r * (angle - sin)
  const gap = loopHalfWidth(track) + 3
  // The last paired inflatable on the strip is 6.2 m tall and sits partway
  // up the ramp. Leave its crown clear of the cross-beams on High.
  const height = track.id === 'airport' ? 8.4 : 7.4
  let offset:number, across:number, rise:number, slope:number
  if (angle > 0 && angle < turn) {
    const t = angle / turn
    offset = gap * (2 * t*t * (3 - 2*t) - 1)
    across = gap * 12 * t * (1 - t) / (turn*r)
    rise = height + r * (1 - cos)
    slope = sin
  } else {
    const side = angle ? 1 : -1
    const t = (side > 0 ? span - road : road) / (span/2)
    // Rise before moving out over the verge. Start and end with level
    // cross-sections so there is no roll as the wheels meet the old road.
    const h = Math.min(1, t / .8)
    offset = side * gap * t*t * (3 - 2*t)
    across = -gap * 6 * t * (1 - t) / (span/2)
    rise = height * h*h * (3 - 2*h)
    slope = -side * height * 6 * h * (1 - h) / (.4*span)
  }

  const {position, forward, right, curvature} = track.at(loop.start + road, frame)
  position.addScaledVector(right, offset)
  position.y += rise
  // Differentiate the offset curve including grade and heading change.
  // Project the road's right vector into the tangent plane, avoiding the
  // vertical singularity and sign flip of a world-up cross product.
  const grade = forward.y
  forward.multiplyScalar(cos * (1 - curvature * offset / Math.sqrt(1 - grade*grade)))
    .addScaledVector(right, across)
  forward.y = grade * cos + slope
  forward.normalize()
  right.addScaledVector(forward, -right.dot(forward)).normalize()
}

const view = {position:new Vector3(), right:new Vector3(), forward:new Vector3(), curvature:0}
const vantage = new Vector3(), focus = new Vector3()

// The old road remains the simulation and map. Only transport the supplied
// display frame, keeping its origin on the centreline for the usual lane
// offset. At the shoulders the twisting ribbon has a different pitch.
export function applyRaceLoop(track:Track, distance:number, frame:TrackFrame, lane=0) {
  const d = station(track, distance)
  const loop = at(track, d)
  if (!loop) return false
  if (d <= loop.start+1e-9 || d >= loop.end-1e-9) return true
  deck(track, loop, d, frame)
  if (lane) {
    const {forward, right} = frame
    deck(track, loop, Math.min(loop.end,d+.1), view)
    forward.copy(view.position).addScaledVector(view.right, lane)
    deck(track, loop, Math.max(loop.start,d-.1), view)
    forward.sub(view.position).addScaledVector(view.right, -lane)
    forward.addScaledVector(right, -right.dot(forward)).normalize()
  }
  return true
}

// Blend from the caller's chase into a trackside shot. Only the car rolls.
// Stay inside the ring's projected radius, looking through the open centre,
// so the deck never passes between the lens and the upside-down vehicle.
export function aimRaceLoop(track:Track, distance:number, here:Vector3, eye:Vector3, target:Vector3) {
  const d = station(track, distance)
  const loop = at(track, d)
  if (!loop) return false
  const span = loop.end - loop.start, r = radius(span)
  const s = travel(d - loop.start, span, r)
  const angle = MathUtils.clamp((s - span/2) / r, 0, turn)
  const sin = Math.sin(angle), cos = Math.cos(angle)
  const {forward, right} = track.at(loop.start + span/2, view)
  const weight = MathUtils.smoothstep(Math.min(d-loop.start, loop.end-d), 0, span*.31)
  // Come back behind the car on the descent, before the approaching
  // strand of the loop can screen the exit lane from the side camera.
  const pass = MathUtils.smoothstep(s, span/2 + turn*r*.63, span/2 + turn*r + .086*span)
  const land = MathUtils.smoothstep(s, span/2 + turn*r*.56, span/2 + turn*r + .25*span)
  vantage.copy(here).addScaledVector(right, -15.5+12.45*pass)
    .addScaledVector(forward, MathUtils.lerp(-5.3*sin-2.45*cos, -7.6, land))
  vantage.y += MathUtils.lerp(5.3*cos-2.45*sin, 4.6, land)
  focus.copy(here).addScaledVector(forward, MathUtils.lerp(.85*cos-1.55*sin, 5.2, land))
  focus.y += MathUtils.lerp(.85*sin+1.55*cos, .82, land)
  eye.lerp(vantage, weight)
  target.lerp(focus, weight)
  return true
}
