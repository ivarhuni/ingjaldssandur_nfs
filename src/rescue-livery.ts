import * as T from 'three'
import { activeGraphics } from './graphics'
import { sheet, type Loft, type Region } from './rescue-hull'

// The paint of TF-LÓA, drawn once on one sheet: white over sea blue, a red
// tail with the name on it, the flag on the fin, windows cut out of the skin,
// and everything a hero of the west coast collects in ten years: soot, oil,
// scratches at the door, stencils, a bird with goggles and a row of rescues.
// A second, smaller sheet says how high, how rough and how metallic it is.

export const regions={
  fuselage:[{x:0,y:4,w:4096,h:632},{x:0,y:644,w:4096,h:632}],
  cowling:[{x:4,y:1284,w:2380,h:272},{x:4,y:1564,w:2380,h:272}],
  fin:[{x:2420,y:1290,w:800,h:540},{x:3260,y:1290,w:800,h:540}],
  sponson:[{x:4,y:1850,w:1000,h:190},{x:1040,y:1850,w:1000,h:190}],
} satisfies Record<string,readonly [Region,Region]>
export const ink={white:0xf3f4f1,red:0xd3182b,blue:0x0b3f8f,navy:0x0a2450,yellow:0xffc21a,black:0x15181d,orange:0xff6a1a,steel:0xaeb8bf} as const
export type Ink=keyof typeof ink
const inks=Object.keys(ink) as Ink[]
/** The middle of a plain swatch, for whatever is painted in one colour. */
export const swatch=(name:Ink):[number,number]=>[(2130+inks.indexOf(name)*120)/sheet.w,1-1945/sheet.h]

const css=(hex:number,a=1)=>'rgba('+(hex>>16)+','+(hex>>8&255)+','+(hex&255)+','+a+')'
/** Height, roughness and metal of the second sheet, 0 to 1 each; .5 is the level of the skin. */
const matter=(height:number,rough:number,metal=0,a=1)=>'rgba('+Math.round(255*height)+','+Math.round(255*rough)+','+Math.round(255*metal)+','+a+')'

function noise(seed:number) {
  let s=seed|0
  return ()=>((s=Math.imul(s,1664525)+1013904223|0)>>>0)/4294967296
}

