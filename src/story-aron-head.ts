import * as T from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { Figure } from './story-figure'

// Aron Máni's head: a happy five-to-six-year-old with blue eyes, a pale
// blond fringe, a small nose with a defined bridge, a narrowing jaw and a
// neat row of small upper teeth in his smile. Every measurement is in centimetres in head-pivot
// space at design size: the origin is the top of the neck, +y is up and +z
// points out of the face. The story rig scales the pivot by storyScale and
// the cab seats choose their own neck scale.
export const palette={
  skin:0xffd1ad, skinLight:0xffe6cf, skinShade:0xf0a688, blush:0xff8f86, ear:0xf59b86, nose:0xffb896,
  mouth:0x6b1d31, tongue:0xff7f8a, tongueShade:0xd9546b, teeth:0xfffbf3, teethShade:0xeadfd2, lipLine:0xe17d6e,
  hair:0xf6df9f, hairShade:0xd8ad63, hairLight:0xfff8dc, brow:0xc99a50,
  sclera:0xffffff, scleraShade:0xd5e0f2, lash:0x2b2236,
  irisRim:0x0e3a76, iris:0x2a86df, irisLight:0x92dbff, pupil:0x08121f, glint:0xffffff,
}

// A longer, narrower skull than a toddler's. The eye line sits higher on
// the face, so the cheeks, nose and chin have room below it.
export const HEAD={cy:14.6, rx:14, ry:16.4, rz:13.8}
export const FEATURES={
  eye:{x:4.6, y:12.5, R:2.5, sy:.9, sz:.5, inset:.66, iris:1.6, pupil:.72},
  brow:{y:16.25, half:2.55, lift:.2},
  nose:{y:8.2, rx:1.18, ry:1.2, rz:1.1},
  bridge:{top:10.2, bottom:8.6, rx:.95, rz:.42},
  mouth:{y:4.75},
  ear:{y:10.4},
  // A row of small upper teeth that touch, from the centre to about three
  // quarters of the way to the corners. widths are the centre, side,
  // corner and back tooth on each side, as shares of that reach.
  teeth:{height:.48, reach:.76, widths:[1,.88,.82,.7], heights:[1,.96,.9,.8]},
}
// About 27 cm from chin to the top of the hair in the story, a quarter of
// his 116 cm.
export const storyScale=.79

// Segment counts per tier. Close-ups use L0. Cab seats use L2.
export type Tier={head:[number,number], sphere:number, eye:number, cap:[number,number], lock:[number,number],
  decal:[number,number], tube:number, roundTeeth:boolean, bridge:boolean}
export const tiers={
  L0:{head:[56,40], sphere:18, eye:24, cap:[56,16], lock:[14,10], decal:[22,6], tube:8, roundTeeth:true, bridge:true},
  L1:{head:[44,30], sphere:14, eye:18, cap:[44,12], lock:[10,8], decal:[16,5], tube:7, roundTeeth:true, bridge:true},
  L2:{head:[30,20], sphere:10, eye:14, cap:[30,8], lock:[7,6], decal:[12,4], tube:6, roundTeeth:false, bridge:true},
  // The snowmobile visor crops the crown and jaw and tints the face. The
  // bare head keeps the cab shapes on fewer segments for the tandem budget.
  visor:{head:[26,18], sphere:10, eye:12, cap:[26,8], lock:[6,5], decal:[10,4], tube:5, roundTeeth:false, bridge:false},
} satisfies Record<string,Tier>

const smooth=(x:number,a:number,b:number)=>T.MathUtils.smoothstep(x,a,b)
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

