// The race colours of the Volvo 240 Estate, drawn in metres on its own panels
// (art/blender/fleet/volvo.py) and laid on the shared sheet (src/body-livery.ts):
// black from the sills, rising behind the front door, edged in gold and cream,
// with a chequer that comes apart towards the front.
const ink='#0b1019', cream='#fff2ce'
type Canvas=CanvasRenderingContext2D
type Point=readonly [number,number]

const long=4.785, foot=.143, belt=.889
/** A place on a side: metres behind the middle of the car and above the road. */
const flank=(z:number,y:number):Point=>[4+1528*(z/long+.5),(belt-y)/(belt-foot)*376]
/** A place on the bonnet and the roof: metres to the right and behind the middle. */
const above=(x:number,z:number):Point=>[256+x/(z>-.3?.713:.86)*244,5+(z/long+.5)*1014]

function shape(c:Canvas,tint:string,points:readonly Point[]) {
  c.beginPath()
  for(const [x,y] of points)c.lineTo(x,y)
  c.closePath()
  c.fillStyle=tint
  c.fill()
}
/** The same broken line moved up and forward by some metres, square to itself. */
function beside(line:readonly Point[],by:number):Point[] {
  return line.map(([z,y],i)=>{
    const [az,ay]=line[Math.max(0,i-1)], [bz,by_]=line[Math.min(line.length-1,i+1)]
    const one=(p:Point,q:Point)=>{const l=Math.hypot(q[0]-p[0],q[1]-p[1])||1;return [-(q[1]-p[1])/l,(q[0]-p[0])/l] as const}
    const before=i?one([az,ay],[z,y]):one([z,y],[bz,by_]), after=i<line.length-1?one([z,y],[bz,by_]):before
    const mz=before[0]+after[0], my=before[1]+after[1], k=2/(mz*mz+my*my)
    return [z+mz*k*by,y+my*k*by] as const
  })
}

const edge:Point[]=[[-2.45,.356],[-.150,.356],[.300,.727],[2.45,.727]]

export function volvoFlank(c:Canvas,accent:string) {
  const band=(tint:string,from:number,to:number)=>
    shape(c,tint,[...beside(edge,from),...beside(edge,to).reverse()].map(([z,y])=>flank(z,y)))
  shape(c,ink,[...edge,[2.45,.10],[-2.45,.10]].map(([z,y])=>flank(z,y)))
  band(accent,.004,.036)
  band(cream,.041,.047)
  // Whole at the tail, smaller and smaller towards the front. The riveted arches are plain paint.
  const cell=.0565
  for(let i=0;i<13;i++)for(let j=0;j<3;j++) {
    if((i+j)%2)continue
    const z=2.33-i*cell, y=.671-j*cell, size=Math.min(1,1.16-(i+1.1*j)/29)
    if(Math.hypot(z-1.24,y-.312)<.47)continue
    const h=cell*size/2
    shape(c,accent,[flank(z-h,y+h),flank(z+h,y+h),flank(z+h,y-h),flank(z-h,y-h)])
  }
}

/** Where the number stands on the front door, and the name under it. */
export const volvoDoor=flank(-.432,.527), volvoName=flank(-.282,.3115)

export function volvoTop(c:Canvas,accent:string,number:string) {
  const strip=(tint:string,x0:number,x1:number)=>{
    for(const s of [-1,1])for(const [z0,z1] of [[-2.40,-.30],[-.2999,2.40]] as const)
      shape(c,tint,[above(s*x0,z0),above(s*x1,z0),above(s*x1,z1),above(s*x0,z1)])
  }
  strip(ink,.030,.192)
  strip(accent,.046,.176)
  strip(cream,.202,.209)
  // The number once more on the roof, for whoever flies or drives behind.
  const [x,y]=above(0,.60), kx=244/.713, ky=1014/long
  for(const [r,tint] of [[.305,ink],[.290,accent],[.262,ink],[.250,cream]] as const) {
    c.fillStyle=tint
    c.beginPath()
    c.ellipse(x,y,r*kx,r*ky,0,0,Math.PI*2)
    c.fill()
  }
  c.save()
  c.translate(x,y+.012*ky)
  c.scale(kx,ky)
  c.fillStyle=ink
  c.textAlign='center'
  c.textBaseline='middle'
  c.font='900 .33px Arial, sans-serif'
  c.fillText(number,0,0,.42)
  c.restore()
  // No panel uses the sheet under the windscreen. There lie the white field with
  // the number for the rear window, the red of the towing strap and the amber
  // behind the turn signals, on both sides because the left half is mirrored.
  c.fillStyle=ink
  c.fillRect(133,326,246,90)
  c.fillStyle='#f7f9fb'
  c.fillRect(140,331,232,80)
  for(const left of [47,415]) {
    c.fillStyle='#c4151c'
    c.fillRect(left,331,50,37)
    c.fillStyle='#ff8a14'
    c.fillRect(left,374,50,37)
  }
  c.save()
  c.translate(256,372.5)
  c.scale(2.36,1)
  c.fillStyle=ink
  c.textAlign='center'
  c.textBaseline='middle'
  c.font='900 78px Arial, sans-serif'
  c.fillText(number,0,2,92)
  c.restore()
}
