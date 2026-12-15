// The trigger stays on the assisted line. Place the timber, hay and
// feeding sheep together beyond the tractor and trailer's turning path.
export function feedRack(spot:{x:number,z:number},index:number) {
  if(index===0)return {x:spot.x-2.25,z:spot.z+9.25,yaw:-55*Math.PI/180}
  return {x:spot.x,z:spot.z+(index===1?8.5:5),yaw:0}
}
