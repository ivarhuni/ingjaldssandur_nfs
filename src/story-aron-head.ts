import { fastNormals } from './fast-normals'
import * as T from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { Figure } from './story-figure'

// Aron Máni's head: a big, capable four-year-old. Straight brows over lidded
// blue eyes, a jaw with a corner and a flat chin, a closed lopsided smile, and
// golden hair combed in the same wave as Jói afi's. Every measurement is in
// centimetres in head-pivot space at design size: the origin is the top of the
// neck, +y is up, +z points out of the face and +x is his left. The story rig
// scales the pivot by storyScale and the cab seats choose their own neck scale.
export const palette={
  skin:0xf7c49e, skinLight:0xffe0c4, skinShade:0xdd9774, blush:0xf08f7e, ear:0xe99a80, nose:0xf3b392,
  mouth:0x6b1d31, tongue:0xf07a80, tongueShade:0xc94f62, teeth:0xfffbf3, teethShade:0xeadfd2, teethGap:0xb9a79c, lipLine:0xb8605a,
  hair:0xe0b656, hairShade:0xa87a34, hairLight:0xfff0c2, hairDeep:0x7d5a26, hairTip:0xf8e2a0, brow:0xa07030,
  sclera:0xfbfaf6, scleraShade:0xcfd9ea, lash:0x5a3a2c,
  irisRim:0x154a86, iris:0x3d8fd6, irisLight:0x9fdcff, pupil:0x08121f, glint:0xffffff,
}

export const HEAD={cy:14.5, rx:13.4, ry:16.5, rz:13.3}
export const FEATURES={
  eye:{x:4.7, y:12.6, R:2.3, sy:.9, sz:.5, inset:.41, iris:1.55, pupil:.68},
  // The lids leave an almond: half its width, and its edges above and below the eye centre.
  lids:{half:2.15, top:1.2, bottom:-1.62, corner:-.2, tilt:.075, R:1.085},
  brow:{y:15.4, half:2.65, lift:.2},
  nose:{top:10.6, tip:8.45, base:6.75},
  mouth:{y:4.6},
  ear:{y:11.1, halfHeight:3.1, halfLength:1.85, halfThickness:.7, flare:.32, theta:1.69},
  // A row of eight small upper teeth that touch, from the centre to about three
  // quarters of the way to the corners. widths are the front, side, corner and
  // back tooth on each side, as shares of that reach. gap is the hairline seam
  // between the front two: half a millimetre in the story.
  teeth:{height:.5, reach:.76, widths:[1,.88,.82,.7], heights:[1,.96,.9,.8], gap:.07},
}
// 26.5 cm from chin to the top of the wave in the story, so he stands 4.4 heads tall.
export const storyScale=.765

// Segment counts per tier. Close-ups use L0. Cab seats use L2.
export type Tier={head:[number,number], sphere:number, eye:number, cap:[number,number], lock:[number,number], wave:[number,number],
  decal:[number,number], tube:number, nose:[number,number], roundTeeth:boolean, locks:'all'|'most'|'few'|'none', innerBrow?:number}
const cab={head:[30,24], sphere:10, eye:14, cap:[40,10], lock:[8,7], wave:[20,9], decal:[12,4], tube:5, nose:[14,14], roundTeeth:false, locks:'few', innerBrow:.2} satisfies Tier
export const tiers={
  L0:{head:[56,42], sphere:16, eye:22, cap:[84,18], lock:[14,10], wave:[45,16], decal:[22,6], tube:7, nose:[12,16], roundTeeth:true, locks:'all'},
  L1:{head:[44,32], sphere:14, eye:18, cap:[64,14], lock:[10,8], wave:[35,12], decal:[16,5], tube:6, nose:[10,14], roundTeeth:true, locks:'most'},
  // Seen from above the nose of a plane, level brows would frown: their inner ends sit higher here.
  L2:cab,
  // Under a hard hat: the cab face, with the hair cut to the cap so nothing pokes through the dome.
  hat:{...cab, wave:[0,0], locks:'none'},
  // The snowmobile visor crops the crown and jaw and tints the face. The
  // bare head keeps the cab shapes on fewer segments for the tandem budget.
  visor:{head:[26,20], sphere:8, eye:12, cap:[26,8], lock:[6,5], wave:[0,0], decal:[10,4], tube:5, nose:[12,14], roundTeeth:false, locks:'none'},
} satisfies Record<string,Tier>

const smooth=(x:number,a:number,b:number)=>T.MathUtils.smoothstep(x,a,b)
const bell=(x:number,s:number)=>Math.exp(-((x/s)**2))
const shade=new T.Color()
type Paint=(x:number,y:number,z:number,c:T.Color,i:number)=>void

// Vertex colours from a function instead of a single tint.
function paint(f:Figure,shape:T.BufferGeometry,colour:Paint) {
  const color=f.add(0xffffff,shape).attributes.color, p=shape.attributes.position
  const c=new T.Color()
  for(let i=0;i<p.count;i++) {
    colour(p.getX(i),p.getY(i),p.getZ(i),c,i)
    color.setXYZ(i,c.r,c.g,c.b)
  }
  return shape
}
const flat=(tint:number):Paint=>(_x,_y,_z,c)=>{c.set(tint)}

