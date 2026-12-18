import type { Object3D } from 'three'
import { exposedSeat, lockFor, type ReactionClass, type ReactionPose } from './item-core'
import { fordDepth } from './race-ford-depth'
import { inRaceLoop } from './race-loops'
import type { Track } from './types'

// What the simulation remembers about a hit: the class sets the cost and
// the lock, the pose is chosen once from the item and the vehicle, and soft
// marks an assisted driver, whose flips are shorter and lower.
export interface ReactionMark {kind:ReactionClass; pose:ReactionPose; soft:boolean}

// Pose lengths and peak heights (decision §2.5). An assisted flip lasts
// 0.8 s and rises 1.6 m; the hop-spin keeps an exposed driver upright.
const lengths:Readonly<Record<ReactionPose,number>> = {shake:.25, hop:.45, spin:.9, barrelRoll:1.2, frontFlip:1.2, hopSpin:1.2}
const lifts:Readonly<Record<ReactionPose,number>> = {shake:0, hop:.6, spin:.4, barrelRoll:2.2, frontFlip:2.2, hopSpin:1.2}
export const softFlip = {length:.8, lift:1.6} as const
const flipping = (mark:ReactionMark) => mark.kind==='flip' && mark.soft
export const poseLength = (mark:ReactionMark) => flipping(mark) ? softFlip.length : lengths[mark.pose]
export const poseLift = (mark:ReactionMark) =>
  flipping(mark) ? Math.min(softFlip.lift, lifts[mark.pose]) : lifts[mark.pose]

// The driver's input is ignored for the class's lock. Never when assisted;
// shorter for a heavy vehicle.
export function controlLocked(state:{reaction:ReactionMark|null, react:number}, heavy=false) {
  const mark=state.reaction
  return !!mark && state.react<lockFor(mark.kind,mark.soft,heavy)
}

// Motion off: a 0.2 s hop and a static tilt, with the stars in the HUD.
export const stillPose = {hop:.2, lift:.25, tilt:15*Math.PI/180} as const
// A visible driver is never rolled or pitched past this.
export const exposedTilt = 12*Math.PI/180
// The flip holds its apex for 60 ms (§2.5 hit-stop).
const apexHold = .06

export interface PoseFrame {lift:number; yaw:number; roll:number; pitch:number}
const identity = ():PoseFrame => ({lift:0, yaw:0, roll:0, pitch:0})
const hop = (u:number) => 4*u*(1-u)
const ease = (u:number) => u*u*(3-2*u)
const deg = Math.PI/180

// The pose at elapsed seconds since the hit. seed picks the side. In a
// loop, on a jump, in a ford or on a ride (suppressed) every class shows
// as the wobble. Every pose ends exactly at the identity.
export function poseAt(mark:ReactionMark, elapsed:number, seed:number, motion:boolean, suppressed=false, exposed=false):PoseFrame {
  const side = seed%2 ? -1 : 1
  if(suppressed) mark={...mark, pose:'shake'}
  const length=suppressed ? lengths.shake : poseLength(mark)
  if(!(elapsed>=0) || elapsed>=length) return identity()
  const u=elapsed/length
  const frame=identity()
  if(mark.pose==='shake') {
    // A 0.25 s shake of up to 4 degrees of roll, fading out.
    if(motion) frame.roll=4*deg*Math.sin(2*Math.PI*12*elapsed)*(1-u)
    return frame
  }
  if(!motion) {
    frame.lift=elapsed<stillPose.hop ? stillPose.lift*hop(elapsed/stillPose.hop) : 0
    frame.roll=side*(exposed ? Math.min(stillPose.tilt,exposedTilt) : stillPose.tilt)
    return frame
  }
  const peak=poseLift(mark)
  switch(mark.pose) {
    case 'hop':
      frame.lift=peak*hop(u)
      frame.roll=side*10*deg*Math.sin(Math.PI*u)
      return frame
    case 'spin':
      frame.lift=peak*hop(u)
      frame.yaw=side*2*Math.PI*ease(u)
      return frame
    default: {
      // Airborne for the first 60 %, then bounces of 0.3 and 0.1 m.
      const air=.6*length, hold=Math.min(apexHold,air*.2)
      let lift=0, turn=0
      if(elapsed<air) {
        const rise=(air-hold)/2
        const a=elapsed<rise ? elapsed/rise*.5 : elapsed<rise+hold ? .5 : .5+(elapsed-rise-hold)/rise*.5
        lift=peak*hop(a)
        turn=ease(Math.min(1,elapsed/air))
      } else {
        const v=(elapsed-air)/(length-air)
        lift=v<.55 ? .3*hop(v/.55) : v<.85 ? .1*hop((v-.55)/.3) : 0
        turn=1
      }
      frame.lift=lift
      const angle=2*Math.PI*turn
      if(mark.pose==='barrelRoll') frame.roll=side*angle
      else if(mark.pose==='frontFlip') frame.pitch=-angle
      else frame.yaw=side*angle
      return frame
    }
  }
}

// Height of the car's centre above the road contact. Rolls and flips turn
// about it rather than about the tyres.
const centre=.72

// Apply a racer's reaction pose to its model, after the road heading. True
// while a pose is drawn; the caller then skips the road-contact fit.
export function applyReaction(root:Object3D, mark:ReactionMark|null|undefined, react:number|undefined,
  racer:{distance:number, lateral:number, car:{id:string}}, track:Track, seat:number, motion:boolean, elevated:boolean) {
  if(!mark) return false
  const suppressed=elevated || inRaceLoop(track,racer.distance) || fordDepth(track,racer.distance,racer.lateral)>0
  const frame=poseAt(mark,react ?? 0,seat,motion,suppressed,exposedSeat(racer.car.id))
  if(!frame.lift && !frame.yaw && !frame.roll && !frame.pitch) return false
  root.translateY(frame.lift+centre)
  if(frame.yaw) root.rotateY(frame.yaw)
  if(frame.roll) root.rotateZ(frame.roll)
  if(frame.pitch) root.rotateX(frame.pitch)
  root.translateY(-centre)
  return true
}
