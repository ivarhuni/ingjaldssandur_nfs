import * as T from 'three'
import { Kit, type ItemModel, type Part } from './item-models'
import { arc, Forge, type Cut, type Point, type Spot } from './item-models/forge'
import { band, cradle, eyelet, gauge, needle, reading, shoe } from './item-models/fittings'
import { Grain, stock as s, type Paint } from './item-models/paints'
import { openness, thrown } from './item-models/stagecraft'

// What the ten farm jokes carry on the roof. Metres in the vehicle's frame:
// +Y up, +Z to the rear. Each rides the two rails and leaves the middle of the
// roof open, like the shared mounts. What they do out on the road is in
// item-farm-world.ts.

export type FarmKind = 'egg'|'slurry'|'waffle'|'crane'|'ram'|'jumper'|'umbrella'|'balloon'|'elf'|'geyser'
export const farmKinds:readonly FarmKind[] = ['egg','slurry','waffle','crane','ram','jumper','umbrella','balloon','elf','geyser']

const paint=(name:string, hex:number, rough:number, metal=0, more:Partial<Paint>={}):Paint=>({name,hex,rough,metal,...more})
export const farm = {
  wrapFilm:paint('bale wrap, white',0xf3f4ee,.34),
  wrapFold:paint('bale wrap, fold',0xd4dad6,.30),
  massey:paint('tractor red',0xc4161c,.24,0,{chips:true}),
  tank:paint('tank green',0x2f7d4a,.30,0,{chips:true}),
  muck:paint('muck',0x54371a,.24),
  crust:paint('muck, dry',0x5a3d20,.86),
  batter:paint('waffle',0xd99a3e,.62),
  baked:paint('waffle, crisp',0xb06a22,.66),
  whipped:paint('whipped cream',0xfffaf0,.48),
  jam:paint('rhubarb jam',0xb3142e,.14),
  jar:paint('jam jar lid',0xe8e4d8,.34),
  wool:paint('wool, white',0xefe9da,.94,0,{grain:Grain.Rope}),
  woolDark:paint('wool, black',0x2c2a2b,.94,0,{grain:Grain.Rope}),
  woolBlue:paint('wool, blue',0x2f6fa8,.94,0,{grain:Grain.Rope}),
  woolRed:paint('wool, red',0xb8322c,.94,0,{grain:Grain.Rope}),
  cloth:paint('umbrella cloth, red',0xd12f2a,.52),
  clothPale:paint('umbrella cloth, cream',0xf3ead2,.52),
  balloon:paint('balloon, red',0xe01f26,.09),
  balloonPale:paint('balloon, silver',0xc9d2d8,.10,.25),
  balloonDark:paint('balloon, black',0x20242a,.12),
  moss:paint('moss',0x6f8f35,.96,0,{grain:Grain.Straw}),
  mossDeep:paint('moss, deep',0x4c6b2a,.96,0,{grain:Grain.Straw}),
  stone:paint('basalt',0x55565a,.88,0,{grain:Grain.Cast}),
  door:paint('elf door',0x2b63a8,.42,0,{chips:true}),
  window:paint('elf window',0xffd27a,.4,0,{glow:1.1}),
  sinter:paint('hot spring sinter',0xdfe6e2,.72),
  spring:paint('hot spring water',0x35c3cf,.08),
  horn:paint('ram horn',0xb08a56,.42),
  fleece:paint('fleece',0xf0ead9,.97,0,{grain:Grain.Straw}),
  face:paint('fleece, face',0x34302e,.8),
  cheek:paint('elf cheek',0xf2b48c,.62),
  yolk:paint('yolk',0xffb52e,.30),
} as const
const rnd=(i:number)=>{const x=Math.sin(i*127.1+11.7)*43758.5453;return x-Math.floor(x)}
/** Turned about the vertical. */
export const upright=(f:Forge, at:Point, draw:()=>void)=>f.at(at,draw,[-Math.PI/2,0,0])
/** A closed egg about Z, blunt end at -Z. */
export function eggCuts(r:number, n:number, look:(t:number)=>Paint):Cut[] {
  return Array.from({length:n+1},(_,i)=>{
    const t=i/n, a=Math.PI*t, w=Math.sin(a)*(1-.16*Math.cos(Math.PI-a))
    return [-r*1.24*Math.cos(a)+.05*r,i===0 || i===n ? 0 : r*w,look(t)] as Cut
  })
}

// ---- The egg -----------------------------------------------------------------

