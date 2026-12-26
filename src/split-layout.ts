import { tr } from './i18n'

// Two players on one screen: which layout, and the rectangles it cuts.
// Pure numbers: no DOM and no three.js, so the renderer, the HUD and the
// tests share one source (.studio/t3/split/design.md sections 3 to 5).

/** Side by side (the default, as Mario Kart), top and bottom, or together and apart. */
export const splitChoices = ['side', 'stack', 'dynamic'] as const
export type SplitChoice = typeof splitChoices[number]
export const isSplitChoice = (value:unknown):value is SplitChoice=>splitChoices.includes(value as SplitChoice)

/** The setting's value, Icelandic first. */
export const splitName = (choice:SplitChoice)=>({
  side:tr('Side by side','Hlið við hlið'),
  stack:tr('Top and bottom','Uppi og niðri'),
  dynamic:tr('Together and apart','Saman og sundur'),
})[choice]

/** Where a seat's picture sits, for its setup card and screen reader. */
export const seatHalfName = (choice:SplitChoice, seat:1|2)=>choice==='stack'
  ? seat===1 ? tr('Top half','Efri hluti') : tr('Bottom half','Neðri hluti')
  : seat===1 ? tr('Left side','Vinstra megin') : tr('Right side','Hægra megin')

/** What the renderer drew this frame, for the HUD: anchors in percent of the screen from the top left. */
export type SplitFrame = {
  choice:SplitChoice
  state:'merged'|'split'
  /** 0 merged, 1 fully split. */
  w:number
  /** The divider's angle in degrees from upright, y up: positive when seat two leads. */
  angle:number
  anchors:[{x:number,y:number},{x:number,y:number}]
}

/** A rectangle of the drawing buffer in device pixels, GL style: x, y from the bottom left, width, height. */
export type Box = [x:number, y:number, width:number, height:number]

/**
 * One seat's rectangle for a fixed layout. Split after rounding to device
 * pixels, so a fractional pixel ratio or an odd size leaves no stale row or
 * column and the second seat's clear cannot reach the first. Seat one keeps
 * the odd column on the left, as it keeps the odd row at the top. Dynamic at
 * rest is side by side.
 */
export function halves(choice:SplitChoice, width:number, height:number, seat:0|1):Box {
  if(choice==='stack') {
    const boundary=Math.floor(height/2)
    return seat===0 ? [0,boundary,width,height-boundary] : [0,0,width,boundary]
  }
  const cut=Math.ceil(width/2)
  return seat===0 ? [0,0,cut,height] : [cut,0,width-cut,height]
}

// ---------------------------------------------------------------------------
// Together and apart (design section 5). Every tunable number in one table.
export const splitTune = {
  /** Merged to split: the smoothed gap passes open after dwellMerged, or the raw gap passes hard. */
  open:18, hard:26, dwellMerged:1.5,
  /** Split to merged: the raw gap under close and the speeds within closeSpeed, held for hold, after dwellSplit. */
  close:10, closeSpeed:6, hold:1, dwellSplit:3,
  /** The gap's low-pass, and the ease of the opening and the closing (seconds). */
  smoothing:.6, opening:.45, closing:.7,
  /** A side-view piece this many seconds of travel ahead already splits. */
  lookahead:.8,
  /** The divider: its largest lean, the race-order lead that reaches it, its time constant and top speed. */
  angle:35, lead:12, turn:.25, turnRate:150,
  /** The shared camera's growth with the gap, its fit margin and ease. */
  back:.2, rise:.1, reach:.4, ahead:12, margin:1.5, fill:.75, ease:.25, rearSwap:2,
  /** Merged frames: a seat's shake, the full-screen flashes and the streaks. */
  shake:.6, streaks:.7,
} as const

const clamp=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v))
const smootherstep=(t:number)=>t*t*t*(t*(t*6-15)+10)
const radians=Math.PI/180

