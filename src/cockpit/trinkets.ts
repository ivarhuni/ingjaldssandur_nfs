import * as T from 'three'
import type { Car } from '../types'
import type { Bench } from './bench'
import { cage, put, shift, turn } from './dash-parts'
import { Pendulum, type Alive } from './motion'
import type { Prints } from './prints'
import { alloy, chrome, cloth, ease, enamel, gloss, knit, leather, mix, printed, shell, through, Trim, type P, type Stuff } from './trim'

// What hangs from the mirror. No two machines have the same, and all of it is
// home-made or found: a mitten, a bell off the ram, a fish carved from
// driftwood. Drawn about the hook: X right, Y up, Z to the driver.

type Draw=(t:Trim, prints:Prints, foot:number)=>void
const string=(t:Trim, long:number, stuff:Stuff=cloth(0xe9e2d0), r=.0011)=>t.tube(stuff,k=>[.0012*Math.sin(k*5),-long*k,0],r,8,6,[0,0,1])
const ball=(t:Trim, stuff:Stuff|((u:number,v:number)=>Stuff), at:P, r:P, nu=26, nv=18)=>t.sheet(stuff,nu,nv,(u,v)=>{ const a=u*2*Math.PI, e=v*Math.PI, s=Math.sin(e); return [at[0]+r[0]*s*Math.sin(a),at[1]+r[1]*Math.cos(e),at[2]+r[2]*s*Math.cos(a)] })
/** A flat shape, cut from felt or wood: its outline in millimetres, thick deep. */
const cut=(t:Trim, stuff:Stuff, at:T.Matrix4, outline:readonly (readonly [number,number])[], thick:number)=>t.plate(stuff,at,outline.map(([x,y])=>[x/1000,y/1000] as const),thick/1000,.0009)