function egg(k:Kit) {
  const left=k.unit('left'), right=k.unit('right')
  k.make('Egg nest',left,f=>{
    shoe(f,.30,.40)
    upright(f,[0,.030,0],()=>f.turn([[0,.090],[0,.150,s.stubble],[.040,.178,s.hay],[.074,.166,s.hay],[.080,.140,s.hay],[.040,.110,s.stubble],[.030,0,s.stubble]],{sides:f.near ? 26 : 9,wear:0}))
    if(f.near)for(let i=0;i<90;i++){
      const a=rnd(i)*6.283, r=.142+.038*rnd(i+50), l=.05+.07*rnd(i+90)
      f.at([r*Math.cos(a),.036+.066*rnd(i+200),r*Math.sin(a)],()=>f.block([0,0,0],[l,.0042,.0036],i%3 ? s.hay : s.stubble,{bevel:.0004}),[.5*(rnd(i+7)-.5),-a+1.57+.7*(rnd(i+31)-.5),.6*(rnd(i+61)-.5)])
    }
  })
  const body=new T.Group()
  body.position.set(0,.190,0)
  left.add(body)
  const shell=k.make('Tractor egg',body,f=>tractorEgg(f,.142),[0,0,0],true)
  k.make('Brooding lamp',right,f=>{
    shoe(f,.20,.30)
    f.tube([[0,.03,.09],[0,.16,.10],[0,.25,.05],[0,.262,-.03]],.0085,s.zinc,{smooth:f.near})
    f.facing([0,.262,-.03],[0,-1,-.15],()=>{
      f.turn([[-.030,.014],[-.030,.024,s.ink],[.010,.026,s.ink],[.020,.040,s.zinc],[.078,.088,s.zinc],[.082,.090,s.zinc],[.078,.084,s.bright],[.026,.036,s.bright],[.022,0,s.dark]])
      f.at([0,0,.052],()=>f.ball(.030,s.ruby,{steps:f.near ? 8 : 3}))
      if(f.near)f.around(3,()=>f.tube([[.086,0,.080],[.060,0,.100],[0,0,.106]],.0024,s.steel,{smooth:true,sides:5}))
    })
    if(f.near)f.at([0,.0265,-.10],()=>f.serial(.070,.034,s.brass,s.ink,s.steel),[-Math.PI/2,0,0])
  })
  k.links.push({from:[.04,.05,.10],to:[-.04,.05,.10],r:.006,paint:s.rubber})
  k.animate=(seconds,fire=0)=>{
    const open=openness(k.act,fire), gone=k.act.live && k.act.since<9 && k.act.open>.05
    shell.visible=!gone
    // Something knocks inside.
    const knock=Math.max(0,Math.sin(seconds*2.1))**12
    body.rotation.set(.05*Math.sin(seconds*31)*knock-.7*open,0,.07*Math.sin(seconds*27)*knock)
    body.position.y=.190+.006*knock+.10*open
  }
  k.animate(0)
}
/** A round bale in white wrap, as everybody knows it: a tractor's egg. About its own middle, long along Y. */
export function tractorEgg(f:Forge, r:number, cracks=false) {
  upright(f,[0,0,0],()=>{
    const n=f.near ? 34 : 9
    f.turn(eggCuts(r,n,t=>f.near && Math.round(t*34)%5===2 ? farm.wrapFold : farm.wrapFilm).map(([z,q,p],i)=>[z,q*(f.near ? 1+.008*Math.sin(i*2.7) : 1),p] as Cut),{sides:f.near ? 40 : 12,wear:0})
    // The film goes round it slantwise, one lap over the other.
    if(f.near)for(let i=0;i<7;i++){
      const tilt=.55*(rnd(i)-.5), z=-.72+.24*i
      f.at([0,0,0],()=>f.tube(Array.from({length:40},(_,j)=>{const a=j*Math.PI/20, q=z*r+Math.sin(a)*tilt*r, u=Math.min(1,Math.abs(q)/(r*1.24)), w=r*Math.sqrt(Math.max(0,1-u*u))*(1+.13*q/r/1.24)*1.004;return [w*Math.cos(a),w*Math.sin(a),q] as Point}),r*.010,farm.wrapFold,{closed:true,sides:4,flat:.4}))
    }
    // The mark of the house: a red wheel of a tractor, and the tyre's print round its waist.
    if(f.near)for(let i=0;i<22;i++){
      const a=i*2*Math.PI/22
      f.at([1.006*r*Math.cos(a),1.006*r*Math.sin(a),-.02*r],()=>f.block([0,0,0],[r*.012,r*.10,r*.30],i%2 ? farm.massey : s.ink,{bevel:r*.003}),[0,0,a])
    }
    if(cracks)for(let i=0;i<9;i++){
      const a=i*.698
      f.at([.985*r*Math.cos(a),.985*r*Math.sin(a),(i%2 ? .09 : -.09)*r+.2*r],()=>f.block([0,0,0],[r*.05,r*.62,r*.035],s.dark,{bevel:r*.004}),[i%2 ? .5 : -.5,0,a])
    }
  })
}

// ---- The muck spreader --------------------------------------------------------

function slurry(k:Kit) {
  const left=k.unit('left'), right=k.unit('right')
  k.make('Muck tank',left,f=>{
    shoe(f,.24,.52)
    cradle(f,-.15,.150,.108,.085)
    cradle(f,.13,.150,.108,.085)
    f.at([0,.150,0],()=>{
      f.turn([[-.300,0],[-.296,.060,farm.tank],[-.270,.096,farm.tank],[-.240,.108,farm.tank],[.200,.108,farm.tank],[.232,.096,farm.tank],[.250,.060,farm.tank],[.262,.040,s.steel],[.300,.040,s.steel],[.300,0,s.dark]])
      band(f,-.15,.109,.9)
      band(f,.13,.109,2.2)
      if(f.near){
        // A window to see how much is left, and it is not lemonade.
        f.at([.108,0,-.02],()=>f.block([0,0,0],[.008,.030,.230],s.glass,{bevel:.002}),[0,0,.5])
        f.stencil('66',.070,Forge.round(.1083,Math.PI-.55,0),s.cream)
        f.around(14,()=>f.facing([.103,0,-.262],[.4,0,-1],()=>f.rivet(.005,s.steel)))
        f.at([0,.108,-.05],()=>upright(f,[0,0,0],()=>{f.turn([[-.01,.040],[.016,.040,s.steel],[.022,.034,s.steel],[.022,0,s.steel]]);f.tube([[-.030,0,.022],[-.020,0,.044],[.020,0,.044],[.030,0,.022]],.004,s.bright,{smooth:true})}))
        for(let i=0;i<7;i++)f.at([.02-.05*rnd(i),-.108-.004*i,.24-.03*i],()=>f.ball(.010+.008*rnd(i+4),farm.muck,{steps:5}))
      }
    })
  })
  // The fan throws it wide.
  const fan=new T.Group()
  fan.position.set(0,.150,.325)
  left.add(fan)
  k.make('Muck fan',fan,f=>{
    f.turn([[-.020,0],[-.020,.030,s.steel],[.018,.030,s.steel],[.018,0,s.steel]])
    f.around(6,()=>f.at([.070,0,0],()=>f.block([0,0,0],[.092,.010,.044],s.attack,{bevel:.003}),[.5,0,0]))
    f.turn([[.012,.112],[.018,.118,farm.crust],[.024,.112,farm.crust]],{sides:f.near ? 26 : 8})
  },[0,0,0],true)
  k.make('Muck pump',right,f=>{
    shoe(f,.22,.32)
    f.at([0,.085,-.02],()=>f.at([0,0,0],()=>f.turn([[-.055,0],[-.055,.062,s.iron],[-.030,.070,s.iron],[.030,.070,s.iron],[.055,.062,s.iron],[.055,.022,s.steel],[.085,.022,s.steel],[.085,0,s.steel]]),[0,Math.PI/2,0]))
    // The hose, rolled up, with a nozzle nobody wants pointed at him.
    for(let i=0;i<(f.near ? 3 : 1);i++)f.at([0,.165+.020*i,.02],()=>upright(f,[0,0,0],()=>eyelet(f,.082-.004*i,.0115,s.ribbed)))
    f.tube([[.080,.190,.02],[.096,.215,.09],[.070,.220,.16]],.0105,s.ribbed,{smooth:f.near})
    f.facing([.070,.220,.16],[-.5,.1,1],()=>f.turn([[0,.012],[0,.018,s.brass],[.050,.014,s.brass],[.090,.024,s.brass],[.090,.018,s.dark],[.060,0,s.dark]]))
  })
  k.links.push({from:[.09,.12,.18],to:[-.05,.10,.05],r:.012,paint:s.ribbed})
  k.animate=(seconds,fire=0)=>{
    const run=Math.min(1,openness(k.act,fire))
    fan.rotation.z=seconds*(1.2+26*run)
    fan.scale.setScalar(1+.25*run)
  }
  k.animate(0)
}

