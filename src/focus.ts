import type { Vector3 } from 'three'

// What a lens leaves soft. Driving needs everything sharp, so a race never asks
// for this. The garage, films, replays and photographs do: the picture's passes
// (picture.ts) blur whatever stands nearer or further than the sharp stretch,
// and a lamp out there opens into a disc of light.
export interface Focus {
  /** Metres from the lens to what is sharp. */
  at: number
  /** Metres before and behind it that stay sharp as well. */
  deep: number
  /**
   * How wide the lens stands open: the width of the disc a point makes, in
   * heights of the picture, times metres over the difference of 1/distance.
   * .05 is a film lens on two people talking, .3 a long lens on a car.
   */
  lens: number
  /** The widest disc it draws, in half-size pixels at 1080 lines (17 unless said). Half as wide costs a quarter. */
  widest?: number
}

/** A film camera focused on what it looks at. A longer lens has a shallower picture. */
export function filmFocus(eye: Vector3, aim: Vector3, fov: number, open = 1): Focus {
  const at = Math.max(.4, eye.distanceTo(aim)), long = Math.tan(.35) / Math.tan(fov * Math.PI / 360)
  return { at, deep: .25 + at * .16, lens: .045 * open * long * long }
}

// A film places its camera through the same call as a drive does. It says so
// here first, and the next picture takes it.
let asked: Focus | undefined
export const focusNext = (focus: Focus | undefined) => { asked = focus }
export function takeFocus() {
  const focus = asked
  asked = undefined
  return focus
}
