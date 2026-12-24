import * as T from 'three'
import type { Glasshouse } from '../cabin-glass'
import { shelfFront, shelfThings, slabFront } from './dash-front'
import type { Prints } from './prints'
import { alloy, cloth, ease, gloss, hide, lamp, leather, mix, profile, shell, through, Trim, type P, type Stuff } from './trim'

// The interior of a road car, from the windscreen to the seat behind the
// driver. Every size hangs on the cabin of the car it goes into, so the dash
// always meets its own windscreen and the wheel its own driver.

export interface Room {
  /** Heights: the window sill and the inside of the roof. */
  belt:number, roof:number
  /** Stations along the car, forward is negative: foot and head of the windscreen, B pillar, end of the roof, foot of the rear window. */
  cowl:number, header:number, post:number, rear:number, deck:number
  /** Half the width inside the glass at the sill and at the roof rail. */
  wide:number, rail:number
  house:Glasshouse
}
export interface Look {
  era:'modern'|'nineties'|'eighties'|'utility'|'concept'
  /** The kind of dash: one that flows, a board with everything let into it, or an open shelf. */
  shape?:'slab'|'shelf'
  /** Outlets like small turbines. */
  turbines?:boolean
  /** Covers of the pillars, if they are not of the roof's own cloth, and bare metal for a roof without a lining. */
  post?:Stuff
  bare?:Stuff
  /** The windscreen stands in two halves. */
  halves?:boolean
  top:Stuff, band:Stuff, face:Stuff, lower:Stuff, seam:Stuff, bright:Stuff, cloth:number, seat:Stuff
  /** A thin line of light that wakes after dark, if the car has one. */
  line?:number
  rim:number
  dials:'digital'|'round'
}
export interface Seat { eye:T.Vector3, wheel:T.Vector3, tilt:number, rim:number }

export const seatIn=(r:Room,look:Look):Seat => {
  // An upright cab seats its driver well behind the glass.
  const eye=new T.Vector3(-.49*r.wide,Math.min(r.belt+.300,r.roof-.135),Math.max(r.header+.27,Math.min(r.post-.10,r.header+.75)))
  // The road is the picture: a driver under a low roof moves up until the glass begins above his view, as far as the wheel lets him.
  const [,y,z]=r.house.screen(-1,...r.house.pane(-1,.25,1),-.03)
  eye.y=Math.min(eye.y,y-.150)
  eye.z=Math.min(eye.z,Math.max(z+(y-eye.y)/.41,r.header+.24,r.cowl+.850))
  // The dials need a hand's depth between the wheel and the glass.
  return { eye, wheel:new T.Vector3(eye.x,r.belt-.050,Math.max(eye.z-.585,r.cowl+.285)), tilt:look.era==='utility' ? .62 : .41, rim:look.rim }
}

const turn=(x:number,y:number,z:number,at:P=[0,0,0]) => new T.Matrix4().makeRotationFromEuler(new T.Euler(x,y,z,'YXZ')).setPosition(...at)
const back:P=[0,0,1], up:P=[0,1,0], down:P=[0,-1,0]

/** A louvred outlet facing the cabin. */
function vent(t:Trim, look:Look, at:P, w:number, h:number, yaw=0, round=false) {
  const frame=turn(0,yaw,0,at), put=(p:P):P=>{ const v=new T.Vector3(...p).applyMatrix4(frame); return [v.x,v.y,v.z] }
  const way=(x:number,y:number,z:number):P=>{ const v=new T.Vector3(x,y,z).transformDirection(frame); return [v.x,v.y,v.z] }
  const dark=shell(0x08090a,.7)
  if (round) {
    t.turn(frame,40,[[-.03,0],[-.03,w*.44,dark],[.0,w*.46,dark],[.004,w*.47,look.bright],[.006,w*.5,look.bright],[.0,w*.53,look.bright]])
    for (const s of [-.24,0,.24]) t.block(shell(0x15171a,.45),put([0,s*w,-.006]),[w*2*Math.sqrt(.2-s*s),.0022,.014],.0009,turn(-.22,yaw,0))
    t.turn(turn(0,yaw,0,put([0,0,.0])),16,[[-.008,0],[-.004,w*.08,look.bright],[.004,w*.07,look.bright],[.005,0,look.bright]])
    return
  }
  t.shade*=.35
  t.sheet(dark,6,2,(u,v)=>put([mix(-w/2,w/2,u),mix(-h/2,h/2,v),-.026]),{to:way(0,0,1)})
  for (const s of [-1,1]) {
    t.sheet(dark,2,2,(u,v)=>put([s*w/2,mix(-h/2,h/2,v),mix(-.026,.002,u)]),{to:way(-s,0,0)})
    t.sheet(dark,6,2,(u,v)=>put([mix(-w/2,w/2,u),s*h/2,mix(-.026,.002,v)]),{to:way(0,-s,0)})
  }
  t.shade/=.35
  const fins=Math.max(2,Math.round(h/.0125))
  for (let i=0;i<fins;i++) t.block(shell(0x1b1e22,.36),put([0,mix(-h/2,h/2,(i+.5)/fins),-.008]),[w-.003,.0018,.013],.0008,turn(-.3,yaw,0))
  for (let i=1;i<Math.round(w/.021);i++) t.block(dark,put([-w/2+i*.021,0,-.019]),[.0012,h,.010],.0004,turn(0,yaw+.12,0))
  // The bright frame and the tab that aims the fins.
  t.sheet(look.bright,48,6,(u,v)=>{
    const a=u*2*Math.PI, p=9, c=Math.cos(a), s=Math.sin(a), k=1/Math.pow(Math.pow(Math.abs(c),p)+Math.pow(Math.abs(s),p),1/p)
    const q=v*2*Math.PI, r=.0019
    return put([c*k*(w/2+r)+Math.cos(q)*r*Math.sign(c)*Math.min(1,Math.abs(c)*3),s*k*(h/2+r)+Math.cos(q)*r*Math.sign(s)*Math.min(1,Math.abs(s)*3),.001+Math.sin(q)*r*1.3])
  })
  t.block(look.bright,put([w*.16,0,.001]),[.009,Math.min(.012,h*.4),.012],.002,turn(0,yaw,0))
}

