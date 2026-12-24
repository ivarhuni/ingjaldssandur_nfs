import * as T from 'three'
import { tr } from '../i18n'
import { face, type Paint, type Prints } from './prints'
import { alloy, cloth, enamel, gloss, lamp, leather, mix, printed, shell, through, Trim, type P, type Stuff } from './trim'

// Pieces that dashes are made of. A frame has X to the right, Y up and Z
// towards the driver; its origin lies on the face the piece is let into.

export const turn=(x:number,y:number,z:number,at:P=[0,0,0]) => new T.Matrix4().makeRotationFromEuler(new T.Euler(x,y,z,'YXZ')).setPosition(...at)
export const shift=(m:T.Matrix4,x:number,y:number,z=0)=>m.clone().multiply(new T.Matrix4().makeTranslation(x,y,z))
const spun=(m:T.Matrix4)=>m.clone().setPosition(0,0,0)
export const put=(m:T.Matrix4,x:number,y:number,z:number):P=>{ const v=new T.Vector3(x,y,z).applyMatrix4(m); return [v.x,v.y,v.z] }
export const facing=(m:T.Matrix4,x=0,y=0,z=1):P=>{ const v=new T.Vector3(x,y,z).transformDirection(m); return [v.x,v.y,v.z] }
const dark=shell(0x07080a,.7)
/** A block in a frame. */
export const box=(t:Trim, stuff:Stuff, m:T.Matrix4, at:P, size:P, radius?:number)=>t.block(stuff,put(m,...at),size,radius,spun(m))

/** A hole with a crate of slats in it, and a frame that stands proud. */
export function crate(t:Trim, m:T.Matrix4, w:number, h:number, stuff:Stuff, across=5, down=4, lip=.005) {
  const was=t.shade
  t.shade=was*.4
  t.sheet(dark,4,2,(u,v)=>put(m,mix(-w/2,w/2,u),mix(-h/2,h/2,v),-.024),{to:facing(m)})
  for (const s of [-1,1]) {
    t.sheet(dark,2,2,(u,v)=>put(m,s*w/2,mix(-h/2,h/2,v),mix(-.024,.002,u)),{to:facing(m,-s,0,0)})
    t.sheet(dark,4,2,(u,v)=>put(m,mix(-w/2,w/2,u),s*h/2,mix(-.024,.002,v)),{to:facing(m,0,-s,0)})
  }
  t.shade=was
  for (let i=1;i<across;i++) box(t,stuff,m,[-w/2+w*i/across,0,-.007],[.0022,h,.014],.0008)
  for (let i=1;i<down;i++) box(t,stuff,m,[0,-h/2+h*i/down,-.006],[w,.0022,.016],.0008)
  for (const s of [-1,1]) { box(t,stuff,m,[s*(w/2+lip*.5),0,.001],[lip,h+2*lip,.008],.0016); box(t,stuff,m,[0,s*(h/2+lip*.5),.001],[w+2*lip,lip,.008],.0016) }
}

/** A key that rocks, with a lit line. */
export function rocker(t:Trim, m:T.Matrix4, w:number, h:number, light=0xffb26a) {
  box(t,shell(0x050506,.5),m,[0,0,-.001],[w+.003,h+.003,.004],.001)
  box(t,shell(0x1b1d20,.42),m,[0,h*.22,.0035],[w,h*.52,.007],.0018)
  box(t,shell(0x1b1d20,.42),m,[0,-h*.24,.0022],[w,h*.46,.006],.0018)
  box(t,lamp(light,.55),m,[0,h*.24,.0072],[w*.42,.0014,.0006],.0002)
}