// The skull as horizontal sections from the crown to the chin: height, half
// width, front, back, the depth of the widest point and the squareness of the
// section. The front stays almost upright from brow to chin, and the half
// width turns a corner at the jaw.
const sections=[
  [31,   0,    0,    0,   0,   2],
  [29,   6.6,  6,   -7.2, 0,   2],
  [26,  10.4,  9.9,-11.2, 0,   2],
  [22,  12.6, 12.3,-13.5, 0,   2.1],
  [19,  13.3, 13,  -14.2, 0,   2.15],
  [16,  13.4, 13.3,-14.4, 0,   2.2],
  [12.9,13.05,12.8,-14.2, 0,   2.2],
  [10.2,12.5, 12.9,-13.4, 0,   2.2],
  [7.4, 11.7, 12.9,-12,   0,   2.25],
  [5.8, 11.1, 12.8,-11,   .1,  2.3],
  [4.6, 10.75,12.65,-10,  .5,  2.3],
  [3.5, 10.25,12.35,-8.4, 1.2, 2.3],
  [2.4,  8.6, 12.1, -4,   3,   2.3],
  [1.1,  6.6, 12.2,  .6,  5.4, 2.25],
  [-.2,  5,   11.9,  3.8, 7.2, 2.2],
  [-1.4, 3.6, 10.6,  6.6, 8.2, 2.1],
  [-2,   0,    8.6,  8.6, 8.6, 2],
]
const phiAt=(y:number)=>Math.acos(T.MathUtils.clamp((y-HEAD.cy)/HEAD.ry,-1,1))
const knots=sections.map(s=>phiAt(s[0]))
// Monotone cubic slopes (Fritsch and Carlson), so no section overshoots its neighbours.
const slopes=[1,2,3,4,5].map(k=>{
  const d=knots.slice(1).map((p,i)=>(sections[i+1][k]-sections[i][k])/(p-knots[i]))
  return knots.map((_,i)=>i===0?d[0]:i===d.length?d[i-1]:d[i-1]*d[i]<=0?0:2*d[i-1]*d[i]/(d[i-1]+d[i]))
})
function sectionAt(phi:number) {
  let i=0
  while(i<knots.length-2&&phi>knots[i+1])i++
  const h=knots[i+1]-knots[i], t=T.MathUtils.clamp((phi-knots[i])/h,0,1), u=1-t
  return slopes.map((m,k)=>(1+2*t)*u*u*sections[i][k+1]+t*u*u*h*m[i]+t*t*(3-2*t)*sections[i+1][k+1]-t*t*u*h*m[i+1])
}

// One analytic surface for the skull at every tier. theta runs round the
// widest point of each section from the front, and phi from crown to chin.
export function headAt(theta:number,phi:number,out=new T.Vector3()) {
  const [w,front,back,mid,n]=sectionAt(phi), s=Math.sin(theta), c=Math.cos(theta)
  const d=Math.max(1e-6,c>=0?front-mid:mid-back)
  const r=(Math.abs(s/Math.max(1e-6,w))**n+Math.abs(c/d)**n)**(-1/n)
  const x=r*s, y=HEAD.cy+HEAD.ry*Math.cos(phi)
  // A soft keel between the eyes carries the bridge of the nose, so it is skin and never a stick.
  const keel=c>0?.5*Math.exp(-x*x/2.4)*smooth(y,10,11.6)*(1-smooth(y,12.6,15)):0
  // Full, lean cheeks forward of the jaw. They never puff the outline sideways.
  const cheek=c>0?.4*bell(Math.abs(x)-7.4,3)*bell(y-8,3):0
  return out.set(x,y,mid+r*c+keel+cheek)
}
const centre=new T.Vector3(0,HEAD.cy,0)
type Frame={p:T.Vector3,n:T.Vector3}
function frameAt(theta:number,phi:number):Frame {
  const e=1e-4, p=headAt(theta,phi), a=headAt(theta+e,phi), b=headAt(theta,Math.min(Math.PI,phi+e))
  const n=new T.Vector3().crossVectors(a.sub(p),b.sub(p)).normalize()
  if(n.dot(p.clone().sub(centre))<0)n.negate()
  return {p,n}
}
// The point on the face whose x and y match.
function solveFront(x:number,y:number) {
  const phi=phiAt(y), e=1e-5
  let theta=Math.atan2(x,HEAD.rz)
  for(let i=0;i<12;i++) {
    const at=headAt(theta,phi).x, slope=(headAt(theta+e,phi).x-at)/e
    if(Math.abs(at-x)<1e-7||Math.abs(slope)<1e-9)break
    theta=T.MathUtils.clamp(theta-(at-x)/slope,-1.5,1.5)
  }
  return frameAt(theta,phi)
}
function basisFrom(n:T.Vector3) {
  const z=n.clone().normalize(), x=new T.Vector3(0,1,0).cross(z).normalize(), y=new T.Vector3().crossVectors(z,x)
  return new T.Matrix4().makeBasis(x,y,z)
}

export function skinColour(x:number,y:number,z:number,c:T.Color) {
  c.set(palette.skin)
  const front=smooth(z,2,12), side=Math.abs(x)
  c.lerp(shade.set(palette.skinLight),.3*Math.exp(-((y-19.5)**2)/24)*front)
  c.lerp(shade.set(palette.skinLight),.28*bell(x,2.4)*bell(y-.6,1.2)*front)
  // Wind and sun along the cheekbone and across the nose, not a disc of rouge.
  c.lerp(shade.set(palette.blush),(.17*bell(side-7.6,3.4)*bell(y-9.3-.12*side,1.7)+.1*bell(x,3)*bell(y-10.2,.9))*front)
  // The socket and the side planes of the face sit a little in shade.
  c.lerp(shade.set(palette.skinShade),.2*bell(side-2.5,1)*bell(y-13.6,1.3)*front)
  c.lerp(shade.set(palette.skinShade),.26*smooth(side,10,13.4)*(1-smooth(y,14,20)))
  // Under the jaw.
  c.lerp(shade.set(palette.skinShade),.6*smooth(-y+.28*(z-6),-2.2,.6))
}

// Two triangles per cell, wound so the surface faces away from a point inside the head.
function sheet(W:number,H:number,at:(i:number,j:number)=>T.Vector3,merge=false,inside=centre) {
  const position:number[]=[], index:number[]=[]
  for(let j=0;j<=H;j++)for(let i=0;i<=W;i++)position.push(...at(i,j).toArray())
  for(let j=0;j<H;j++)for(let i=0;i<W;i++) {
    const a=j*(W+1)+i, b=a+W+1
    index.push(a,b,a+1,b,b+1,a+1)
  }
  let g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setIndex(index)
  if(merge)g=mergeVertices(g)
  fastNormals(g)
  const p=g.attributes.position, n=g.attributes.normal, v=new T.Vector3()
  let facing=0
  for(let i=0;i<p.count;i++) {
    v.fromBufferAttribute(p,i).sub(inside)
    facing+=v.x*n.getX(i)+v.y*n.getY(i)+v.z*n.getZ(i)
  }
  if(facing<0) {
    const ids=g.index!
    for(let i=0;i<ids.count;i+=3) {
      const b=ids.getX(i+1)
      ids.setX(i+1,ids.getX(i+2))
      ids.setX(i+2,b)
    }
    fastNormals(g)
  }
  return g
}