type P=readonly [z:number,y:number]
/** One side of a loft as something to draw on, in metres. */
class Side {
  constructor(readonly g:CanvasRenderingContext2D,readonly h:CanvasRenderingContext2D,readonly loft:Loft,readonly r:Region,readonly side:1|-1) {}
  x(z:number) {return this.r.x+(z-this.loft.from)/(this.loft.to-this.loft.from)*this.r.w}
  y(z:number,y:number) {return this.r.y+(1-this.loft.v(z,y))*this.r.h}
  /** Pixels a metre, along and up, round a place. */
  scale(z:number,y:number):[number,number] {
    const d=.05
    return [this.r.w/(this.loft.to-this.loft.from),Math.max(20,Math.abs(this.y(z,y-d)-this.y(z,y+d))/(2*d))]
  }
  trace(c:CanvasRenderingContext2D,points:readonly P[],close=false) {
    c.beginPath()
    const n=points.length, last=close?n:n-1
    c.moveTo(this.x(points[0][0]),this.y(...points[0]))
    for(let i=0;i<last;i++) {
      const a=points[i],b=points[(i+1)%n], k=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.09))
      for(let j=1;j<=k;j++) {
        const z=a[0]+(b[0]-a[0])*j/k
        c.lineTo(this.x(z),this.y(z,a[1]+(b[1]-a[1])*j/k))
      }
    }
    if(close)c.closePath()
  }
  fill(points:readonly P[],colour:string,surface?:string) {
    this.trace(this.g,points,true)
    this.g.fillStyle=colour
    this.g.fill()
    if(!surface)return
    this.trace(this.h,points,true)
    this.h.fillStyle=surface
    this.h.fill()
  }
  line(points:readonly P[],colour:string,width:number,surface?:string,close=false) {
    this.trace(this.g,points,close)
    Object.assign(this.g,{strokeStyle:colour,lineWidth:width,lineJoin:'round',lineCap:'round'})
    this.g.stroke()
    if(!surface)return
    this.trace(this.h,points,close)
    Object.assign(this.h,{strokeStyle:surface,lineWidth:Math.max(2,width),lineJoin:'round',lineCap:'round'})
    this.h.stroke()
  }
  /** A gap between two sheets of metal: dark, with a lit lip below it. */
  seam(points:readonly P[],close=false,strong=1) {
    this.line(points,'rgba(20,26,36,'+.5*strong+')',2.6,matter(.12,.62,.1),close)
    this.g.save()
    this.g.translate(0,2.6)
    this.line(points,'rgba(255,255,255,'+.34*strong+')',1.3,undefined,close)
    this.g.restore()
  }
  rivets(points:readonly P[],step=.075,close=false) {
    const n=points.length
    for(let i=0;i<(close?n:n-1);i++) {
      const a=points[i],b=points[(i+1)%n], k=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/step))
      for(let j=0;j<k;j++) {
        const z=a[0]+(b[0]-a[0])*(j+.5)/k,y=a[1]+(b[1]-a[1])*(j+.5)/k, [sx,sy]=this.scale(z,y), px=this.x(z),py=this.y(z,y)
        const dot=(c:CanvasRenderingContext2D,r:number,dy:number,colour:string)=>{c.fillStyle=colour;c.beginPath();c.ellipse(px,py+dy,Math.max(1.1,r*sx),Math.max(1.1,r*sy),0,0,7);c.fill()}
        dot(this.g,.0105,1,'rgba(30,36,46,.42)')
        dot(this.g,.0085,-.5,'rgba(255,255,255,.5)')
        dot(this.h,.0115,0,matter(.86,.42,.25))
      }
    }
  }
  /** Words, a drawing or anything else in a local frame of metres: x to the reader's right, y up. */
  place(z:number,y:number,draw:(c:CanvasRenderingContext2D)=>void,surface=false) {
    const [sx,sy]=this.scale(z,y)
    for(const c of surface?[this.g,this.h]:[this.g]) {
      c.save()
      c.translate(this.x(z),this.y(z,y))
      // From the right the nose is on the reader's right.
      c.scale(this.side>0?-sx:sx,-sy)
      draw(c)
      c.restore()
    }
  }
  text(words:string,z:number,y:number,height:number,colour:string,{width,font='italic 800'}:{width?:number,font?:string}={}) {
    this.place(z,y,c=>{
      c.scale(1,-1)
      c.scale(height/100,height/100)
      c.font=font+' 134px "Barlow Condensed", "Arial Narrow", sans-serif'
      c.textAlign='center'
      c.textBaseline='middle'
      c.fillStyle=colour
      const long=c.measureText(words).width*height/100
      if(width&&long)c.scale(width/long,1)
      c.fillText(words,0,4)
    })
  }
  cut(points:readonly P[]) {
    this.trace(this.g,points,true)
    this.g.save()
    this.g.globalCompositeOperation='destination-out'
    this.g.fillStyle='#000'
    this.g.fill()
    this.g.restore()
  }
}

