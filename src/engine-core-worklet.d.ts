import type { EngineSpec } from './engine-specs'

/** One engine as samples. The audio thread runs the same class. */
export class EngineCore {
  constructor(rate:number, spec:EngineSpec)
  /** Become another engine, silent and at idle, in the same memory. */
  load(spec:EngineSpec):void
  /** rpm is the simulation's, 900 to 7200. Without a right channel the result is mono. */
  render(left:Float32Array, right:Float32Array|undefined, rpm:number, pedal:number, cut:number, boost:number, view?:number, stall?:number):void
}

export const packVoices:number
/** The cars around the ear, each through the moving delay of its distance. */
export class EnginePack {
  constructor(rate:number, specs:readonly EngineSpec[])
  /** controls: car, rpm, pedal, gap, side, hidden for each voice. car is a spec's index plus 32 for each new car, or -1. */
  render(left:Float32Array, right:Float32Array, send:Float32Array|undefined, controls:ArrayLike<number>):void
}
