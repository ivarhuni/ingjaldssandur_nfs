import { Matrix4 } from 'three'
import { Kit, type ItemModel } from './item-models'
import type { Cut, Forge, Point, Spot } from './item-models/forge'
import { eyelet } from './item-models/fittings'
import { stock as s, type Paint } from './item-models/paints'
import { balloonTractor, drone, droneBlades, farm, horseshoe, tractorEgg, upright, waffleHearts, woodenRam, yarnOf, yoke } from './item-farm-models'

// The ten farm jokes as they stand on the road and hang over it, in metres,
// +Y up, noses to -Z. item-farm-show.ts puts them where the race has them.

const rnd=(i:number)=>{const x=Math.sin(i*113.7+5.1)*43758.5453;return x-Math.floor(x)}

/** Half a shell with a toothed edge, its hollow down and yellow, radius about r: a hat, or what is left on the road. */
function shell(f:Forge, r:number) {
  const teeth=f.near ? 11 : 6
  upright(f,[0,0,0],()=>{
    const n=f.near ? 9 : 4
    f.turn(Array.from({length:n+1},(_,i)=>{const a=Math.PI/2*(i/n);return [r*1.12*Math.sin(a),i===n ? 0 : r*Math.cos(a)**.9,farm.wrapFilm] as Cut}),{sides:f.near ? 26 : 9,wear:0})
    f.turn(Array.from({length:n+1},(_,i)=>{const a=Math.PI/2*(1-i/n);return [r*1.06*Math.sin(a)-.005*r,i ? r*.94*Math.cos(a)**.9 : 0,farm.yolk] as Cut}),{sides:f.near ? 20 : 8,wear:0})
    f.around(teeth,()=>f.at([r*.985,0,0],()=>f.at([0,0,0],()=>f.plate([[-r*.27,.02*r],[r*.27,.02*r],[0,-r*.30]],r*.05,farm.wrapFilm,{bevel:r*.01}),[Math.PI/2,Math.PI/2,0])))
  })
}

/** The tractor that comes out of the egg: hardly a metre long, all wheels and eyes, with the shell for a hat. */
function chick(f:Forge) {
  const wheel=(x:number,z:number,R:number,w:number)=>f.at([x,R,z],()=>f.at([0,0,0],()=>f.turn([[-w,0],[-w,R*.36,s.cream],[-w*.7,R*.66,s.cream],[-w,R*.72,s.rubber],[-w*.9,R*.95,s.rubber],[-w*.5,R,s.rubber],[w*.5,R,s.rubber],[w*.9,R*.95,s.rubber],[w,R*.72,s.rubber],[w*.7,R*.66,s.cream],[w,R*.36,s.cream],[w,0,s.cream]],{sides:f.near ? 26 : 10}),[0,Math.PI/2,0]))
  // Soft round bonnet, soft round rump.
  f.at([0,.46,-.26],()=>f.turn([[-.36,0],[-.35,.13,farm.massey],[-.30,.205,farm.massey],[-.05,.235,farm.massey],[.20,.235,farm.massey],[.26,.20,farm.massey],[.28,0,farm.massey]],{sides:f.near ? 28 : 10}))
  f.block([0,.50,.20],[.46,.34,.46],farm.massey,{bevel:.07,fillet:.09})
  for(const x of [-1,1]){
    wheel(x*.38,.24,.36,.115)
    wheel(x*.29,-.42,.20,.075)
    f.at([x*.38,.40,.24],()=>f.at([0,0,0],()=>f.turn([[-.13,.38],[-.13,.42,farm.massey],[.13,.42,farm.massey],[.13,.38,farm.massey],[-.13,.38,farm.massey]],{from:.05,to:Math.PI*.86,sides:22}),[0,Math.PI/2,0]))
    // Eyes for lamps, wide open.
    f.at([x*.115,.60,-.545],()=>{f.ball(.108,s.paper,{steps:f.near ? 9 : 4});f.at([x*.012,.012,-.066],()=>f.ball(.056,s.dark,{steps:f.near ? 7 : 3}));f.at([x*.034,.045,-.108],()=>f.ball(.017,s.core,{steps:4}))})
    f.at([x*.115,.725,-.555],()=>f.block([0,0,0],[.13,.024,.05],s.ink,{bevel:.008}),[0,0,x*-.25])
  }
  if(f.near)f.tube([[-.105,.395,-.590],[-.04,.360,-.615],[.04,.360,-.615],[.105,.395,-.590]],.014,s.ink,{smooth:true})
  // A stack, a steering wheel, and a roof on posts: nobody drives without one.
  f.rod([.15,.62,-.20],[.15,.92,-.20],.030,s.iron)
  for(const x of [-1,1])for(const z of [.02,.40])f.rod([x*.20,.62,z],[x*.19,.98,z],.020,s.steel)
  f.block([0,1.0,.21],[.50,.05,.50],farm.massey,{bevel:.018,fillet:.06})
  f.at([.03,1.01,.19],()=>shell(f,.33),[.10,.3,-.14])
}