/** Corners rounded off, for doors and windows. */
export function rounded(corners:readonly P[],radius:number,steps=6):P[] {
  const out:P[]=[], n=corners.length
  for(let i=0;i<n;i++) {
    const a=corners[(i+n-1)%n],b=corners[i],c=corners[(i+1)%n]
    const to=(p:P):[P,number]=>{const l=Math.hypot(p[0]-b[0],p[1]-b[1]);return [[(p[0]-b[0])/l,(p[1]-b[1])/l],l]}
    const [u,lu]=to(a),[v,lv]=to(c), r=Math.min(radius,lu*.48,lv*.48)
    for(let k=0;k<=steps;k++) {
      const t=k/steps, A=(1-t)**2,B=2*t*(1-t),C=t*t
      out.push([A*(b[0]+u[0]*r)+B*b[0]+C*(b[0]+v[0]*r),A*(b[1]+u[1]*r)+B*b[1]+C*(b[1]+v[1]*r)])
    }
  }
  return out
}
const grown=(points:readonly P[],by:number):P[]=>{
  const cz=points.reduce((s,p)=>s+p[0],0)/points.length, cy=points.reduce((s,p)=>s+p[1],0)/points.length
  const w=Math.max(...points.map(p=>Math.abs(p[0]-cz))), h=Math.max(...points.map(p=>Math.abs(p[1]-cy)))
  return points.map(([z,y])=>[cz+(z-cz)*(1+by/w),cy+(y-cy)*(1+by/h)])
}

// ---------- where things are, in metres; the craft builds to the same numbers ----------
export const doorway={z0:-2.25,z1:-.1,y0:1.03,y1:2.82} as const
const doorShape=rounded([[doorway.z0,doorway.y0],[doorway.z1,doorway.y0],[doorway.z1,doorway.y1],[doorway.z0,doorway.y1]],.22)
const windshield=(roof:number):P[]=>[[-5.52,1.93],[-5.12,1.78],[-4.62,1.78],[-4.40,2.72],[-4.62,roof-.06],[-4.98,2.52],[-5.34,2.21]]
const panes:{shape:P[],seal:number}[]=[
  {shape:rounded([[-4.42,1.74],[-3.36,1.74],[-3.36,2.66],[-4.22,2.70]],.16),seal:.05},
  {shape:rounded([[-5.42,1.18],[-4.86,1.02],[-4.70,1.44],[-5.26,1.55]],.11),seal:.035},
  {shape:rounded([[.38,1.98],[1.18,1.98],[1.18,2.74],[.38,2.74]],.24),seal:.055},
  {shape:rounded([[1.62,1.98],[2.36,1.98],[2.36,2.72],[1.62,2.72]],.24),seal:.055},
]
const doorPane:{shape:P[],seal:number}={shape:rounded([[-1.93,1.72],[-.42,1.72],[-.42,2.62],[-1.93,2.62]],.26),seal:.06}

/** The swept edge between the white and the red of the tail, and the top of the blue. */
const redEdge:readonly P[]=[[-6.02,1.36],[-5.2,1.40],[-3,1.36],[-.5,1.34],[1.5,1.40],[2.5,1.58],[3.1,1.96],[3.5,2.45],[3.85,3.16],[3.95,3.4]]
const blueEdge:readonly P[]=[[-6.02,1.22],[-5.2,1.26],[-3,1.21],[-.5,1.16],[1.5,1.12],[2.9,1.10],[3.7,1.25],[4.3,1.0]]

