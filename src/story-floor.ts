import type { Stand } from './mission-cut'
import type { StoryId } from './story-book'

// Where the two of them dance when a page is done. The celebration finds its own
// place before the machine. Two endings have something tall standing there, and one has a fire to stand by.

type Car={readonly x:number,readonly z:number,readonly yaw:number}
/** What the celebration needs before the dancers, beside them and behind them, for the people and for the lens. */
const room={side:6.4,ahead:7,back:1.6}
/** The skip at Sæból: metres past the ring's centre, and round it. */
export const skip={ahead:4.3,round:2.7}
/** They look inland there, so the sea lies behind them. */
const inland=2.96

/** At the lookout, well back from the fire: it burns behind them, between two of them on the last picture, and no pole
 *  stands behind a head. The second place is for whoever stopped on the first. */
const lookouts:readonly Stand[]=[{x:-692,z:-700.4,yaw:2.58,near:true},{x:-677.6,z:-705.2,yaw:2.22,near:true}]
/** Half the car, and how far behind it its trailer is. */
const long=2.4, trailer=4.2

/** Metres between something round and the room of the celebration. */
export function roomTo({x,z,yaw}:Stand,at:{readonly x:number,readonly z:number},round:number) {
  const s=Math.sin(yaw), c=Math.cos(yaw), dx=at.x-x, dz=at.z-z, right=dx*c+dz*s, ahead=dx*s-dz*c
  return Math.hypot(Math.max(0,Math.abs(right)-room.side),Math.max(0,ahead-room.ahead,-room.back-ahead))-round
}

export function storyFloor(id:StoryId,car:Car,goal:{readonly x:number,readonly z:number}):Stand|undefined {
  // The car stops under the arch. They dance further on, and the title stands in the sky above the chequers.
  if(id==='rally')return {x:car.x+14*Math.sin(car.yaw),z:car.z-14*Math.cos(car.yaw),yaw:car.yaw}
  if(id==='bonfire') {
    const behind={x:car.x-trailer*Math.sin(car.yaw),z:car.z+trailer*Math.cos(car.yaw)}
    return lookouts.find(stand=>roomTo(stand,car,long)>0&&roomTo(stand,behind,long)>0)??lookouts[1]
  }
  if(id!=='rubbish')return
  // The skip never stands before the lens nor among them, wherever in the ring he stopped. The car is behind them.
  const bin={x:goal.x,z:goal.z+skip.ahead}
  let best:Stand|undefined, least=Infinity
  for(let i=0;i<16;i++)for(const across of [0,-2.5,2.5,-5,5])for(const far of [5.2,7,9]) {
    const turn=(i%2?-1:1)*Math.ceil(i/2)*Math.PI/8, yaw=inland+turn, s=Math.sin(yaw), c=Math.cos(yaw)
    const cost=Math.abs(turn)*3+Math.abs(across)*.2+far*.3
    if(cost>=least)continue
    const stand={x:car.x+far*s+across*c,z:car.z-far*c+across*s,yaw}
    if(roomTo(stand,bin,skip.round)<.3)continue
    least=cost
    best=stand
  }
  return best
}
