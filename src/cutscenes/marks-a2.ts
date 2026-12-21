import type { Marks } from '../cutscene-set'

// Chapters 2 and 3. The hall faces east, its porch is level out to x -701.8
// and the yard falls a metre to the lane. Yaw clockwise from north.
const east=Math.PI/2, west=-Math.PI/2
export const marksA2={
  // Kappalistinn: the lens on the spur, the list on the wall, the way out.
  'hall.spur':{x:-677.6,z:-770.7,yaw:west},
  'hall.slate':{x:-703.44,z:-757.43,yaw:east},
  'hall.list':{x:-701.65,z:-757.05,yaw:west},
  'hall.list.aron':{x:-701.75,z:-757.42,yaw:west},
  'hall.list.joi':{x:-701.62,z:-756.52,yaw:west},
  'hall.list.arelia':{x:-702.72,z:-758.72,yaw:2.35},
  'hall.list.draw':{x:-703.16,z:-757.62,yaw:west},
  'hall.list.near':{x:-702.72,z:-756.78,yaw:west-.35},
  'hall.porch.arelia':{x:-702.35,z:-758.3,yaw:east+.25},
  'hall.park':{x:-686,z:-768.9,yaw:east},
  'hall.away':{x:-667.54,z:-771.41,yaw:1.435},
  // Bjallan á ásnum. The workshop door looks east and a little north.
  'astun.door':{x:-667.1,z:-1303.9,yaw:east-.206},
  'astun.aron':{x:-664.6,z:-1300.2,yaw:-1.95},
  'astun.joi':{x:-664.15,z:-1299.45,yaw:-1.95},
  'astun.two':{x:-660.3,z:-1300.9,yaw:-1.62},
  'astun.aron.night':{x:-660.3,z:-1301.25,yaw:-1.5},
  'astun.joi.night':{x:-660.15,z:-1300.5,yaw:-1.68},
  'astun.car':{x:-656.6,z:-1299.4,yaw:2.7},
  'astun.ridge':{x:-960,z:-1260,yaw:-.21},
  // Bíllinn vaknar: the south doors of the barn, the car in the dark behind them and out on the ramp.
  'brekka.garage.door':{x:21.84,z:-10.21,yaw:2.911},
  'brekka.garage.car':{x:20.805,z:-12.432,yaw:-2.988},
  'brekka.garage.out':{x:21.111,z:-0.179,yaw:2.911},
  'brekka.garage.away':{x:21.796,z:2.742,yaw:2.911},
  'brekka.garage.leaf':{x:23.532,z:-9.785,yaw:1.46},
  'brekka.garage.rolled':{x:24.797,z:-10.082,yaw:-2.908},
  // Hver gerir hvað: the uncut field, the gate the brothers come through and where Aron waits.
  'brekka.tun':{x:92,z:128,yaw:-.596},
  'brekka.gate':{x:4,z:14,yaw:2.71},
  'brekka.gate.langafi':{x:9.3,z:13.1,yaw:3.2},
  'brekka.slattur':{x:18,z:38,yaw:-.75},
  'brekka.slattur.away':{x:9.568,z:28.949,yaw:-.75},
  'brekka.board':{x:17.565,z:-14.343,yaw:-1.801},
  // Heyljósin: down the lane from its far end, with the row of bales on the left.
  'brekka.lane':{x:198,z:-25,yaw:-1.624},
  'brekka.lane.gate':{x:194.3,z:-24.8,yaw:-1.624},
  'brekka.lane.quad':{x:192.2,z:-27.35,yaw:2.2},
  'brekka.lane.bale':{x:186.66,z:-20.95,yaw:0},
  'brekka.lane.car':{x:206,z:-25.6,yaw:-1.624},
} as const satisfies Marks
