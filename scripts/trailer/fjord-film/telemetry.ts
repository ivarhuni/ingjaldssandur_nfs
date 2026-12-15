import {centre} from './camera'
import {Vector3} from 'three'
import {terrainFor} from '../../src/terrain-height'
const vec=v=>v.toArray().map(n=>+n.toFixed(6))
export function sample(d,view,s,i) {
 view.updateMatrixWorld()
 const {race}=d,{track,player:p}=race,land=terrainFor(track)
 return {
  frame:s.firstFrame+i,shot:s.i,tick:d.tick,track:s.track,eye:vec(view.position),car:vec(centre(track,p)),
  right:vec(new Vector3(1,0,0).applyQuaternion(view.quaternion)),dir:vec(view.getWorldDirection(new Vector3())),
  fov:+view.fov.toFixed(4),speed:p.speed,steer:p.steer,yaw:p.yaw,distance:p.distance,
  lateral:p.lateral,boost:p.boost,drift:race.drifting,place:race.position,countdown:race.countdown,
  impact:d.impact,rpm:race.rpm,gear:race.gear,input:{...d.input},
  clearance:+(view.position.y-Math.max(land.water,land.height(view.position.x,view.position.z))).toFixed(3),
  rivals:race.racers.slice(1).map(r=>({id:r.car.id,car:vec(centre(track,r)),speed:r.speed,distance:r.distance,lateral:r.lateral,
    steer:r.steer,yaw:r.yaw,brake:r.brake,boost:r.boost})),
 }
}