function skull(L:Tier) {
  const [W,H]=L.head
  return sheet(W,H,(i,j)=>headAt(-Math.PI+2*Math.PI*i/W,Math.PI*j/H),true)
}

// A tube along a curve with a varying radius, optionally flattened.
function taperTube(points:T.Vector3[],radius:(t:number)=>number,
  {radial=10,segs=points.length*5,flatten=1,up}:{radial?:number,segs?:number,flatten?:number,up?:(t:number,c:T.Vector3)=>T.Vector3}={}) {
  const curve=new T.CatmullRomCurve3(points), position:number[]=[], index:number[]=[]
  for(let i=0;i<=segs;i++) {
    const t=i/segs, c=curve.getPointAt(t), tangent=curve.getTangentAt(t).normalize()
    const u=(up?up(t,c):new T.Vector3(0,0,1)).clone()
    u.addScaledVector(tangent,-u.dot(tangent)).normalize()
    const side=new T.Vector3().crossVectors(tangent,u).normalize(), r=radius(t)
    for(let j=0;j<radial;j++) {
      const a=2*Math.PI*j/radial
      position.push(...c.clone().addScaledVector(side,r*Math.cos(a)).addScaledVector(u,r*flatten*Math.sin(a)).toArray())
    }
  }
  for(let i=0;i<segs;i++)for(let j=0;j<radial;j++) {
    const a=i*radial+j, b=i*radial+(j+1)%radial
    index.push(a,a+radial,b,b,a+radial,b+radial)
  }
  const s=position.length/3, last=segs*radial
  position.push(...curve.getPointAt(0).toArray(),...curve.getPointAt(1).toArray())
  for(let j=0;j<radial;j++)index.push(s,j,(j+1)%radial,s+1,last+(j+1)%radial,last+j)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setIndex(index)
  fastNormals(g)
  return g
}