/** A turned knob with a knurled skirt and a white mark. */
function knob(t:Trim, look:Look, at:P, r:number, lean=0, deep=.017) {
  const frame=turn(lean,0,0,at)
  t.turn(frame,36,[[0,r*1.16],[.003,r*1.16,look.bright],[.0045,r*1.02,look.bright],[.005,r,shell(0x0c0d0f,.5)],[deep*.9,r*.93,shell(0x0c0d0f,.5)],[deep,r*.8,look.bright],[deep*.97,r*.72,gloss(0x111316)],[deep*.97,0,gloss(0x111316)]])
  const v=new T.Vector3(0,r*.62,deep*.99).applyMatrix4(frame)
  t.block(lamp(0xf4f6f2,.55),[v.x,v.y,v.z],[.0017,r*.42,.0008],.0003,turn(lean,0,0))
}

/** The dash's edge towards the cabin, and the line where it meets the windscreen. */
function lines(r:Room, seat:Seat) {
  const {belt:b,wide:w,house:h}=r, zf=seat.wheel.z-.125, half=w-.012, foot=Math.abs(h.screen(-1,1,.05)[0])
  return { zf, half,
    crown:(x:number)=>-.017*(x/half)**2, wrap:(x:number)=>.05*Math.abs(x/half)**5,
    glass:(x:number)=>h.screen(-1,Math.max(-1,Math.min(1,x/foot)),Math.max(.045,h.pane(-1,.5,0)[1]-.030),-.010),
    top:b }
}

