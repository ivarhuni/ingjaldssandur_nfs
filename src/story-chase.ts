import { MathUtils } from 'three'
import type { StoryId } from './story-book'
import type { Ground, View } from './cutscene-camera'

// Allow for the hitch and the longer trailer, keeping the last bale visible.
// A lower, closer camera leaves more sky above the snowmobile and the Mazda.
export type Framing = {boom:number,rise:number,lead:number}
export function framing(id:StoryId):Framing {
  switch(id) {
    case 'feed':return {boom:15.2,rise:7.5,lead:3}
    case 'rubbish':case 'bonfire':return {boom:12.7,rise:6.35,lead:4.5}
    case 'mow':case 'rake':case 'bale':case 'wrap':return {boom:11.6,rise:5.75,lead:4}
    case 'snowmobile':return {boom:6.9,rise:2.82,lead:6}
    case 'sheep':return {boom:10.5,rise:5.6,lead:6}
    case 'rally':return {boom:8.2,rise:3.5,lead:6}
  }
}

export interface ChaseState {
  x:number, z:number
  /** Height of the wheels at x, z. */
  h:number
  /** The way the lens looks; the car's own yaw once it has settled. */
  bearing:number
  speed:number
  /** 0 to 1: room for a dialogue panel. */
  dialogue?:number
  watch?:boolean
  motion?:boolean
}

// The Saga's chase camera at rest. Story draws with it and a cutscene lands on
// it, so the last frame of a scene is the first frame of the drive.
export function chaseView(state:ChaseState,{boom,rise,lead}:Framing,ground:Ground,out:View) {
  const {x,z,h,bearing,dialogue=0,watch=false}=state
  const sx=Math.sin(bearing),sz=-Math.cos(bearing)
  const length=boom+dialogue
  const ex=x-length*sx,ez=z-length*sz,ax=x+lead*sx,az=z+lead*sz
  const lift=watch?2.75:.84-dialogue*(lead<5?1.15:.65)
  out.eye.set(ex,Math.max(ground(ex,ez)+2.25,h+(watch?4.4:rise)),ez)
  out.aim.set(ax,h+lift+MathUtils.clamp((ground(ax,az)-h)*.8,-1.4,.45),az)
  out.fov=58+(state.motion===false?0:Math.min(6,Math.abs(state.speed)*.15))
  return out
}