// ---- The waffle iron ------------------------------------------------------------

/** A heart in X and Y: its notch up, its point down. */
export function heart(size:number, n=12):Spot[] {
  const out:Spot[]=[]
  for(let i=0;i<2*n;i++){
    const t=Math.PI*(i/n), x=16*Math.sin(t)**3, y=13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t)
    out.push([x*size/17,(y+2)*size/17])
  }
  return out
}
/** Five hearts with their points together: an Icelandic waffle, flat in X and Y. grid draws the pockets. */
export function waffleHearts(f:Forge, r:number, deep:number, top:Paint, rib:Paint, grid=true) {
  for(let i=0;i<5;i++)f.at([0,0,0],()=>{
    f.at([0,r*.56,0],()=>{
      f.plate(heart(r*.50,f.near ? 12 : 6),deep,top,{bevel:deep*.25,wear:0})
      if(grid && f.near)for(let a=-3;a<=3;a++)for(const [w,h,x,y] of [[.030,.78,a*.135,-.02],[.78,.030,0,a*.135]] as const){
        const x0=x*r, y0=y*r, cut=Math.sqrt(Math.max(.06,1-(a/4)**2))
        f.block([x0,y0+(w<h ? .02*r : 0),deep*.5],[w*r*(w>h ? cut : 1),h*r*(h>w ? cut : 1),deep*.42],rib,{bevel:deep*.08})
      }
    })
  },[0,0,i*2*Math.PI/5])
}
function waffle(k:Kit) {
  const left=k.unit('left'), right=k.unit('right')
  k.make('Waffle iron stand',left,f=>{
    shoe(f,.30,.40)
    for(const x of [-1,1])f.tube([[x*.085,.03,-.14],[x*.085,.075,-.14],[x*.085,.075,.13],[x*.085,.03,.13]],.008,s.iron,{smooth:f.near})
  })
  const half=(up:boolean)=>(f:Forge)=>upright(f,[0,0,0],()=>{
    const e=up ? 1 : -1
    f.turn(up ? [[.004,0],[.004,.168,s.iron],[.026,.172,s.iron],[.040,.160,s.iron],[.048,.120,s.iron],[.050,0,s.iron]] : [[-.050,0],[-.048,.120,s.iron],[-.040,.160,s.iron],[-.026,.172,s.iron],[-.004,.168,s.iron],[-.004,0,s.iron]],{sides:f.near ? 34 : 10,wear:.6})
    // The hearts show on its back too, so nobody asks what it is.
    f.at([0,0,e*.050],()=>f.at([0,0,0],()=>waffleHearts(f,.140,.010,s.steel,s.iron,false),up ? [0,0,0] : [Math.PI,0,0]))
    f.at([0,-.168,e*.016],()=>f.facing([0,0,0],[0,-1,0],()=>f.turn([[0,.012],[.050,.010,s.steel],[.056,.016,s.ash],[.150,.018,s.ash],[.176,.015,s.ash],[.182,0,s.ash]])))
  })
  const base=k.make('Waffle iron, lower half',left,half(false),[0,.128,-.02],true)
  const hinge=new T.Group()
  hinge.position.set(0,.128,-.19)
  left.add(hinge)
  k.make('Waffle iron, upper half',hinge,half(true),[0,0,.17],true)
  k.make('Waffle batter',base,f=>upright(f,[0,.006,0],()=>waffleHearts(f,.150,.014,farm.batter,farm.baked)))
  k.make('Jam and cream',right,f=>{
    shoe(f,.22,.34)
    // Rhubarb jam in a jar with a cloth lid.
    upright(f,[0,.030,-.075],()=>{
      f.turn([[0,0],[0,.050,farm.jam],[.006,.056,farm.jam],[.088,.056,farm.jam],[.100,.046,farm.jam],[.104,.046,farm.jar],[.106,.066,farm.jar],[.112,.066,farm.jar],[.124,.050,farm.jar],[.128,0,farm.jar]],{wear:0})
      if(f.near)f.at([0,.0572,.046],()=>f.at([0,0,0],()=>f.plate(heart(.024,8),.001,s.paper,{bevel:.0002}),[-Math.PI/2,0,0]))
    })
    // A bowl of cream, whipped by hand.
    upright(f,[0,.030,.085],()=>{
      f.turn([[0,0],[0,.036,s.cream],[.020,.054,s.cream],[.060,.076,s.cream],[.066,.076,s.navy],[.070,.074,s.navy],[.058,.066,s.cream]],{wear:0})
      f.turn([[.050,.066],[.066,.058,farm.whipped],[.080,.050,farm.whipped],[.090,.034,farm.whipped],[.104,.026,farm.whipped],[.122,0,farm.whipped]],{wear:0,sides:f.near ? 18 : 7})
    })
    if(f.near)f.facing([.010,.120,.085],[.45,1,.25],()=>{
      for(let i=0;i<4;i++)f.at([0,0,0],()=>f.tube([[0,0,.10],[.022,0,.06],[.024,0,.02],[0,0,-.01]],.0016,s.bright,{smooth:true,sides:4}),[0,0,i*Math.PI/4])
      f.turn([[.095,0],[.095,.007,s.ash],[.200,.009,s.ash],[.206,0,s.ash]])
    })
  })
  k.links.push({from:[.05,.06,.12],to:[-.05,.05,.02],r:.006,paint:s.braid})
  k.animate=(seconds,fire=0)=>{
    const open=openness(k.act,fire)
    hinge.rotation.x=-1.25*open-.02*Math.max(0,Math.sin(seconds*7))
  }
  k.animate(0)
}

// ---- The magnet drone ---------------------------------------------------------------