/** Draws the dash. Returns the height of its pad under a point, for what stands on it. */
export function dashboard(t:Trim, r:Room, look:Look, seat:Seat, sheep:readonly [number,number], prints:Prints):(x:number,z:number)=>number {
  const {belt:b}=r, {zf,half,crown,wrap,glass}=lines(r,seat), cx=seat.eye.x
  const square=look.era==='eighties' || look.era==='utility'
  // Beside the instruments the pad ends short: the hood stands there.
  const pit=(x:number)=>1-ease(.172,.202,Math.abs(x-cx))
  const top=profile(square
    ? [[0,0],[.1,.002],[.5,.004],[.93,.004],[.985,-.004],[1,-.022],[1,-.05],[.985,-.064]]
    : [[0,0],[.2,.003],[.52,.009],[.80,.005],[.955,-.010],[1.022,-.034],[.985,-.058],[.93,-.067]],square ? .2 : .5)
  const nose=(x:number)=>zf+wrap(x)
  // The pad climbs from its edge to the foot of the windscreen.
  const pad=(x:number,v:number,short=0):P=>{
    const [z,y]=top(v), g=glass(x), climb=1-ease(-.15,.86,z)
    return [x,mix(b+crown(x),g[1],climb)+y-(short ? .012*short*ease(.55,1,v) : 0),mix(g[2],nose(x)-short*.112,z)]
  }
  t.sheet(look.top,110,44,(u,v)=>{ const x=mix(-half,half,u); return pad(x,v,pit(x)) },{to:[0,1,.4],shade:(u,v)=>{
    // Dark under the sheep, and where the pad folds over its edge.
    const x=mix(-half,half,u), d=Math.hypot(x-sheep[0],(pad(x,v)[2]-sheep[1])*1.2)
    return (v>.86 ? mix(1,.5,ease(.86,1,v)) : 1)*(1-.80*Math.exp(-((d/.030)**2)))
  }})
  if (!square) {
    // Two seams run along the pad where the hide folds over the edge.
    for (const v of [.60,.625]) for (const [from,to] of [[-half+.02,cx-.215],[cx+.215,half-.02]]) t.stitch(look.seam,k=>{
      const p=pad(mix(from,to,k),v)
      return [p[0],p[1]+.0003,p[2]]
    },()=>[0,.8,.6],Math.abs(to-from))
    // Warm air for the windscreen comes out of a long slot at its foot.
    t.sheet(shell(0x050607,.8),40,1,(u,v)=>{ const p=pad(mix(-half*.80,half*.80,u),mix(.035,.075,v)); return [p[0],p[1]+.0012,p[2]] },{to:up,shade:()=>.35})
    for (let i=0;i<58;i++) { const x=mix(-half*.79,half*.79,i/57), p=pad(x,.055); t.block(shell(0x101215,.5),[p[0],p[1]+.0016,p[2]],[.0022,.003,.022],.0006) }
  }
  const rest=(x:number,z:number)=>{
    let near=0, far=.93
    for (let i=0;i<18;i++) { const mid=(near+far)/2; if (pad(x,mid)[2]<z) near=mid; else far=mid }
    return pad(x,near)[1]
  }
  hood(t,r,look,seat,zf)
  console_(t,r,look,zf)
  if (look.shape) {
    const front={t,r,look,seat,prints,zf,half,nose,crown}
    if (look.shape==='slab') slabFront(front)
    else { shelfFront(front); shelfThings(front) }
    return rest
  }
  // The band: a bright line above and below an inlay, with the outlets let into it.
  const line=(y:number,z:number,h:number,s:Stuff)=>t.sheet(s,64,4,(u,v)=>{
    const x=mix(-half,half,u), a=Math.PI*(v-.5)
    return [x,b+y+crown(x)+Math.sin(a)*h/2,nose(x)+z+Math.cos(a)*h*.55]
  },{to:back})
  line(-.0695,-.018,.0042,look.bright)
  t.sheet(look.band,64,5,(u,v)=>{ const x=mix(-half,half,u); return [x,b-.071-.036*v+crown(x),nose(x)-.0195+.006*Math.sin(v*Math.PI)] },{to:back,shade:()=>.8})
  line(-.109,-.018,.0042,look.bright)
  if (look.line) line(-.0655,-.0165,.0030,{paint:look.line,rough:.4,glow:-2.6})
  const mid=profile([[-.022,-.110],[-.006,-.120],[.004,-.142],[.0,-.20],[-.02,-.252]]), low=profile([[-.022,-.252],[-.034,-.262],[-.062,-.33],[-.14,-.41],[-.25,-.47]])
  t.sheet(look.face,64,16,(u,v)=>{ const x=mix(-half,half,u), [z,y]=mid(v); return [x,b+y+crown(x),nose(x)+z] },{to:back,shade:(_,v)=>mix(.85,.6,v)})
  if (!square) t.stitch(look.seam,k=>{ const x=mix(-half+.02,half-.02,k), [z,y]=mid(.22); return [x,b+y+crown(x),nose(x)+z+.0004] },()=>[0,.3,1],2*half)
  t.sheet(look.lower,48,14,(u,v)=>{ const x=mix(-half,half,u), [z,y]=low(v); return [x,b+y+crown(x),nose(x)+z] },{to:[0,-.5,1],shade:(_,v)=>mix(.5,.08,v)})

  // Outlets: one by each door, two in the middle.
  const vy=b-.089
  if (look.turbines) {
    for (const s of [-1,1]) vent(t,look,[s*(half-.080),vy-.010,nose(half-.080)-.006],.074,.074,-s*.12,true)
    for (const x of [.150,.245]) vent(t,look,[x*r.wide/.75,vy-.010,nose(x)-.006],.074,.074,0,true)
  } else {
    vent(t,look,[-half+.082,vy-.006,nose(-half+.082)-.008],.095,.034,.12)
    vent(t,look,[half-.082,vy-.006,nose(half-.082)-.008],.095,.034,-.12)
    vent(t,look,[-.062,vy,zf-.011],.108,.030)
    vent(t,look,[.062,vy,zf-.011],.108,.030)
  }
  t.block(gloss(0x15080a),[0,vy,zf-.006],[.012,.012,.006],.003)

  if (look.era==='modern' || look.era==='concept') {
    // Climate: a gloss panel, three knobs and a row of keys.
    t.block(gloss(),[0,b-.166,zf+.004],[.27,.062,.012],.008,turn(-.10,0,0))
    for (const x of [-.099,0,.099]) knob(t,look,[x,b-.164,zf+.010],.0205,-.10)
    for (const x of [-.063,-.036,.036,.063]) {
      t.block(shell(0x17191c,.4),[x,b-.166,zf+.0105],[.020,.013,.005],.002,turn(-.10,0,0))
      t.block(lamp(0xffb26a,.5),[x,b-.166,zf+.0133],[.0075,.0014,.0006],.0002,turn(-.10,0,0))
    }
  } else {
    // A cassette radio over sliding heater levers.
    t.block(shell(0x0c0d0f,.45),[0,b-.150,zf+.002],[.205,.062,.018],.004)
    t.block(gloss(0x101316),[0,b-.139,zf+.0115],[.108,.017,.002],.0008)
    t.block(lamp(0x7dffb0,.85),[.004,b-.139,zf+.0126],[.052,.0062,.0004],.0001)
    t.block(shell(0x050506,.6),[0,b-.163,zf+.0113],[.110,.013,.002],.0008)
    for (const s of [-1,1]) knob(t,look,[s*.078,b-.150,zf+.011],.0125,0,.014)
    for (let i=0;i<6;i++) t.block(shell(0xb9bcc0,.4),[-.045+i*.018,b-.1765,zf+.0112],[.013,.0055,.004],.001)
    t.block(shell(0x0c0d0f,.5),[0,b-.214,zf-.004],[.205,.046,.016],.004)
    for (const [i,c] of [0x3a78ff,0xffffff,0xff3a2a].entries()) {
      t.block(shell(0x030303,.8),[0,b-.200-i*.013,zf+.0045],[.17,.0026,.001],.0004)
      t.block(shell(0xd8d8d4,.35),[-.05+i*.047,b-.200-i*.013,zf+.008],[.008,.009,.008],.002)
      t.block(lamp(c,.4),[.092,b-.200-i*.013,zf+.0046],[.007,.003,.0006],.0002)
    }
  }
  // Glovebox: a shut line and its latch.
  const gx=Math.min(.42,half-.19)
  for (const [x,y,wide,high] of [[gx,-.128,.30,.0022],[gx,-.243,.30,.0022],[gx-.15,-.186,.0022,.116],[gx+.15,-.186,.0022,.116]]) t.block(shell(0x030303,.9),[x,b+y,zf+wrap(gx)-.0005],[wide,high,.004],.0006)
  t.block(look.bright,[gx,b-.142,zf+wrap(gx)+.006],[.05,.009,.006],.003)
  return rest
}