/** A steel toggle, up or down, with a red guard over it if it matters. */
export function toggle(t:Trim, m:T.Matrix4, up:boolean, guard?:number, size=1) {
  const s=size
  t.turn(m,6,[[0,.0078*s],[.0030*s,.0078*s,alloy(0xd8dde3,.24)],[.0034*s,.0058*s,alloy(0xd8dde3,.24)]])
  t.turn(m,18,[[.0030*s,.0056*s],[.0075*s,.0052*s,alloy(0xb9bfc7,.25)],[.0082*s,.0030*s,alloy(0xb9bfc7,.25)]])
  const q=up ? 1 : -1
  t.tube(alloy(0xe6eaee,.16),k=>put(m,0,q*.0130*s*k,.0070*s+.0165*s*k),(k)=>[mix(.0021,.0036,k)*s,mix(.0021,.0036,k)*s],6,12)
  if (guard) for (const x of [-1,1]) box(t,enamel(guard),m,[x*.0098*s,.002*s,.010*s],[.0020*s,.026*s,.022*s],.0012)
}

/** A push button in a ring. */
export function button(t:Trim, m:T.Matrix4, r:number, colour:number, glow=0) {
  t.turn(m,30,[[0,r*1.32],[.0035,r*1.28,alloy(0xc7cdd4,.24)],[.0045,r*1.10,alloy(0xc7cdd4,.24)],[.0025,r*1.04,dark],[.0025,r,dark]])
  t.turn(m,30,[[.0020,r],[.0085,r*.97,{...gloss(colour,.2),glow}],[.0105,r*.80,{...gloss(colour,.2),glow}],[.0098,0,{...gloss(colour,.2),glow}]])
}

/** A wide old knob with a line on it. */
export function dialKnob(t:Trim, m:T.Matrix4, r:number, stuff:Stuff=shell(0x101113,.45), at=0) {
  t.turn(m,30,[[0,r*1.1],[.004,r*1.1,stuff],[.006,r*.96,stuff],[.018,r*.86,stuff],[.020,r*.74,stuff],[.019,0,stuff]])
  const c=Math.cos(at), s=Math.sin(at)
  t.block(lamp(0xffffff,.4),put(m,s*r*.52,c*r*.52,.0202),[.0018,r*.55,.0008],.0003,spun(m).multiply(new T.Matrix4().makeRotationZ(-at)))
}

const note='M9 3L20 1V16A3.6 3.2 0 1 1 17.6 13V6L11.4 7.2V19A3.6 3.2 0 1 1 9 16Z'
/** A radio with a tape halfway in, and a band that hops while it plays. */
export function tapeDeck(t:Trim, prints:Prints, m:T.Matrix4, w=.186, h=.054) {
  box(t,shell(0x0d0e10,.42),m,[0,0,0],[w,h,.016],.0032)
  box(t,alloy(0x8e959d,.35),m,[0,h*.5-.003,.0083],[w-.010,.0012,.0008],.0003)
  // The tape shows its label and one eye.
  box(t,shell(0x030304,.6),m,[0,-h*.02,.0080],[.108,.0175,.0014],.0008)
  box(t,shell(0xd9d2c0,.4),m,[0,-h*.02,.0135],[.100,.0125,.026],.0016)
  t.card(printed(prints.paint(320,40,(g,W,H)=>{
    g.fillStyle='#efe6d0'; g.fillRect(0,0,W,H)
    ;['#e2572b','#f0a52b','#3f8f5a','#2f6fb0'].forEach((c,i)=>{ g.fillStyle=c; g.fillRect(0,H*.62+i*4,W,4) })
    g.fillStyle='#1c1c20'; g.save(); g.translate(16,3); g.scale(.95,.95); g.fill(new Path2D(note)); g.restore()
    g.font='italic 700 24px '+face; g.textBaseline='middle'; g.fillText(tr('Summer songs','Sumarlögin'),52,14)
  }),.45),shift(m,0,-h*.02,.0266),.096,.0112)
  // Green numbers, and the hops of the music.
  t.card(printed(prints.paint(160,40,(g,W,H)=>{ g.fillStyle='#04110a'; g.fillRect(0,0,W,H); g.fillStyle='#6dffa8'; g.font='700 34px '+face; g.textBaseline='middle'; g.fillText('FM 93,5',12,H*.54) }),.15,1.6),shift(m,-.022,h*.30,.0084),.052,.012)
  for (let i=0;i<7;i++) box(t,lamp(i<5 ? 0x6dffa8 : 0xff6a3a,.8),m,[.016+i*.0052,h*.30-.005+.0011*(3+((i*5)%4)),.0084],[.0034,.0022*(3+((i*5)%4))*.9,.0006],.0002)
  for (const s of [-1,1]) dialKnob(t,shift(m,s*(w/2-.019),h*.06,.008),.0128,shell(0x17181b,.4),s*.7)
  for (let i=0;i<5;i++) box(t,shell(i===4 ? 0xb23a24 : 0xb9bcc0,.4),m,[-.040+i*.020,-h*.36,.0095],[.0155,.0068,.0060],.0014)
}