/** A wet patch about one metre in radius: thick, dark and shining, with a round lip and drops thrown out of it. */
function puddle(f:Forge) {
  const round=f.near ? 48 : 20, out=f.near ? 9 : 4
  const reach=(a:number)=>.86+.15*Math.sin(3*a+.4)+.10*Math.sin(5*a+1.9)+.05*Math.sin(11*a+.7)
  f.drape(round,out,(i,j)=>{
    const a=i*2*Math.PI/round, t=(j/out)**.8, r=t*reach(a), x=r*Math.cos(a), z=r*Math.sin(a)
    return [x,.006+Math.sqrt(1-t**5)*(.040+.016*Math.sin(5.1*x+1)*Math.cos(6.3*z)),z]
  },()=>farm.muck,{out:-1})
  // What flew furthest lies in long drops that point away from the middle.
  for(let i=0;i<(f.near ? 22 : 7);i++){
    const a=i*2.4, r=reach(a)+.10+.42*rnd(i+60), s=.035+.075*rnd(i)
    f.at([r*Math.cos(a),.004,r*Math.sin(a)],()=>f.within(new Matrix4().makeScale(s*(1.6+1.2*rnd(i+9)),s*.42,s),()=>f.ball(1,farm.muck,{steps:f.near ? 8 : 4})),[0,-a,0])
  }
  if(f.near)for(let i=0;i<16;i++)f.at([(rnd(i)-.5)*1.3,.050,(rnd(i+20)-.5)*1.3],()=>f.block([0,0,0],[.09+.10*rnd(i+4),.006,.008],s.stubble,{bevel:.001}),[.25*(rnd(i+7)-.5),6.3*rnd(i+3),.3*(rnd(i+5)-.5)])
}
/** One lump of it in the air, about .12 across. */
const lump=(f:Forge)=>{f.turn([[-.11,0],[-.07,.042,farm.muck],[0,.060,farm.muck],[.055,.044,farm.muck],[.085,0,farm.muck]],{wear:0,sides:8});f.at([.035,.02,-.02],()=>f.ball(.034,farm.crust,{steps:4}))}