/** The brow over the instruments, open towards the driver. */
function hood(t:Trim, r:Room, look:Look, seat:Seat, zf:number) {
  const b=r.belt, cx=seat.eye.x, square=look.era==='eighties' || look.era==='utility', p=square ? 7 : 3.1
  const arch=(u:number,grow:number):[number,number] => {
    const a=Math.PI*(1-u), c=Math.cos(a), s=Math.sin(a), k=1/Math.pow(Math.pow(Math.abs(c),p)+Math.pow(Math.abs(s),p),1/p)
    return [cx+c*k*(.190+grow),b-.058+s*k*(.124+grow)]
  }
  // Its back sinks into the pad. The front edge rolls over a soft lip.
  const brow=(u:number,z:number,l:number):P=>{
    const sunk=ease(-.06,-.2,z), [x,y]=arch(u,Math.min(0,l))
    return [x,mix(y,Math.min(y,b+.012),sunk*.72)+Math.max(0,l),zf+z]
  }
  const outer=profile([[-.215,-.045],[-.15,-.014],[-.08,.0],[-.01,.004],[.012,.001],[.0165,-.006]]), inner=profile([[.0165,-.006],[.010,-.0135],[-.012,-.016],[-.085,-.018]])
  t.sheet(look.top,44,26,(u,v)=>brow(u,...outer(v)),{to:up})
  t.sheet(look.top,44,14,(u,v)=>brow(u,...inner(v)),{to:down,shade:()=>.45})
  if (!square) t.stitch(look.seam,k=>{ const [x,y]=arch(mix(.06,.94,k),.0012); return [x,y+.0028,zf-.008] },k=>{ const a=Math.PI*(1-k); return [Math.cos(a),Math.sin(a),.2] },.40)
  // The face behind the glass, and the lower rim that meets the column.
  t.shade=.5
  t.sheet(shell(0x0b0c0e,.7),12,4,(u,v)=>[cx+mix(-.186,.186,u),b+mix(-.10,.07,v),zf-.082-.03*v],{to:back})
  t.sheet(look.lower,24,8,(u,v)=>{ const a=v*Math.PI/2; return [cx+mix(-.19,.19,u),b-.094-.022*Math.sin(a),zf-.082+.084*(1-Math.cos(a))+.004*v] },{to:[0,1,.6]})
  t.shade=1
}

