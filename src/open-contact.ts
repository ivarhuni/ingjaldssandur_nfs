import { MathUtils, type Vector3 } from 'three'
import { airstrip } from './airstrip'
import { isTractor } from './cars'
import { runwayBlend } from './road-surface'
import { landAt } from './terrain-height'
import type { Racer, Track, TrackFrame, VehicleModel } from './types'

const { clamp, lerp, smoothstep } = MathUtils

// The rendered strip opens before the driving limit at each end of the runway.
function runway(track:Track, station:number) {
  return track.id==='airport' ? runwayBlend(track,(station%track.length+track.length)%track.length) : 0
}

function verge(track:Track, lateral:number, strip:number) {
  return Math.abs(lateral)-lerp(track.width,airstrip.width,strip)*.5
}

// Callers provide the local road height before any shoulder drop. Match the
// two bevels of roadSurface, then meet the stitched triangles where the
// buried outer lip passes beneath the grass. Never extrapolate the skirt.
export function openGround(track:Track, station:number, lateral:number, x:number, z:number, roadY:number) {
  const strip=runway(track,station)
  const edge=verge(track,lateral,strip)
  if(edge<=0) return roadY
  const u=edge/lerp(2,.75,strip)
  if(u>=1) return landAt(track).height(x,z)
  const shoulder=roadY-(u<.45 ? .06*u/.45 : .06+.22*(u-.45)/.55)
  if(u<=.75) return shoulder
  return lerp(shoulder,landAt(track).height(x,z),smoothstep(u,.75,1))
}

/** Height of the ground beside the road under one point of a car, against the plane of the road under its middle. */
export function treadHeight(track:Track, frame:TrackFrame, r:Racer, c:number, s:number, side:number, ahead:number) {
  const along=ahead*c-side*s
  const lateral=r.lateral+side*c+ahead*s
  const {position:p,forward:f,right}=frame
  const x=p.x+right.x*lateral+f.x*along, z=p.z+right.z*lateral+f.z*along
  // Only the road part of the crossing needs a station. On the inside
  // of a bend that station advances faster than the tyre on the ground.
  const d=along/Math.max(.55,1-frame.curvature*lateral)
  const offset=lateral-.5*frame.curvature*d*along
  return openGround(track,r.distance+d,offset,x,z,p.y+d*f.y)-(p.y+along*f.y)
}

// Called after yaw but before a wobble, hop or spin. Four tyre samples
// give the contact plane and the diagonal left over for the suspension.
export function fitOpenContact(car:VehicleModel, track:Track, frame:TrackFrame, r:Racer) {
  const {root,axles}=car
  const weight=smoothstep(verge(track,r.lateral,runway(track,r.distance)),-2,-1)
  if(!weight) return 0
  const front=-axles.front, rear=axles.rear
  const w=Math.max(.1,axles.rearTyre?.x ?? .77)
  const nose=isTractor(r.car) ? .84 : w
  const s=Math.sin(r.yaw), c=Math.cos(r.yaw)
  const fl=treadHeight(track,frame,r,c,s,-nose,front), fr=treadHeight(track,frame,r,c,s,nose,front)
  const rl=treadHeight(track,frame,r,c,s,-w,-rear), rr=treadHeight(track,frame,r,c,s,w,-rear)
  const pitch=(fl+fr-rl-rr)*.5/(front+rear)
  const roll=(fr-fl+rr-rl)*.5/(nose+w)
  root.position.y+=weight*((rl+rr)*.5+pitch*rear)
  root.rotateX(weight*Math.atan(pitch))
  root.rotateZ(weight*Math.atan(roll))
  return clamp(weight*((fl-fr)*w+(rr-rl)*nose)*.5/(nose+w),-.055,.055)
}

// The camera rides a longer baseline than the tyres. It follows a hillside
// without rolling with each wheel, and blends out over the bevel on return.
// Only mutate the stage's own scratch frame, never the simulation or track.
export function followOpenGround(track:Track, r:Racer, here:Vector3, f:Vector3) {
  const edge=verge(track,r.lateral,runway(track,r.distance))
  if(edge<=0) return false
  here.y=openGround(track,r.distance,r.lateral,here.x,here.z,here.y)
  const weight=smoothstep(edge,.6,3.5)
  if(weight) {
    const land=landAt(track)
    const rise=land.height(here.x+5*f.x,here.z+5*f.z)-land.height(here.x-5*f.x,here.z-5*f.z)
    f.y=lerp(f.y,clamp(rise/10,-.3,.3),weight)
    f.normalize()
  }
  return true
}

export function clearOpenEye(track:Track, eye:Vector3) {
  eye.y=Math.max(eye.y,landAt(track).height(eye.x,eye.z)+.85)
}