// One analytic surface for the skull at every tier.
function headAt(theta:number,phi:number,out=new T.Vector3()) {
  const sp=Math.sin(phi), sx=sp*Math.sin(theta), sy=Math.cos(phi), sz=sp*Math.cos(theta)
  let x=sx*HEAD.rx, z=sz*HEAD.rz
  const y=HEAD.cy+sy*HEAD.ry
  const front=Math.max(0,sz)
  // High, soft cheeks over a jaw that narrows to a small, firm chin.
  const cheek=Math.exp(-((y-6.5)**2)/22)
  x*=1+.04*cheek
  x*=1-.08*(1-smooth(y,-1,8))
  z+=.4*cheek*front**2
  z+=.5*Math.exp(-((y-22)**2)/30)*front
  z+=.45*Math.exp(-((y-.6)**2)/3.5)*front**3
  if(sz<0)z*=1.05
  z-=.55*front**4*Math.exp(-((y-12.5)**2)/40)
  return out.set(x,y,z)
}
const centre=new T.Vector3(0,HEAD.cy,0)
type Frame={p:T.Vector3,n:T.Vector3}
function frameAt(theta:number,phi:number):Frame {
  const e=1e-4, p=headAt(theta,phi), a=headAt(theta+e,phi), b=headAt(theta,Math.min(Math.PI,phi+e))
  const n=new T.Vector3().crossVectors(a.sub(p),b.sub(p)).normalize()
  if(n.dot(p.clone().sub(centre))<0)n.negate()
  return {p,n}
}
const phiAt=(y:number)=>Math.acos(T.MathUtils.clamp((y-HEAD.cy)/HEAD.ry,-1,1))
// The point on the face whose x and y match.
function solveFront(x:number,y:number) {
  let theta=Math.asin(T.MathUtils.clamp(x/HEAD.rx,-1,1)), phi=phiAt(y)
  const e=1e-5
  for(let i=0;i<24;i++) {
    const p=headAt(theta,phi), pt=headAt(theta+e,phi), pp=headAt(theta,phi+e)
    const j11=(pt.x-p.x)/e, j12=(pp.x-p.x)/e, j21=(pt.y-p.y)/e, j22=(pp.y-p.y)/e
    const fx=p.x-x, fy=p.y-y, det=j11*j22-j12*j21
    if(Math.abs(fx)+Math.abs(fy)<1e-7||Math.abs(det)<1e-12)break
    theta-=(j22*fx-j12*fy)/det
    phi-=(-j21*fx+j11*fy)/det
  }
  return frameAt(theta,phi)
}
function basisFrom(n:T.Vector3) {
  const z=n.clone().normalize(), x=new T.Vector3(0,1,0).cross(z).normalize(), y=new T.Vector3().crossVectors(z,x)
  return new T.Matrix4().makeBasis(x,y,z)
}

export function skinColour(x:number,y:number,z:number,c:T.Color) {
  c.set(palette.skin)
  const front=smooth(z,2,12)
  c.lerp(shade.set(palette.skinLight),.35*Math.exp(-((y-21)**2)/40)*front)
  const bx=Math.abs(x)-6.6, by=y-7
  c.lerp(shade.set(palette.blush),.36*Math.exp(-(bx*bx)/6.5-(by*by)/4)*front)
  c.lerp(shade.set(palette.skinShade),.55*smooth(-y,-2.5,1.8))
  c.lerp(shade.set(palette.skinShade),.22*smooth(Math.abs(x),10,14)*smooth(-z,-4,6))
}

function grid(W:number,H:number,at:(i:number,j:number)=>T.Vector3) {
  const position:number[]=[], index:number[]=[]
  for(let j=0;j<=H;j++)for(let i=0;i<=W;i++)position.push(...at(i,j).toArray())
  for(let j=0;j<H;j++)for(let i=0;i<W;i++) {
    const a=j*(W+1)+i, b=a+W+1
    index.push(a,b,a+1,b,b+1,a+1)
  }
  let g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setIndex(index)
  g=mergeVertices(g)
  g.computeVertexNormals()
  return g
}

function skull(L:Tier) {
  const [W,H]=L.head
  return grid(W,H,(i,j)=>headAt(-Math.PI+2*Math.PI*i/W,Math.PI*j/H))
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
  g.computeVertexNormals()
  return g
}