/** The front edge of the hood, from its left foot over the head to the right, 0..1. */
export function hoodLip(r:Room, look:Look, seat:Seat, u:number):P {
  const p=look.era==='eighties' || look.era==='utility' ? 7 : 3.1, a=Math.PI*(1-u), c=Math.cos(a), s=Math.sin(a), k=1/Math.pow(Math.pow(Math.abs(c),p)+Math.pow(Math.abs(s),p),1/p)
  return [seat.eye.x+c*k*.1885,r.belt-.058+s*k*.1185,seat.wheel.z-.125+.0165]
}

function console_(t:Trim, r:Room, look:Look, zf:number) {
  const b=r.belt, end=r.post+.24
  const over=profile([[zf-.03,-.245],[zf+.07,-.262],[zf+.20,-.285],[zf+.36,-.292],[end,-.292]])
  t.shade=.75
  t.sheet(look.lower,18,30,(u,v)=>{
    const [z,y]=over(v), a=Math.PI*(1-u), c=Math.cos(a), s=Math.sin(a), k=1/Math.pow(Math.pow(Math.abs(c),6)+Math.pow(Math.abs(s),6),1/6)
    return [.112*c*k,b+y-.20+.20*s*k,z]
  },{to:up})
  t.shade=1
  const lz=zf+.235, ly=b-.288
  t.block(look.era==='modern' ? gloss() : shell(0x101113,.5),[0,ly+.002,lz],[.15,.008,.17],.004)
  // The gear lever: a bellows of soft hide, a stalk and a knob for one hand.
  t.tube(leather(0x141517,.6),k=>[0,ly+.004+.062*k,lz-.012*k],(k)=>{ const q=.043*(1-k)**1.4+.0085+.0022*Math.sin(k*28); return [q,q] },26,20,[0,0,1],false)
  t.tube(look.bright,k=>[0,ly+.064+.035*k,lz-.012-.006*k],.0052,3,12,[0,0,1],false)
  t.tube((u)=>u>.22 && u<.28 ? look.seam : leather(0x111214,.5),k=>[0,ly+.092+.068*k,lz-.018-.008*k],(k)=>{ const q=.0135+.0125*Math.sin(Math.min(1,k*1.15)*Math.PI*.62); return [q,q*1.12] },12,20,[0,0,1])
  t.turn(turn(-Math.PI/2-.1,0,0,[0,ly+.164,lz-.026]),24,[[0,.0125],[.0015,.0125,look.bright],[.0022,.011,look.bright],[.0022,0,gloss(0x9c0d1a)]])
  // Handbrake, and Grandpa's coffee in the holder.
  if (look.era!=='concept') t.tube(leather(0x111214,.55),k=>[.055,ly+.03+.04*k,lz+.30-.19*k],(k)=>[.011+.004*Math.sin(k*Math.PI),.013+.003*Math.sin(k*Math.PI)],10,14)
  const mug=turn(-Math.PI/2,0,0,[-.045,ly-.02,lz+.165])
  t.turn(mug,30,[[0,0],[0,.036,shell(0xf2efe6,.22)],[.088,.039,shell(0xf2efe6,.22)],[.0885,.035,shell(0xf2efe6,.22)],[.074,.034,shell(0xe9e5da,.3)],[.074,0,gloss(0x2a1408)]])
  t.tube(shell(0xf2efe6,.22),k=>[-.045-.037-.022*Math.sin(k*Math.PI),ly+.052-.045*k,lz+.165],.0045,10,10,[0,0,1],false)
  t.block(look.face,[0,ly+.045,lz+.40],[.15,.07,.30],.026)
}

