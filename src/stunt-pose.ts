import { makeJumpPose, sampleJump, type JumpPose } from './race-jumps'
import { applyRaceLoop } from './race-loops'
import type { Track, TrackFrame } from './types'
export { makeJumpPose }

// Rendering, replay, ghosts and LAN all start with the same track station.
// Keep the road frame available separately for chase steering and the map.
export function stuntFrame(track:Track, distance:number, lateral:number, speed:number,
                           frame:TrackFrame, pose:JumpPose) {
  if (sampleJump(track,distance,speed,pose,frame,lateral)) {
    frame.position.y+=pose.lift
    frame.forward.applyAxisAngle(frame.right,pose.pitch)
    return true
  }
  return applyRaceLoop(track,distance,frame,lateral)
}

// Pull back as the front axle climbs. A fixed chase distance can crop the
// rear bumper just when the driver needs to see the wheels leave the lip.
export function jumpPullback(lift:number, pitch:number) {
  const crest=Math.max(0,Math.min(1,pitch/.39))
  return Math.min(lift*.52,1.45)+crest*crest*1.15
}
