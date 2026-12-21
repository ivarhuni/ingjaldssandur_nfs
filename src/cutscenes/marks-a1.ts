import type { Marks } from '../cutscene-set'

// Road 624, metres. The east stoop and the second kitchen window are on
// the long wall. The garage is the south end of the west wing of the L.
const east=Math.PI/2
export const marksA1={
  'brekka.house':{x:-7.432,z:-18.353,yaw:east-.12915},
  'brekka.door':{x:-3.01,z:-20.44,yaw:east-.12915},
  'brekka.porch':{x:.1,z:-10.12,yaw:2.3},
  'brekka.radio':{x:-3.38,z:-18.99,yaw:east-.12915},
  'brekka.yard':{x:3.55,z:-16.4,yaw:east},
  'brekka.parked':{x:3.55,z:-14.68,yaw:east},
  'brekka.start':{x:8,z:2,yaw:Math.atan2(44,-6)},
  'brekka.barn':{x:21.96,z:-9.68,yaw:Math.PI-.23038},
  'brekka.aron':{x:2.9,z:-14.69,yaw:-1.62},
  'brekka.joi':{x:3.59,z:-14.54,yaw:-1.62},
  'brekka.lancer':{x:5.8,z:-21.24,yaw:-east},
  'hall.blackout':{x:-686,z:-767,yaw:0},
  'hall.bales':{x:-604,z:-769,yaw:east},
  'hall.roadside':{x:-602,z:-766,yaw:0},
} as const satisfies Marks
