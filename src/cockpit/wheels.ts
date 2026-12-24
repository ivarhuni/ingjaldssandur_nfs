import type { Look } from './road'
import { put, shift, turn } from './dash-parts'
import { alloy, cloth, ease, enamel, gloss, hide, lamp, mix, shell, through, Trim, type P, type Stuff } from './trim'

// Steering wheels with a character of their own: a rally wheel, the big soft
// one of the nineties, a puffin, and one to work with. All are drawn about
// their own axis: X right, Y up, Z to the driver, the rim R from it.

/** The rim. stuff may change round it: a is the angle from the right hand up, 0..2 pi. */
function rim(t:Trim, R:number, thick:number, stuff:(a:number)=>Stuff, dents=58, swell=.12) {
  t.sheet(u=>stuff(u*2*Math.PI),112,18,(u,v)=>{
    const a=u*2*Math.PI, q=v*2*Math.PI, g=ease(.70,.97,Math.max(Math.cos(a-.42),Math.cos(a-Math.PI+.42))), k=thick*(1+swell*g), behind=Math.sin(q)<0 ? .0010*Math.cos(a*dents) : 0
    const r=R+Math.cos(q)*(k+behind)
    return [r*Math.cos(a),r*Math.sin(a),Math.sin(q)*(k*.98+behind)]
  })
}
const mark=(a:number, wide:number)=>Math.abs(a-Math.PI/2)<wide
/** The three speed bars that every plate in the game carries. */
function bars(t:Trim, x:number, y:number, z:number, s:number, stuff:Stuff, last:Stuff) {
  for (let i=0;i<3;i++) t.plate(i===2 ? last : stuff,turn(0,0,0,[x+(-.0082+i*.0068)*s,y,z]),[[-.0044*s,-.0078*s],[-.0008*s,-.0078*s],[.0044*s,.0078*s],[.0008*s,.0078*s]],.0012,.0003)
}

/** Suede, a deep dish, three drilled spokes and a horn one can hit with a glove. */
export function rallyWheel(t:Trim, R:number, top:number, horn:number, seam:Stuff) {
  const suede:Stuff={ paint:0x17181b, rough:.96, skin:'velour', deep:.7 }, black=alloy(0x24272c,.38), bolt=alloy(0xd5dae0,.2), deep=-.044
  rim(t,R,.0152,a=>mark(a,.062) ? cloth(top) : suede)
  t.stitch(seam,k=>{ const a=k*2*Math.PI, r=R-.0151; return [r*Math.cos(a),r*Math.sin(a),.0032] },k=>{ const a=k*2*Math.PI; return [-Math.cos(a),-Math.sin(a),.25] },2*Math.PI*R,.0078)
  // Each spoke is a flat bar with windows cut in it.
  for (const a of [.06,Math.PI-.06,Math.PI*1.5]) {
    const c=Math.cos(a), s=Math.sin(a), at=(r:number, w:number):P=>[c*r-s*w,s*r+c*w,deep*(1-ease(.10,.92,(r-.03)/(R-.03)))]
    const wide=(k:number)=>mix(.0215,.0125,k)
    for (const e of [-1,1]) t.tube(black,k=>at(mix(.034,R-.004,k),e*wide(k)),()=>[.0040,.0026],18,10,[0,0,1],false)
    for (const k of [.04,.34,.62,.93]) t.tube(black,q=>at(mix(.034,R-.004,k),mix(-1,1,q)*wide(k)),()=>[.0052,.0024],6,10,[0,0,1],false)
  }
  // A ring with six bolts carries it all.
  t.turn(turn(0,0,0),44,[[-.105,.036],[deep-.012,.040,shell(0x0c0d0e,.55)],[deep-.004,.0440,black],[deep+.0020,.0430,black],[deep+.0024,.0290,black]])
  for (let i=0;i<6;i++) { const a=i*Math.PI/3+.52; t.turn(turn(0,0,0,[.0360*Math.cos(a),.0360*Math.sin(a),deep+.0020]),6,[[0,.0034],[.0024,.0034,bolt],[.0028,0,bolt]]) }
  t.turn(turn(0,0,0),40,[[deep+.002,.0285],[deep+.010,.0280,shell(0x0b0c0d,.4)],[deep+.0125,.0250,shell(0x0b0c0d,.4)],[deep+.0125,.0235,enamel(horn,.2)],[deep+.0165,.0200,enamel(horn,.2)],[deep+.0175,0,enamel(horn,.2)]])
  bars(t,0,0,deep+.0180,1.15,gloss(0xffffff,.2),gloss(0x111111,.2))
}