// A grid laid on the face between two edge curves, lit like the skin beneath.
function faceStrip(x0:number,x1:number,top:(x:number)=>number,bottom:(x:number)=>number,lift:number,nu:number,nv:number) {
  const position:number[]=[], normal:number[]=[], index:number[]=[]
  for(let i=0;i<=nu;i++) {
    const x=x0+(x1-x0)*(.5-.5*Math.cos(Math.PI*i/nu))
    for(let k=0;k<=nv;k++) {
      const {p,n}=solveFront(x,top(x)+(bottom(x)-top(x))*k/nv)
      position.push(p.x+n.x*lift,p.y+n.y*lift,p.z+n.z*lift)
      normal.push(n.x,n.y,n.z)
    }
  }
  for(let i=0;i<nu;i++)for(let k=0;k<nv;k++) {
    const a=i*(nv+1)+k, b=a+nv+1
    index.push(a,a+1,b,b,a+1,b+1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
  g.setIndex(index)
  return g
}
const ellipsoid=(segs:number,rx:number,ry:number,rz:number)=>
  new T.SphereGeometry(1,segs,Math.max(4,Math.ceil(segs*.65))).scale(rx,ry,rz)


export type MouthKind='closed'|'smile'|'grin'|'set'|'oh'
// The open mouths: half width, height of the lip above the mouth line, curve and opening.
const open={
  smile:{a:3.1, lift:.5, curve:.6, h:1.5},
  grin:{a:3.6, lift:.55, curve:.75, h:2.3},
}
// The resting mouths are one seam: half width, the heights of his right and
// left corner above the mouth line. The closed smile climbs higher on his left.
const seams={
  closed:{a:2.9, right:.85, left:1.15, tick:.42},
  set:{a:2.4, right:.05, left:.05, tick:0},
}
const outward=(_t:number,c:T.Vector3)=>c.clone().sub(centre).normalize()
function seamMouth(f:Figure,kind:'closed'|'set',L:Tier) {
  const {a,right,left,tick}=seams[kind], y0=FEATURES.mouth.y
  const line=(x:number)=>{const u=x/a;return y0+(u<0?right:left)*Math.abs(u)**1.9-.1*bell(u,.35)}
  const on=(x:number,y:number,lift:number)=>{const {p,n}=solveFront(x,y);return p.addScaledVector(n,lift)}
  // A light on the lower lip and a soft dip under it. No filled lips.
  paint(f,faceStrip(-1.7,1.7,x=>y0-.42+.1*x*x/3-.0,x=>y0-1.02+.26*(x/1.7)**2,.03,10,3),(x,y,z,c)=>{
    skinColour(x,y,z,c)
    c.lerp(shade.set(palette.lipLine),.34*bell(x,.95)*bell(y-y0+.64,.2))
  })
  const stroke:T.Vector3[]=[]
  for(let i=0;i<=12;i++){const x=-a+2*a*i/12;stroke.push(on(x,line(x),.02))}
  paint(f,taperTube(stroke,t=>.08+.085*Math.sin(Math.PI*t)**.7,{radial:L.tube,segs:L.decal[0],flatten:.7,up:outward}),flat(palette.lipLine))
  if(tick)for(const s of [-1,1]) {
    const x=s*a, y=line(x), points=[[-.05,-.55],[.1,0],[.02,.45]].map(([u,v])=>on(x+s*u,y+tick*v,.015))
    paint(f,taperTube(points,t=>.02+.06*Math.sin(Math.PI*t),{radial:L.tube,segs:6,flatten:.7,up:outward}),
      (_x,_y,_z,c)=>{c.set(palette.skinShade).lerp(shade.set(palette.lipLine),.45)})
  }
}
function ohMouth(f:Figure,L:Tier) {
  const y0=FEATURES.mouth.y-.25
  const ring=(w:number,h:number,lift:number,tint:number)=>{
    const half=(x:number)=>h*Math.sqrt(Math.max(0,1-(x/w)**2))
    paint(f,faceStrip(-w,w,x=>y0+half(x),x=>y0-half(x),lift,L.decal[0],L.decal[1]),flat(tint))
  }
  ring(.95,1.15,.05,palette.lipLine)
  ring(.75,.95,.1,palette.mouth)
}
function addMouth(f:Figure,kind:MouthKind,L:Tier) {
  if(kind==='closed'||kind==='set')return seamMouth(f,kind,L)
  if(kind==='oh')return ohMouth(f,L)
  const {a,lift,curve,h}=open[kind], y0=FEATURES.mouth.y, teeth=FEATURES.teeth, [nu,nv]=L.decal
  // The same lopsided smile as the closed mouth.
  const top=(x:number)=>y0+lift+curve*(x/a)**2+.06*x/a
  const bottom=(x:number)=>top(x)-h*Math.pow(Math.max(0,1-(x/a)**2),.85)
  const clip=(x:number)=>Math.max(-a,Math.min(a,x))
  // A soft lip line, then the opening, the tongue and the teeth.
  paint(f,faceStrip(-a-.16,a+.16,x=>top(clip(x))+.12*(1-.5*(x/a)**2),x=>bottom(clip(x))-.15*(1-.5*(x/a)**2),.05,nu,nv),flat(palette.lipLine))
  paint(f,faceStrip(-a,a,top,bottom,.11,nu,nv),flat(palette.mouth))
  const deep=bottom(0), tongueTop=(x:number)=>deep+.3*h-.4*(x/1.7)**2
  let reach=0
  for(let x=0;x<a;x+=.02) {
    if(tongueTop(x)-bottom(x)<.12)break
    reach=x
  }
  if(reach>.3)paint(f,faceStrip(-reach,reach,x=>Math.min(tongueTop(x),top(x)-teeth.height-.1),x=>bottom(x)+.03,.16,
    Math.max(6,nu>>1),Math.max(2,nv>>1)),
    (_x,y,_z,c)=>{c.set(palette.tongue).lerp(shade.set(palette.tongueShade),smooth(y,deep+.1,deep+.34*h)*.7)})
  // The teeth hang from just under the upper lip, never more than half the
  // opening, shaded where the lip covers them and a little toward the
  // corners of the mouth.
  const reachX=a*teeth.reach, H=teeth.height
  const hang=(x:number,height:number)=>Math.min(height,.5*(top(x)-bottom(x)))
  const tint=(x:number,y:number,c:T.Color,seam:number)=>{
    c.set(palette.teeth).lerp(shade.set(palette.teethShade),
      Math.min(1,.55*smooth(y,top(x)-.2,top(x))+.35*(x/reachX)**2+seam))
  }
  if(L.roundTeeth) {
    // Close tiers: eight teeth side by side. Each shades a little at its
    // edges, so a faint line separates neighbours, and its lower corners are
    // softly rounded. The front two leave a hairline slot, tinted like a
    // tooth in shade, on the closest tier. Further off it is only a seam.
    const slot=L.locks==='all'?teeth.gap/2:0
    if(slot)paint(f,faceStrip(-slot*1.6,slot*1.6,x=>top(x)-.01,x=>top(x)-H*.93,.18,2,2),flat(palette.teethGap))
    const total=teeth.widths.reduce((s,w)=>s+w,0)
    for(const s of [-1,1]) {
      let x0=slot
      teeth.widths.forEach((w,k)=>{
        const x1=x0+(reachX-slot)*w/total, xa=Math.min(s*x0,s*x1), xb=Math.max(s*x0,s*x1)
        const xc=(xa+xb)/2, hw=(xb-xa)/2, height=H*teeth.heights[k], r=Math.min(.1,hw,height)
        const depth=(x:number)=>{
          const d=Math.abs(x-xc)-(hw-r)
          return hang(x,d<=0?height:height-r+Math.sqrt(Math.max(0,r*r-d*d)))
        }
        paint(f,faceStrip(xa,xb,x=>top(x)-.01,x=>top(x)-depth(x),.2,6,2),
          (x,y,_z,c)=>tint(x,y,c,(k===0&&s*(x-xc)<0?.45:.3)*smooth(Math.abs(x-xc)/hw,.8,1)))
        x0=x1
      })
    }
  } else {
    // Cab and visor tiers: the same row as one white band with rounded ends.
    const depth=(x:number)=>hang(x,H*(1-.2*(x/reachX)**2)*Math.pow(Math.max(0,1-(x/reachX)**8),1/8))
    paint(f,faceStrip(-reachX,reachX,x=>top(x)-.01,x=>top(x)-depth(x),.2,10,2),(x,y,_z,c)=>tint(x,y,c,0))
  }
  // A grin reaches the eyes: his cheeks lift the lower lids a little.
  if(kind==='grin')f.of('skin',()=>{for(const s of [-1,1])addLid(f,s,L,'cheek')})
}

// Afabylgjan, the Grandpa Wave: parted on his right and combed up and across
// to his left, as Jói's is. theta is the angle round the skull from the front,
// negative on his right.
const PART=-.62
function hairline(theta:number) {
  const a=Math.abs(theta)
  const front=21.6+.2*Math.cos(theta*7)+.8*bell(theta-PART,.08)
  if(a<.5)return front
  if(a<.95)return T.MathUtils.lerp(front,19,smooth(a,.5,.95))
  if(a<1.32)return T.MathUtils.lerp(19,13.8,smooth(a,.95,1.32))
  if(a<1.45)return 13.8
  if(a<1.9)return T.MathUtils.lerp(13.8,12.2,smooth(a,1.45,1.9))
  return T.MathUtils.lerp(12.2,5.6,smooth(a,1.9,2.6))+.5*smooth(a,1.95,2.4)*Math.cos(9*theta)
}
// Combed clumps run down and back round the sides and meet in a point at the
// nape. They fade out on top, where the wave lies over the cap.
function comb(theta:number,y:number) {
  const a=Math.abs(theta), phase=(a+.1*y)*21+.9*Math.sin(a*3.1+y*.4)
  return (1-Math.sqrt(Math.abs(Math.sin(phase/2))))*smooth(a,.55,.9)*(1-smooth(y,25.5,29.5))
}
// The cap is short at the sides and full on top, fullest over his left brow.
function capLift(theta:number,y:number) {
  const a=Math.abs(theta), line=hairline(theta)
  const top=smooth(y,20.5,26), side=smooth(a,.8,1.2)*(1-top)
  let lift=T.MathUtils.lerp(1.3,.6,side)
  lift=T.MathUtils.lerp(lift,.7,smooth(a,1.8,2.6)*(1-top))
  lift+=1.5*bell(theta-.45,.75)*bell(y-27,3.4)
  lift*=T.MathUtils.lerp(.25,1,smooth(y,line-.1,line+(a>1.2?2.4:1.4)))
  return lift-.6*comb(theta,y)*smooth(y,line,line+2)
}
function hairColour(_x:number,y:number,_z:number,c:T.Color,under:number) {
  c.set(palette.hair)
  c.lerp(shade.set(palette.hairShade),.12*(1-smooth(y,20,25))+under)
}
const onScalp=(theta:number,y:number,lift:number)=>{
  const s=frameAt(theta,phiAt(Math.min(y,HEAD.cy+HEAD.ry-.01)))
  return s.p.addScaledVector(s.n,lift)
}
function hairCap(L:Tier) {
  const [W,H]=L.cap
  return sheet(W,H,(i,j)=>{
    const v=j/H, theta=-Math.PI+2*Math.PI*i/W
    const phi=Math.max(1e-3,v*phiAt(hairline(theta))), s=frameAt(theta,phi)
    return s.p.addScaledVector(s.n,capLift(theta,HEAD.cy+HEAD.ry*Math.cos(phi)))
  },true)
}
type LockPath=[theta:number,y:number,lift:number][]
// The wave is one sheet. Six strands cross it from the part to his left temple.
// Each rises from the hairline, leans over his left brow and runs out at the
// crown, and the sheet is drawn through them with a groove between clumps.
const wave:LockPath[]=[
  [[-.62,22.3,-.2],[-.61,24.6,1.5],[-.52,27.4,2.1],[-.1,29.8,1.9],[1.6,30.4,1.1],[2.7,28.6,-.5]],
  [[-.4,21.7,.1],[-.32,23.9,2.8],[-.08,27,4],[.42,29.4,3.65],[1.5,29.7,1.7],[2.3,27.2,-.5]],
  [[-.16,21.5,.1],[-.03,23.5,3.6],[.24,26.8,5.1],[.68,29,4.65],[1.45,28.8,2.1],[2.05,26,-.5]],
  [[.08,21.5,.1],[.24,23.2,3.9],[.52,26.2,5.3],[.9,28.2,4.6],[1.46,27.3,2],[1.96,24.4,-.5]],
  [[.32,21.3,.1],[.5,22.4,3.3],[.8,24.8,4.1],[1.1,26.2,3.2],[1.5,25.2,1.5],[1.92,22.3,-.5]],
  [[.56,20.6,-.2],[.76,21.3,1.8],[1.04,22.8,1.9],[1.3,23.3,1.5],[1.55,22.2,.8],[1.85,20,-.5]],
]
const clumps=5
const groove=(u:number,v:number)=>1-Math.abs(Math.sin(Math.PI*clumps*(u+.035*Math.sin(5*v))))**.6
function addWave(f:Figure,L:Tier) {
  const [W,H]=L.wave, strands=wave.map(path=>new T.CatmullRomCurve3(path.map(([theta,y,lift])=>onScalp(theta,y,lift))))
  const rows=Array.from({length:H+1},(_,j)=>new T.CatmullRomCurve3(strands.map(c=>c.getPoint((j/H)**.85))))
  const g=sheet(W,H,(i,j)=>{
    const u=i/W, v=j/H, p=rows[j].getPoint(u), deep=.85*smooth(v,0,.22)*(1-smooth(v,.7,1))
    return p.addScaledVector(p.clone().sub(centre).normalize(),-deep*(groove(u,v)-.3))
  })
  paint(f,g,(x,y,z,c,i)=>{
    const u=i%(W+1)/W, v=Math.floor(i/(W+1))/H, valley=groove(u,v), lit=1-valley
    hairColour(x,y,z,c,.5*valley*smooth(v,0,.2)+.3*(1-smooth(v,0,.16)))
    c.lerp(shade.set(palette.hairTip),.75*lit*bell(v-.44,.28))
    c.lerp(shade.set(palette.hairLight),.26*lit*bell(v-.4,.1))
  })
}
type Lock={path:LockPath, w:number, flatten:number, tiers:string}
const locks:Lock[]=[
  // The part side, combed down and back from the part.
  {flatten:.4,tiers:'all most few',w:1.8,path:[[-.62,24.2,-.5],[-.86,21.6,1.1],[-1.08,18.9,.9],[-1.3,15.8,.2]]},
  {flatten:.4,tiers:'all most',w:2,path:[[-.68,26.6,-.4],[-1,23.8,1.25],[-1.3,20.6,1],[-1.6,16.6,.1]]},
  // The left temple, swept back from under the wave.
  {flatten:.36,tiers:'all most few',w:1.9,path:[[.84,22.9,1.05],[1.05,20.6,.85],[1.35,18.1,.55],[1.8,14.6,-.1]]},
  {flatten:.36,tiers:'all most',w:2,path:[[1.12,24.6,1.15],[1.4,21.9,.85],[1.74,18.9,.6],[2.2,14.8,-.1]]},
  // Óþekki lokkurinn, the cheeky lock that will not stay put.
  {flatten:.6,tiers:'all',w:.72,path:[[-.1,24.6,2.1],[-.05,22.9,2.3],[.03,21.1,2.1],[.17,19.6,1.2],[.31,18.8,.5]]},
]
function lockGeometry(L:Tier,{path,w,flatten}:Lock) {
  const points=path.map(([theta,y,lift])=>onScalp(theta,y,lift))
  // The thin cheeky lock keeps more of its width, so its end is round and not a point.
  const thin=w<1?.4:.72
  return taperTube(points,t=>w*(t<.3?.7+.3*Math.sin(Math.PI*t/.6):1-thin*smooth(t,.3,1))*Math.sqrt(Math.min(1,t/.06,(1-t)/.12)),
    {radial:L.lock[1],segs:L.lock[0],flatten,up:outward})
}
function addHair(f:Figure,L:Tier) {
  paint(f,hairCap(L),(x,y,z,c)=>{
    const line=hairline(Math.atan2(x,z))
    hairColour(x,y,z,c,.35*(1-smooth(y,line-.2,line+2))+.4*comb(Math.atan2(x,z),y))
  })
  // The part: a clean dark line from the hairline back toward the crown.
  if(L.locks!=='none') {
    const line=[[-.635,22.3,.02],[-.67,24.2,.14],[-.78,26.6,.18],[-1.1,28.3,.12],[-1.6,29.2,-.12]].map(([theta,y,lift])=>onScalp(theta,y,capLift(theta,y)+lift))
    paint(f,taperTube(line,t=>.26*Math.sqrt(Math.min(1,t/.2))*(1-.75*t),{radial:4,segs:12,flatten:.4,up:outward}),
      (_x,_y,_z,c)=>{c.set(palette.hairDeep).lerp(shade.set(palette.hairShade),.4)})
  }
  if(L.locks!=='none')addWave(f,L)
  const out=new T.Vector3()
  for(const lock of locks)if(lock.tiers.includes(L.locks)) {
    const g=lockGeometry(L,lock), n=g.attributes.normal, p=g.attributes.position
    const rows=L.lock[0]+1
    paint(f,g,(x,y,z,c,i)=>{
      out.set(x,y,z).sub(centre).normalize()
      const facing=n.getX(i)*out.x+n.getY(i)*out.y+n.getZ(i)*out.z
      const t=i<rows*L.lock[1]?Math.floor(i/L.lock[1])/L.lock[0]:i===p.count-1?1:0
      hairColour(x,y,z,c,.55*smooth(-facing,-.35,.5))
      // The cheeky lock leaves the wave in its own colour and pales toward the tip.
      if(lock.w<1)c.lerp(shade.set(palette.hairTip),.7*smooth(t,.4,.95))
    })
  }
}

function addEars(f:Figure,L:Tier) {
  const E=FEATURES.ear
  for(const s of [-1,1]) {
    const {p,n}=frameAt(s*E.theta,phiAt(E.y))
    // The plate leans out from the skull at its back edge.
    const m=basisFrom(new T.Vector3(n.x,0,n.z).applyAxisAngle(new T.Vector3(0,1,0),-s*E.flare))
    const at=p.clone().addScaledVector(n,.1), place=(g:T.BufferGeometry)=>g.applyMatrix4(m).translate(at.x,at.y,at.z)
    const lobe=(y:number)=>1-.3*smooth(-y,0,E.halfHeight)
    const plate=ellipsoid(L.sphere,E.halfLength,E.halfHeight,E.halfThickness), q=plate.attributes.position
    for(let i=0;i<q.count;i++)q.setX(i,q.getX(i)*lobe(q.getY(i)))
    paint(f,place(plate),skinColour)
    const bowl=ellipsoid(L.sphere,E.halfLength*.6,E.halfHeight*.62,.3).translate(s*.2,.15,E.halfThickness*.72)
    paint(f,place(bowl),(_x,_y,_z,c)=>{c.set(palette.skin).lerp(shade.set(palette.ear),.6)})
    // A rolled rim from the front of the ear over the top and down to the lobe.
    if(L.locks==='few'||L.locks==='none')continue
    const rim:T.Vector3[]=[]
    for(let i=0;i<=10;i++) {
      const a=Math.PI*(1.02-1.42*i/10), y=Math.sin(a)*E.halfHeight*.9
      rim.push(new T.Vector3(-s*Math.cos(a)*-E.halfLength*.88*lobe(y),y,E.halfThickness*.55))
    }
    paint(f,place(taperTube(rim,t=>.14+.2*Math.sin(Math.PI*Math.min(1,t*1.15))**.6,{radial:L.tube,segs:16,up:()=>new T.Vector3(0,0,1)})),skinColour)
  }
}

// The nose is a relief on the face: a low ridge from a point under the lower
// lids, a tip that turns up a little, and two small wings.
const noseHalf=(y:number)=>2.9*(1-smooth(y,FEATURES.nose.tip-.2,FEATURES.nose.top+.1))+.12
function noseRise(x:number,y:number) {
  const N=FEATURES.nose, d=y-N.tip, up=d>0, side=Math.abs(x), w=noseHalf(y)
  const ridge=.95*(1-smooth(y,N.tip,N.top))*bell(x,.7+.5*(1-smooth(y,N.tip,N.top)))*(up?1:bell(d,1))
  const tip=1.3*Math.exp(-(Math.abs(d/(up?1.2:1.15))**2.6)-(Math.abs(x/1.2)**2.4))
  const wings=.75*bell(side-1.05,.52)*bell(y-7.95,y>7.95?.7:.55)
  return (ridge+tip+wings)*(1-smooth(side,.5*w,w))
}
function noseAt(x:number,y:number,lift=0) {
  const {p}=solveFront(x,y)
  p.z+=noseRise(x,y)+lift
  return p
}
export function noseBridge(f:Figure,L:Tier) {
  const N=FEATURES.nose, [cols,rows]=L.nose
  const g=sheet(cols,rows,(i,j)=>{
    const y=N.top+(N.base-N.top)*j/rows, w=noseHalf(y)
    const x=w*(2*i/cols-1)*(.65+.35*Math.abs(2*i/cols-1)), edge=Math.max(Math.abs(2*i/cols-1),Math.abs(2*j/rows-1))
    return noseAt(x,y,-.07*smooth(edge,.8,1)+.012)
  },false,new T.Vector3(0,8.5,0))
  // Let the cheeks take over sooner under the glossy visor. A narrow blend
  // there draws a specular outline around the bridge as the rider turns.
  const p=g.attributes.position, n=g.attributes.normal, own=new T.Vector3()
  const blend=L===tiers.visor?1.1:.4
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i)
    own.fromBufferAttribute(n,i).lerp(solveFront(x,y).n,1-smooth(noseRise(x,y),.02,blend)).normalize()
    n.setXYZ(i,own.x,own.y,own.z)
  }
  return paint(f,g,(x,y,z,c)=>{
    skinColour(x,y,z,c)
    c.lerp(shade.set(palette.nose),.3*bell(x,1.4)*bell(y-FEATURES.nose.tip+.1,1))
    c.lerp(shade.set(palette.skinShade),.45*smooth(-y,-7.8,-7.1)*smooth(noseRise(x,y),.04,.5))
  })
}
function addNose(f:Figure,L:Tier) {
  noseBridge(f,L)
  if(L.locks==='all'||L.locks==='most')for(const s of [-1,1]) {
    const g=sheet(8,2,(i,j)=>{
      const a=2*Math.PI*i/8, r=j/2
      return noseAt(s*.62+r*.27*Math.cos(a)+s*.1*r*Math.sin(a),7.5+r*.14*Math.sin(a),.07)
    },false,new T.Vector3(0,8.5,0))
    paint(f,g,(_x,_y,_z,c)=>{c.set(palette.skinShade).lerp(shade.set(palette.lash),.35)})
  }
}