/** A horseshoe magnet, its two ends down, about the top of its bow. */
export function horseshoe(f:Forge, size:number) {
  const n=f.near ? 22 : 8, bow:Point[]=Array.from({length:n+1},(_,i)=>{const a=Math.PI*(1-i/n);return [size*.62*Math.cos(a),-size*.62+size*.62*Math.sin(a),0]})
  f.tube([[-size*.62,-size*1.02,0],...bow,[size*.62,-size*1.02,0]],size*.20,s.attack,{sides:f.near ? 14 : 6})
  for(const x of [-1,1])f.at([x*size*.62,-size*1.02,0],()=>f.at([0,0,0],()=>f.turn([[0,size*.200],[0,size*.212,s.bright],[size*.30,size*.212,s.bright],[size*.30,0,s.steel]]),[Math.PI/2,0,0]))
}
export function drone(f:Forge, r:number) {
  upright(f,[0,0,0],()=>f.turn([[-r*.20,0],[-r*.18,r*.20,s.speed],[-r*.04,r*.34,s.speed],[r*.10,r*.32,s.speed],[r*.16,r*.24,s.ink],[r*.24,r*.12,s.ink],[r*.26,0,s.ink]],{sides:f.near ? 24 : 8}))
  for(let i=0;i<4;i++){
    const a=Math.PI/4+i*Math.PI/2, x=Math.cos(a)*r, z=Math.sin(a)*r
    f.rod([x*.25,0,z*.25],[x,r*.05,z],r*.045,s.zinc)
    upright(f,[x,r*.02,z],()=>f.turn([[0,0],[0,r*.10,s.ink],[r*.16,r*.09,s.ink],[r*.20,r*.03,s.steel],[r*.24,0,s.steel]]))
  }
  for(const x of [-1,1])f.at([x*r*.10,-r*.02,-r*.31],()=>f.ball(r*.055,s.ice,{steps:f.near ? 6 : 3}))
}
export function droneBlades(f:Forge, r:number) {
  for(let i=0;i<4;i++){
    const a=Math.PI/4+i*Math.PI/2
    f.at([Math.cos(a)*r,r*.27,Math.sin(a)*r],()=>{for(let b=0;b<2;b++)f.at([0,0,0],()=>f.block([r*.23,0,0],[r*.46,r*.012,r*.075],s.ink,{bevel:r*.004}),[.16,b*Math.PI+a*3,0])})
  }
}
function crane(k:Kit) {
  const left=k.unit('left'), right=k.unit('right')
  k.make('Magnet drone pad',left,f=>{
    shoe(f,.32,.42)
    upright(f,[0,.027,0],()=>{f.turn([[0,.145],[.004,.145,s.ink],[.004,.110,s.cream],[.0045,.080,s.ink],[.0045,0,s.ink]],{wear:0});if(f.near)for(const x of [-1,1])f.block([x*.030,0,.006],[.014,.100,.002],s.cream,{bevel:.0004})
      if(f.near)f.block([0,0,.006],[.050,.014,.002],s.cream,{bevel:.0004})})
  })
  const craft=new T.Group()
  craft.position.set(0,.160,0)
  left.add(craft)
  k.make('Magnet drone',craft,f=>drone(f,.150),[0,.030,0],true)
  const blades=k.make('Magnet drone blades',craft,f=>droneBlades(f,.150),[0,.030,0],true)
  k.make('Horseshoe magnet',craft,f=>horseshoe(f,.076),[0,-.004,0],true)
  const drum=new T.Group()
  drum.position.set(0,.110,0)
  k.make('Magnet winch',right,f=>{
    shoe(f,.24,.34)
    for(const x of [-1,1])f.at([x*.082,0,0],()=>f.plate([[-.085,.026],[.085,.026],[.040,.150],[-.040,.150]],.012,s.speed,{fillet:.018,bevel:.003}),[0,Math.PI/2,0])
    if(f.near)f.facing([.094,.110,0],[1,0,0],()=>f.turn([[0,.026],[.012,.026,s.steel],[.016,.018,s.steel],[.020,.010,s.brass],[.020,0,s.brass]]))
  })
  right.add(drum)
  k.make('Magnet drum',drum,f=>f.at([0,0,0],()=>{
    f.turn([[-.070,0],[-.070,.060,s.iron],[-.060,.062,s.iron],[-.060,.040,s.iron],[.060,.040,s.iron],[.060,.062,s.iron],[.070,.060,s.iron],[.070,0,s.iron]])
    for(let i=0;i<(f.near ? 9 : 1);i++)f.at([0,0,-.048+.012*i],()=>eyelet(f,f.near ? .046 : .05,f.near ? .0062 : .014,s.braid))
  },[0,Math.PI/2,0]),[0,0,0],true)
  k.links.push({from:[.10,.05,.10],to:[-.06,.08,.06],r:.006,paint:s.braid})
  k.animate=(seconds,fire=0)=>{
    const open=openness(k.act,fire), gone=k.act.live && k.act.since<9 && k.act.open>.05
    craft.visible=!gone
    craft.position.y=.160+.004*Math.sin(seconds*5)+.20*open
    blades.rotation.y=0
    blades.scale.setScalar(1)
    drum.rotation.x=seconds*(gone ? 14 : .0)
    craft.rotation.z=.03*Math.sin(seconds*3.1)
  }
  k.animate(0)
}

// ---- The ram ---------------------------------------------------------------------------