export function doors(t:Trim, r:Room, look:Look, seat:Seat) {
  const {belt:b,wide:w,cowl,post}=r, from=cowl+.05, to=post+.16
  const skin=profile([[.05,-.006],[.022,.011],[-.008,.010],[-.03,-.008],[-.036,-.045],[-.030,-.095],[-.034,-.135],[-.075,-.172],[-.088,-.192],[-.078,-.214],[-.04,-.236],[-.030,-.30],[-.036,-.44],[-.05,-.58]])
  for (const s of [-1,1]) {
    const inward:P=[-s,.2,0]
    t.sheet((_,v)=>v<.31 ? look.top : v<.42 ? look.band : v<.66 ? look.face : look.lower,30,64,(u,v)=>{
      const z=mix(from,to,u), [x,y]=skin(v), near=ease(from+.05,from+.22,z)
      // The armrest rises from the panel a hand's width behind the dash.
      return [s*(w+(x<-.036 ? mix(-.036,x,near) : x)),b+y,z]
    },{to:inward,shade:(_,v)=>mix(1,.25,ease(.5,1,v))})
    if (look.era!=='eighties') t.stitch(look.seam,k=>[s*(w-.0345),b-.024,mix(from+.03,to-.02,k)],()=>[-s,.45,0],to-from)
    t.tube(look.bright,k=>[s*(w-.0315),b-.066,mix(from+.02,to-.03,k)],.0021,16,8,[0,1,0])
    if (look.line) t.tube({paint:look.line,rough:.4,glow:-2.6},k=>[s*(w-.0325),b-.0615,mix(from+.02,to-.03,k)],.0015,16,6,[0,1,0])
    // The pull: a shallow dish and a bright lever.
    const hz=seat.wheel.z+.035
    t.sheet(shell(0x060708,.6),20,10,(u,v)=>{ const a=u*2*Math.PI, k=Math.sin(v*Math.PI/2); return [s*(w-.029+.012*Math.cos(v*Math.PI/2)),b-.093+.022*k*Math.sin(a),hz+.055*k*Math.cos(a)] },{to:[-s,0,0],shade:()=>.6})
    t.tube(look.bright,k=>[s*(w-.040-.006*Math.sin(k*Math.PI)),b-.093+.003*Math.sin(k*Math.PI),hz+.038-.076*k],(k)=>[.0035+.0015*Math.sin(k*Math.PI),.0085],10,12)
    // Window switches on the armrest, or a crank below it.
    if (look.era==='eighties' || look.era==='utility') {
      const crank=turn(0,-s*Math.PI/2,0,[s*(w-.052),b-.27,hz+.16])
      t.turn(crank,20,[[-.02,.012],[.012,.012,look.bright],[.014,0,look.bright]])
      t.tube(look.bright,k=>[s*(w-.066),b-.27+.07*k,hz+.16+.045*k],.0045,4,8)
      t.turn(turn(0,-s*Math.PI/2,0,[s*(w-.066),b-.20,hz+.205]),16,[[0,.011],[.022,.009,shell(0x0c0d0f,.4)],[.025,0,shell(0x0c0d0f,.4)]])
    } else for (let i=0;i<4;i++) t.block(shell(0x1a1c1f,.35),[s*(w-.082+(i%2)*.022),b-.176,hz+.10+(i>>1)*.034],[.017,.008,.024],.0025,turn(.12,0,0))
    // Tweeter in the sail behind the pillar's foot, and the big speaker low down.
    const sail=turn(0,-s*Math.PI/2+s*.5,0,[s*(w-.012),b+.036,from+.135])
    t.turn(sail,26,[[-.012,.0],[-.012,.023,look.top],[.002,.022,look.top],[.0035,.0195,look.bright],[.002,.018,look.bright],[.005,.009,shell(0x1d2023,.5)],[.006,0,shell(0x1d2023,.5)]])
    const loud=turn(0,-s*Math.PI/2,0,[s*(w-.036),b-.37,from+.33])
    t.turn(loud,32,[[-.01,0],[-.01,.082,look.lower],[.003,.08,look.lower],[.0045,.076,look.bright],[.002,.073,look.bright],[.006,.04,shell(0x1d2023,.5)],[.012,0,shell(0x1d2023,.5)]])
  }
}

/** Bolstered seats, for the look over the shoulder and through the mirror. */
export function seats(t:Trim, r:Room, look:Look, seat:Seat) {
  const rest=profile([[.02,0],[.055,.10],[.035,.30],[.07,.46],[.115,.55]]), z=seat.eye.z+.11, x0=Math.abs(seat.eye.x)
  t.sheet((u)=>u>.3 && u<.7 ? look.seat : look.face,26,30,(u,v)=>{
    const x=mix(-.245,.245,u), [d,y]=rest(v), bolster=.062*Math.pow(Math.abs(x/.245),3)*Math.sin(Math.min(1,v*1.25)*Math.PI*.8+.2), narrow=mix(1,.80,v*v)
    return [x0+x*narrow,r.belt-.40+y,z+d-bolster]
  },{to:[0,0,-1]})
  t.sheet((u)=>u>.28 && u<.72 ? look.seat : look.face,26,22,(u,v)=>{
    const x=mix(-.25,.25,u), side=.045*Math.pow(Math.abs(x/.25),3)
    return [x0+x,r.belt-.43+side+.03*v-.05*ease(.85,1,v)*v,z-.02-.47*v]
  },{to:up})
  t.block(look.face,[x0,r.belt+.245,z+.13],[.27,.17,.085],.035,turn(-.1,0,0))
  for (const e of [-.06,.06]) t.tube(look.bright,k=>[x0+e,r.belt+.12+.06*k,z+.118+.006*k],.006,2,8,[0,0,1],false)
  if (r.rear-r.post>.45) {
    const bz=r.post+.72
    t.sheet((u)=>Math.abs(((u*3)%1)-.5)<.36 ? look.seat : look.face,48,18,(u,v)=>[mix(-r.wide+.07,r.wide-.07,u),r.belt-.42+.50*v,bz+.13*v-.02*Math.abs(Math.sin(u*3*Math.PI))],{to:[0,0,-1]})
    for (const x of [-.36,0,.36]) t.block(look.face,[x*r.wide/.75,r.belt+.10,bz+.16],[.22,.13,.07],.03)
  }
}