/**
 * The divider's largest lean on this screen, in degrees. Every HUD column
 * (22% of the width) keeps 8 px clear of the divider at the top and bottom
 * rows: 35 degrees at 4:3 and wider, less on a tall window.
 */
export function maxAngle(width:number, height:number) {
  return Math.atan(Math.min(Math.tan(splitTune.angle*radians),Math.max(0,(.28*width-8)/(height/2))))/radians
}

/** What the planner reads of each seat: cumulative distance, lateral, speed, finished, side-view piece on or ahead. */
export type SeatSample = {distance:number, lateral:number, speed:number, finished:boolean, side:boolean}

/**
 * When the two players share one picture and when each has their own. A
 * pure state machine stepped once a frame before either pass; it reads the
 * race and writes nothing back. At dt = 0 (a paused repaint) nothing moves.
 */
export class SplitPlanner {
  state:'merged'|'split'='merged'
  /** 0 merged, 1 fully split, eased. */
  w=0
  /** The divider's angle in degrees, y up: positive when seat two leads. */
  angle=0
  private progress=0
  private smoothed=0
  private dwell=0
  private held=0
  private ready=false

  reset() {
    this.state='merged'
    this.w=this.angle=this.progress=this.smoothed=this.dwell=this.held=0
    this.ready=false
  }

  step(a:SeatSample, b:SeatSample, length:number, dt:number, width:number, height:number) {
    const lead=b.distance-a.distance
    const gap=lead-length*Math.round(lead/length)
    const sep=Math.hypot(gap,b.lateral-a.lateral)
    const forced=a.finished || b.finished || a.side || b.side
    const limit=maxAngle(width,height)
    const goal=limit*clamp(lead/splitTune.lead,-1,1)
    if(!this.ready) {
      // The first live frame picks its state from the gap.
      this.ready=true
      this.smoothed=sep
      this.state=forced || sep>splitTune.open ? 'split' : 'merged'
      this.progress=this.w=this.state==='split' ? 1 : 0
      this.angle=goal
      return
    }
    if(!(dt>0)) return
    this.smoothed+=(sep-this.smoothed)*-Math.expm1(-dt/splitTune.smoothing)
    this.dwell+=dt
    if(this.state==='merged') {
      if(forced || sep>splitTune.hard || (this.smoothed>splitTune.open && this.dwell>=splitTune.dwellMerged)) {
        this.state='split'
        this.dwell=this.held=0
      }
    } else {
      const together=!forced && sep<splitTune.close && Math.abs(b.speed-a.speed)<splitTune.closeSpeed
      this.held=together ? this.held+dt : 0
      if(this.held>=splitTune.hold-1e-9 && this.dwell>=splitTune.dwellSplit-1e-9) {
        this.state='merged'
        this.dwell=this.held=0
      }
    }
    this.progress=this.state==='split' ? Math.min(1,this.progress+dt/splitTune.opening) : Math.max(0,this.progress-dt/splitTune.closing)
    this.w=smootherstep(this.progress)
    if(this.w===0) this.angle=goal
    else {
      const turn=(goal-this.angle)*-Math.expm1(-dt/splitTune.turn), most=splitTune.turnRate*dt
      this.angle=clamp(this.angle+clamp(turn,-most,most),-limit,limit)
    }
  }
}

type Point = readonly [number,number]
/** One seat's region: the drawn box, the design frame round its anchor and the view offset between them. */
export type Region = {
  /** Device pixels from the bottom left: the viewport and scissor. */
  box:Box
  /** The design frame's aspect: the lens rule reads it as any half's aspect. */
  aspect:number
  /** The design frame's size in device pixels, and its centre. */
  frame:Point
  anchor:Point
  /** three's setViewOffset arguments, or none when the box is the whole frame. */
  offset?:{fullWidth:number, fullHeight:number, x:number, y:number, width:number, height:number}
  /** The region (the screen clipped by the divider), counter-clockwise, and its centroid. */
  polygon:Point[]
  centroid:Point
}