function lover(c:CanvasRenderingContext2D) {
  // Lóan with a pilot's goggles and a scarf: gold back, black front, white seam. One metre wide, facing the nose.
  const path=(draw:()=>void,fill:string)=>{c.beginPath();draw();c.fillStyle=fill;c.fill()}
  path(()=>{c.moveTo(-.44,-.02);c.bezierCurveTo(-.30,.22,.02,.26,.20,.20);c.bezierCurveTo(.22,.36,.44,.38,.46,.18);c.lineTo(.62,.13);c.lineTo(.46,.08);c.bezierCurveTo(.42,-.16,.10,-.30,-.12,-.24);c.bezierCurveTo(-.26,-.20,-.36,-.12,-.58,-.13);c.closePath()},'#fffdf4')
  path(()=>{c.moveTo(-.44,-.02);c.bezierCurveTo(-.30,.20,.02,.24,.20,.18);c.bezierCurveTo(.24,.34,.42,.35,.44,.21);c.bezierCurveTo(.34,.20,.28,.10,.16,.06);c.bezierCurveTo(-.06,.02,-.20,-.06,-.56,-.11);c.closePath()},'#c98a1c')
  path(()=>{c.moveTo(.45,.17);c.lineTo(.61,.13);c.lineTo(.46,.10);c.bezierCurveTo(.40,-.12,.10,-.27,-.10,-.21);c.bezierCurveTo(.02,-.10,.20,.0,.30,.10);c.closePath()},'#17171b')
  c.fillStyle='#fff0b8'
  const r=noise(5)
  for(let i=0;i<34;i++) {const x=-.42+.62*r(),y=.02+.17*r()-.18*Math.abs(x)*.5;c.beginPath();c.ellipse(x,y,.014,.009,.3,0,7);c.fill()}
  // Scarf, goggles, wings of the coast guard's feet.
  path(()=>{c.moveTo(.20,.08);c.lineTo(.30,.02);c.bezierCurveTo(.06,-.02,-.10,.10,-.42,.30);c.lineTo(-.34,.13);c.lineTo(-.46,.17);c.bezierCurveTo(-.16,.0,.02,.04,.20,.08)},'#d3182b')
  c.lineWidth=.03;c.strokeStyle='#5b3a1c';c.beginPath();c.moveTo(.22,.30);c.lineTo(.46,.22);c.stroke()
  path(()=>c.ellipse(.375,.235,.066,.058,0,0,7),'#e8edf0')
  path(()=>c.ellipse(.378,.236,.046,.040,0,0,7),'#173a68')
  path(()=>c.ellipse(.392,.252,.015,.011,0,0,7),'#ffffff')
  c.lineWidth=.022;c.strokeStyle='#17171b';c.beginPath();c.moveTo(-.02,-.24);c.lineTo(-.04,-.40);c.lineTo(.04,-.41);c.moveTo(.08,-.23);c.lineTo(.08,-.39);c.lineTo(.16,-.40);c.stroke()
}

/** What she has fetched so far, one stencil each: a car, a sheep, a boat, a tractor, a fridge, a bale. */
function tally(c:CanvasRenderingContext2D,kind:number) {
  c.beginPath()
  if(kind===0) {c.roundRect(-.10,-.045,.20,.055,.02);c.moveTo(-.06,.01);c.lineTo(-.035,.055);c.lineTo(.035,.055);c.lineTo(.065,.01);c.moveTo(-.03,-.05);c.arc(-.055,-.05,.025,0,7);c.moveTo(.08,-.05);c.arc(.055,-.05,.025,0,7)}
  else if(kind===1) {c.ellipse(-.01,.01,.075,.05,0,0,7);c.moveTo(.11,.035);c.ellipse(.08,.035,.03,.024,0,0,7);for(const x of [-.055,-.02,.02,.05])c.rect(x,-.075,.014,.05)}
  else if(kind===2) {c.moveTo(-.11,.0);c.lineTo(.11,.0);c.lineTo(.07,-.055);c.lineTo(-.08,-.055);c.moveTo(-.005,.015);c.lineTo(-.005,.09);c.lineTo(.07,.015)}
  else if(kind===3) {c.rect(-.02,-.02,.12,.045);c.rect(-.075,-.02,.065,.09);c.moveTo(-.01,-.035);c.arc(-.055,-.035,.045,0,7);c.moveTo(.10,-.05);c.arc(.075,-.05,.027,0,7)}
  else if(kind===4) {c.roundRect(-.045,-.075,.09,.15,.012)}
  else {c.arc(0,0,.06,0,7);c.moveTo(.03,0);c.arc(0,0,.03,0,7,true)}
  c.fill()
}

