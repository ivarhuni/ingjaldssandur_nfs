import { MathUtils, type Group } from 'three'
import { airstrip } from './airstrip'
import { isTractor } from './cars'
import { isDescent } from './descent'
import { runwayBlend } from './road-surface'
import type { Racer, Track, TrackFrame } from './types'

// Height relative to the centre tangent. On a bend an offset path covers
// the same rise in (1 - curvature * offset) times the horizontal distance.
// The two shoulder slopes match the 6 cm and 28 cm drops in roadSurface.
function support(x:number, ahead:number, lateral:number, cos:number, sin:number,
                 edge:number, grade:number, curvature:number) {
  const offset = lateral + x*cos + ahead*sin
  const k = offset * curvature
  const shoulder = Math.max(0, Math.abs(offset) - edge)
  return (ahead*cos - x*sin) * grade * k / (1-k)
    - shoulder/15 - Math.max(0, shoulder-.9) * (2/15)
}

// Apply once after yaw, to the rendered chassis, wheels and contact pool.
// Leave the driver's road frame and camera untouched.
export function fitRoadContact(root:Group, track:Track, frame:TrackFrame, r:Racer) {
  const descent = isDescent(track)
  const k = frame.curvature, grade = frame.forward.y
  let edge = track.width/2
  if (track.id === 'airport') {
    edge = MathUtils.lerp(edge,airstrip.width/2,runwayBlend(track,r.distance % track.length))
  }
  const weight = descent ? MathUtils.smoothstep(Math.abs(k*grade),.0004,.0015)
    : MathUtils.smoothstep(Math.abs(r.lateral)-edge,-2,-1)
  if (weight === 0) return 0

  // Representative distances to the running tread. The stage has hard
  // limits inside the driving surface, including the narrowing bridge.
  if (descent) edge = Infinity
  const tractor = isTractor(r.car)
  const bike = r.car.id === 'motorbike'
  const coupe = r.car.id === 'lundi', truck = r.car.id === 'toggi'
  const front = bike ? .735 : tractor ? 1.7 : coupe ? 1.10 : truck ? 1.25 : 1.3
  const back = bike ? .735 : tractor ? 1.15 : coupe ? 1.10 : truck ? 1.26 : 1.33
  const w = bike ? .072 : tractor ? .88 : coupe ? .8325 : truck ? .832 : .77
  const s = Math.sin(r.yaw), c = Math.cos(r.yaw)
  const fl = support(-w, front, r.lateral,c,s,edge,grade,k)
  const fr = support( w, front, r.lateral,c,s,edge,grade,k)
  const rl = support(-w, -back, r.lateral,c,s,edge,grade,k)
  const rr = support( w, -back, r.lateral,c,s,edge,grade,k)
  const pitch = (fl + fr - rl - rr)*.5 / (front + back)
  root.position.y += weight * ((rl+rr)*.5 + pitch*back)
  root.rotateX(weight * pitch)
  root.rotateZ(weight * (fr-fl + rr-rl)*.25 / w)
  // The remaining diagonal difference cannot be carried by a rigid plane.
  // Use at most 16 mm of wheel travel through the steepest switchbacks.
  return descent ? MathUtils.clamp(weight * (fl-fr-rl+rr)*.25,-.016,.016) : 0
}