// The screen clipped to one side of the divider. The divider passes through
// the seam column (where side by side cuts) at mid-height, its normal
// (cos a, sin a); seat two keeps the side the normal points to.
function clip(width:number, height:number, angle:number, seat:0|1):Point[] {
  const nx=Math.cos(angle*radians), ny=Math.sin(angle*radians), px=Math.ceil(width/2), py=height/2
  const side=(q:Point)=>(seat ? 1 : -1)*(nx*(q[0]-px)+ny*(q[1]-py))
  const corners:Point[]=[[0,0],[width,0],[width,height],[0,height]]
  const out:Point[]=[]
  corners.forEach((q,i)=>{
    const r=corners[(i+1)%4], dq=side(q), dr=side(r)
    if(dq>=0) out.push(q)
    if((dq>=0)!==(dr>=0)) {
      const t=dq/(dq-dr)
      out.push([q[0]+(r[0]-q[0])*t,q[1]+(r[1]-q[1])*t])
    }
  })
  return out
}

function centroid(poly:Point[]):Point {
  let a=0, cx=0, cy=0
  poly.forEach(([x,y],i)=>{
    const [u,v]=poly[(i+1)%poly.length], k=x*v-u*y
    a+=k; cx+=(x+u)*k; cy+=(y+v)*k
  })
  return [cx/(3*a),cy/(3*a)]
}

// The length of the polygon's chord along one axis through a point.
function chord(poly:Point[], axis:0|1, at:number) {
  let low=Infinity, high=-Infinity
  poly.forEach((q,i)=>{
    const r=poly[(i+1)%poly.length], o=1-axis
    if((q[o]-at)*(r[o]-at)>0 || q[o]===r[o]) return
    const v=q[axis]+(r[axis]-q[axis])*(at-q[o])/(r[o]-q[o])
    low=Math.min(low,v); high=Math.max(high,v)
  })
  return high-low
}

/**
 * One seat's picture in the dynamic layout at divider angle and blend w.
 * At w = 0 both seats draw the whole screen; at w = 1 each draws its region
 * through a lens centred on the region's centroid, sized by its chords.
 */
export function region(width:number, height:number, angle:number, w:number, seat:0|1):Region {
  const polygon=clip(width,height,angle,seat)
  const c=centroid(polygon)
  if(w<=0) return {box:[0,0,width,height],aspect:width/height,frame:[width,height],anchor:[width/2,height/2],polygon,centroid:c}
  const anchor:Point=[width/2+w*(c[0]-width/2),height/2+w*(c[1]-height/2)]
  const frame:Point=[(1-w)*width+w*chord(polygon,0,c[1]),(1-w)*height+w*chord(polygon,1,c[0])]
  const xs=polygon.map(p=>p[0]), ys=polygon.map(p=>p[1])
  const left=clamp(Math.floor(Math.min(...xs)+1e-6),0,width), right=clamp(Math.ceil(Math.max(...xs)-1e-6),0,width)
  const bottom=clamp(Math.floor(Math.min(...ys)+1e-6),0,height), top=clamp(Math.ceil(Math.max(...ys)-1e-6),0,height)
  const box:Box=[left,bottom,right-left,top-bottom]
  const x=left-(anchor[0]-frame[0]/2), y=anchor[1]+frame[1]/2-top
  const whole=Math.abs(x)<1e-6 && Math.abs(y)<1e-6 && Math.abs(box[2]-frame[0])<1e-6 && Math.abs(box[3]-frame[1])<1e-6
  return {box,aspect:frame[0]/frame[1],frame,anchor,polygon,centroid:c,
    offset:whole ? undefined : {fullWidth:frame[0],fullHeight:frame[1],x,y,width:box[2],height:box[3]}}
}

/** Seat two's region in normalised device coordinates: the stencil fan. */
export function maskPolygon(width:number, height:number, angle:number):Point[] {
  return clip(width,height,angle,1).map(([x,y])=>[2*x/width-1,2*y/height-1])
}