function fuselageSide(s:Side,random:()=>number) {
  const {loft,r,g,h}=s, roof=4, w=(hex:number)=>css(hex)
  g.fillStyle=w(ink.white);g.fillRect(r.x,r.y-4,r.w,r.h+8)
  h.fillStyle=matter(.5,.30);h.fillRect(r.x,r.y-4,r.w,r.h+8)
  // Red tail, blue belly, the red band between, two thin lines above it.
  s.fill([...redEdge,[loft.to,roof],[loft.to,-1],[-6.02,-1]],w(ink.red))
  s.fill([...blueEdge,[4.3,-1],[-6.02,-1]],w(ink.blue))
  s.line(blueEdge,'#ffffff',9)
  for(const [up,wide,hex] of [[.085,8,ink.blue],[.16,4,ink.red]] as const)
    s.line(redEdge.map(([z,y],i)=>[z-(i>5?up*1.05:0),y+(i>5?up*.45:up)] as const),w(hex),wide)
  // Dark glare shield and radome.
  s.fill([[-6.02,1.0],[-5.72,1.0],[-5.70,2.3],[-6.02,2.3]],'#20252d',matter(.5,.55))
  s.fill(rounded([[-5.7,1.92],[-5.1,1.72],[-4.55,1.72],[-4.3,2.9],[-4.55,3.05],[-5.05,2.62],[-5.42,2.32]],.08),'#1b2028',matter(.5,.6))
  // The frames and stringers under the sheet, and what holds it on.
  const top=(z:number)=>loft.at(z)[2], keel=(z:number)=>loft.at(z)[1]
  for(const z of [-5.62,-4.52,-3.24,-2.42,.12,1.42,2.62,3.42,4.3,5.3,6.3,7.3,8.3]) {
    const line=Array.from({length:18},(_,i)=>[z,keel(z)+.002+(top(z)-keel(z)-.004)*i/17] as const)
    s.seam(line,false,.75)
    s.rivets(line.map(([a,y])=>[a-.035,y] as const),z>3.4?.09:.105)
    s.rivets(line.map(([a,y])=>[a+.035,y] as const),z>3.4?.09:.105)
  }
  for(const y of [1.0,1.52,2.93]) {
    const line:P[]=[[-3.2,y],[2.6,y]]
    s.seam(line,false,.5)
    s.rivets(line.map(([z,v])=>[z,v+.035] as const),.12)
  }
  s.rivets([[3.5,2.62],[8.3,2.74]],.10)
  // Cockpit door and the sliding door (closed and painted on the left; the right one is cut open).
  s.seam(rounded([[-4.55,1.02],[-3.30,1.02],[-3.30,2.76],[-4.28,2.80]],.14),true,1.3)
  s.fill(rounded([[-3.56,1.50],[-3.38,1.50],[-3.38,1.56],[-3.56,1.56]],.02),'#2a2f38',matter(.2,.5,.5))
  s.text('BLÆR',-3.86,1.63,.075,w(ink.navy),{font:'700'})
  // Windows: black rubber and then nothing at all.
  const pane=({shape,seal}:{shape:P[],seal:number})=>{
    s.fill(grown(shape,seal),'#14171c',matter(.74,.74))
    s.line(grown(shape,seal+.012),'rgba(255,255,255,.35)',1.6)
    s.cut(shape)
  }
  // The windscreen runs round the front to a post in the middle.
  const glass=windshield(3.0)
  s.fill(grown(glass,.06),'#14171c',matter(.7,.7))
  s.cut(rounded(glass,.07))
  panes.forEach(pane)
  if(s.side<0)s.seam(doorShape,true,1.6)
  pane(doorPane)
  for(const z of [-2.02,-.34])s.fill(rounded([[z-.09,1.30],[z+.09,1.30],[z+.09,1.36],[z-.09,1.36]],.025),'#2a2f38',matter(.2,.5,.5))
  s.text('DRAGA',-1.18,1.28,.055,w(ink.navy),{font:'700'})
  // Yellow frame round the way in.
  s.line(grown(doorShape,.05),css(ink.yellow),7)
  if(s.side>0)s.cut(doorShape)
  // The name, big, along the tail.
  s.text('LANDHELGISGÆSLAN',5.72,2.58,.37,'#ffffff',{width:3.65,font:'800'})
  s.text('TF-LÓA',7.98,2.72,.15,'#ffffff',{font:'800'})
  // Behind the door: the flag of the coast guard's own service, what it is called abroad, and the rescues.
  s.text('ICELANDIC COAST GUARD',1.42,1.80,.085,w(ink.blue),{font:'700'})
  s.text('112',3.0,2.62,.30,w(ink.red),{font:'italic 800'})
  for(let i=0;i<14;i++)s.place(.42+(i%7)*.29,1.62-Math.floor(i/7)*.19,c=>{c.fillStyle=css(ink.navy,.92);tally(c,[0,1,1,2,0,3,1,4,0,5,0,1,2,0][i])})
  // The bird under the cockpit door.
  s.place(-3.95,1.23,c=>{c.scale(.62,.62);lover(c)})
  // Stencils, fuel, coffee.
  const box=(z:number,y:number,a:number,b:number)=>rounded([[z-a,y-b],[z+a,y-b],[z+a,y+b],[z-a,y+b]],.03)
  s.seam(box(2.18,1.72,.12,.12),true,1.4)
  s.text('ELDSNEYTI',2.18,1.90,.045,w(ink.red),{font:'700'})
  s.seam(box(2.62,1.72,.09,.09),true,1.4)
  s.text('KAFFI',2.62,1.86,.045,'#6b3a1c',{font:'700'})
  s.text('HÆTTA',8.62,2.78,.10,css(ink.yellow),{font:'800'})
  for(let i=0;i<5;i++)s.fill([[8.86+i*.09,2.50],[8.90+i*.09,2.50],[8.95+i*.09,3.0],[8.91+i*.09,3.0]],css(i%2?ink.black:ink.yellow))
  s.text('EKKI STÍGA HÉR',4.55,2.02,.055,'#ffffff',{font:'700'})
  // Ten winters: soot behind the pipes, oil under the engines, salt and gravel low down, bare metal at the door.
  const soft=(z:number,y:number,a:number,b:number,colour:string,rough=0)=>{
    const [sx,sy]=s.scale(z,y)
    for(const [c,tint] of [[g,colour],[h,'rgba(128,'+Math.round(255*rough)+',0,']] as const) {
      if(c===h&&!rough)continue
      c.save()
      c.translate(s.x(z),s.y(z,y));c.scale(a*sx,b*sy)
      const q=c.createRadialGradient(0,0,0,0,0,1)
      q.addColorStop(0,c===g?colour:tint+'.6)');q.addColorStop(1,(c===g?colour:tint+'0)').replace(/[\d.]+\)$/,'0)'))
      c.fillStyle=q;c.fillRect(-1,-1,2,2)
      c.restore()
    }
  }
  soft(4.3,3.0,1.6,.30,'rgba(16,14,14,.62)',.8)
  soft(6.0,2.95,1.7,.16,'rgba(16,14,14,.38)',.75)
  for(let i=0;i<46;i++) {
    const z=-5.4+random()*8.4,y=.80+random()*.35
    soft(z,y,.10+.3*random(),.03+.07*random(),'rgba(70,60,48,'+(.10+.16*random())+')',.7)
  }
  for(let i=0;i<30;i++) {
    // What runs down the skin after rain, from the frames and the hatches.
    const z=-4.4+random()*8,y=1.4+random()*1.7,l=.12+random()*.38
    s.line([[z,y],[z+.04,y-l]],'rgba(60,56,52,'+(.05+.09*random())+')',2+3*random())
  }
  for(let i=0;i<70;i++) {
    const z=-2.4+random()*2.5,y=.88+random()*.16
    s.line([[z,y],[z+.03+.12*random(),y+.02*(random()-.5)]],'rgba(214,220,226,'+(.35+.4*random())+')',1+1.4*random(),matter(.42,.36,.8))
  }
}

