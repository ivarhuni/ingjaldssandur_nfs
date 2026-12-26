// The measures of the kitchen in the barn. In here x goes to the right, z towards
// whoever is baking, and the hatch looks along -z, over the farm to the sea and
// the evening sun.

export const table:Readonly<Record<'x'|'z'|'half'|'deep'|'top',number>>={x:0,z:-.28,half:1.28,deep:.52,top:.84}
/** The corner of the barn where the kitchen is: half its width and depth, and the height of the beam that carries the lamp. */
export const room={x:3.3,z:2.7,high:2.56} as const
const south=5.72
/** The whole barn from wall to wall within, where its roof begins and ends, the line under the ridge, and how thick the walls are. The kitchen is in its north-east corner. */
export const barn={west:-11.32,east:room.x,north:-room.z,south,eaves:3.1,ridge:5.15,mid:(south-room.z)/2,wall:.24} as const
/** The hatch in the north wall, and how deep in the wall it cuts the light off. */
export const pane={x0:-2.2,x1:-.5,y0:.98,y1:2.12,z:barn.north-barn.wall/2} as const
/** The big door in the east gable. */
export const door={z0:-.09,z1:3.11,high:2.65} as const
export const lampPlace=[0,1.92,-.28] as const
