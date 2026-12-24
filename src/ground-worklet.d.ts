import type { GroundSpec } from './ground-specs'

// What the car tells the ground, all at control rate.
export interface GroundState {
  speed: number      // m/s
  front: number      // slip of the front axle, m/s
  rear: number       // slip of the rear axle, m/s
  load: number       // the left side's share of the weight, 0 to 1
  left: number       // index into GroundSpec.surfaces under the left wheels
  right: number
  wet: number        // 0 to 1, rain on the road
  shelter: number    // 0 to 1: behind another car, in a tunnel. 1 is 12 dB less wind
  gust: number       // -1 to 1, a gust shared with the field. 0 leaves the car's own
  lean: number       // -1 to 1, a cross-wind from the left or the right
  contact: number    // 0 in the air, 1 with the wheels down
  steer: number      // -1 to 1
  scrape: number     // 0 to 1, how hard the body is held against a wall
  side: number       // -1 to 1, which side that wall is on
  rub: number        // index into GroundSpec.scrape
  ripple?: number    // 0 to 1, how deep the washboard is here. Left out, the road makes it up
  angle?: number     // radians between the nose and the way the car goes, in a slide
}
export class Ground {
  constructor(rate: number, spec: GroundSpec)
  render(left: Float32Array, right: Float32Array, state: GroundState): void
}