const ironR=2.55
/** One half of the iron the size of a shed; hearts on the inside, a handle to the rear. up: the lid. */
function ironHalf(f:Forge, up:boolean) {
  const e=up ? 1 : -1, R=ironR
  upright(f,[0,0,0],()=>{
    const cuts:Cut[]=[[0,0],[0,R*.965,s.iron],[e*.05,R,s.iron],[e*.20,R*1.01,s.iron],[e*.30,R*.95,s.iron],[e*.38,R*.70,s.iron],[e*.40,0,s.iron]]
    f.turn(up ? cuts : cuts.map(([z,r],i)=>[z,r,i ? s.iron : 0] as Cut).reverse().map((c,i)=>[c[0],c[1],i ? s.iron : 0] as Cut),{sides:f.near ? 60 : 18})
    f.at([0,0,e*.40],()=>waffleHearts(f,R*.74,.07,s.steel,s.iron,false),up ? [0,0,0] : [Math.PI,0,0])
    f.at([0,0,-e*.01],()=>waffleHearts(f,R*.86,.06,s.steel,s.bright,true),up ? [Math.PI,0,0] : [0,0,0])
    // The handle a giant holds it by, and a ring to hang it up with.
    f.at([0,-R*.98,e*.15],()=>f.facing([0,0,0],[0,-1,0],()=>f.turn([[0,.13],[.30,.10,s.steel],[.34,.17,s.brass],[.42,.17,s.brass],[.44,.15,s.ash],[1.20,.19,s.ash],[1.62,.15,s.ash],[1.70,.10,s.ash],[1.72,0,s.ash]],{sides:f.near ? 26 : 9})))
    if(f.near){
      for(let i=0;i<22;i++){const a=i*Math.PI/11;f.at([R*.90*Math.cos(a),R*.90*Math.sin(a),e*.335],()=>f.at([0,0,0],()=>f.bolt(.045,s.steel),up ? [0,0,0] : [Math.PI,0,0]))}
      for(const x of [-1,1])f.block([x*.42,R*.98,e*.12],[.22,.34,.20],s.steel,{bevel:.02})
    }
  })
}
/** What the car wears afterwards: five hearts from bumper to bumper, cream and jam. */
function bakedCar(f:Forge) {
  f.at([0,.10,0],()=>f.within(new Matrix4().makeScale(1,1,1.16),()=>f.at([0,0,0],()=>waffleHearts(f,1.92,.20,farm.batter,farm.baked),[-Math.PI/2,0,0])))
  upright(f,[0,.26,.15],()=>{
    const n=f.near ? 30 : 10
    f.turn([[0,.60],[.05,.66,farm.whipped],[.14,.60,farm.whipped],[.20,.50,farm.whipped],[.22,.52,farm.whipped],[.32,.42,farm.whipped],[.38,.30,farm.whipped],[.41,.31,farm.whipped],[.50,.18,farm.whipped],[.60,.05,farm.whipped],[.66,0,farm.whipped]],{sides:n,wear:0})
    f.at([0,0,.60],()=>f.ball(.13,farm.jam,{steps:f.near ? 9 : 4}))
  })
  for(let i=0;i<5;i++){const a=.6+i*1.257, r=1.0+.18*rnd(i);upright(f,[r*Math.cos(a),.20,r*Math.sin(a)*1.16],()=>f.turn([[0,.26],[.03,.27+.06*rnd(i+4),farm.jam],[.065,.18,farm.jam],[.075,0,farm.jam]],{wear:0,sides:f.near ? 18 : 8}))}
}

/** The drone from the pad, grown up: 2.2 m between its blades. */
const bigDrone=(f:Forge)=>{
  drone(f,.95)
  upright(f,[0,-.24,0],()=>f.turn([[-.34,0],[-.34,.10,s.steel],[-.06,.12,s.steel],[0,.16,s.steel]]))
  if(f.near){
    for(const x of [-1,1]){f.tube([[x*.30,-.12,-.42],[x*.42,-.52,-.46],[x*.42,-.55,.46],[x*.30,-.12,.42]],.026,s.zinc,{smooth:true})}
    f.facing([0,-.18,-.34],[0,-.3,-1],()=>f.turn([[-.05,.09],[.05,.10,s.ink],[.07,.085,s.ink],[.055,.07,s.glass],[.055,0,s.glass]]))
  }
}
/** Its magnet and one metre of rope above it, hanging from the origin. */
const bigMagnet=(f:Forge)=>{
  horseshoe(f,.92)
  f.at([0,.13,0],()=>eyelet(f,.11,.030,s.steel))
  if(f.near)for(const x of [-1,1])f.at([x*.57,-.45,0],()=>f.block([0,0,.188],[.22,.26,.012],s.cream,{bevel:.003}))
}
const rope=(f:Forge)=>f.at([0,0,0],()=>f.turn([[0,.021],[0,.022,s.braid],[1,.022,s.braid],[1,.021,s.braid]],{sides:f.near ? 9 : 5,wear:0}),[-Math.PI/2,0,0])