function cowlingSide(s:Side,random:()=>number) {
  const {g,h,r}=s
  g.fillStyle=css(ink.white);g.fillRect(r.x,r.y-4,r.w,r.h+8)
  h.fillStyle=matter(.5,.31);h.fillRect(r.x,r.y-4,r.w,r.h+8)
  s.fill([[3.0,2.5],[2.6,4.4],[5.4,4.4],[5.4,2.5]],css(ink.red))
  s.line([[2.88,2.5],[2.48,4.4]],css(ink.blue),8)
  for(const z of [-1.75,-.62,.52,1.62,2.72])s.seam([[z,2.96],[z,4.05]],false,1.1)
  const hatch=(z:number,y:number,a:number,b:number)=>{
    const q=rounded([[z-a,y-b],[z+a,y-b],[z+a,y+b],[z-a,y+b]],.06)
    s.seam(q,true,1.2)
    s.rivets(grown(q,-.035),.08,true)
  }
  hatch(-1.18,3.38,.42,.24);hatch(-.05,3.42,.44,.30);hatch(1.08,3.42,.42,.30);hatch(2.15,3.32,.40,.22)
  s.text('TF-LÓA',-.02,3.46,.36,css(ink.blue),{font:'italic 800'})
  for(let i=0;i<6;i++) {
    const y=3.24+.055*i
    s.line([[1.86,y],[2.42,y]],'rgba(12,14,18,.9)',5,matter(.1,.8))
  }
  for(let i=0;i<40;i++) {
    const z=1.6+random()*3.2,y=2.98+random()*.6
    s.line([[z,y],[z+.4*random(),y-.05*random()]],'rgba(20,17,15,'+(.05+.18*random())+')',3+9*random())
  }
  const q=g.createLinearGradient(s.x(1.9),0,s.x(4.6),0)
  q.addColorStop(0,'rgba(18,15,14,0)');q.addColorStop(.4,'rgba(18,15,14,.45)');q.addColorStop(1,'rgba(18,15,14,.15)')
  g.fillStyle=q
  g.fillRect(s.x(1.9),r.y,s.x(4.6)-s.x(1.9),r.h)
}