/** A clock with hands, at ten past ten. */
export function clock(t:Trim, prints:Prints, m:T.Matrix4, r:number, ring:Stuff=shell(0x141517,.4), ground='#0f0f10', ink='#fff3dc') {
  t.card(printed(prints.paint(176,176,(g,w)=>{
    const R=w/2
    g.fillStyle=ground; g.fillRect(-3,-3,w+6,w+6); g.strokeStyle=ink
    for (let i=0;i<60;i++) { const a=i*Math.PI/30, long=i%5===0; g.lineWidth=long ? 5 : 1.6; g.beginPath(); g.moveTo(R+Math.sin(a)*R*.92,R-Math.cos(a)*R*.92); g.lineTo(R+Math.sin(a)*R*(long ? .74 : .85),R-Math.cos(a)*R*(long ? .74 : .85)); g.stroke() }
  }),.5,.55),shift(m,0,0,.0008),2*r,2*r,true)
  t.turn(m,44,[[0,r*1.12],[.0065,r*1.10,ring],[.0078,r*1.04,ring],[.0060,r*.985,ring],[.0012,r*.97,dark]])
  for (const [a,long,w] of [[-1.05,.52,.055],[1.05,.76,.040]] as const) t.plate({paint:0xfff0d0,rough:.4,glow:.2},shift(m,0,0,.0030).multiply(new T.Matrix4().makeRotationZ(-a)),[[-r*w*.5,r*long],[-r*w,-r*.14],[r*w,-r*.14],[r*w*.5,r*long]],.0008,.0002)
  t.turn(shift(m,0,0,.0030),16,[[0,r*.09],[.002,r*.08,shell(0x16171a,.4)],[.0022,0,shell(0x16171a,.4)]])
}

/** A thermos in tartan with its cup on, foot at the origin of the frame, standing along Y. */
export function thermos(t:Trim, prints:Prints, m:T.Matrix4, h:number) {
  const up=m.clone().multiply(new T.Matrix4().makeRotationX(-Math.PI/2)), r=h*.165, tartan=prints.paint(256,128,(g,w,hh)=>{
    g.fillStyle='#b3202a'; g.fillRect(-3,-3,w+6,hh+6)
    const band=(at:number,wide:number,c:string,over:boolean)=>{ g.globalAlpha=.62; g.fillStyle=c; if (over) g.fillRect(-3,at,w+6,wide); else g.fillRect(at,-3,wide,hh+6); g.globalAlpha=1 }
    for (let i=0;i<4;i++) { band(i*64+8,22,'#12324f',false); band(i*64+17,3,'#f2d14a',false); band(i*64+44,3,'#f4efe2',false) }
    for (let i=0;i<2;i++) { band(i*64+8,22,'#12324f',true); band(i*64+17,3,'#f2d14a',true); band(i*64+44,3,'#f4efe2',true) }
  }), steel=alloy(0xcfd5db,.2), cup=enamel(0xf0ece0)
  t.turn(up,36,[[0,0],[0,r*.96,steel],[h*.05,r,steel],[h*.052,r*.98,steel]])
  t.sheet(printed(tartan,.35),36,2,(u,v)=>{ const a=u*2*Math.PI; return put(m,Math.sin(a)*r*.985,mix(h*.05,h*.66,v),Math.cos(a)*r*.985) })
  t.turn(up,36,[[h*.655,r*.99],[h*.68,r,steel],[h*.70,r*.90,steel],[h*.72,r*.86,cup],[h*.94,r*.78,cup],[h*.985,r*.66,cup],[h,0,cup]])
  t.tube(cup,k=>put(m,r*(.80+.52*Math.sin(k*Math.PI)),mix(h*.74,h*.92,k),0),r*.11,14,10,[0,0,1],false)
}