const pieces:Record<string,Draw>={
  /** A small red tractor in felt, sewn by somebody who knows the real one. */
  tractor(t,_,y) {
    const red=knit(0xc8161c), dark=knit(0x202226), at=(x:number,h:number,z=0):P=>[x/1000,y+h/1000,z/1000]
    t.block(red,at(-9,-22),[.030,.014,.016],.004); t.block(red,at(12,-16),[.018,.026,.018],.0045); t.block(red,at(11,-1),[.024,.004,.022],.0018)
    for (const x of [3,19]) t.tube(alloy(0xc6ccd3,.3),k=>at(x,-14+13*k,7),.0009,3,6,[0,0,1])
    t.tube(dark,k=>at(-15,-15+13*k),.0013,3,8,[0,0,1])
    for (const [x,h,r] of [[14,-29,.0125],[-16,-34,.0078]] as const) for (const z of [-9,9]) { t.turn(new T.Matrix4().setPosition(...at(x,h,z)),26,[[-.0035,r*.86],[-.0028,r,dark],[.0028,r,dark],[.0035,r*.86,dark],[.0035,r*.50,dark],[.0042,r*.48,knit(0xf0ead8)],[.0042,0,knit(0xf0ead8)]]) }
  },
  /** A blue fish in enamel. */
  fish(t,_,y) {
    const at=shift(new T.Matrix4(),0,y-.030), body=enamel(0x1ba7bd,.14), belly=enamel(0xf2f6f2,.16), fin=enamel(0xff7a2a,.16)
    t.sheet((u)=>Math.cos(u*2*Math.PI)<-.25 ? belly : body,24,30,(u,v)=>{ const a=u*2*Math.PI, h=.0145*Math.sin(Math.PI*v**.82)**.8+.0022*v; return put(at,mix(-.026,.020,v),Math.cos(a)*h,Math.sin(a)*h*.55) })
    cut(t,fin,shift(at,.026,0,0),[[-7,0],[9,12],[5,0],[9,-12]],3.4)
    cut(t,fin,shift(at,-.002,.014,0),[[-8,-2],[8,-2],[6,7],[-2,8]],2.8)
    for (const s of [-1,1]) t.turn(turn(0,s>0 ? 0 : Math.PI,0,put(at,-.015,.003,s*.0052)),16,[[0,.0040],[.0014,.0036,belly],[.0016,.0022,gloss(0x07080a)],[.0020,0,gloss(0x07080a)]])
    t.tube(chrome(),k=>[0,y-.012+.007*Math.sin(k*2*Math.PI),.0035*Math.cos(k*2*Math.PI)],.0007,14,6,[1,0,0],false)
  },
  /** One mitten. The other is always lost. */
  mitten(t,prints,y) {
    const wool=printed(prints.paint(160,200,(g,w,h)=>{
      g.fillStyle='#6a4a31'; g.fillRect(-3,-3,w+6,h+6)
      const dot=(x:number,row:number,c:string)=>{ g.fillStyle=c; g.beginPath(); g.moveTo(x*8+1,row*8); g.lineTo(x*8+4,row*8+4); g.lineTo(x*8+7,row*8); g.lineTo(x*8+7,row*8+4); g.lineTo(x*8+4,row*8+8.5); g.lineTo(x*8+1,row*8+4); g.fill() }
      for (let j=0;j<25;j++) for (let i=0;i<20;i++) {
        const m=i%10, d=Math.abs(m-4.5), light=j>8 && j<18 && (d+Math.abs(j-13)<4.6 && d+Math.abs(j-13)>2.4 || d+Math.abs(j-13)<1.2), stripe=j===6 || j===20
        dot(i,j,light ? '#f3ead6' : stripe ? '#d9a24a' : (i+j)%2 ? '#7a573b' : '#6f4e35')
      }
    }),.96), cuff=knit(0xf0e6d0)
    t.sheet(wool,26,18,(u,v)=>{ const a=u*2*Math.PI, w=.0150*Math.sqrt(1-Math.max(0,(v-.45)/.56)**2.6)+.0003, d=.0066*Math.sqrt(1-Math.max(0,(v-.45)/.56)**2.6)+.0003; return [w*Math.sin(a),y-.016-.034*v,d*Math.cos(a)] })
    t.tube(knit(0x71503a),through([[.010,y-.024,0],[.0195,y-.030,.001],[.0215,y-.039,.001]]),k=>[.0052*(1-.25*k),.0050*(1-.25*k)],10,12,[0,0,1])
    t.sheet(cuff,40,6,(u,v)=>{ const a=u*2*Math.PI, rib=1+.05*Math.cos(a*20); return [.0148*rib*Math.sin(a),y-.004-.0135*v,.0075*rib*Math.cos(a)] },{to:[0,0,1]})
  },
  /** First over Heiðin, long ago. */
  medal(t,prints,y) {
    for (const s of [-1,1]) t.sheet(u=>u<.28 ? cloth(0x123f8f) : u<.40 ? cloth(0xf4f2ea) : u<.60 ? cloth(0xc8202a) : u<.72 ? cloth(0xf4f2ea) : cloth(0x123f8f),25,4,(u,v)=>[s*mix(.0105,.001,v)+mix(-.0055,.0055,u),y+.010-.026*v,s*.0008],{to:[0,0,1]})
    const gold=alloy(0xe8b84a,.20), at=shift(new T.Matrix4(),0,y-.034)
    t.turn(at,48,[[-.0024,.0190],[-.0018,.0200,gold],[.0018,.0200,gold],[.0026,.0188,gold],[.0018,.0165,gold],[.0018,0,gold]])
    t.turn(at.clone().multiply(new T.Matrix4().makeRotationY(Math.PI)),40,[[.0022,.0188],[.0022,0,gold]])
    t.card(printed(prints.paint(120,120,(g,w)=>{ g.fillStyle='#d9a23a'; g.fillRect(-3,-3,w+6,w+6); g.fillStyle='#7a4d0c'; g.font='800 92px "Barlow Condensed","Helvetica Neue",Arial,sans-serif'; g.textAlign='center'; g.textBaseline='middle'; g.fillText('1',w/2,w*.55); for (let i=0;i<7;i++) for (const s of [-1,1]) { g.save(); g.translate(w/2,w/2); g.rotate(s*(.6+i*.28)); g.beginPath(); g.ellipse(0,w*.40,4,9,.5*s,0,7); g.fill(); g.restore() } }),.3),shift(at,0,0,.0021),.031,.031,true)
  },
  /** A helmet the size of an egg. */
  helmet(t,_,y) {
    const c:P=[0,y-.030,0], white=enamel(0xf4f2ea,.10), red=enamel(0xd21d28,.10), blue=enamel(0x1d4fa8,.10)
    t.sheet((u,v)=>{ const x=Math.abs(((u+.5)%1)-.5); return v>.42 && v<.68 && (u<.19 || u>.81) ? gloss(0x0c1420,.04) : v<.60 && x>.44 ? red : v>.70 && v<.80 ? blue : white },48,28,(u,v)=>{ const a=u*2*Math.PI, e=.02+v*Math.PI*.80, s=Math.sin(e), front=Math.cos(a), low=ease(.55,.85,v); return [c[0]+.0190*s*Math.sin(a),c[1]+.0195*Math.cos(e),c[2]+(.0215+.0045*low*Math.max(0,front))*s*front] })
    t.tube(shell(0x101113,.7),k=>[c[0]+.0112*Math.sin(k*2*Math.PI),c[1]-.0160,c[2]+.0128*Math.cos(k*2*Math.PI)],.0022,30,8,[0,1,0],false)
  },
  /** A jumper for nobody, knitted to try the pattern. */
  jumper(t,prints,y) {
    const wool=printed(prints.paint(224,208,(g,w,h)=>{
      g.fillStyle='#55585c'; g.fillRect(-3,-3,w+6,h+6)
      for (let j=0;j<26;j++) for (let i=0;i<28;i++) {
        const m=i%7, yoke=j>1 && j<12, a=yoke && (Math.abs(m-3)===(j-2)%5 || j===3 || j===11), b=yoke && !a && (m+j)%3===0, foot=j>21 && (i+j)%2===0
        g.fillStyle=a ? '#f4ecd8' : b ? '#26282b' : foot ? '#f4ecd8' : (i+j)%2 ? '#63666b' : '#5b5e63'
        g.beginPath(); g.moveTo(i*8+1,j*8); g.lineTo(i*8+4,j*8+4); g.lineTo(i*8+7,j*8); g.lineTo(i*8+7,j*8+4.5); g.lineTo(i*8+4,j*8+8.5); g.lineTo(i*8+1,j*8+4.5); g.fill()
      }
    }),.96), sleeve=knit(0x5f6267)
    t.sheet(wool,24,12,(u,v)=>{ const a=u*2*Math.PI, w=mix(.0085,.0165,ease(0,.32,v)); return [w*Math.sin(a),y-.010-.036*v,mix(.0050,.0068,v)*Math.cos(a)] })
    for (const s of [-1,1]) t.tube(sleeve,through([[s*.009,y-.0135,0],[s*.0185,y-.0205,0],[s*.0235,y-.0345,.001]]),k=>[mix(.0056,.0038,k),mix(.0050,.0036,k)],12,12,[0,0,1])
    t.tube(knit(0xf0e6d0),k=>[.0074*Math.sin(k*2*Math.PI),y-.0095,.0044*Math.cos(k*2*Math.PI)],.0020,24,8,[0,1,0],false)
    // It hangs on a twig.
    t.tube(leather(0x6d4a2c,.8),through([[-.020,y-.0125,-.001],[0,y-.0060,0],[.020,y-.0125,-.001]]),.0011,12,6,[0,0,1])
  },
  /** The sun out of the drawing, sawn from a board and painted. */
  sun(t,_,y) {
    const at=shift(new T.Matrix4(),0,y-.030), yellow=enamel(0xffbf1f,.38), deep=enamel(0xff9416,.38)
    for (let i=0;i<10;i++) { const a=i*Math.PI/5; cut(t,i%2 ? deep : yellow,at.clone().multiply(new T.Matrix4().makeRotationZ(a)),[[-5,14],[5,14],[0,26]],3.2) }
    t.turn(at,40,[[-.0030,.0150],[-.0024,.0165,yellow],[.0024,.0165,yellow],[.0032,.0152,yellow],[.0034,0,yellow]])
    for (const s of [-1,1]) t.turn(shift(at,s*.0056,.0035,.0034),12,[[0,.0019],[.0005,.0016,shell(0x3a2208,.5)],[.0006,0,shell(0x3a2208,.5)]])
    t.tube(shell(0xb3380f,.5),k=>put(at,mix(-.0078,.0078,k),-.0035-.0048*Math.sin(k*Math.PI),.0036),.0009,16,6,[0,0,1])
  },
  /** The bell of a ram that always came home. */
  bell(t,_,y) {
    const brass=alloy(0xc99a3c,.24), dull=alloy(0x8a6a2c,.42), at=turn(-Math.PI/2,0,0,[0,y-.048,0])
    t.turn(at,40,[[.006,.0165],[0,.0195,brass],[.0035,.0182,brass],[.014,.0150,brass],[.026,.0136,brass],[.0325,.0100,brass],[.0350,.0045,brass],[.0360,0,brass]])
    t.turn(at,40,[[.0365,0],[.030,.0085,dull],[.010,.0135,dull],[.002,.0178,dull]].map((c,i)=>i ? c : [c[0],c[1]]) as never)
    t.tube(brass,k=>[.0050*Math.sin(k*Math.PI*2),y-.0095+.0045*Math.cos(k*Math.PI*2),0],.0014,18,8,[0,0,1],false)
    ball(t,dull,[0,y-.050,0],[.0048,.0048,.0048],16,10)
    t.sheet(leather(0x5a3318,.7),4,10,(u,v)=>[mix(-.0045,.0045,u),y+.004-.013*v,.0022*Math.sin(v*3)],{to:[0,0,1]})
  },
  /** A climber's ring with a knot in orange rope. */
  ring(t,_,y) {
    const blue=alloy(0x2f7fe0,.26), steel=alloy(0xd5dbe2,.2), a=(k:number):P=>{ const q=k*2*Math.PI, w=mix(.0105,.0135,.5-.5*Math.cos(q)); return [w*Math.sin(q),y-.026+.0215*Math.cos(q),0] }
    t.tube(blue,k=>a(mix(.10,.74,k)),.0026,34,10,[0,0,1])
    t.tube(steel,k=>a(mix(.75,1.09,k)),.0019,16,8,[0,0,1])
    t.tube(steel,k=>a(mix(.80,.95,k)),.0040,10,12,[0,0,1])
    const rope:Stuff={ paint:0xff7a1c, rough:.9, skin:'woven', deep:1 }
    t.tube(rope,through([[-.004,y-.046,.003],[.0085,y-.052,.004],[.0090,y-.062,-.003],[-.0085,y-.060,-.003],[-.0095,y-.050,.004],[.0040,y-.048,.0045],[.0060,y-.066,.003],[.0020,y-.082,.001]],.6),.0031,54,10,[0,0,1])
    t.tube(rope,through([[-.004,y-.046,.003],[0,y-.0465,0],[.004,y-.046,-.003]]),.0031,8,10,[0,0,1])
    t.tube(rope,through([[-.002,y-.060,.002],[-.0055,y-.074,.002],[-.0070,y-.084,.001]]),.0031,8,10,[0,0,1])
  },
  /** Lunch: three silver herring by the tail. */
  herring(t,_,y) {
    for (const [i,[x,lean,z]] of ([[-.010,.20,-.001],[.010,-.22,-.002],[0,0,.004]] as const).entries()) {
      const at=turn(0,.15*(i-1),lean,[x*.25,y,z]), back=enamel(0x2b5d80,.16), side=alloy(0xdde5ea,.20)
      t.sheet((u)=>Math.sin(u*2*Math.PI)>.35 ? back : side,18,26,(u,v)=>{ const a=u*2*Math.PI, h=.0082*Math.sin(Math.PI*Math.min(1,v*.94+.06))**.75; return put(at,Math.sin(a)*h,-.010-.040*v,Math.cos(a)*h*.55) })
      cut(t,back,shift(at,0,-.006,0),[[-7,7],[0,2],[7,7],[1.5,-6],[-1.5,-6]],1.6)
      for (const s of [-1,1]) t.turn(turn(0,s*.9,0,put(at,s*.0028,-.0440,.0024)),10,[[0,.0018],[.0006,.0014,gloss(0x07080a)],[.0007,0,gloss(0x07080a)]])
    }
  },
  /** The tag from the ear of number 135. */
  tag(t,prints,y) {
    const at=shift(new T.Matrix4(),0,y-.030)
    cut(t,shell(0xffc42a,.42),at,[[-15,-16],[15,-16],[15,8],[6,19],[-6,19],[-15,8]],2.6)
    t.card(printed(prints.paint(160,104,(g,w,h)=>{ g.fillStyle='#f6bb22'; g.fillRect(-3,-3,w+6,h+6); g.fillStyle='#1c1710'; g.font='800 98px "Barlow Condensed","Helvetica Neue",Arial,sans-serif'; g.textAlign='center'; g.textBaseline='middle'; g.fillText('135',w/2,h*.55) }),.45),shift(at,0,-.004,.0014),.027,.0176)
    t.turn(shift(at,0,.0125,.0012),20,[[0,.0040],[.0010,.0036,alloy()],[.0012,.0018,alloy()],[.0002,.0015,shell(0x050505)]])
  },
  /** A whistle: one long blast and everybody goes. */
  whistle(t,_,y) {
    const c:P=[-.004,y-.030,0], brass=chrome(0xe2c46a,.12)
    t.turn(new T.Matrix4().setPosition(...c),36,[[-.0070,.0105],[-.0062,.0118,brass],[.0062,.0118,brass],[.0070,.0105,brass],[.0070,0,brass]])
    t.block(brass,[c[0]+.017,c[1]+.0075,0],[.026,.0085,.0115],.0014); t.block(shell(0x050505),[c[0]+.0065,c[1]+.0120,0],[.0060,.0016,.0085],.0003)
    ball(t,leather(0xb98a52,.8),[c[0]+.004,c[1]+.0085,0],[.0036,.0036,.0036],12,8)
    t.tube(cloth(0xc8202a),through([[0,y,0],[-.012,y-.006,0],[-.0135,y-.018,0]]),.0016,12,8,[0,0,1])
  },
  /** Two dice out of plush, and always a six. */
  dice(t,_,y) {
    const plush:Stuff={ paint:0xf6f2ea, rough:.98, skin:'velour', deep:1 }, dot=shell(0x15161a,.9), faces:readonly (readonly (readonly [number,number])[])[]=[[[-1,-1],[-1,0],[-1,1],[1,-1],[1,0],[1,1]],[[-1,-1],[0,0],[1,1]],[[-1,-1],[1,-1],[1,1],[-1,1],[0,0]]]
    for (const [x,h,yaw,roll] of [[-.0125,-.034,.42,.12],[.0145,-.052,-.52,-.18]] as const) {
      const at=turn(0,yaw,roll,[x,y+h,0]), a=.0132
      t.tube(cloth(0x1d1e22),k=>[x*k,mix(y,y+h+a,k),0],.0011,6,6,[0,0,1])
      t.block(plush,put(at,0,0,0),[2*a,2*a,2*a],.0042,at.clone().setPosition(0,0,0),4)
      faces.forEach((list,f)=>{ const side=at.clone().multiply(new T.Matrix4().makeRotationY([0,Math.PI/2,-Math.PI/2][f])); for (const [px,py] of list) t.turn(shift(side,px*a*.50,py*a*.50,a),14,[[-.0004,.0026],[.0006,.0022,dot],[.0007,0,dot]]) })
    }
  },
  /** The wheel of a blower that has done its last race. */
  turbine(t,_,y) {
    const at=shift(new T.Matrix4(),0,y-.032), steel=alloy(0xd2d8de,.18), gold=alloy(0xd9a441,.2)
    t.turn(at,40,[[-.0060,0],[-.0050,.0195,steel],[-.0036,.0200,steel],[-.0020,.0110,steel],[.0060,.0052,steel],[.0095,.0046,gold],[.0100,0,gold]])
    for (let i=0;i<11;i++) { const a=i*2*Math.PI/11; t.sheet(steel,6,6,(u,v)=>{ const r=mix(.0050,mix(.0192,.0125,v),u), q=a+.55*v*(1-.3*u); return put(at,r*Math.cos(q),r*Math.sin(q),mix(-.0036,.0078,v)) },{to:[0,0,1]}); t.sheet(steel,6,6,(u,v)=>{ const r=mix(.0050,mix(.0192,.0125,v),u), q=a+.55*v*(1-.3*u)+.02; return put(at,r*Math.cos(q),r*Math.sin(q),mix(-.0036,.0078,v)-.0004) },{to:[0,0,-1]}) }
    t.tube(steel,k=>[.0205*Math.sin(k*2*Math.PI),y-.032+.0205*Math.cos(k*2*Math.PI),0],.0010,40,6,[0,0,1],false)
  },
  /** A chain with a wooden handle: pull, and the whole valley hears it. */
  chain(t,_,y) {
    const gold=chrome(0xf0c14a,.12)
    for (let i=0;i<9;i++) t.tube(gold,k=>{ const q=k*2*Math.PI, a=.0026*Math.sin(q), b=.0046*Math.cos(q); return i%2 ? [a,y+.030-i*.0072+b,0] : [0,y+.030-i*.0072+b,a] },.0009,16,6,i%2 ? [0,0,1] : [1,0,0],false)
    t.tube(leather(0x8a5228,.5),k=>[mix(-.020,.020,k),y-.036-.003*Math.sin(k*Math.PI),0],k=>[.0052+.0016*Math.sin(k*Math.PI),.0052+.0016*Math.sin(k*Math.PI)],16,16,[0,1,0])
    for (const s of [-1,1]) t.tube(gold,through([[0,y-.030,0],[s*.012,y-.030,0],[s*.0165,y-.036,0]]),.0014,10,8,[0,0,1])
    for (const s of [-1,1]) t.turn(turn(0,s*Math.PI/2,0,[s*.0200,y-.036,0]),18,[[-.001,.0062],[.0020,.0058,gold],[.0030,.0034,gold],[.0032,0,gold]])
  },
}
const chosen:Partial<Record<Car['id'],[name:keyof typeof pieces, cord:number, stuff?:Stuff]>>={
  cx30:['tractor',.036], cx3:['fish',.040,chrome()], volvo:['mitten',.034,cloth(0xb98a52)], lancer:['medal',.022,cloth(0x123f8f)], legacy01:['helmet',.036,cloth(0xd21d28)], legacy03:['jumper',.030], corolla:['sun',.030,cloth(0xd62a20)],
  rover:['bell',.034,leather(0x5a3318,.7)], toggi:['ring',.018,cloth(0xff7a1c)], lundi:['herring',.034],
  massey:['tag',.026,cloth(0x3a3c40)], 'massey-rally':['whistle',.026,cloth(0xc8202a)], 'massey-rod':['dice',.012,cloth(0x1d1e22)], 'massey-super':['turbine',.030,chrome()], 'massey-max':['chain',.030,chrome(0xf0c14a,.12)],
}

/** Hangs this machine's own trinket at a place. size is 1 for one five centimetres tall. */
export function trinket(bench:Bench, id:Car['id'], at:T.Vector3, size=1, yaw=-.22):Alive|undefined {
  const choice=chosen[id]
  if (!choice) return
  const [name,cord,stuff]=choice, hold=new T.Group(), group=new T.Group()
  hold.position.copy(at)
  hold.rotation.y=yaw
  hold.scale.setScalar(size)
  bench.root.add(hold)
  hold.add(group)
  bench.add('Trinket',t=>{ string(t,cord,stuff); pieces[name](t,bench.prints,-cord) },group,'moving')
  return new Pendulum(group,.12+cord)
}
export { cage }