/** One horn, once and a half round; x says which side of the head. */
export function ramHorn(f:Forge, x:number) {
  const n=f.near ? 26 : 9
  f.tube(Array.from({length:n+1},(_,i)=>{const t=i/n, a=1.9-t*8.0, r=.150-.070*t;return [x*(.075+.150*t),r*Math.sin(a),-r*Math.cos(a)*.95] as Point}),t=>.046*(1-.80*t)+.004,farm.horn,{sides:f.near ? 10 : 5})
}
/** A grandfather's ram of ash and fleece on four wheels, horns of brass-shod horn, a boxing pad on its brow. Nose to -Z, feet at y = 0, about a metre long at size 1. */
export function woodenRam(f:Forge, size:number) {
  f.within(new T.Matrix4().makeScale(size,size,size),()=>{
    // Fleece: a barrel of locks.
    f.at([0,.52,.03],()=>{
      f.turn([[-.36,0],[-.34,.13,farm.fleece],[-.27,.205,farm.fleece],[-.12,.245,farm.fleece],[.10,.250,farm.fleece],[.26,.215,farm.fleece],[.34,.13,farm.fleece],[.37,0,farm.fleece]],{sides:f.near ? 30 : 9,wear:0})
      if(f.near)for(let i=0;i<150;i++){
        const z=-.30+.62*rnd(i), a=6.283*rnd(i+300), r=.246*Math.sqrt(Math.max(.12,1-((z+.0)/.39)**2))
        f.at([r*Math.cos(a),r*Math.sin(a),z],()=>f.ball(.030+.020*rnd(i+70),farm.fleece,{steps:5}))
      }
    })
    // Neck, head and brow.
    f.tube([[0,.60,-.26],[0,.72,-.38],[0,.80,-.44]],t=>.125-.035*t,farm.fleece,{smooth:f.near})
    f.facing([0,.80,-.40],[0,-.42,-1],()=>f.turn([[-.06,0],[-.05,.090,farm.face],[.06,.098,farm.face],[.16,.072,farm.face],[.235,.056,farm.face],[.255,.036,farm.face],[.262,0,farm.face]],{sides:f.near ? 20 : 7,wear:0}))
    for(const x of [-1,1]){
      f.at([x*.082,.815,-.480],()=>{f.ball(.026,s.paper,{steps:6});f.at([x*.010,.002,-.017],()=>f.ball(.014,s.dark,{steps:5}))})
      // The horn: once and a half round.
      f.at([0,.84,-.36],()=>ramHorn(f,x))
      f.at([x*.10,.80,-.35],()=>f.block([x*.05,0,0],[.11,.016,.045],farm.face,{bevel:.006}),[0,0,-x*.35])
    }
    // The pad he butts with.
    f.facing([0,.885,-.475],[0,.25,-1],()=>f.turn([[-.03,0],[-.02,.075,s.leather],[.030,.085,s.attack],[.060,.070,s.attack],[.075,0,s.attack]],{sides:f.near ? 18 : 6}))
    // Four legs on springs, four wheels off a pram.
    for(const x of [-1,1])for(const z of [-.24,.27]){
      f.rod([x*.13,.42,z],[x*.15,.12,z],.030,s.ash)
      if(f.near)f.at([x*.143,.17,z],()=>f.at([0,0,0],()=>f.coil(.044,.0075,.16,5,s.steel),[-Math.PI/2,0,0]))
      f.at([x*.19,.105,z],()=>f.at([0,0,0],()=>f.turn([[-.028,0],[-.028,.030,s.brass],[-.020,.060,s.attack],[-.022,.082,s.attack],[-.024,.105,s.rubber],[.024,.105,s.rubber],[.022,.082,s.attack],[.020,.060,s.attack],[.028,.030,s.brass],[.028,0,s.brass]]),[0,Math.PI/2,0]))
    }
    // A bell, and a key in his back.
    f.at([0,.60,-.405],()=>upright(f,[0,-.09,0],()=>f.turn([[0,.040],[.004,.044,s.brass],[.030,.030,s.brass],[.056,.020,s.brass],[.060,0,s.brass]])))
    f.at([0,.79,.10],()=>{f.rod([0,-.06,0],[0,.05,0],.012,s.brass);for(const x of [-1,1])f.at([x*.036,.075,0],()=>eyelet(f,.030,.010,s.brass))})
    f.at([0,.60,.40],()=>f.ball(.055,farm.fleece,{steps:6}))
  })
}
function ram(k:Kit) {
  const left=k.unit('left'), right=k.unit('right')
  k.make('Ram pen',left,f=>{
    shoe(f,.28,.46)
    for(const z of [-.20,.21])for(const x of [-1,1])f.block([x*.115,.085,z],[.020,.130,.020],s.ash,{bevel:.003})
    for(const y of f.near ? [.065,.110] : [.09])for(const x of [-1,1])f.block([x*.115,y,.005],[.012,.024,.42],s.ash,{bevel:.003})
  })
  const beast=new T.Group()
  beast.position.set(0,.030,.03)
  left.add(beast)
  k.make('Wooden ram',beast,f=>woodenRam(f,.36),[0,0,0],true)
  k.make('Ram salt lick',right,f=>{
    shoe(f,.22,.32)
    // A bucket of pellets, and the horn grandfather calls him with.
    upright(f,[0,.028,-.05],()=>{
      f.turn([[0,0],[0,.055,s.zinc],[.110,.074,s.zinc],[.114,.078,s.zinc],[.110,.070,s.zinc],[.094,.066,s.dark]])
      f.turn([[.090,.068],[.104,.040,s.hay],[.112,0,s.hay]],{wear:0,sides:f.near ? 16 : 6})
    })
    if(f.near)f.tube([[-.076,.140,-.05],[-.070,.190,-.05],[0,.225,-.05],[.070,.190,-.05],[.076,.140,-.05]],.0035,s.steel,{smooth:true})
    f.tube([[-.05,.040,.09],[0,.052,.12],[.055,.080,.115],[.085,.120,.09]],t=>.010+.024*t,farm.horn,{smooth:f.near})
  })
  k.links.push({from:[.05,.05,-.12],to:[-.05,.05,-.10],r:.007,paint:s.rope})
  k.animate=(seconds,fire=0)=>{
    const open=openness(k.act,fire), gone=k.act.live && k.act.since<9 && k.act.open>.05
    beast.visible=!gone
    // He scrapes and nods: he has seen the bumper in front.
    const paw=Math.max(0,Math.sin(seconds*1.7))**6
    beast.rotation.x=.05*Math.sin(seconds*19)*paw+.35*open
    beast.position.z=.03+.012*Math.sin(seconds*19)*paw
  }
  k.animate(0)
}

// ---- The jumper -----------------------------------------------------------------------------

/** What is knitted round the shoulders of an Icelandic jumper: rows of stitches from the neck out, 12 to a repeat. */
export const yoke=['............','x..x..x..x..','.xx..xx..xx.','x..x..x..x..','............','o.....o.....','oo...ooo...o','ooo.ooooo.oo','oo...ooo...o','o..b..o..b..','..bbb...bbb.','.bb.bb.bb.bb','..bbb...bbb.','...b.....b..','............','x.x.x.x.x.x.'] as const
export const yarnOf=(c:string)=>c==='x' ? farm.woolDark : c==='o' ? farm.woolBlue : c==='b' ? farm.woolRed : farm.wool
function yarnBall(f:Forge, r:number, wool:Paint) {
  f.ball(r*.96,wool,{steps:f.near ? 10 : 4})
  if(f.near)for(let i=0;i<9;i++)f.at([0,0,0],()=>f.tube(Array.from({length:26},(_,j)=>{const a=j*Math.PI/13, h=.42*Math.sin(i*2.1);const w=Math.sqrt(1-h*h);return [r*w*Math.cos(a),r*w*Math.sin(a),r*h] as Point}),r*.085,wool,{closed:true,sides:5}),[i*1.3,i*.8,i*.5])
}
function jumper(k:Kit) {
  const left=k.unit('left'), right=k.unit('right')
  const fold=k.make('Folded jumper',left,f=>{
    shoe(f,.30,.44)
    // Folded on the shoe as grandmother does: a soft pack with the pattern up.
    for(let i=0;i<3;i++)f.block([0,.052+.040*i,.01],[.27-.012*i,.044,.36-.014*i],i%2 ? farm.wool : farm.wool,{bevel:.018,fillet:.02})
    if(f.near)for(let row=0;row<16;row++)for(let c=0;c<24;c++){
      const p=yarnOf(yoke[row][c%12])
      f.block([-.120+.0104*c,.158,-.140+.0188*row],[.0100,.006,.0180],p,{bevel:.0022})
    }
    else for(let row=0;row<4;row++)f.block([0,.158,-.12+.075*row],[.24,.006,.030],[farm.woolDark,farm.woolBlue,farm.woolRed,farm.woolBlue][row],{bevel:.001})
    f.at([0,.150,.185],()=>f.tube([[-.10,0,0],[0,-.012,.014],[.10,0,0]],.020,farm.woolDark,{smooth:f.near}))
  })
  k.make('Yarn basket',right,f=>{
    shoe(f,.26,.38)
    upright(f,[0,.028,0],()=>f.turn([[0,0],[0,.090,s.stubble],[.030,.112,s.rope],[.078,.124,s.rope],[.088,.126,s.stubble],[.084,.112,s.stubble],[.030,.094,s.dark]],{sides:f.near ? 28 : 9,wear:0}))
    for(const [x,y,z,r,p] of [[-.045,.125,-.040,.060,farm.woolRed],[.050,.120,-.020,.056,farm.woolBlue],[0,.130,.055,.062,farm.wool]] as const)f.at([x,y,z],()=>yarnBall(f,r,p))
    if(f.near)for(const e of [-1,1])f.facing([.01,.150,.05],[e*.55,.72,-.3],()=>f.turn([[-.05,0],[-.05,.005,s.bright],[.150,.005,s.bright],[.152,.012,s.attack],[.168,.012,s.attack],[.172,0,s.attack]]))
  })
  k.links.push({from:[.08,.12,.06],to:[-.06,.10,.02],r:.006,paint:farm.wool})
  k.animate=(seconds,fire=0)=>{
    const gone=k.act.live && k.act.since<9 && k.act.open>.05
    fold.scale.set(1,gone ? .35 : 1+.01*Math.sin(seconds*4)+.4*openness(k.act,fire),1)
  }
  k.animate(0)
}

