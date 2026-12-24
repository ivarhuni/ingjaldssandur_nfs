// The trigger stays on the assisted line. Place the timber, hay and
// feeding sheep together beyond the tractor and trailer's turning path.
// Kolla is first in line. Hers stands ahead of the tractor, before it turns,
// so she and her two friends eat with the low winter sun in their faces.
export function feedRack(spot:{x:number,z:number},index:number) {
  if(index===0)return {x:spot.x+6,z:spot.z-7,yaw:Math.PI/2}
  return {x:spot.x,z:spot.z+(index===1?8.5:5),yaw:0}
}
// When everybody has eaten she stands on the driver's side of her hay,
// black against the gold, with her face to Aron and Jói.
export function kollaThanks(spot:{x:number,z:number}) {
  const {x,z}=feedRack(spot,0)
  return {x:x-1.15,z:z+.95,yaw:-.45,to:{x:65.6,z:2.1}}
}