// The ear on the skull, for the cab headset cups.
export function earAt(side:number) {
  return frameAt(side*FEATURES.ear.theta,phiAt(FEATURES.ear.y)).p
}

// A headset band rising straight from above the ear to the top of the
// head, lifted off the skull so it clears the hair cap and the wave.
export function headBand(side:number,lift:number) {
  const points:[number,number,number][]=[]
  for(let i=0;i<=8;i++) {
    const {p,n}=frameAt(side*Math.PI/2,phiAt(FEATURES.ear.y+3)*(1-i/8)+1e-3)
    points.push(p.addScaledVector(n,lift).toArray())
  }
  return points
}

export type AronEye={eye:T.Group,iris:T.Group,brow:T.Group,lid:T.Group,s:number,
  rest:{eye:T.Vector3,brow:T.Vector3,tilt:number}}

// The eyeball is a squashed sphere sunk into the face. Its own frame, before
// the squash, is where the iris turns and where the lids are cut.
function eyeFrame(s:number) {
  const E=FEATURES.eye, front=solveFront(s*E.x,E.y)
  const position=front.p.clone().addScaledVector(front.n,-E.inset), turn=new T.Quaternion().setFromRotationMatrix(basisFrom(front.n))
  return {position,turn,matrix:new T.Matrix4().compose(position,turn,new T.Vector3(1,E.sy,E.sz))}
}
// The almond opening: the heights of its upper and lower edge at x, in centimetres.
function opening(s:number,x:number) {
  const D=FEATURES.lids, u=Math.min(1,Math.abs(x/D.half)), y=D.corner+D.tilt*s*x/D.half
  return {top:y+(D.top-D.corner)*(1-u**2.3)**.72, bottom:y+(D.bottom-D.corner)*(1-u**2.5)**.8}
}
const onLid=(x:number,y:number,k=1)=>{
  const E=FEATURES.eye, R=E.R*FEATURES.lids.R*k, Y=y/E.sy
  return new T.Vector3(x,Y,Math.sqrt(Math.max(0,R*R-x*x-Y*Y)))
}
// Skin over the eyeball: the upper lid, the lower lid, the shut lid of a blink, or the
// cheek that a grin pushes up over the lower lid.
function addLid(f:Figure,s:number,L:Tier,part:'upper'|'lower'|'shut'|'cheek') {
  const E=FEATURES.eye, D=FEATURES.lids, {matrix}=eyeFrame(s)
  const sunk=E.inset/E.sz-.16, R=E.R*D.R, span=Math.sqrt(R*R-sunk*sunk), k=part==='cheek'?1.035:1
  const nu=Math.max(8,L.eye>>1), nv=part==='shut'?3:Math.max(2,L.eye>>3)
  const raised=part==='cheek'?.3:0
  const g=sheet(nu,nv,(i,j)=>{
    const x=span*-Math.cos(Math.PI*i/nu), rim=E.sy*Math.sqrt(Math.max(0,span*span-x*x)), {top,bottom}=opening(s,x)
    const low=Math.max(-rim,Math.min(rim,bottom+raised*(1-(x/span)**2))), high=Math.max(-rim,Math.min(rim,top)), t=j/nv
    return onLid(x,part==='upper'?T.MathUtils.lerp(high,rim,t):part==='shut'?T.MathUtils.lerp(high,low,t):T.MathUtils.lerp(low,-rim,t),k)
  },false,new T.Vector3())
  const local=g.attributes.position.clone()
  g.applyMatrix4(matrix)
  fastNormals(g)
  paint(f,g,(x,y,z,c,i)=>{
    skinColour(x,y,z,c)
    const up=local.getY(i)*E.sy
    if(part==='upper'||part==='shut')c.lerp(shade.set(palette.skinShade),.06+.24*smooth(up,1.3,1.75)*(1-smooth(up,1.75,2.15)))
    else c.lerp(shade.set(palette.skinShade),.14*smooth(up,-1.95,-1.6))
  })
}
// A disc of radius r on the eyeball at (x, y), round after the squash.
function eyeDisc(R:number,x:number,y:number,r:number,segs:number,rings:number) {
  const sy=FEATURES.eye.sy
  return sheet(segs,rings,(i,j)=>{
    const a=2*Math.PI*i/segs, X=x+r*j/rings*Math.cos(a), Y=(y+r*j/rings*Math.sin(a))/sy
    return new T.Vector3(X,Y,Math.sqrt(Math.max(0,R*R-X*X-Y*Y)))
  },false,new T.Vector3())
}