/** What a child sees out of the window, in wax crayon. */
const drawn:Paint=(g,w,h)=>{
  g.fillStyle='#fbf8ee'; g.fillRect(-3,-3,w+6,h+6)
  let seed=7
  const r=()=>(seed=(seed*16807)%2147483647)/2147483647-.5
  g.lineCap=g.lineJoin='round'
  const wax=(c:string,wide:number,points:readonly (readonly [number,number])[])=>{ for (let k=0;k<3;k++) { g.globalAlpha=.55; g.strokeStyle=c; g.lineWidth=wide*(.7+.3*k); g.beginPath(); points.forEach(([x,y],i)=>{ const X=x*w+r()*3.5, Y=y*h+r()*3.5; if (i) g.lineTo(X,Y); else g.moveTo(X,Y) }); g.stroke() } g.globalAlpha=1 }
  const scrub=(c:string,x0:number,y0:number,x1:number,y1:number,n:number,wide=5)=>wax(c,wide,Array.from({length:n*2},(_,i)=>[i%2 ? x1 : x0,mix(y0,y1,i/(n*2-1))] as const))
  scrub('#58a8e8',.03,.05,.97,.22,5,4)
  wax('#2f7f3f',6,[[.02,.52],[.22,.26],[.44,.50],[.68,.24],[.98,.52]])
  scrub('#5cb04a',.03,.70,.97,.95,9,6)
  // The sun laughs.
  wax('#ffc21c',9,Array.from({length:14},(_,i)=>[.85+.055*Math.cos(i*.48),.17+.075*Math.sin(i*.48)] as const))
  for (let i=0;i<8;i++) wax('#ffc21c',4,[[.85+.08*Math.cos(i*.78),.17+.11*Math.sin(i*.78)],[.85+.12*Math.cos(i*.78),.17+.165*Math.sin(i*.78)]])
  // A white house with a green roof.
  wax('#3a3a40',4,[[.10,.78],[.10,.52],[.34,.52],[.34,.78],[.10,.78]]); scrub('#2f9a4c',.09,.50,.35,.40,4,6); wax('#2f9a4c',6,[[.07,.52],[.15,.38],[.29,.38],[.37,.52]])
  wax('#4a78c8',5,[[.16,.60],[.21,.60],[.21,.67],[.16,.67],[.16,.60]]); wax('#7a4a2c',5,[[.26,.78],[.26,.62],[.31,.62],[.31,.78]])
  // The red tractor, the best thing on the sheet.
  scrub('#e0261f',.52,.56,.76,.70,6,7); scrub('#e0261f',.66,.42,.76,.56,3,6)
  for (const [x,q] of [[.55,.060],[.74,.095]] as const) wax('#26262c',8,Array.from({length:15},(_,i)=>[x+q*Math.cos(i*.45),.76+q*1.35*Math.sin(i*.45)] as const))
  wax('#26262c',5,[[.57,.56],[.57,.42]]); wax('#8a8a92',4,[[.57,.40],[.60,.34],[.58,.28]])
  // A sheep like a cloud.
  wax('#9aa0a8',4,Array.from({length:18},(_,i)=>[.905+.045*Math.cos(i*.36)*(1+.2*(i%2)),.66+.055*Math.sin(i*.36)*(1+.2*(i%2))] as const)); wax('#26262c',4,[[.885,.72],[.885,.79]]); wax('#26262c',4,[[.925,.72],[.925,.79]])
}
/** The drawing, taped up by its corners. */
export function drawing(t:Trim, prints:Prints, m:T.Matrix4, w:number) {
  const h=w*.74, print=printed(prints.paint(384,284,drawn),.8)
  // Paper never lies quite flat.
  t.sheet(print,10,8,(u,v)=>put(m,mix(-w/2,w/2,u),mix(-h/2,h/2,v),.0012+.0045*Math.abs(2*u-1)**3*(1-v)+.0010*Math.sin(u*9)),{to:facing(m)})
  for (const [x,y,a] of [[-1,1,.7],[1,1,-.75]] as const) t.block({paint:0xe9d9a0,rough:.35},put(m,x*w*.485,y*h*.475,.0028),[.026,.0095,.0006],.0002,spun(m).multiply(new T.Matrix4().makeRotationZ(a)))
}

