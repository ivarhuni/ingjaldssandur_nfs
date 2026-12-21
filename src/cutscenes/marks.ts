import type { Marks } from '../cutscene-set'

import { marksA1 } from './marks-a1'
import { marksA2 } from './marks-a2'
import { marksA3 } from './marks-a3'
import { marksA4 } from './marks-a4'
import { marksA5 } from './marks-a5'
import { marksA6 } from './marks-a6'
import { marksA7 } from './marks-a7'

// East and south metres in the frame of Road 624, yaw clockwise from north.
// The hall's front gable is at x -703.6, its door faces east, and the lane
// that leaves its yard runs due east along z -769.
export const marks={
  ...marksA1,...marksA2,...marksA3,...marksA4,...marksA5,...marksA6,...marksA7,
  'hall.door':{x:-702.6,z:-755.4,yaw:Math.PI/2},
  'hall.yard':{x:-686,z:-760,yaw:Math.PI/2},
  'hall.grid.saga':{x:-689,z:-768.9,yaw:Math.PI/2},
  'hall.grid.lancer':{x:-689.2,z:-764.3,yaw:Math.PI/2},
  'hall.grid.corolla':{x:-689,z:-759.9,yaw:Math.PI/2},
  'hall.grid.volvo':{x:-689.1,z:-755.5,yaw:Math.PI/2},
  'hall.grid.massey':{x:-688.8,z:-750.9,yaw:Math.PI/2},
  // Behind the front row: three lanes, 3.8 m apart, in rows 8.5 m apart and each
  // lane 1.4 m behind its neighbour, as a race lines up (src/race.ts).
  'hall.grid.massey-rally':{x:-697.5,z:-769,yaw:Math.PI/2},
  'hall.grid.legacy03':{x:-698.9,z:-765.2,yaw:Math.PI/2},
  'hall.grid.cx3':{x:-700.3,z:-761.4,yaw:Math.PI/2},
  'hall.grid.massey-rod':{x:-706,z:-769,yaw:Math.PI/2},
  'hall.grid.legacy01':{x:-707.4,z:-765.2,yaw:Math.PI/2},
  'hall.grid.toggi':{x:-708.8,z:-761.4,yaw:Math.PI/2},
  'hall.grid.massey-super':{x:-714.5,z:-769,yaw:Math.PI/2},
  // North of the lane: no machine ever has her on the far side of it.
  'hall.flag':{x:-680.9,z:-773.1,yaw:-Math.PI/2-.22},
  'hall.exit':{x:-631,z:-768.9,yaw:Math.PI/2},
  'road.north':{x:-560,z:-1500,yaw:Math.PI+.12},
} as const satisfies Marks