// ---- The umbrella -----------------------------------------------------------------------------

function umbrella(k:Kit) {
  const left=k.unit('left'), right=k.unit('right')
  k.make('Umbrella clips',left,f=>{
    for(const z of [-.20,.22]){
      f.block([0,.016,z],[.15,.032,.050],s.rubber,{bevel:.005})
      if(f.near)f.at([0,.066,z],()=>f.clip(.036,s.bright,.022))
    }
  })
  const furled=k.make('Furled umbrella',left,f=>{
    f.turn([[-.52,0],[-.51,.006,s.brass],[-.44,.009,s.brass],[-.43,.013,farm.cloth],[-.20,.034,farm.cloth],[.14,.042,farm.cloth],[.20,.030,farm.cloth],[.205,.010,s.ash],[.34,.010,s.ash]],{sides:f.near ? 18 : 6,wear:0})
    if(f.near){
      f.around(8,i=>f.tube([[.012,0,-.42],[.034,.006,-.18],[.043,.016,.05],[.040,.024,.15],[.026,.016,.20]],.0055,i%2 ? farm.clothPale : farm.cloth,{smooth:true,sides:5}))
      f.turn([[.02,.043],[.024,.047,s.leather],[.046,.047,s.leather],[.050,.043,s.leather]])
    }
    // The hook grandfather hangs it on the tractor by.
    f.tube([[0,0,.33],[0,0,.44],[0,-.012,.49],[0,-.050,.505],[0,-.082,.48],[0,-.080,.44]],.0125,s.ash,{smooth:f.near})
  },[0,.066,0],true)
  k.make('Rubber boots',right,f=>{
    shoe(f,.24,.36)
    // A pair of green boots, stood up side by side.
    for(const x of [-1,1]){
      upright(f,[x*.055,.030,.055],()=>f.turn([[0,0],[0,.040,s.rubber],[.012,.042,farm.tank],[.090,.038,farm.tank],[.175,.046,farm.tank],[.180,.049,s.cream],[.190,.049,s.cream],[.188,.042,s.dark],[.060,.032,s.dark]],{wear:0}))
      f.at([x*.055,.058,-.015],()=>f.facing([0,0,.05],[0,-.14,-1],()=>f.turn([[0,.036],[.060,.038,farm.tank],[.100,.033,farm.tank],[.122,.018,farm.tank],[.126,0,farm.tank]],{wear:0})))
      f.block([x*.055,.032,-.005],[.074,.014,.190],s.rubber,{bevel:.005,fillet:.02})
    }
  })
  k.links.push({from:[.05,.04,.18],to:[-.05,.04,.12],r:.005,paint:s.rope})
  k.animate=(seconds,fire=0)=>{
    furled.visible=!(k.act.live ? k.act.open>.12 && k.act.since<20 : fire>.12)
    furled.rotation.z=.04*Math.sin(seconds*6)
  }
  k.animate(0)
}

// ---- The balloon tractor ---------------------------------------------------------------------------