/** The flag over the whole fin, hoist forward, with the frames of the fin showing through. */
function finSide(g:CanvasRenderingContext2D,h:CanvasRenderingContext2D,r:Region) {
  // u runs from the front edge to the back edge on both sheets; the right side reads from the back.
  const {w,h:tall}=r
  g.fillStyle='#02529c';g.fillRect(r.x-6,r.y-6,w+12,tall+12)
  h.fillStyle=matter(.5,.32);h.fillRect(r.x-6,r.y-6,w+12,tall+12)
  const bar=(hex:string,from:number,to:number,low:number,high:number)=>{
    g.fillStyle=hex
    g.fillRect(r.x+from*w,r.y-6,(to-from)*w,tall+12)
    g.fillRect(r.x-6,r.y+low*tall,w+12,(high-low)*tall)
  }
  bar('#ffffff',.27,.49,.37,.63)
  bar('#dc1e35',.325,.435,.435,.565)
  for(let i=1;i<6;i++) {
    const y=r.y+tall*i/6
    g.fillStyle='rgba(8,12,24,.45)';g.fillRect(r.x,y,w,2.4)
    g.fillStyle='rgba(255,255,255,.28)';g.fillRect(r.x,y+2.4,w,1.3)
    h.fillStyle=matter(.14,.6,.1);h.fillRect(r.x,y-1,w,4)
    for(let k=0;k<26;k++)for(const d of [-9,10]) {
      const x=r.x+w*(k+.5)/26
      g.fillStyle='rgba(255,255,255,.35)';g.beginPath();g.arc(x,y+d,2,0,7);g.fill()
      h.fillStyle=matter(.85,.42,.25);h.beginPath();h.arc(x,y+d,2.6,0,7);h.fill()
    }
  }
  // Rain has worn the front edge to the metal.
  const q=g.createLinearGradient(r.x,0,r.x+w*.06,0)
  q.addColorStop(0,'rgba(200,206,212,.95)');q.addColorStop(1,'rgba(200,206,212,0)')
  g.fillStyle=q;g.fillRect(r.x-6,r.y-6,w*.06+6,tall+12)
  g.fillStyle='rgba(8,12,24,.5)';g.fillRect(r.x+w*.74,r.y,3,tall)
  h.fillStyle=matter(.1,.6);h.fillRect(r.x+w*.74-1,r.y,5,tall)
}
function sponsonSide(s:Side,random:()=>number) {
  const {g,h,r}=s
  g.fillStyle=css(ink.blue);g.fillRect(r.x-4,r.y-4,r.w+8,r.h+8)
  h.fillStyle=matter(.5,.33);h.fillRect(r.x-4,r.y-4,r.w+8,r.h+8)
  s.fill([[-.4,1.24],[3.7,1.24],[3.7,2],[-.4,2]],css(ink.white))
  s.line([[-.4,1.22],[3.7,1.22]],css(ink.red),9)
  s.seam([[.34,.6],[.34,1.4]]);s.seam([[2.5,.6],[2.5,1.4]])
  s.rivets([[.42,.8],[2.42,.8]],.09)
  s.text('BJÖRGUNARFLOT',1.42,1.02,.10,'#ffffff',{font:'700'})
  for(let i=0;i<30;i++)s.line([[random()*3.4,.7+.25*random()],[random()*3.4,.7+.2*random()]],'rgba(60,54,46,.10)',4+8*random())
}

