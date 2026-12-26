// The lightning of the Mazda in the painted title picture (public/art/blue-hour.png),
// for whoever switches it on in the garage. One bolt strikes from the rear
// shoulder over both doors to the front wheel, with a shard behind it, black
// splinters round it and one thin line in the accent. The roof carries one for
// the camera above, the rear window one for the camera behind.
type Canvas = CanvasRenderingContext2D
const ink='#0b1019'

const shape=(...p:number[])=>new Path2D(p.reduce((path,v,i)=>path+(i?i%2?' ':' L':'')+v,'M')+'Z')

/** How bright a paint is to the eye, 0 to 255. */
function brightness(paint:string) {
  const [r,g,b]=[1,3,5].map(i=>parseInt(paint.slice(i,i+2),16))
  return .3*r+.59*g+.11*b
}

// Smooth silver as in the picture: brightest where the bolt is thick, darker towards both points.
const silver=[[0,'#7c858d'],[.27,'#c3cace'],[.45,'#adb5bb'],[.7,'#858f97'],[1,'#566069']] as const
/** The bolts with one edge round them. The metal runs from the rear point to the front one. */
function strike(c:Canvas,edge:string,width:number,[x,y,x2,y2]:[number,number,number,number],...bolts:Path2D[]) {
  c.lineJoin='miter'
  c.miterLimit=14
  c.strokeStyle=edge
  c.lineWidth=width
  for(const bolt of bolts)c.stroke(bolt)
  const metal=c.createLinearGradient(x,y,x2,y2)
  for(const [at,tone] of silver)metal.addColorStop(at,tone)
  c.fillStyle=metal
  for(const bolt of bolts)c.fill(bolt)
}
// On a dark car the black would be lost, so there a steel edge holds the silver.
const edgeOf=(paint:string)=>brightness(paint)<60?'#56636e':ink

/** One flank, 1536 by 384. The nose is to the left on both sides. */
export function boltFlank(c:Canvas,paint:string,accent:string) {
  c.fillStyle=ink
  c.fill(shape(476,302,1240,148,1240,302))
  c.fill(shape(1010,13,890,13,750,106))
  // Above row 14 the sheet runs on over the pillars of the roof.
  const bolt=shape(1448,24,1130,15,744,166,916,146,476,298,1100,166,948,136,1290,64)
  // The shard and what lies behind it run on under the wheel arch.
  const shard=shape(1210,201,972,248,872,298,988,286,1210,249)
  c.strokeStyle=accent
  c.lineWidth=13
  c.stroke(new Path2D('M600 293 L1210 164'))
  strike(c,edgeOf(paint),20,[1448,24,476,298],bolt,shard)
}

/** The roof, on the sheet of bonnet and roof: 512 wide, the nose at row 0. */
export function boltRoof(c:Canvas,paint:string,accent:string) {
  c.strokeStyle=accent
  c.lineWidth=36
  c.stroke(new Path2D('M118 482 L438 736'))
  strike(c,edgeOf(paint),30,[354,900,104,480],shape(324,900,86,640,226,662,104,480,430,732,292,714,384,900))
}

/** Where the bolt for the rear window lies on the livery sheet, in rows no panel shows. */
export const glassBolt={x:1536,y:904,width:512,height:116}
export function boltGlass(c:Canvas) {
  const {x,y,width,height}=glassBolt
  c.save()
  c.clearRect(x,y-8,width,height+8)
  c.beginPath()
  c.rect(x,y,width,height)
  c.clip()
  c.translate(x,y)
  strike(c,ink,16,[496,12,34,104],shape(496,12,322,9,96,58,228,50,34,104,384,68,276,47,430,26))
  c.restore()
}