/** A licence to fish in the river, in its plastic sleeve. */
export function licence(t:Trim, prints:Prints, m:T.Matrix4, w:number) {
  const h=w*.63
  box(t,gloss(0xdfe8ea,.1),m,[0,0,0],[w+.006,h+.006,.0016],.0006)
  t.card(printed(prints.paint(288,182,(g,W,H)=>{
    g.fillStyle='#eef3ea'; g.fillRect(0,0,W,H); g.fillStyle='#1d5f8a'; g.fillRect(0,0,W,44)
    g.fillStyle='#fff'; g.font='800 32px '+face; g.textBaseline='middle'; g.fillText(tr('FISHING LICENCE','VEIÐILEYFI'),14,24)
    g.fillStyle='#24303a'; g.font='600 24px '+face; g.fillText(tr('River Áin','Áin'),14,66); g.fillStyle='#93a4ac'; for (let i=0;i<3;i++) g.fillRect(14,92+i*20,104-i*18,6)
    // A trout.
    g.fillStyle='#d98a4a'; g.beginPath(); g.ellipse(196,112,62,23,-.12,0,7); g.fill(); g.beginPath(); g.moveTo(246,106); g.lineTo(280,82); g.lineTo(276,132); g.fill()
    g.fillStyle='#8a4a22'; for (let i=0;i<8;i++) { g.beginPath(); g.arc(160+i*10,104+((i*7)%14),3,0,7); g.fill() } g.fillStyle='#10161a'; g.beginPath(); g.arc(150,114,4,0,7); g.fill()
    g.strokeStyle='#c4322a'; g.lineWidth=4; g.beginPath(); g.arc(48,150,20,0,7); g.stroke()
  }),.25),shift(m,0,0,.0010),w,h)
}

/** A tube of the cage, with a sleeve of foam where a head could meet it. */
export function cage(t:Trim, points:readonly P[], stuff:Stuff, r=.019, foam?:readonly [number,number]) {
  const line=through(points,.35)
  t.tube(stuff,line,r,Math.max(10,points.length*9),16,[0,0,1],false)
  if (foam) t.tube(shell(0x111215,.85),k=>line(mix(foam[0],foam[1],k)),(k)=>{ const e=Math.min(1,Math.min(k,1-k)*16); return [r+.013*e,r+.013*e] },20,16,[0,0,1],false)
}

/** A row of rivets or screws along a line. */
export function rivets(t:Trim, line:(k:number)=>P, face:P, count:number, r=.0036, stuff:Stuff=alloy(0xb8bec5,.35)) {
  const n=new T.Vector3(...face).normalize(), q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),n)
  for (let i=0;i<count;i++) t.turn(new T.Matrix4().makeRotationFromQuaternion(q).setPosition(...line((i+.5)/count)),12,[[0,r],[r*.40,r*.82,stuff],[r*.62,r*.40,stuff],[r*.66,0,stuff]])
}

/** A handle to hold on to, between two feet. */
export function grab(t:Trim, a:P, b:P, out:P, stuff:Stuff, r=.0085) {
  const o=(k:number):P=>[mix(a[0],b[0],k)+out[0],mix(a[1],b[1],k)+out[1],mix(a[2],b[2],k)+out[2]]
  t.tube(stuff,through([a,o(.08),o(.2),o(.5),o(.8),o(.92),b],.5),r,34,14,[0,1,.2])
}
export { leather, cloth }
