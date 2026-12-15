import type { engineSpec } from './audio'

/** Direct PCM interface for the standalone JavaScript audio processor. */
export class Powertrain {
  constructor(sampleRate:number, motor:ReturnType<typeof engineSpec>)
  render(left:Float32Array, right:Float32Array, rpm:number, pedal:number, cut:number, boost:number):void
}