/** Grandfather's umbrella, open: 1.5 m in radius about its stick, the stick along -Y from the top. */
function openUmbrella(f:Forge) {
  const R=1.5, ribs=8, n=f.near ? 9 : 4, m=f.near ? 5 : 2
  const point=(a:number,t:number):Point=>{
    // Between two ribs the cloth hangs in.
    const w=a/(2*Math.PI)*ribs, sag=Math.abs(w-Math.round(w))*2
    const r=R*Math.sin(t*1.22)/Math.sin(1.22)*(1-.075*sag*t), y=-.70*(1-Math.cos(t*1.22))/(1-Math.cos(1.22))+.085*sag*t*t
    return [r*Math.cos(a),y,r*Math.sin(a)]
  }
  f.drape(ribs*m,n,(i,j)=>point(i*2*Math.PI/(ribs*m),j/n),i=>(i/m|0)%2 ? farm.clothPale : farm.cloth,{inside:.012,out:-1})
  for(let g=0;g<ribs;g++){
    const a=g*2*Math.PI/ribs, line=Array.from({length:7},(_,i)=>{const q=point(a,.04+.96*i/6);return [q[0],q[1]-.022,q[2]] as Point})
    f.tube(line,.013,s.steel,{sides:5,smooth:f.near})
    const tip=point(a,1)
    f.at(tip,()=>f.ball(.030,s.brass,{steps:4}))
    if(f.near)f.tube([[0,-.86,0],[line[3][0]*.9,line[3][1]-.02,line[3][2]*.9]],.009,s.steel,{sides:5})
  }
  upright(f,[0,0,0],()=>f.turn([[-2.1,0],[-2.1,.028,s.ash],[-.02,.028,s.ash],[.0,.070,s.brass],[.06,.040,s.brass],[.20,.012,s.brass],[.22,0,s.brass]]))
  f.tube([[0,-2.05,0],[0,-2.22,0],[.05,-2.33,0],[.15,-2.36,0],[.23,-2.30,0],[.24,-2.20,0]],.040,s.ash,{smooth:f.near})
}
/** The jumper: the shape of a car from x -.5 to .5, y 0 to 1 and z -.5 to .5, knitted. What the show stretches over a car. */
function knitted(f:Forge, tall:boolean) {
  const across=f.near ? 44 : 14, along=f.near ? 66 : 18
  // How high the back stands along the car, as a share of the whole.
  const top=(z:number)=>{
    const u=z+.5, step=(from:number,to:number)=>{const t=Math.max(0,Math.min(1,(u-from)/(to-from)));return t*t*(3-2*t)}
    return tall ? .62+.36*step(.30,.44)-.05*step(.88,1) : .63+.35*step(.22,.44)-.20*step(.70,.94)
  }
  const at=(i:number,j:number):Point=>{
    // Once over the car from sill to sill, a rounded box; the ends drawn in.
    const a=Math.PI*(i/across), z=-.5+j/along, end=Math.abs(z)*2, draw=(1-.13*end**6)*(1-.20*Math.max(0,end-.93)/.07)
    const c=Math.cos(a), n=Math.sin(a), p=.42, h=top(z)
    const x=-.5*Math.sign(c)*Math.abs(c)**p*draw, y=Math.max(0,n)**p*h*(1-.10*Math.max(0,end-.9)/.1)
    const rib=f.near ? .004*Math.cos(i*Math.PI) : 0
    return [x*(1+rib),y,z]
  }
  const paint=(i:number,j:number):Paint=>{
    // Ribbing at the hems, the yoke round the shoulders, plain wool with small flakes between.
    if(i<3 || i>=across-3 || j<2 || j>=along-2)return (i+j)%2 ? farm.woolDark : farm.wool
    const back=along-3-j, front=j-2, r=f.near ? 1 : .27
    const row=back<yoke.length*r ? back/r|0 : front<yoke.length*r ? front/r|0 : -1
    if(row>=0 && row<yoke.length)return yarnOf(yoke[row][(f.near ? i : i*3)%12])
    return i%6===3 && j%6===2 ? farm.woolBlue : farm.wool
  }
  f.drape(across,along,at,paint,{out:-1})
  // The turned-down collar in front of the glass, and two empty sleeves.
  f.tube([[-.36,.70,-.205],[-.20,.90,-.150],[0,.95,-.135],[.20,.90,-.150],[.36,.70,-.205]],.045,farm.woolDark,{smooth:f.near,sides:f.near ? 10 : 5})
}
const sleeve=(f:Forge)=>{
  f.tube([[0,0,0],[.30,-.02,.02],[.58,-.10,.04],[.80,-.22,.05]],t=>.17-.05*t,farm.wool,{smooth:f.near,sides:f.near ? 16 : 7})
  f.facing([.80,-.22,.05],[.86,-.5,.05],()=>{f.turn([[-.02,.125],[0,.150,farm.woolDark],[.05,.155,farm.woolDark],[.07,.150,farm.wool],[.12,.155,farm.wool],[.14,.150,farm.woolBlue],[.20,.150,farm.woolBlue],[.21,.12,farm.woolDark],[.16,0,s.dark]],{wear:0,sides:f.near ? 18 : 8})})
}
const bobble=(f:Forge)=>{
  f.turn([[-.02,.40],[.0,.42,farm.woolDark],[.10,.43,farm.woolDark],[.12,.40,farm.woolRed],[.26,.34,farm.woolRed],[.30,.31,farm.wool],[.40,.23,farm.wool],[.46,.12,farm.woolRed],[.50,0,farm.woolRed]].map(([z,r,p])=>[z,r,p] as Cut),{wear:0,sides:f.near ? 28 : 9})
  f.at([0,0,.58],()=>{f.ball(.15,farm.wool,{steps:f.near ? 8 : 4});if(f.near)for(let i=0;i<70;i++){const a=i*2.4, h=1-2*(i+.5)/70, w=Math.sqrt(1-h*h);f.at([.145*w*Math.cos(a),.145*w*Math.sin(a),.145*h],()=>f.ball(.036,farm.wool,{steps:3}))}})
}

