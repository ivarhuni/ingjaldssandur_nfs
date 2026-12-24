import type { Object3D } from 'three'

/** Where a tractor's driver sits, in the frame of the sprung chassis. Forward is negative. */
export interface TractorSeat {
  /** Heights: the driver's eyes, the bonnet, the side windows' foot, the head of the windows. */
  eye:number, hood:number, belt:number, brow:number
  /** Half the width between the posts. */
  width:number
  /** Stations: foot and head of the windscreen, head and foot of the rear window. */
  post:number, wind:number, back:number, rear:number
  /** The cab has glass in it. */
  glazed:boolean
}
/** Every tractor's sprung chassis leads to its seat. */
export const tractorSeats=new WeakMap<Object3D,TractorSeat>()