export interface Livery {map?:T.Texture, matter?:T.Texture}
/** Both sheets. Without a canvas (tests) there is no paint, only the shape. */
export function paintLivery(lofts:{fuselage:Loft,cowling:Loft,sponson:Loft}):Livery {
  if(typeof HTMLCanvasElement==='undefined')return {}
  const make=(k:number,alpha:boolean)=>{
    const canvas=document.createElement('canvas')
    canvas.width=sheet.w*k
    canvas.height=sheet.h*k
    const g=canvas.getContext('2d',{alpha})
    g?.scale(k,k)
    return {canvas,g}
  }
  // Below High she is painted at half size: a quarter of the memory, and nobody reads rivets there.
  const fine=activeGraphics().shader==='high'?1:.5, colour=make(fine,true), surface=make(fine*.5,false), g=colour.g, h=surface.g
  if(!g||!h)return {}
  g.fillStyle=css(ink.white);g.fillRect(0,0,sheet.w,sheet.h)
  h.fillStyle=matter(.5,.32);h.fillRect(0,0,sheet.w,sheet.h)
  const random=noise(624)
  for(const [i,side] of [[0,1],[1,-1]] as const) {
    fuselageSide(new Side(g,h,lofts.fuselage,regions.fuselage[i],side),random)
    cowlingSide(new Side(g,h,lofts.cowling,regions.cowling[i],side),random)
    finSide(g,h,regions.fin[i])
    sponsonSide(new Side(g,h,lofts.sponson,regions.sponson[i],side),random)
  }
  inks.forEach((name,i)=>{g.fillStyle=css(ink[name]);g.fillRect(2074+i*120,1852,112,190)})
  const texture=(canvas:HTMLCanvasElement,srgb:boolean)=>{
    const map=new T.CanvasTexture(canvas)
    if(srgb)map.colorSpace=T.SRGBColorSpace
    map.anisotropy=8
    return map
  }
  return {map:texture(colour.canvas,true),matter:texture(surface.canvas,false)}
}
