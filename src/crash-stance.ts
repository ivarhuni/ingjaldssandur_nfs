// A machine that a field has put on the ground by two points of its middle line
// stands right on a plain, and nowhere else: on a shoulder, in a rut or across a
// ditch one wheel goes under. Here all four are asked, wherever they are after
// it has been turned, and the machine is lifted until the deepest one is on top.
// Pure: no three.js and no DOM.

export interface Wheels { /** Metres from the middle to the axles, front and rear, and half the track. */ front: number, rear: number, half: number }
/** How far the deepest wheel is under the ground, in metres; negative when all four hang above it. */
export function sunk(ground: (x: number, z: number) => number, x: number, y: number, z: number, pitch: number, yaw: number, roll: number, w: Wheels) {
  // The order YXZ that every machine is turned by, with -yaw about the vertical.
  const cx = Math.cos(pitch), sx = Math.sin(pitch), cy = Math.cos(-yaw), sy = Math.sin(-yaw), cz = Math.cos(roll), sz = Math.sin(roll)
  let deep = -Infinity
  for (let i = 0; i < 6; i++) {
    const u = i % 2 ? w.half : -w.half, v = i < 2 ? -w.front : i < 4 ? w.rear : (w.rear - w.front) / 2
    const px = u * (cy * cz + sy * sx * sz) + v * sy * cx, py = u * cx * sz - v * sx, pz = u * (cy * sx * sz - sy * cz) + v * cy * cx
    // Between the axles only the belly has to be clear, a hand above the wheels.
    deep = Math.max(deep, ground(x + px, z + pz) - (y + py) - (i > 3 ? .12 : 0))
  }
  return deep
}
/** The lift that puts it right, with a finger's breadth of tyre in the grass. */
export const lifted = (deep: number) => deep > -.004 ? deep + .004 : 0
