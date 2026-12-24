import * as T from 'three'
import { CastFigure } from '../../cutscene-cast'
import type { Look } from '../../cast-people'
import { mixed, sides, signOf, skins, type Body, type CastJoint } from '../../cast-body'
import { blend, columns } from '../../cast-kit'

// Viðar, four, and Ragnar Flóki, two. They are made like the other children of
// the valley, only smaller: a jersey with a knitted yoke, warm trousers and
// thick red woollen socks.

const tones=(...list:number[])=>(i:number)=>list[((i%list.length)+list.length)%list.length]
function child({name,height,head,girth,iris,hair,jersey,yoke,legs,beat,curls}:{name:string,height:number,head:number,girth:number,iris:number,hair:readonly number[],jersey:number,yoke:number,legs:number,beat:number,curls:boolean}):Look {
  const skin=skins.peach, limb=.98
  return {name,build:{height,head,shoulder:.86,girth,waist:1.08*girth,hip:1.02,limb},jaw:'round',skin,habit:'easy',beat,
    head(b) {
      b.head3(skin);b.nose(skin,'fine');b.eyes({iris,open:1.14,big:1.06},skin);b.brows(hair[1],{thick:.95,rise:.4});b.mouth('smile');b.ears(skin)
      const shade=tones(...hair)
      if(curls)b.curls(deg=>Math.abs(deg)<34?21.5:Math.abs(deg)<76?18:7.5,()=>1.7,shade,{crown:1.9,bump:1.0})
      else b.hair(deg=>Math.abs(deg)<26?19.2:Math.abs(deg)<68?18-(Math.abs(deg)-26)*.1:7,(_,t)=>1.4+.9*Math.sin(Math.PI*(.2+.7*t)),shade,{rows:3,crown:2.0})
    },
    clothes(b:Body) {
      const dark=mixed(jersey,0x101820,.24)
      b.torso((i,row)=>row===0?dark:row===5?(i%2?yoke:jersey):row===6?(i%2?jersey:yoke):row===3&&i%4===1?yoke:jersey)
      b.collar(tones(yoke,dark),{gap:6,low:132,high:139,spread:1.06,n:9})
      b.sleeves((row,i)=>row===6?dark:row===1?(i%2?yoke:jersey):row===5?yoke:jersey,1.06)
      b.legs((_,row)=>row===3?mixed(legs,0x101820,.16):legs,1);wool(b,limb*(.35+.65*b.k)*(.6+.4*girth))
    }}
}
/** Red woollen socks up to the knee, over the trousers. leg is how thick his legs are. */
function wool(b:Body,leg:number) {
  const red=0xd9302b, deep=0xa81f24, white=0xf6ead2, foot=.55+.45*b.k, top=40*b.k, calf=(10.4+top)/2
  // Half a centimetre over the trousers all the way up.
  const over=(y:number)=>{const u=y/b.k, t=Math.min(1,Math.max(0,(u-26)/18.5));return {rx:(6.5+.5*t)*leg+.55,rz:(7.2+.6*t)*leg+.55}}
  for(const side of sides) {
    const x=signOf(side)*b.hipX, hoops=[...([[0,4.4,10.6,3.4],[2.4,5.2,11.4,3.4],[6,5.1,9,2.2]] as const).map(([y,rx,rz,z])=>({y,rx:rx*foot,rz:rz*foot,x,z})),...[10.4,calf,top-3.4,top].map((y,i)=>({y,rx:over(y).rx+(i>1?.25:0),rz:over(y).rz+(i>1?.25:0),x,z:0}))]
    b.loft(hoops,columns(12).map(a=>a+15),(i,row)=>row===5||row<2&&(i<2||i>9)?white:i%2===0&&row>2?deep:red,blend<CastJoint>(('foot'+side) as CastJoint,('shin'+side) as CastJoint,8,13),'both')
  }
}
const looks={
  vidar:child({name:'Viðar',height:102,head:.83,girth:1.05,iris:0x4d8fc4,hair:[0xc99a58,0xb28446,0xd8ad6c],jersey:0x3a6690,yoke:0xf4ead6,legs:0x4d4a5c,beat:18,curls:false}),
  ragnar:child({name:'Ragnar Flóki',height:87,head:.785,girth:1.15,iris:0x5f8fae,hair:[0xeccb80,0xdcb666,0xf4da9c],jersey:0xefe3c8,yoke:0xb8342c,legs:0x7d6148,beat:21,curls:true}),
}
/** The two brothers, each with its feet at the origin of its parent, looking along +z. */
export function brothers(material:T.Material) {
  return {vidar:new CastFigure(looks.vidar,material),ragnar:new CastFigure(looks.ragnar,material)}
}
