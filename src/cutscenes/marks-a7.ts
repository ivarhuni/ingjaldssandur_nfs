import type { Marks } from '../cutscene-set'
import { road624 } from '../road-624'
import { descentLength, roadWidth } from '../descent'

const east=Math.PI/2
/** All positions are in the same survey frame as the opening lap. */
export function roadMark(distance:number,lateral=0) {
  const {position:p,right,forward}=road624.at(distance)
  return {x:p.x+right.x*lateral,z:p.z+right.z*lateral,yaw:Math.atan2(forward.x,-forward.z)}
}
/** The free-drive sampler stops at each timing line. The pictures start
 * on its actual approach and run out beyond it, where the surveyed road
 * deck still stands above the terrain. Project the tyres onto that deck. */
export function beyondLine(land:(x:number,z:number)=>number,line:number) {
  const end=road624.at(line),normal=line?1:-1
  return (x:number,z:number)=>{
    const dx=x-end.position.x,dz=z-end.position.z
    const outside=normal*(dx*end.forward.x+dz*end.forward.z)
    if(outside<=0||outside>75)return land(x,z)
    let distance=line+normal*outside
    let road=road624.at(distance)
    for(let n=0;n<2;n++){
      distance+=(x-road.position.x)*road.forward.x+(z-road.position.z)*road.forward.z
      road=road624.at(distance)
    }
    const edge=Math.hypot(x-road.position.x,z-road.position.z)-roadWidth*.5
    return edge<=0?road.position.y+.016:land(x,z)
  }
}
const finish=roadMark(descentLength)
const porch={x:-897,z:-2436,yaw:0}
export const marksA7={
  'hall.ladder':{x:-702.51,z:-757.94,yaw:-east},
  'hall.a7.rail':{x:-690.5,z:-757.3,yaw:east},
  'hall.cart':{x:-683.8,z:-758,yaw:east},
  'hall.kristjan':{x:-684.45,z:-756.45,yaw:east-.5},
  'hall.arelia':{x:-684.45,z:-759.61,yaw:east+.5},
  'hall.bale':{x:-680,z:-765.1,yaw:east},
  'hall.gauja':{x:-680.15,z:-763.87,yaw:east-1.2},
  'hall.mother':{x:-689,z:-768.9,yaw:east},
  'hall.a7.away':{x:-659,z:-768.9,yaw:east},
  'gudnabud.top':roadMark(-35),
  'gudnabud.pipes':roadMark(-17),
  'gudnabud.line':roadMark(0),
  'gudnabud.green':roadMark(6,1.53),
  'saebol.finish':finish,
  // Stand on the runout side of the near tower, clear of both it and the lane.
  'saebol.finish.betty':{...roadMark(descentLength+2.1,4.8),yaw:finish.yaw-Math.PI*.68},
  'saebol.finish.host':{...roadMark(descentLength+4,-5.4),yaw:finish.yaw+Math.PI*.7},
  'saebol.podium':porch,
  'saebol.kid':{...porch,x:porch.x+.38},
  'saebol.afi':{...porch,x:porch.x-.39},
  'saebol.look':{...porch,x:porch.x+1.56,z:porch.z+2.4},
  'saebol.logi':{...porch,x:porch.x+1.36,yaw:-.84},
  'saebol.mamma':{...porch,x:porch.x-2.4,z:porch.z+.75,yaw:.45},
  'saebol.look.kristjan':{...porch,x:porch.x+2.37,z:porch.z+2.07,yaw:-.41},
  'saebol.kristjan':{...porch,x:porch.x+2.8,z:porch.z+.34,yaw:-.53},
  'saebol.book':{...porch,z:porch.z-1},
  'saebol.slate':{...porch,z:porch.z-2},
} as const satisfies Marks