/** The line between the pictures: seat two owns the pixels where x px + y py + z > 0. */
export function seam(choice:SplitChoice, width:number, height:number, angle=0) {
  if(choice==='stack') return {x:0,y:-1,z:Math.floor(height/2)}
  const x=Math.cos(angle*radians), y=Math.sin(angle*radians)
  return {x,y,z:-(x*Math.ceil(width/2)+y*height/2)}
}

/** The same line where the two pictures begin this many pixels from the left. */
export const shifted = (line:{x:number,y:number,z:number}, left:number) => ({...line,z:line.z-line.x*left})

/**
 * The clip-space map from a region's design frame into its drawn box, for
 * art authored in clip space (the speed streaks): scale x, y, then offset.
 */
export function clipFrame(r:Region):[number,number,number,number] {
  const [x,y,w,h]=r.box
  return [r.frame[0]/w,r.frame[1]/h,2*(r.anchor[0]-x-w/2)/w,2*(r.anchor[1]-y-h/2)/h]
}

/** Anchors for the HUD, in percent of the screen from the top left. */
export const anchorPercent=(r:Region,width:number,height:number)=>({x:100*r.anchor[0]/width,y:100*(1-r.anchor[1]/height)})

type V3 = {x:number, y:number, z:number}
/** A seat for the shared camera: its ground position, cumulative distance, track axes, own chase rig and jump lift. */
export type RigSeat = {position:V3, distance:number, forward:V3, right:V3, follow:number, height:number, lift:number}

/**
 * One chase camera for two cars (design section 5.5): behind the rear car,
 * centred between them, eased back and up just enough to hold the front
 * car. At a zero gap it is the ordinary chase rig, so the rear and front
 * can swap as the cars pass without a pop.
 */
export class SharedRig {
  readonly eye={x:0,y:0,z:0}
  readonly target={x:0,y:0,z:0}
  back=0
  height=0
  ahead=0
  side=0
  rear:0|1=0
  private ready=false

  reset() {
    this.ready=false
    this.back=this.height=this.ahead=this.side=0
    this.rear=0
  }

  update(a:RigSeat, b:RigSeat, length:number, hfov:number, dt:number) {
    const lead=b.distance-a.distance
    const gap=lead-length*Math.round(lead/length)
    if(!this.ready) this.rear=gap>=0 ? 0 : 1
    else if(this.rear===0 && gap<-splitTune.rearSwap) this.rear=1
    else if(this.rear===1 && gap>splitTune.rearSwap) this.rear=0
    const [r,f]=this.rear ? [b,a] : [a,b]
    const g=Math.min(Math.abs(gap),splitTune.hard)
    const across=((f.position.x-r.position.x)*r.right.x+(f.position.y-r.position.y)*r.right.y+(f.position.z-r.position.z)*r.right.z)/2
    const goal={
      back:Math.max(Math.max(a.follow,b.follow)+splitTune.back*g,(Math.abs(across)+splitTune.margin)/(splitTune.fill*Math.tan(hfov/2))),
      height:Math.max(a.height,b.height)+splitTune.rise*g+Math.max(a.lift,b.lift),
      ahead:splitTune.ahead+splitTune.reach*g,
      side:across,
    }
    const k=!this.ready ? 1 : dt>0 ? -Math.expm1(-dt/splitTune.ease) : 0
    this.back+=(goal.back-this.back)*k
    this.height+=(goal.height-this.height)*k
    this.ahead+=(goal.ahead-this.ahead)*k
    this.side+=(goal.side-this.side)*k
    this.ready=true
    const {position:p,forward:fw,right:rt}=r
    for(const axis of ['x','y','z'] as const) {
      const base=p[axis]+rt[axis]*this.side
      this.eye[axis]=base-fw[axis]*this.back+(axis==='y' ? this.height : 0)
      this.target[axis]=base+fw[axis]*this.ahead
    }
  }
}