/** The pocket of a balloon: a blown-up tractor, noses, tyres and roof all sausages. Nose to -Z, tyres at y = 0, about 1.2 m long at size 1. */
export function balloonTractor(f:Forge, size:number) {
  const fat=(a:Point,b:Point,r:number,p:Paint)=>{
    const d=new T.Vector3(...b).sub(new T.Vector3(...a)), long=d.length(), n=f.near ? 5 : 2
    f.facing(a,[d.x,d.y,d.z],()=>f.turn([...arc(0,0,r,Math.PI,Math.PI/2,n,p),...arc(long,0,r,Math.PI/2,0,n,p)].map((c,i)=>i ? c : [c[0],0] as Cut),{sides:f.near ? 20 : 7,wear:0}))
  }
  const ring=(x:number,y:number,z:number,R:number,r:number,p:Paint)=>f.at([x,y,z],()=>f.at([0,0,0],()=>{
    const n=f.near ? 24 : 9
    f.tube(Array.from({length:n},(_,i)=>[R*Math.cos(i*2*Math.PI/n),R*Math.sin(i*2*Math.PI/n),0] as Point),r,p,{closed:true,sides:f.near ? 14 : 6})
    f.turn([[-r*.7,0],[-r*.55,R*.55,farm.balloon],[0,R*.72,farm.balloon],[r*.55,R*.55,farm.balloon],[r*.7,0,farm.balloon]],{wear:0,sides:f.near ? 18 : 7})
  },[0,Math.PI/2,0]))
  f.within(new T.Matrix4().makeScale(size,size,size),()=>{
    fat([0,.46,-.46],[0,.46,.02],.155,farm.balloon)
    fat([0,.42,.02],[0,.42,.24],.185,farm.balloon)
    // The grille and two eyes of lamps.
    for(const x of [-1,1]){
      f.at([x*.075,.52,-.590],()=>f.ball(.050,s.paper,{steps:f.near ? 8 : 3}))
      f.at([x*.078,.525,-.636],()=>f.ball(.022,farm.balloonDark,{steps:f.near ? 6 : 3}))
      ring(x*.30,.29,.22,.20,.092,farm.balloonDark)
      ring(x*.22,.17,-.40,.105,.064,farm.balloonDark)
      // Steel posts and a roof, as the law has it.
      fat([x*.155,.62,.30],[x*.150,.98,.27],.030,farm.balloonPale)
      fat([x*.155,.62,.02],[x*.150,.98,.03],.030,farm.balloonPale)
    }
    f.at([0,1.02,.15],()=>f.block([0,0,0],[.46,.11,.46],farm.balloon,{bevel:.050,fillet:.10}))
    fat([.085,.60,-.26],[.085,.82,-.26],.026,farm.balloonPale)
    // The smile, and the knot it was tied with.
    if(f.near)f.tube([[-.075,.40,-.592],[0,.372,-.616],[.075,.40,-.592]],.014,farm.balloonDark,{smooth:true})
    f.facing([0,.28,.20],[0,-1,0],()=>f.turn([[-.02,.012],[.02,.010,farm.balloon],[.05,.030,farm.balloon],[.05,0,farm.balloon]],{wear:0}))
  })
}
function balloon(k:Kit) {
  const left=k.unit('left'), right=k.unit('right')
  const small=new T.Group()
  small.position.set(0,.035,.02)
  left.add(small)
  k.make('Balloon shoe',left,f=>{
    shoe(f,.28,.42)
    if(f.near)for(const z of [-.13,.15])f.tube([[-.11,.030,z],[-.06,.045,z],[.06,.045,z],[.11,.030,z]],.006,s.rope,{smooth:true})
  })
  k.make('Balloon tractor',small,f=>balloonTractor(f,.30),[0,.010,0],true)
  k.make('Gas bottle',right,f=>{
    shoe(f,.22,.46)
    cradle(f,-.13,.092,.060,.070)
    cradle(f,.13,.092,.060,.070)
    f.at([0,.092,0],()=>{
      f.turn([[-.215,0],[-.210,.040,s.guard],[-.180,.060,s.guard],[.150,.060,s.guard],[.150,.0605,s.cream],[.180,.0605,s.cream],[.180,.058,s.guard],[.215,.030,s.guard],[.225,.018,s.brass],[.262,.018,s.brass],[.262,0,s.brass]])
      if(f.near){
        f.at([0,.022,.245],()=>upright(f,[0,0,0],()=>f.turn([[0,.007],[.026,.007,s.brass],[.028,.026,s.attack],[.040,.026,s.attack],[.040,0,s.attack]])))
        f.stencil('2',.055,Forge.round(.0603,Math.PI/2+.4,-.02),s.cream)
        band(f,-.13,.0605,.9)
        band(f,.13,.0605,.9)
      }
    })
    f.tube([[0,.115,.268],[.03,.150,.24],[.06,.140,.14],[.055,.110,.05]],.0075,s.ribbed,{smooth:f.near})
  })
  k.links.push({from:[.08,.06,.12],to:[-.05,.06,.18],r:.0065,paint:s.ribbed})
  k.animate=(seconds,fire=0)=>{
    const open=openness(k.act,fire), gone=k.act.live && k.act.since<20 && k.act.open>.4
    small.visible=!gone
    small.scale.setScalar(1+.05*Math.sin(seconds*4)+1.2*open)
    small.rotation.z=.05*Math.sin(seconds*2.3)
    small.position.y=.035+.01*Math.sin(seconds*3)+.25*open
  }
  k.animate(0)
}

// ---- The elf stone ----------------------------------------------------------------------------------

/** A mossy stone with a blue door, a lit window and a chimney. Its foot at y = 0, about one metre high at size 1. */
export function elfStone(f:Forge, size:number) {
  f.within(new T.Matrix4().makeScale(size,size,size),()=>{
    const n=f.near ? 13 : 5
    upright(f,[0,0,0],()=>{
      const cuts:Cut[]=Array.from({length:n+1},(_,i)=>{const t=i/n, a=t*Math.PI/2;return [.86*Math.sin(a),i===n ? 0 : .56*Math.cos(a)**.62*(1+.05*Math.sin(i*2.3)),t>.62 ? farm.moss : t>.52 ? farm.mossDeep : farm.stone] as Cut})
      f.turn([[0,.50],...cuts],{sides:f.near ? 17 : 8,wear:0})
    })
    if(f.near){
      for(let i=0;i<14;i++){const a=i*2.4;f.at([.52*Math.cos(a),.10+.07*rnd(i),.52*Math.sin(a)],()=>f.block([0,0,0],[.20+.1*rnd(i+3),.14+.08*rnd(i+5),.14],farm.stone,{bevel:.030,fillet:.04}),[.5*rnd(i+8),-a,.6*(rnd(i+9)-.5)])}
      for(let i=0;i<90;i++){const a=6.283*rnd(i+40), t=.30+.68*rnd(i+80), r=.56*Math.cos(t*Math.PI/2)**.62;f.at([r*Math.cos(a),.86*Math.sin(t*Math.PI/2)-.01,r*Math.sin(a)],()=>f.ball(.028+.030*rnd(i),i%3 ? farm.moss : farm.mossDeep,{steps:5}))}
    }
    // The door looks back at whoever follows.
    f.at([0,.02,.535],()=>f.at([0,0,0],()=>{
      const arch=(w:number,h:number):Spot[]=>[[-w,0],[w,0],[w,h-w],...Array.from({length:7},(_,i)=>[w*Math.cos(i*Math.PI/6),h-w+w*Math.sin(i*Math.PI/6)] as Spot),[-w,h-w]]
      f.plate(arch(.165,.44),.05,s.ash,{bevel:.010})
      f.at([0,.0,.028],()=>f.plate(arch(.125,.39),.03,farm.door,{bevel:.006}))
      if(f.near){
        for(const x of [-.05,.045])f.block([x,.17,.044],[.006,.30,.004],s.ink,{bevel:.001})
        f.at([.08,.17,.052],()=>f.ball(.017,s.brass,{steps:6}))
        f.block([0,-.012,.06],[.40,.035,.13],farm.stone,{bevel:.010})
      }
    },[-.16,0,0]))
    f.at([.33,.36,.415],()=>f.at([0,0,0],()=>{
      f.turn([[-.03,.105],[.012,.105,s.ash],[.020,.095,s.ash],[.020,.082,s.ash],[.006,.080,farm.window],[.006,0,farm.window]],{wear:0,sides:f.near ? 22 : 8})
      f.block([0,0,.012],[.165,.014,.012],s.ash,{bevel:.002});f.block([0,0,.012],[.014,.165,.012],s.ash,{bevel:.002})
    },[-.35,.62,0]))
    f.at([-.20,.80,-.05],()=>upright(f,[0,0,0],()=>f.turn([[-.06,.050],[.10,.046,farm.stone],[.10,.062,farm.stone],[.128,.062,farm.stone],[.128,.036,farm.stone],[.06,0,s.dark]],{wear:0})))
  })
}
function elf(k:Kit) {
  const left=k.unit('left'), right=k.unit('right')
  k.make('Elf stone',left,f=>{
    shoe(f,.32,.42)
    f.at([0,.026,0],()=>elfStone(f,.285))
  })
  k.make('Elf garden',right,f=>{
    shoe(f,.24,.38)
    upright(f,[0,.026,0],()=>f.turn([[0,.112],[.010,.110,farm.mossDeep],[.020,.080,farm.moss],[.026,0,farm.moss]],{wear:0,sides:f.near ? 18 : 7}))
    // A lamp post, a bench and a line of washing: small people live here.
    f.rod([-.045,.04,-.08],[-.045,.200,-.08],.0055,s.ink)
    if(f.near){
      for(const x of [.03,.075])f.rod([x,.04,.07],[x,.085,.07],.004,s.ash)
      f.block([.052,.088,.07],[.075,.007,.036],s.ash,{bevel:.0015})
      f.rod([-.07,.04,.09],[-.07,.150,.09],.0035,s.ash);f.rod([.09,.04,-.03],[.09,.150,-.03],.0035,s.ash)
      f.tube([[-.07,.148,.09],[.01,.136,.03],[.09,.148,-.03]],.0015,s.rope,{smooth:true,sides:4})
      for(const [t,p] of [[.25,farm.woolRed],[.5,farm.wool],[.75,farm.woolBlue]] as const)f.at([-.07+.16*t,.124,.09-.12*t],()=>f.block([0,0,0],[.030,.030,.002],p,{bevel:.0004}),[0,.64,0])
    }
  })
  const light=k.make('Elf lamp',right,f=>f.ball(.020,farm.window,{steps:f.near ? 8 : 4}),[-.045,.210,-.08],true)
  k.links.push({from:[.06,.05,.14],to:[-.06,.05,.10],r:.005,paint:s.rope})
  k.animate=(seconds,fire=0)=>{light.scale.setScalar(1+.12*Math.sin(seconds*5)+.9*openness(k.act,fire))}
  k.animate(0)
}