/** A great soft pad with a fold round it, and four spokes that grow out of it. */
export function bagWheel(t:Trim, look:Look, R:number, coat:Stuff, core=0x1a1b1e) {
  const skin=hide(core,.5)
  rim(t,R,.0150,()=>skin,52,.14)
  const pad=(grow:number, z:number)=>(u:number,v:number):P=>{
    const a=u*2*Math.PI, c=Math.cos(a), s=Math.sin(a), p=4.2, k=1/Math.pow(Math.pow(Math.abs(c),p)+Math.pow(Math.abs(s),p),1/p), q=Math.sin(v*Math.PI/2)
    const w=(.079+grow)*(1+.13*s), h=.062+grow
    return [c*k*w*q,s*k*h*q-.008,z-.026*Math.pow(1-Math.cos(v*Math.PI/2),1.7)]
  }
  t.sheet(coat,52,18,pad(0,.012),{to:[0,0,1]})
  // The line where it would open.
  const fold=pad(-.010,.0128)
  t.tube(shell(0x050506,.8),k=>{ const p=fold(k,.985); return [p[0],p[1],p[2]+.0125] },()=>[.0011,.0007],72,6,[0,0,1],false)
  for (const s of [-1,1]) for (const [a,wide,low] of [[.10,.027,0],[-.78,.018,1]] as const) {
    const c=Math.cos(a)*s, q=Math.sin(a)
    t.sheet(coat,16,18,(u,v)=>{ const r=mix(low ? .058 : .066,R-.005,u), e=v*2*Math.PI, h=mix(wide,wide*.72,Math.sin(u*Math.PI))+(u>.8 ? .010*ease(.8,1,u) : 0), y=Math.cos(e)*h; return [c*r-q*y*s,q*r+Math.abs(c)*y-.004,-.014+.013*u+Math.sin(e)*.0085] })
  }
  // Two horn pushes with a little trumpet's worth of white on them.
  for (const s of [-1,1]) { t.block(shell(0x232529,.4),[s*.0585,-.004,.0040],[.016,.030,.006],.003); t.block(lamp(0xe8e8e4,.18),[s*.0585,-.004,.0073],[.006,.0016,.0005],.0002) }
  t.turn(turn(0,0,0,[0,.010,.0095]),40,[[0,.0185],[.0028,.0178,look.bright],[.0034,.0152,look.bright],[.0026,.0145,look.bright],[.0026,0,gloss(0x0b0c0f)]])
  bars(t,0,.010,.0128,.86,alloy(0xd5dbe2,.2),alloy(0xe03a2a,.25))
  t.turn(turn(0,0,0),36,[[-.105,.040],[-.035,.048,shell(0x0c0d0e,.55)],[-.022,.032,shell(0x0c0d0e,.55)]])
}

