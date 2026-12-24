import type { Matrix4, PerspectiveCamera, Vector3 } from 'three'
import type { VehicleModel } from '../types'

// Somebody else than the race camera holds the lens: the arrival, the finish
// and the replay. Stage draws the race as always, then asks the director where
// to stand. The simulation never hears of it.

/** A moment that stands still, with the shutter open for a while all the same. */
export type Pan = {
  seconds: number
  /** Where the lens was when the shutter opened. */
  was(cam: PerspectiveCamera, out: Matrix4): Matrix4
  /** Metres a second a car goes. */
  moves(car: number, out: Vector3): Vector3
}

export interface Director {
  /** After every car stands where the race has it, and before anything looks at them. */
  pose?(cars: readonly VehicleModel[], dt: number): void
  /** The race's own lens is in cam. Move it, or leave it, and turn it. */
  aim(cam: PerspectiveCamera, dt: number): void
  /** What the picture is about, and how many metres round it cast a sharp shadow. */
  readonly focus: Vector3
  readonly reach: number
  /** Metres along the course that the road's own art is drawn for. */
  readonly station: number
  /** Instead of what really moved since the last picture. */
  readonly pan?: Pan
  /** How hard an engine works while the cars stand still, 900 to 7200. */
  rpm?(car: number): number | undefined
  /** Cars that have finished stay in the picture. */
  readonly everyone?: boolean
  /** True for the first picture somewhere else: the dust of the last place stays there. */
  readonly moved?: boolean
  /** How much of what the headlamps throw this lens takes, 1 when nothing is said. Seen from the front they would burn the road white. */
  readonly glare?: number
  /** Nothing of the race's weapons and pickups. */
  readonly bare?: boolean
}
