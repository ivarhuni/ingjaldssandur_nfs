import { makeJumpPose, type JumpPose } from './race-jumps'
import { posePieceAt } from './set-piece-director'
import type { Track, TrackFrame } from './types'
export { makeJumpPose }

// Rendering, replay, ghosts and LAN all start with the same track station.
// Keep the road frame available separately for chase steering and the map.
// Every piece poses through its kind in the set-piece registry.
export function stuntFrame(track:Track, distance:number, lateral:number, speed:number,
                           frame:TrackFrame, pose:JumpPose) {
  return !!posePieceAt(track,distance,lateral,speed,frame,pose)
}