// A polar patch on a sphere of radius R around a direction, with sphere normals.
function sphereCap(R:number,direction:T.Vector3,angle:number,segs:number,rings:number) {
  const z=direction.clone().normalize(), x=new T.Vector3(0,1,0).cross(z)
  if(x.lengthSq()<1e-8)x.set(1,0,0)
  x.normalize()
  const y=new T.Vector3().crossVectors(z,x), position=[z.x*R,z.y*R,z.z*R], index:number[]=[]
  for(let r=1;r<=rings;r++)for(let k=0;k<segs;k++) {
    const a=angle*r/rings, f=2*Math.PI*k/segs
    const d=z.clone().multiplyScalar(Math.cos(a)).addScaledVector(x,Math.cos(f)*Math.sin(a)).addScaledVector(y,Math.sin(f)*Math.sin(a))
    position.push(d.x*R,d.y*R,d.z*R)
  }
  for(let k=0;k<segs;k++)index.push(0,1+k,1+(k+1)%segs)
  for(let r=1;r<rings;r++)for(let k=0;k<segs;k++) {
    const a=1+(r-1)*segs+k, b=1+(r-1)*segs+(k+1)%segs
    index.push(a,a+segs,b+segs,a,b+segs,b)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(position.map(v=>v/R),3))
  g.setIndex(index)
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

// Mouths. Both show one neat row of upper teeth under the lip.
export type MouthKind='smile'|'grin'
const mouths:Record<MouthKind,{a:number,lift:number,curve:number,h:number}>={
  smile:{a:3.2, lift:.45, curve:.55, h:1.85},
  grin:{a:3.7, lift:.52, curve:.72, h:2.5},
}
function addMouth(f:Figure,kind:MouthKind,L:Tier) {
  const {a,lift,curve,h}=mouths[kind], y0=FEATURES.mouth.y, teeth=FEATURES.teeth, [nu,nv]=L.decal
  const top=(x:number)=>y0+lift+curve*(x/a)**2
  const bottom=(x:number)=>top(x)-h*Math.pow(Math.max(0,1-(x/a)**2),.85)
  const clip=(x:number)=>Math.max(-a,Math.min(a,x))
  // A soft lip line, then the opening, the tongue and the teeth.
  paint(f,faceStrip(-a-.2,a+.2,x=>top(clip(x))+.14,x=>bottom(clip(x))-.17,.05,nu,nv),flat(palette.lipLine))
  paint(f,faceStrip(-a,a,top,bottom,.11,nu,nv),flat(palette.mouth))
  const deep=bottom(0), tongueTop=(x:number)=>deep+.82-.45*(x/1.7)**2
  let reach=0
  for(let x=0;x<a;x+=.02) {
    if(tongueTop(x)-bottom(x)<.12)break
    reach=x
  }
  if(reach>.3)paint(f,faceStrip(-reach,reach,x=>Math.min(tongueTop(x),top(x)-teeth.height-.1),x=>bottom(x)+.03,.16,
    Math.max(6,nu>>1),Math.max(2,nv>>1)),
    (_x,y,_z,c)=>{c.set(palette.tongue).lerp(shade.set(palette.tongueShade),smooth(y,deep+.2,deep+1.1)*.7)})
  // The teeth hang from just under the upper lip, never more than half the
  // opening, shaded where the lip covers them and a little toward the
  // corners of the mouth.
  const visible=Math.min(1,(top(0)-bottom(0))/1.3), reachX=a*teeth.reach
  const H=teeth.height*Math.min(1,visible*1.05)
  const hang=(x:number,height:number)=>Math.min(height,.5*(top(x)-bottom(x)))
  const tint=(x:number,y:number,c:T.Color,seam:number)=>{
    c.set(palette.teeth).lerp(shade.set(palette.teethShade),
      Math.min(1,.55*smooth(y,top(x)-.2,top(x))+.35*(x/reachX)**2+seam))
  }
  if(L.roundTeeth) {
    // Close tiers: eight teeth side by side. Each shades a little at its
    // edges, so a faint line separates neighbours, and its lower corners
    // are softly rounded.
    const total=teeth.widths.reduce((s,w)=>s+w,0)
    for(const s of [-1,1]) {
      let x0=0
      teeth.widths.forEach((w,k)=>{
        const x1=x0+reachX*w/total, xa=Math.min(s*x0,s*x1), xb=Math.max(s*x0,s*x1)
        const xc=(xa+xb)/2, hw=(xb-xa)/2, height=H*teeth.heights[k], r=Math.min(.1,hw,height)
        const depth=(x:number)=>{
          const d=Math.abs(x-xc)-(hw-r)
          return hang(x,d<=0?height:height-r+Math.sqrt(Math.max(0,r*r-d*d)))
        }
        paint(f,faceStrip(xa,xb,x=>top(x)-.01,x=>top(x)-depth(x),.2,6,2),
          (x,y,_z,c)=>tint(x,y,c,.3*smooth(Math.abs(x-xc)/hw,.8,1)))
        x0=x1
      })
    }
    return
  }
  // Cab and visor tiers: the same row as one white band with rounded ends.
  const depth=(x:number)=>hang(x,H*(1-.2*(x/reachX)**2)*Math.pow(Math.max(0,1-(x/reachX)**8),1/8))
  paint(f,faceStrip(-reachX,reachX,x=>top(x)-.01,x=>top(x)-depth(x),.2,10,2),(x,y,_z,c)=>tint(x,y,c,0))
}

// Hair: a cap, six chunky fringe locks drifting to one side, two side
// locks and one crown lock that lies inside the cap silhouette.
function hairline(theta:number) {
  const a=Math.abs(theta)
  if(a<.42)return 20.6+.25*Math.cos(theta*7)
  if(a<1.3)return 20.6+(13.6-20.6)*smooth(a,.42,1.3)
  if(a<1.85)return 13.6
  // Soft scallops along the nape read as clumps without separate locks.
  return 13.6+(4.4-13.6)*smooth(a,1.85,2.75)+.85*smooth(a,1.9,2.4)*Math.cos(9*theta)
}
const capLift=(v:number)=>1.75+(.3-1.75)*Math.pow(v,1.7)
function hairColour(_x:number,y:number,z:number,c:T.Color,under:number) {
  c.set(palette.hair)
  c.lerp(shade.set(palette.hairShade),under)
  const sheen=Math.exp(-((y-27.2)**2)/2.4)*smooth(z,-6,4)
  c.lerp(shade.set(palette.hairLight),.78*sheen*(1-under))
}
function hairCap(L:Tier) {
  const [W,H]=L.cap
  return grid(W,H,(i,j)=>{
    const v=j/H, theta=-Math.PI+2*Math.PI*i/W
    const s=frameAt(theta,Math.max(1e-3,v*phiAt(hairline(theta))))
    return s.p.addScaledVector(s.n,capLift(v))
  })
}
type LockPath=[theta:number,y:number,lift:number][]
const locks={
  // From root to tip. The tips drift to screen right. No centre parting.
  fringe:[
    [[-1.02,24.6,1.1],[-1.0,21.6,1.9],[-.9,18.9,1.4],[-.79,17.6,.9]],
    [[-.7,26.2,1.2],[-.6,22.4,2.15],[-.44,19.2,1.55],[-.33,17.25,.95]],
    [[-.36,26.9,1.2],[-.22,22.8,2.25],[-.05,19.3,1.6],[.06,17.75,.95]],
    [[0,27,1.2],[.14,22.8,2.25],[.31,19.2,1.55],[.43,17.3,.95]],
    [[.34,26.6,1.2],[.47,22.4,2.15],[.64,19.1,1.5],[.75,17.9,.95]],
    [[.66,25.6,1.1],[.78,22,1.9],[.92,19.3,1.35],[1.02,18.3,.9]],
  ] as LockPath[],
  fringeWidth:[2.05,2.45,2.55,2.55,2.4,2.1],
  side:[
    [[1.18,19.2,.85],[1.24,16.9,.95],[1.22,14.6,.55]],
    [[-1.18,19.2,.85],[-1.24,16.9,.95],[-1.2,14.5,.55]],
  ] as LockPath[],
  // The crown lock must never rise above the cap in profile or from behind.
  crown:[[Math.PI,28.8,1.3],[Math.PI,31.6,2.9],[Math.PI-.05,34.8,3.7],[2.7,35,3]] as LockPath,
}
function lockGeometry(L:Tier,path:LockPath,w:number,flatten:number) {
  const points=path.map(([theta,y,lift])=>{const s=frameAt(theta,phiAt(y));return s.p.addScaledVector(s.n,lift)})
  return taperTube(points,t=>w*(t<.28?.78+.22*t/.28:Math.pow(Math.max(0,1-((t-.28)/.72)**2.4),.55)),
    {radial:L.lock[1],segs:L.lock[0],flatten,up:(_t,c)=>c.clone().sub(centre).normalize()})
}
function paintLock(f:Figure,g:T.BufferGeometry) {
  const n=g.attributes.normal, out=new T.Vector3()
  paint(f,g,(x,y,z,c,i)=>{
    out.set(x,y,z).sub(centre).normalize()
    const facing=n.getX(i)*out.x+n.getY(i)*out.y+n.getZ(i)*out.z
    hairColour(x,y,z,c,.75*smooth(-facing,-.15,.75))
  })
}
function addHair(f:Figure,L:Tier) {
  paint(f,hairCap(L),(x,y,z,c)=>{
    const line=hairline(Math.atan2(x,z))
    const edge=1-smooth(y,line-.2,line+3.5)
    const az=Math.atan2(x,z+4), groove=Math.pow(Math.max(0,Math.cos(az*7)),18)*smooth(y,17,24)*(1-smooth(y,29.5,31))
    hairColour(x,y,z,c,.5*edge+.38*groove)
  })
  locks.fringe.forEach((path,i)=>paintLock(f,lockGeometry(L,path,locks.fringeWidth[i],.5)))
  for(const path of locks.side)paintLock(f,lockGeometry(L,path,1.45,.4))
  paintLock(f,lockGeometry(L,locks.crown,1.3,.62))
}

function addEars(f:Figure,L:Tier) {
  for(const s of [-1,1]) {
    const {p,n}=frameAt(s*Math.PI/2*.97,phiAt(FEATURES.ear.y))
    const m=basisFrom(new T.Vector3(n.x,0,n.z).applyAxisAngle(new T.Vector3(0,1,0),-s*.42))
    const at=p.clone().addScaledVector(n,.45), inner=at.clone().addScaledVector(n,.68)
    paint(f,ellipsoid(L.sphere,2.05,3.05,1.3).applyMatrix4(m).translate(at.x,at.y,at.z),skinColour)
    paint(f,ellipsoid(L.sphere,1.15,2,.52).applyMatrix4(m).translate(inner.x,inner.y-.1,inner.z),flat(palette.ear))
  }
}
function addNose(f:Figure,L:Tier) {
  const {p,n}=solveFront(0,FEATURES.nose.y), N=FEATURES.nose, at=p.clone().addScaledVector(n,.34)
  paint(f,ellipsoid(L.sphere,N.rx,N.ry,N.rz).applyMatrix4(basisFrom(n)).translate(at.x,at.y,at.z),
    (_x,y,z,c)=>{c.set(palette.skin).lerp(shade.set(palette.nose),.45).lerp(shade.set(palette.skinLight),.55*smooth(y-at.y,.1,.9)*smooth(z-at.z,.2,.9))})
  // A defined bridge runs from between the eyes down to the tip. The
  // visor tier leaves it out: the helmet hides it and the tandem budget is tight.
  if(L.bridge)noseBridge(f,L)
}
// A low ridge that starts below the lower lids and widens into the tip.
// Its top end is a point sunk deeper into the face, so the ridge rises out
// of the skin instead of starting as a blunt bar, and it carries the skin's
// own colour, so it reads as one nose with the tip and not as a pale stick.
export function noseBridge(f:Figure,L:Tier) {
  const B=FEATURES.bridge, spine:T.Vector3[]=[]
  for(let i=0;i<=4;i++) {
    const s=solveFront(0,B.top+(B.bottom-B.top)*i/4)
    spine.push(s.p.addScaledVector(s.n,-.08-.14*(1-i/4)))
  }
  return paint(f,taperTube(spine,t=>B.rx*(.12+.88*t),{radial:L.tube+2,segs:10,flatten:B.rz/B.rx,up:(_t,c)=>c.clone().sub(centre).normalize()}),
    skinColour)
}

// The ear on the skull, for the cab headset cups.
export function earAt(side:number) {
  return frameAt(side*Math.PI/2*.97,phiAt(FEATURES.ear.y)).p
}

// A headset band rising straight from above the ear to the top of the
// head, lifted off the skull so it clears the hair cap and the fringe.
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

// The eyeball is a sphere, so the iris joint rotates for the gaze.
function addEye(f:Figure,pivot:T.Group,s:number,L:Tier):AronEye {
  const E=FEATURES.eye, front=solveFront(s*E.x,E.y)
  const eye=new T.Group()
  eye.name='Eye'
  pivot.add(eye)
  eye.position.copy(front.p).addScaledVector(front.n,-E.inset)
  eye.quaternion.setFromRotationMatrix(basisFrom(front.n))
  const shape=new T.Group()
  shape.name='Eye shape'
  shape.scale.set(1,E.sy,E.sz)
  eye.add(shape)
  const R=E.R
  paint(f,new T.SphereGeometry(R,L.eye,Math.ceil(L.eye*.7)),
    (_x,y,_z,c)=>{c.set(palette.sclera).lerp(shade.set(palette.scleraShade),.85*smooth(y,.2*R,.92*R))})
  // A thin, even lash line along the upper rim from corner to corner.
  const rimZ=E.inset/E.sz, rr=Math.sqrt(R*R-rimZ*rimZ), arc:T.Vector3[]=[]
  for(let i=0;i<=10;i++) {
    const a=Math.PI*i/10
    arc.push(new T.Vector3(Math.cos(a)*rr*1.015,Math.sin(a)*rr*1.015,rimZ*1.03))
  }
  paint(f,taperTube(arc,t=>.1+.13*Math.pow(Math.sin(Math.PI*t),.7),{radial:L.tube,segs:L.eye,flatten:.9,up:(_t,c)=>c.clone().normalize()}),
    flat(palette.lash))
  f.joint(shape,'Eye white')
  // Iris, pupil and two catchlights ride one joint.
  const forward=new T.Vector3(0,0,1), ai=Math.asin(E.iris/R), ap=Math.asin(E.pupil/R)
  const segs=L.eye, rings=Math.max(3,Math.round(L.eye/4))
  paint(f,sphereCap(R*1.012,forward,ai,segs,rings),flat(palette.irisRim))
  paint(f,sphereCap(R*1.024,forward,ai*.84,segs,rings),flat(palette.iris))
  const low=new T.Vector3(0,-E.iris*.36/E.sy,0)
  low.z=Math.sqrt(R*R-low.lengthSq())
  paint(f,sphereCap(R*1.036,low,ai*.5,segs,Math.max(2,rings>>1)),flat(palette.irisLight))
  paint(f,sphereCap(R*1.048,forward,ap,segs,Math.max(2,rings>>1)),flat(palette.pupil))
  for(const [gx,gy,r] of [[-.56,.6,.36],[.5,-.46,.16]]) {
    const d=new T.Vector3(gx,gy/E.sy,0)
    d.z=Math.sqrt(R*R-d.lengthSq())
    paint(f,sphereCap(R*1.062,d,Math.asin(r/R),Math.max(8,L.eye>>1),2),flat(palette.glint))
  }
  const iris=f.joint(shape,'Iris')
  // A short, thick, rounded brow on the brow ridge.
  const B=FEATURES.brow, ridge=solveFront(s*E.x,B.y), stroke:T.Vector3[]=[]
  for(let i=0;i<=8;i++) {
    const x=-B.half+2*B.half*i/8
    stroke.push(new T.Vector3(x,.36*(1-(x/B.half)**2)+.06*s*x/B.half,-(x*x)/28))
  }
  paint(f,taperTube(stroke,t=>.22+.2*Math.pow(Math.sin(Math.PI*t),.7),{radial:L.tube,segs:16,flatten:.62}),flat(palette.brow))
  const brow=f.joint(pivot,'Brow')
  brow.position.copy(ridge.p).addScaledVector(ridge.n,B.lift)
  brow.quaternion.setFromRotationMatrix(basisFrom(ridge.n))
  // A closed eye is a soft lid line drawn on the skin, shown instead of the eyeball.
  const lid:T.Vector3[]=[]
  for(let i=0;i<=12;i++) {
    const u=-1+2*i/12, l=solveFront(s*E.x+u*R*.92,E.y-.18*R-.32*R*(1-u*u))
    lid.push(l.p.clone().addScaledVector(l.n,.12))
  }
  paint(f,taperTube(lid,t=>.1+.2*Math.pow(Math.sin(Math.PI*t),.6),{radial:L.tube,segs:Math.max(10,L.eye>>1),flatten:.9,
    up:(_t,c)=>c.clone().sub(centre).normalize()}),flat(palette.lash))
  const closed=f.joint(pivot,'Eye closed')
  closed.visible=false
  return {eye,iris,brow,lid:closed,s,rest:{eye:eye.position.clone(),brow:brow.position.clone(),tilt:brow.rotation.z}}
}

// Build the head under parent at the neck height. Skull, ears, nose and
// hair share the Head surface. Each eye white, iris, brow, lid and mouth moves.
export function aronHead(f:Figure,parent:T.Group,neck:number,L:Tier,shapes:MouthKind[]) {
  paint(f,skull(L),skinColour)
  addEars(f,L)
  addNose(f,L)
  addHair(f,L)
  const pivot=f.joint(parent,'Head',0,neck,0)
  const eyes=[-1,1].map(s=>addEye(f,pivot,s,L))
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