/** The mouth of the spring: a ring of pale stone round blue water, 1.6 m in radius. */
function pool(f:Forge) {
  upright(f,[0,0,0],()=>f.turn([[.00,2.0],[.03,1.92,farm.sinter],[.10,1.62,farm.sinter],[.15,1.40,farm.sinter],[.14,1.24,farm.sinter],[.05,1.14,farm.sinter],[.045,.9,farm.spring],[.045,0,farm.spring]],{wear:0,sides:f.near ? 36 : 12}))
  if(f.near)for(let i=0;i<20;i++){const a=i*2.4, r=1.45+.42*rnd(i);f.at([r*Math.cos(a),.05,r*Math.sin(a)],()=>f.block([0,0,0],[.30+.2*rnd(i+3),.12+.08*rnd(i+5),.24],i%3 ? farm.sinter : farm.stone,{bevel:.04,fillet:.05}),[.3*rnd(i+8),-a,.3*(rnd(i+9)-.5)])}
}
/** The jet itself where no smoke is drawn, and for its picture: a metre high, thick with foam at the top. */
function plume(f:Forge) {
  upright(f,[0,0,0],()=>f.turn([[0,.11],[.20,.085,farm.spring],[.45,.10,farm.sinter],[.66,.15,farm.sinter],[.80,.17,farm.whipped],[.92,.12,farm.whipped],[.97,0,farm.whipped]],{wear:0,sides:f.near ? 20 : 8}))
  for(let i=0;i<(f.near ? 26 : 9);i++){const h=.30+.68*(i+.5)/(f.near ? 26 : 9), a=i*2.4, r=.05+.17*(h-.25)*(.6+.7*rnd(i));f.at([r*Math.cos(a),h,r*Math.sin(a)],()=>f.ball(.035+.075*h*(.7+.5*rnd(i+9)),i%5 ? farm.whipped : farm.sinter,{steps:f.near ? 6 : 3}))}
  if(f.near)for(let i=0;i<14;i++){const a=i*2.4+.5, r=.24+.16*rnd(i);f.at([r*Math.cos(a),.50+.42*rnd(i+20),r*Math.sin(a)],()=>f.ball(.012+.014*rnd(i+4),farm.spring,{steps:4}))}
}
/** One hidden man, a hand high: red cap, blue coat, a lantern. Fully dressed, as they are. */
function hiddenOne(f:Forge) {
  upright(f,[0,0,0],()=>f.turn([[0,0],[0,.085,farm.door],[.02,.100,farm.door],[.16,.070,farm.door],[.22,.045,farm.door],[.23,0,farm.door]],{wear:0,sides:f.near ? 14 : 6}))
  f.at([0,.275,0],()=>f.ball(.064,farm.cheek,{steps:f.near ? 9 : 4}))
  // A round nose, two bright eyes and a beard down to the belt.
  f.at([0,.272,-.066],()=>f.ball(.018,farm.jam,{steps:f.near ? 6 : 3}))
  for(const x of [-.024,.024])f.at([x,.292,-.054],()=>f.ball(.0105,farm.woolDark,{steps:f.near ? 6 : 3}))
  if(f.near)for(const [x,y,r] of [[0,.235,.040],[-.030,.246,.026],[.030,.246,.026],[0,.200,.030],[0,.172,.018]])f.at([x,y,-.046],()=>f.ball(r,farm.fleece,{steps:6}))
  f.rod([-.06,.17,0],[-.135,.255,-.02],.017,farm.door)
  f.at([-.142,.268,-.022],()=>f.ball(.022,farm.cheek,{steps:f.near ? 6 : 3}))
  upright(f,[0,.300,0],()=>f.turn([[0,.070],[.01,.072,farm.cloth],[.09,.036,farm.cloth],[.18,0,farm.cloth]],{wear:0,sides:f.near ? 14 : 6}))
  f.rod([.06,.17,0],[.14,.16,-.05],.017,farm.door)
  f.at([.15,.10,-.055],()=>f.ball(.035,farm.window,{steps:f.near ? 6 : 3}))
  f.tube([[-.03,.25,-.055],[0,.17,-.075],[.03,.25,-.055]],.022,farm.wool,{sides:5})
}