/** The wheel, drawn about its own axis: X right, Y up, Z towards the driver. */
export function steeringWheel(t:Trim, look:Look, R:number, badge=true) {
  const skin=hide(0x101113), grip=(a:number)=>{ const side=Math.max(Math.cos((a-.42)*1),Math.cos(a-Math.PI+.42)); return ease(.75,.98,side) }
  const old=look.era==='eighties' || look.era==='utility', thick=old ? .0112 : .0158
  const flat=(a:number)=>old ? 1 : 1-.055*ease(.80,.99,-Math.sin(a))
  t.sheet((u)=>{ const a=u*2*Math.PI; return !old && Math.abs(a-Math.PI/2)<.052 ? hide(0xb3121f,.5) : look.era==='utility' ? shell(0x0a0a0b,.35) : skin },112,18,(u,v)=>{
    const a=u*2*Math.PI, q=v*2*Math.PI, g=old ? 0 : grip(a), ru=thick*(1+.16*g), rv=thick*(.86+.22*g), rr=R*flat(a)
    // Finger dents behind the grips.
    const dent=old ? .0009*Math.cos(a*36) : g*.0011*Math.cos(a*58)
    const k=rr+Math.cos(q)*(ru+(Math.sin(q)<0 ? dent : 0))
    return [k*Math.cos(a),k*Math.sin(a),Math.sin(q)*(rv+(Math.sin(q)<0 ? dent : 0))]
  })
  if (!old) t.stitch(look.seam,k=>{ const a=k*2*Math.PI, rr=(R-thick*.985)*flat(a); return [rr*Math.cos(a),rr*Math.sin(a),.0035] },k=>{ const a=k*2*Math.PI; return [-Math.cos(a),-Math.sin(a),.25] },2*Math.PI*R,.0074)
  if (look.era==='utility') {
    // Four thin steel spokes and a horn button.
    for (let i=0;i<4;i++) { const a=Math.PI/4+i*Math.PI/2; t.tube(alloy(0x2a2c2f,.4),k=>[mix(.03,R-.004,k)*Math.cos(a),mix(.03,R-.004,k)*Math.sin(a),-.028*(1-k)**1.5],.0052,8,10,[0,0,1],false) }
    t.turn(turn(0,0,0),36,[[-.06,.032],[-.03,.036,shell(0x0a0a0b,.35)],[-.012,.034,shell(0x0a0a0b,.35)],[-.008,.024,shell(0x0a0a0b,.35)],[-.006,.022,look.bright],[-.002,0,look.bright]])
    return
  }
  // Hub: a cushion, broader above, with its emblem.
  const pad=(u:number,v:number):P => {
    const a=u*2*Math.PI, c=Math.cos(a), s=Math.sin(a), p=old ? 6 : 3, k=1/Math.pow(Math.pow(Math.abs(c),p)+Math.pow(Math.abs(s),p),1/p)
    const w=(old ? .088 : .074)*(1+.10*s), h=old ? .046 : .058, q=Math.sin(v*Math.PI/2)
    return [c*k*w*q,s*k*h*q-.004,.006-.030*Math.pow(1-Math.cos(v*Math.PI/2),1.6)]
  }
  t.sheet(hide(0x121315,.6),44,16,pad,{to:back})
  if (badge) {
    t.turn(turn(0,0,0,[0,.002,.0045]),40,[[0,.0215],[.003,.0205,look.bright],[.0036,.0178,look.bright],[.0028,.017,look.bright],[.0028,0,gloss(0x0b0c0f)]])
    // Three speed bars, the mark on every plate in the game.
    for (let i=0;i<3;i++) t.plate(i===2 ? alloy(0xe03a2a,.25) : look.bright,turn(0,0,0,[-.0082+i*.0068,.002,.0078]),[[-.0044,-.0078],[-.0008,-.0078],[.0044,.0078],[.0008,.0078]],.0012,.0003)
  }
  // Spokes with bright cheeks, and pods of keys under each thumb.
  for (const s of [-1,1]) {
    const y0=old ? .006 : -.004
    t.sheet(skin,14,18,(u,v)=>{
      const x=mix(.055,R-.006,u), q=v*2*Math.PI, h=mix(.030,.021,Math.sin(u*Math.PI))+(u>.8 ? .012*ease(.8,1,u) : 0)
      return [s*x,y0-.004*u+Math.cos(q)*h,-.012+.012*u+Math.sin(q)*.0085]
    })
    if (!old) {
      t.sheet(look.bright,12,8,(u,v)=>{ const x=mix(.074,R-.020,u), y=mix(-.0285,-.0215,v); return [s*x,y0+y+.004*Math.sin(u*Math.PI),-.0035+.012*u+.0035*Math.sin(v*Math.PI)] },{to:back})
      t.block(gloss(0x0a0b0d),[s*.107,y0+.004,.002],[.040,.034,.008],.0045)
      for (const [x,y] of [[-.0115,.008],[0,.008],[.0115,.008],[-.0115,-.006],[0,-.006],[.0115,-.006]]) t.block(shell(0x1c1e22,.35),[s*.107+x,y0+.003+y,.0068],[.0092,.0105,.0036],.0014)
      for (const [x,y,c] of [[-.0115,.008,0xffffff],[.0115,.008,0xffffff],[0,-.006,0xff5a2a]] as const) t.block(lamp(c,.6),[s*.107+x,y0+.003+y,.0088],[.0042,.0011,.0004],.0001)
      // Shift paddles behind the rim.
      const paddle=(x:number,y:number):[number,number]=>[s*x,y]
      const flap=[paddle(-.013,-.021),paddle(.011,-.017),paddle(.018,.021),paddle(-.006,.026)]
      t.plate(shell(0x1d1f22,.46),turn(.08,s*.16,0,[s*.136,.020,-.034]),s>0 ? flap : flap.reverse(),.0034,.0012)
      t.block(shell(0x0a0b0c,.5),[s*.088,.018,-.036],[.03,.022,.012],.004)
    }
  }
  if (!old) for (const s of [-1,1]) t.tube(alloy(0x9aa1aa,.32),through([[s*.016,-.045,-.004],[s*.024,-.095,-.007],[s*.033,-R*.945+.006,-.001]]),()=>[.0085,.0052],12,12,[0,0,1],false)
  t.turn(turn(0,0,0),36,[[-.105,.040],[-.035,.046,shell(0x0c0d0e,.55)],[-.026,.030,shell(0x0c0d0e,.55)]])
}