/** The puffin holds the wheel in its wings, and looks at who is driving. */
export function puffinWheel(t:Trim, R:number) {
  const black=gloss(0x15181d,.28), white=gloss(0xf6f3ea,.24), orange=gloss(0xff6a1c,.22), yellow=gloss(0xffc72a,.22), slate=gloss(0x4b6076,.24)
  const grip:Stuff={ paint:0xf0ede4, rough:.46, skin:'hide', deep:.6 }, hold:Stuff={ paint:0xe85a1a, rough:.50, skin:'hide', deep:.8 }
  rim(t,R,.0158,a=>Math.max(Math.cos(a-.30),Math.cos(a-Math.PI+.30))>.86 ? hold : mark(a,.05) ? { paint:0x15181d, rough:.4 } : grip,58,.14)
  // Wings for spokes: three feathers each, spread out to the rim.
  for (const s of [-1,1]) for (const [i,a] of [.20,-.12,-.44].entries()) {
    const c=Math.cos(a)*s, q=Math.sin(a)
    t.sheet(i===2 ? slate : black,18,14,(u,v)=>{ const r=mix(.030,R-.004,u), e=v*2*Math.PI, h=mix(.024,.012,u)*(1-.15*i); const y=Math.cos(e)*h; return [c*r-q*y*s,q*r+Math.abs(c)*y,-.024+.022*u-.004*i+Math.sin(e)*.0062] })
  }
  // The head: black crown and nape, white cheeks.
  const r0=.056, face=(a:number, e:number, grow=0):P=>[(r0+grow)*Math.sin(e)*Math.cos(a),(r0+grow)*Math.sin(e)*Math.sin(a)*.97,-.030+(r0+grow)*.86*Math.cos(e)]
  t.sheet((u,v)=>{ const [x,y]=face(u*2*Math.PI,v*Math.PI*.56); return y>.030-Math.abs(x)*.42+.006*Math.cos(x*60) || Math.abs(x)<.0085 && y>.012 ? black : white },64,30,(u,v)=>face(u*2*Math.PI,v*Math.PI*.56),{to:[0,0,1]})
  // The beak in its Sunday colours: a blue root, a yellow line, orange to the tip.
  const beak=(k:number):readonly [number,number]=>[mix(.0135,.0035,ease(0,1,k)),mix(.0230,.0055,k**1.3)], z0=.006
  t.sheet((_,v)=>v<.30 ? slate : v<.40 ? yellow : v<.62 ? orange : v<.70 ? yellow : orange,28,30,(u,v)=>{ const a=u*2*Math.PI, k=Math.min(1,v*1.02), [w,h]=beak(k), c=Math.cos(a), s=Math.sin(a), shut=v>.985 ? .2 : 1; return [w*shut*Math.sign(c)*Math.abs(c)**.75,-.006-.010*k*k+h*shut*s,z0+.050*k-.014*k*Math.max(0,-s)] })
  t.tube(shell(0x2a1206,.5),k=>[Math.sin(mix(-1,1,k))*.0148,-.0085-.006*(1-Math.abs(2*k-1)),z0+.004+.040*(1-Math.abs(2*k-1))],.0009,24,6,[0,1,0],false)
  // Eyes in orange rings, with the small blue flag that puffins wear over them.
  for (const s of [-1,1]) {
    const p=face(Math.PI/2-s*.98,.60,.0004), eye=turn(-.42,s*.46,0,p)
    t.turn(eye,28,[[-.002,.0105],[.0010,.0100,orange],[.0020,.0082,orange],[.0020,.0076,white],[.0034,.0066,white],[.0040,.0050,gloss(0x07080a,.05)],[.0052,.0030,gloss(0x07080a,.05)],[.0056,0,gloss(0x07080a,.05)]])
    t.turn(shift(eye,-s*.0016,.0020,.0052),10,[[0,.0013],[.0004,.0009,lamp(0xffffff,.7)],[.0005,0,lamp(0xffffff,.7)]])
    t.plate(slate,shift(eye,0,.0118,.0008),[[-.0052,-.0022],[.0052,-.0022],[0,.0062]],.0016,.0005)
  }
  t.turn(turn(0,0,0),36,[[-.105,.036],[-.050,.044,shell(0x0c0d0e,.55)],[-.030,.030,shell(0x0c0d0e,.55)]])
}

/** Thick rubber on steel, with a knob to spin it round with one hand. */
export function workWheel(t:Trim, R:number, colour:number) {
  const rubber:Stuff={ paint:0x131416, rough:.72, skin:'moulded', deep:1 }, coat=enamel(colour,.3)
  rim(t,R,.0148,a=>mark(a,.09) ? shell(colour,.45) : rubber,40,.05)
  for (const a of [.10,Math.PI-.10,Math.PI*1.5]) {
    const c=Math.cos(a), s=Math.sin(a)
    for (const e of [-1,1]) t.tube(coat,k=>{ const r=mix(.036,R-.006,k), w=e*mix(.015,.010,k); return [c*r-s*w,s*r+c*w,-.040*(1-k)**1.5] },.0046,14,10,[0,0,1],false)
    for (const at of [.30,.56]) { const r=mix(.036,R-.006,at), z=-.040*(1-at)**1.5; t.tube(coat,k=>{ const w=mix(-1,1,k)*mix(.015,.010,at); return [c*r-s*w,s*r+c*w,z] },.0040,4,8,[0,0,1],false) }
  }
  t.turn(turn(0,0,0),40,[[-.085,.032],[-.046,.043,shell(0x101113,.5)],[-.022,.043,shell(0x101113,.5)],[-.016,.037,coat],[-.012,.030,coat],[-.0105,0,coat]])
  bars(t,0,0,-.0100,1.3,shell(0x111214,.4),shell(0xb3121f,.4))
  // The spinner stands on the rim where the left hand is not.
  const knob=turn(0,0,0,[R*Math.cos(3.98),R*Math.sin(3.98),.012])
  t.turn(knob,26,[[0,.0075],[.012,.0070,alloy(0xc6ccd3,.24)],[.014,.0150,shell(colour,.3)],[.022,.0175,shell(colour,.3)],[.032,.0140,shell(colour,.3)],[.036,0,shell(colour,.3)]])
  t.block(alloy(0xc6ccd3,.24),put(knob,0,0,-.002),[.018,.026,.010],.003)
}
export { through }