const draws={
  egg:(f:Forge)=>tractorEgg(f,1), eggCracked:(f:Forge)=>tractorEgg(f,1,true), shell:(f:Forge)=>shell(f,1), chick,
  puddle, lump, ironLid:(f:Forge)=>ironHalf(f,true), ironBase:(f:Forge)=>ironHalf(f,false), bakedCar,
  drone:bigDrone, blades:(f:Forge)=>droneBlades(f,.95), magnet:bigMagnet, rope,
  ram:(f:Forge)=>woodenRam(f,2.1), umbrella:openUmbrella, balloon:(f:Forge)=>balloonTractor(f,2),
  jumper:(f:Forge)=>knitted(f,false), jumperTall:(f:Forge)=>knitted(f,true), sleeve, bobble:(f:Forge)=>upright(f,[0,0,0],()=>bobble(f)), pool, plume, hiddenOne,
} satisfies Record<string,(f:Forge)=>void>
export type WorldPart=keyof typeof draws
export const worldParts=Object.keys(draws) as WorldPart[]
export { ironR }

/** One of them as a model of a single part, for an instanced pool. */
export function worldModel(part:WorldPart):ItemModel {
  const kit=new Kit('circuit')
  kit.root.name='farm '+part
  kit.make('Farm '+part,kit.root,draws[part],[0,0,0],true)
  kit.settle()
  const { root, act, anchors, animate, parts }=kit
  root.updateMatrixWorld()
  return { root, act, anchors, animate, parts, dispose:()=>kit.dispose() }
}
