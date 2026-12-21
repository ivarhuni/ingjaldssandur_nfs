import { railDistance, type Marks } from '../cutscene-set'
import { bootMarks } from './garage-beat'

const east=Math.PI/2,south=Math.PI
const sand={x:-960,z:-2710,yaw:east},boot=bootMarks(sand)
export const roverRail={launch:28.5,at:31.2,speed:8,jump:3.8}
export const cupRail={launch:33.54,at:35.2,speed:10,jump:8.25}
const length=railDistance(roverRail,32)
export const marksA3={
  'saebol.pot':{x:-1032,z:-2574,yaw:0},
  'saebol.siggi':{x:-1032.52,z:-2574.1,yaw:south-.12},
  'saebol.halla':{x:-1031.55,z:-2574.1,yaw:south+.16},
  'saebol.aron':{x:-1032.44,z:-2572.68,yaw:.25},
  'saebol.joi':{x:-1031.65,z:-2572.75,yaw:-.16},
  'saebol.betty':{x:-1028.93,z:-2571.18,yaw:south+.46},
  'saebol.keys':{x:-1029.37,z:-2570.94,yaw:0},
  'saebol.take':{x:-1029.87,z:-2570.93,yaw:east+.03},
  'saebol.by-afi':{x:-1030.43,z:-2570.65,yaw:east-.47},
  'saebol.wash':{x:-1024.55,z:-2574.86,yaw:0},
  'saebol.rover':{x:-1028,z:-2574.2,yaw:0},
  'saebol.drive':{x:-1028,z:-2574.2-length,yaw:0},
  'saebol.volvo':{x:-1033.7,z:-2578.15,yaw:south-.29},
  'saebol.cx3':{x:-1030.48,z:-2578.3,yaw:south+.32},
  'saebol.stoop':{x:-914.12,z:-2514.68,yaw:east-.22},
  'saebol.strand':{x:-942,z:-2600,yaw:0},
  'saebol.fjaran':sand,'saebol.legacy':boot.legacy,'saebol.mummi':boot.mummi,'saebol.away':boot.away,
  'hall.cup':{x:-702.96,z:-753.96,yaw:east},
  'hall.polish':{x:-702.39,z:-753.24,yaw:-1},
  'hall.handle':{x:-703.07,z:-754.86,yaw:2.01},
  'hall.logi':{x:-687.4,z:-765.6,yaw:1},
  'hall.cup.flag':{x:-680.9,z:-770.56,yaw:-1.76},
  'hall.cup.start':{x:-689+railDistance(cupRail,36),z:-768.9,yaw:east},
  'hall.cup.end':{x:-686,z:-768.9,yaw:east},
  'hall.cup.board':{x:-702.83,z:-756.9,yaw:-1.02},
  'hall.window':{x:-694,z:-764,yaw:east},
  'hall.window.aron':{x:-694.91,z:-764.34,yaw:east},
  'hall.window.shoulders':{x:-694.91,z:-764.34,yaw:east},
  'hall.window.joi':{x:-694.86,z:-763.35,yaw:east},
  'hall.window.logi':{x:-695.43,z:-764.14,yaw:east},
  'hall.window.bell':{x:-670,z:-764,yaw:0},
  'hall.drone.1':{x:-697,z:-755,yaw:east},
  'hall.drone.2':{x:-927,z:-2520,yaw:east},
  'hall.drone.3':{x:-929,z:-2376,yaw:south},
} as const satisfies Marks