// The eyeball is a sphere, so the iris joint rotates for the gaze.
function addEye(f:Figure,pivot:T.Group,s:number,L:Tier):AronEye {
  const E=FEATURES.eye, D=FEATURES.lids, frame=eyeFrame(s)
  const eye=new T.Group()
  eye.name='Eye'
  pivot.add(eye)
  eye.position.copy(frame.position)
  eye.quaternion.copy(frame.turn)
  const shape=new T.Group()
  shape.name='Eye shape'
  shape.scale.set(1,E.sy,E.sz)
  eye.add(shape)
  const R=E.R
  paint(f,new T.SphereGeometry(R,L.eye,Math.ceil(L.eye*.6)),
    (_x,y,_z,c)=>{c.set(palette.sclera).lerp(shade.set(palette.scleraShade),.9*smooth(y,-.1*R,.55*R))})
  // A warm, thin lid line along the upper edge from corner to corner.
  const arc:T.Vector3[]=[]
  for(let i=0;i<=12;i++) {
    const x=-Math.cos(Math.PI*i/12)*D.half*1.02
    arc.push(onLid(x,opening(s,x).top+.02,1.012))
  }
  paint(f,taperTube(arc,t=>.06+.1*Math.pow(Math.sin(Math.PI*t),.6),{radial:L.tube,segs:L.eye,flatten:.9,up:(_t,c)=>c.clone().normalize()}),
    flat(palette.lash))
  f.joint(shape,'Eye white')
  // Iris, pupil and two catchlights ride one joint. The iris is darker under
  // the lid and lights up toward the bottom.
  const segs=L.eye, rings=Math.max(3,Math.round(L.eye/4))
  paint(f,eyeDisc(R*1.024,0,0,E.iris,segs,2),flat(palette.irisRim))
  paint(f,eyeDisc(R*1.037,0,0,E.iris*.86,segs,rings),(x,y,_z,c)=>{
    const v=y*E.sy/E.iris, r=Math.hypot(x/E.iris,v)
    c.set(palette.iris).lerp(shade.set(palette.irisRim),.45*smooth(v,0,.7))
    c.lerp(shade.set(palette.irisLight),.85*smooth(-v,.05,.75)*smooth(r,.2,.6))
  })
  paint(f,eyeDisc(R*1.05,0,0,E.pupil,segs,2),flat(palette.pupil))
  for(const [x,y,r] of [[-.5,.5,.3],[.46,-.5,.13]])
    paint(f,eyeDisc(R*1.063,x,y,r,Math.max(8,L.eye>>1),1),flat(palette.glint))
  const iris=f.joint(shape,'Iris')
  // A straight brow close over the eye: strongest near its inner end,
  // rising ten degrees to a low peak, then down to the temple.
  const B=FEATURES.brow, ridge=solveFront(s*E.x,B.y), stroke:T.Vector3[]=[]
  const seat=ridge.p.clone().addScaledVector(ridge.n,B.lift), turn=new T.Quaternion().setFromRotationMatrix(basisFrom(ridge.n)), back=turn.clone().invert()
  const inner=L.innerBrow??0
  const height=new T.CatmullRomCurve3([[0,-.22+inner],[.3,.03+inner*.6],[.6,.19],[.82,.06],[1,-.28]].map(([t,y])=>new T.Vector3(t,B.y+y,0)))
  for(let i=0;i<=8;i++) {
    const q=height.getPoint(i/8), at=solveFront(s*(E.x-B.half+2*B.half*q.x),q.y)
    stroke.push(at.p.addScaledVector(at.n,B.lift).sub(seat).applyQuaternion(back))
  }
  const thick=(t:number)=>(t<.35?T.MathUtils.lerp(.3,.36,t/.35):T.MathUtils.lerp(.36,.13,((t-.35)/.65)**1.2))*Math.sqrt(Math.min(1,.02+t/.07,.02+(1-t)/.04))
  f.of('hair',()=>paint(f,taperTube(stroke,thick,{radial:L.tube,segs:16,flatten:.55}),flat(palette.brow)))
  const brow=f.joint(pivot,'Brow')
  brow.position.copy(seat)
  brow.quaternion.copy(turn)
  // A blink swaps the eyeball for the shut lid and its line, where the lids meet.
  f.of('skin',()=>addLid(f,s,L,'shut'))
  const line:T.Vector3[]=[]
  for(let i=0;i<=12;i++) {
    const x=-Math.cos(Math.PI*i/12)*D.half
    line.push(onLid(x,opening(s,x).bottom,1.02).applyMatrix4(frame.matrix))
  }
  paint(f,taperTube(line,t=>.07+.1*Math.pow(Math.sin(Math.PI*t),.6),{radial:L.tube,segs:Math.max(10,L.eye>>1),flatten:.9,up:outward}),flat(palette.lash))
  const closed=f.joint(pivot,'Eye closed')
  closed.visible=false
  return {eye,iris,brow,lid:closed,s,rest:{eye:eye.position.clone(),brow:brow.position.clone(),tilt:brow.rotation.z}}
}

// Build the head under parent at the neck height. Skull, lids, ears, nose and
// hair share the Head surface. Each eye white, iris, brow, shut lid and mouth moves.
export function aronHead(f:Figure,parent:T.Group,neck:number,L:Tier,shapes:MouthKind[]) {
  f.of('skin',()=>{
    paint(f,skull(L),skinColour)
    addEars(f,L)
    addNose(f,L)
    for(const s of [-1,1])for(const part of ['upper','lower'] as const)addLid(f,s,L,part)
  })
  f.of('hair',()=>addHair(f,L))
  const pivot=f.joint(parent,'Head',0,neck,0)
  const eyes=f.of('wet',()=>[-1,1].map(s=>addEye(f,pivot,s,L)))
  const group=new T.Group()
  group.name='Mouth'
  pivot.add(group)
  const variants=shapes.map(kind=>{
    addMouth(f,kind,L)
    const mouth=f.joint(group,'Mouth · '+kind)
    mouth.visible=kind===shapes[0]
    return {kind,mouth}
  })
  function smile(kind:MouthKind) {
    for(const {kind:k,mouth} of variants)mouth.visible=k===kind
  }
  return {pivot,eyes,smile}
}