// ---- The hot spring -------------------------------------------------------------------------------------

function geyser(k:Kit) {
  const left=k.unit('left'), right=k.unit('right')
  const lid=new T.Group()
  lid.position.set(0,.232,0)
  k.make('Hot spring boiler',left,f=>{
    shoe(f,.32,.42)
    upright(f,[0,.030,0],()=>{
      f.turn([[0,0],[0,.130,s.copper],[.018,.140,s.copper],[.120,.140,s.copper],[.150,.128,s.copper],[.176,.090,s.copper],[.180,.060,s.brass],[.200,.060,s.brass],[.200,.044,s.dark],[.170,0,s.dark]])
      if(f.near){
        for(const z of [.030,.112])f.turn([[z-.008,.140],[z-.008,.146,s.brass],[z+.008,.146,s.brass],[z+.008,.140,s.brass]])
        f.around(20,()=>f.facing([.146,0,.030],[1,0,0],()=>f.rivet(.0042,s.steel)))
      }
    })
    // The gauge has gone past the red.
    f.facing([0,.120,.146],[0,.25,1],()=>gauge(f,.044))
    if(f.near)for(const x of [-1,1])f.tube([[x*.135,.10,0],[x*.176,.11,0],[x*.176,.17,0],[x*.120,.182,0]],.010,s.copper,{smooth:true})
  })
  const hand=k.make('Hot spring needle',left,f=>needle(f,.040),[0,.122,.156],true)
  hand.rotation.x=-.25
  left.add(lid)
  k.make('Hot spring lid',lid,f=>upright(f,[0,0,0],()=>f.turn([[-.004,0],[-.004,.066,s.brass],[.010,.066,s.brass],[.026,.030,s.brass],[.034,.014,s.brass],[.052,.018,s.attack],[.060,.010,s.attack],[.062,0,s.attack]])),[0,0,0],true)
  k.make('Hot spring basin',right,f=>{
    shoe(f,.26,.38)
    // A step of sinter with blue water in it, dug out of the ground whole.
    upright(f,[0,.026,0],()=>{
      f.turn([[0,.110],[.010,.124,farm.sinter],[.034,.126,farm.sinter],[.052,.112,farm.sinter],[.066,.100,farm.sinter],[.072,.086,farm.sinter],[.066,.078,farm.sinter],[.052,.070,farm.sinter]],{sides:f.near ? 19 : 8,wear:0})
      f.turn([[.056,.080],[.0565,0,farm.spring]],{wear:0})
    })
    if(f.near){
      for(let i=0;i<7;i++)f.at([.05*Math.cos(i*2.4)*rnd(i+2),.083,.05*Math.sin(i*2.4)*rnd(i+2)],()=>f.ball(.006+.007*rnd(i),s.ice,{steps:5}))
      // A thermometer, and an egg on to boil.
      f.facing([.050,.080,-.045],[.35,1,-.2],()=>{f.turn([[0,0],[0,.006,s.cream],[.110,.006,s.cream],[.110,0,s.cream]]);f.at([.0065,0,.05],()=>f.block([0,0,0],[.001,.004,.080],s.ruby,{bevel:.0002}))})
    }
  })
  k.links.push({from:[.12,.06,.06],to:[-.08,.06,.05],r:.012,paint:s.copper})
  k.animate=(seconds,fire=0)=>{
    const open=openness(k.act,fire), hiss=Math.max(0,Math.sin(seconds*3.3))
    lid.position.y=.232+.010*hiss*Math.abs(Math.sin(seconds*23))+.16*open+.05*thrown(k.act,0)
    lid.rotation.z=.14*hiss*Math.sin(seconds*21)+.9*open
    hand.rotation.z=reading(.82+.10*Math.sin(seconds*17)*hiss+.2*open)
  }
  k.animate(0)
}
const draw:Record<FarmKind,(k:Kit)=>void> = {egg,slurry,waffle,crane,ram,jumper,umbrella,balloon,elf,geyser}

/** As item-models build(): geometry is shared per name, each part leased. */
export function farmModel(kind:FarmKind):ItemModel {
  const kit=new Kit('circuit')
  kit.root.name=kind
  draw[kind](kit)
  kit.settle()
  const { root, act, anchors, animate, parts }=kit
  root.updateMatrixWorld()
  return { root, act, anchors, animate, parts, rig:p=>kit.rig(p), dispose:()=>kit.dispose() }
}
export type { Part }