/** Column shroud and stalks: they stay still behind the wheel. Drawn in the wheel's frame. */
export function column(t:Trim, look:Look, dished=false) {
  t.tube(shell(0x0d0e10,.55),k=>[0,-.004-.014*k,(dished ? -.085 : -.050)-.17*k],()=>[.052,.045],8,22,[0,1,0])
  if (look.era==='utility') { t.tube(look.bright,k=>[-.04-.13*k,.02,-.06],.0045,6,10); return }
  for (const s of [-1,1]) {
    const line=through([[s*.045,.006,-.062],[s*.10,.012,-.058],[s*.165,.014,-.050]])
    t.tube((u,v)=>v>.70 && v<.76 ? look.bright : shell(0x0f1012,.42),line,(k)=>[.0052+.0028*ease(.55,.8,k),.0068+.0044*ease(.55,.8,k)],18,12,[0,1,0])
  }
}

/** An original toy sheep stands on the dash. Its head sits on a spring. */
export function sheepBody(t:Trim) {
  const wool=cloth(0xf3efe4), dark=shell(0x16161a,.6)
  t.sheet(wool,30,22,(u,v)=>{ const a=u*2*Math.PI, e=Math.PI*v, k=1+.075*Math.sin(a*6+Math.floor(v*7)*1.1)*Math.sin(v*22), s=Math.sin(e); return [.0165*s*Math.cos(a)*k,.0305-.0155*Math.cos(e)*k,.0235*s*Math.sin(a)*k] })
  for (const x of [-.008,.008]) for (const z of [-.012,.012]) t.tube(dark,k=>[x,.018*(1-k),z],.0026,3,8,[0,0,1])
  t.tube(wool,k=>[0,.034,.024+.007*k],(k)=>[.0052*(1-.4*k),.0052*(1-.4*k)],4,10)
}
export function sheepHead(t:Trim) {
  const wool=cloth(0xf3efe4), dark=shell(0x16161a,.6)
  t.tube(dark,k=>[0,-.0035*k,-.018*k],(k)=>{ const q=.0086-.0022*k; return [q*.86,q] },8,18)
  t.sheet(wool,20,10,(u,v)=>{ const a=u*2*Math.PI, e=v*Math.PI*.56, k=1+.10*Math.sin(a*5)*Math.sin(v*9); return [.0098*Math.sin(e)*Math.cos(a)*k,.0035+.0088*Math.cos(e)*k,.0005+.0094*Math.sin(e)*Math.sin(a)*k] },{to:up})
  for (const s of [-1,1]) {
    t.tube(dark,k=>[s*(.007+.0095*k),.0015-.003*k,-.001],(k)=>[.0022*(1-.5*k),.0042*Math.sin(.4+k*2.2)],6,10,[0,0,1])
    t.turn(turn(0,Math.PI+s*.45,0,[s*.0052,.0016,-.0098]),14,[[0,.0025],[.0012,.0018,shell(0xffffff,.2)],[.0014,.0011,shell(0xffffff,.2)],[.0016,0,gloss(0x050505)]])
  }
}
