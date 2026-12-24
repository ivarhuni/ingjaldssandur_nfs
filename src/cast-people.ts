import { columns, type P } from './cast-kit'
import { roundGlasses } from './cast-glasses'
import { Body, ink, mixed, skins, type Build, type Jaw, type Skin } from './cast-body'
import type { DriverId } from './drivers'

// The neighbours and the family, one look each. Hair, hats, beards, collars
// and stripes follow the driver cards (src/driver-art.ts, logi-art.ts,
// eyrun-art.ts) and the story cameos (src/story-portraits.ts). Below the
// shoulders, where a card stops, the clothes are a creative reading of it.
// Langafi Kristján and the motorcyclist Kristján Guðmunds are two men.
export type CastId=Exclude<DriverId,'joi'|'aron'|'kristjan'>|'kristjan'|'kristjanG'|'arelia'|'una'|'gauja'
/** How somebody stands when nothing else is asked of them. */
export type Habit='easy'|'hips'|'folded'|'clasped'|'pocket'|'braces'
/** work is a hard hat and a vest, socks is thick red wool where the shoes were, bath is for the hot pot. */
export type Dress='own'|'work'|'socks'|'bath'

export interface Look {
  name:string
  build:Build
  jaw:Jaw
  skin:Skin
  habit:Habit
  /** Steps a minute for the idle breath and sway, so a row of people never moves as one. */
  beat:number
  /** The resting lids, 0 open to 1 shut, and the resting brow, + up. */
  lid?:number
  head:(b:Body)=>void
  /** What comes off when a hard hat goes on. */
  hat?:(b:Body)=>void
  clothes:(b:Body)=>void
  /** The hair joint carries a visor instead of a ponytail. */
  visor?:boolean
  /** The hair joint carries glasses that slide down the nose. */
  slips?:boolean
  /** Bathing clothes, for somebody who wears more than trunks. */
  suit?:number
}

const {peach,ruddy,rose,copper}=skins
const cream=0xfff1cb, rubber=0x22303a
const pick=<T>(list:readonly T[],i:number)=>list[((i%list.length)+list.length)%list.length]
// One head of hair in close tones that only change from lock to lock. The body adds the sheen.
const strands=(...tints:number[])=>{
  const mean=tints.reduce((a,b,i)=>mixed(a,b,1/(i+1))), soft=tints.map(t=>mixed(t,mean,.74))
  return (column:number,_row?:number)=>pick(soft,column)
}
const noise=(deg:number,t:number)=>Math.sin(deg*.11+t*9)*Math.cos(deg*.047-t*4)

/** An open jacket over something else: the front two columns show what is under it down to the button row. */
const jacket=(main:number,shade:number,under:number,button=3,hem=shade)=>(i:number,row:number)=>
  (i===0||i===14)&&row>button?under:row===0?hem:i===3||i===4||i===10||i===11?shade:main

function trousers(b:Body,tint:number,shade:number,stripe?:number) {
  b.legs((i,row)=>stripe!==undefined&&(i===1||i===6)&&row<5?stripe:row===0||i===3||i===4?shade:tint)
}

export const looks:Record<CastId,Look>={
  // Langamma, the voice on the radio: a cloud of white hair, teal half-moon
  // glasses and a lavender shawl held by a gold brooch.
  arelia:{name:'Adda Langamma',build:{height:161,head:.97,shoulder:.86,girth:1.06,waist:1.02,hip:1.08,limb:.86},jaw:'round',skin:rose,habit:'clasped',beat:13,
    head(b) {
      b.head3(rose,{top:false})
      b.nose(rose,'fine')
      b.eyes({iris:0x457982,tired:1},rose)
      b.brows(0x5d6574,{rise:-.2,thick:1})
      b.mouth('smile',0xb54b4e)
      b.ears(rose,0xffd574)
      b.curls(deg=>Math.abs(deg)<30?21.8-Math.abs(deg)*.03:Math.abs(deg)<75?20-(Math.abs(deg)-30)*.23:6.4,
        (deg,t)=>2.6+.8*noise(deg*2.4,t)+1.9*Math.sin(Math.PI*t),(i,row)=>(i*3+row)%5?0xf3f1ea:0xdce4e9,{crown:4.4,bump:1.3})
      b.glasses(0x1b5160,{half:true})
    },
    clothes(b) {
      const coat=0x53426d, dark=0x33284d
      b.torso((i,row)=>i===3||i===4||i===10||i===11||row<1?dark:coat)
      b.skirt(42,5.4,(i,row)=>row===0&&i%5===2?dark:i===0||i===14?0x46375e:i%4===3?dark:coat)
      b.sleeves(row=>row===6?0x908ebd:row>3?0x4b3b64:coat,.98)
      b.legs(0x2c2a3c)
      b.shoes(0x3a2c33,0x1a1a24,{top:24,cuff:0x908ebd})
      // The shawl lies over both shoulders and closes in two long points.
      const angles=columns(14), rim=(deg:number)=>{const c=Math.cos(deg*Math.PI/180);return c>0?116-11*c**3:118+4*c}
      const points:P[]=[], faces:[number,number,number,number][]=[]
      for(const deg of angles) {
        const a=deg*Math.PI/180, w=.4+.6*b.k
        points.push([9.6*w*Math.sin(a),139.5*b.k,8.4*w*Math.cos(a)],[23.4*w*Math.sin(a),129.6*b.k,13.4*w*Math.cos(a)+.4],
          [27*w*Math.sin(a),rim(deg)*b.k,15.8*w*Math.cos(a)+.6],[26.6*w*Math.sin(a),(rim(deg)-2.2)*b.k,15*w*Math.cos(a)+.6])
      }
      for(let i=0;i<14;i++)for(let r=0;r<3;r++) {
        const p=i*4+r, q=((i+1)%14)*4+r, hex=r===2?cream:r===1?(i%2?0x908ebd:0x7f7cb0):(i%2?0xa5a3cd:0x908ebd)
        faces.push([p,p+1,q,hex],[q,p+1,q+1,hex])
      }
      b.surface(points,faces,'chest')
      const shawl=(deg:number,y:number):P=>{
        const a=deg*Math.PI/180, w=.4+.6*b.k, t=(129-y)/(129-rim(deg))
        return [(24+3.6*t)*w*Math.sin(a),y*b.k,(14.1+2.4*t)*w*Math.cos(a)+.5]
      }
      b.ribbon(shawl,Array.from({length:14},(_,i)=>[-78+i*12,i%2?121:117.4] as const),1.15,cream,'chest')
      b.collar((i)=>i%2?0xa5a3cd:0x908ebd,{gap:34,low:134,high:142,spread:1.12,n:7})
      const brooch=b.chest(5.4)(0,122)
      b.ball(brooch,[2.5,2.5,1.2],0xefbd68,'chest',8,3)
      b.ball([brooch[0],brooch[1],brooch[2]+.9],[1.5,1.5,.8],0x145666,'chest',6,3)
    }},

  // Langafi: green cap with a mountain on it, a big grey moustache, a checked
  // red shirt under a quilted teal waistcoat.
  kristjan:{name:'Kristján',build:{height:171,head:1.02,shoulder:.96,girth:1.1,waist:1.1,hip:1.02},jaw:'square',skin:ruddy,habit:'braces',beat:11,
    head(b) {
      b.head3(ruddy,{top:false})
      b.nose(ruddy,'round')
      b.eyes({iris:0x7eaba0,tired:1},ruddy)
      b.brows(0x69687a,{thick:1.7})
      b.mouth('smile',0x713331)
      b.ears(ruddy)
      b.moustache(0xdfe3e2,{wide:7.6,deep:2,droop:2.4,y:7})
      b.curtain(58,()=>7.6,()=>1.1,strands(0xe1ded0,0x9aa7b4,0x728395),{top:18.6,rows:2,n:6})
      b.cap((i,row)=>row>2?0x2f7766:i>11||i<2?0x3d8372:i<5?0x256a5b:0x1e5a4c,0x1b4d52,0x0f2c35)
      const badge=(u:number,v:number):P=>{const q=b.skullAt(u,19,3.7);return [q[0],v,q[2]-.12*Math.max(0,v-26)]}
      b.ribbon(badge,[[-15,22.6],[0,28.4],[15,22.6]],1.8,0xfff1cb,'head')
    },
    clothes(b) {
      const shirt=0xbf513e, line=0xf3ab55, vest=0x326769, dark=0x1f4850
      b.torso((i,row)=>(i===0||i===14)&&row>3?0x173147:row===0?dark:i%3===1?dark:vest)
      for(const y of [92,101,110,119])b.ribbon(b.round(.5),[[38,y],[70,y],[110,y],[150,y],[180,y],[210,y],[250,y],[290,y],[322,y]],.8,dark,b.trunk)
      b.sleeves((row,i)=>row===6?0x8d3a34:row%2?(i%3===0?0x9c4036:shirt):i%3===1?line:shirt,1.06)
      b.lapels(0x3f7f80,{from:138,to:110,wide:8,gap:3.6,notch:false})
      b.collar(shirt,{gap:26,low:133,high:142,spread:1.14,n:6})
      b.zip(0xb5c8ce,80,110,.9)
      for(const s of [1,-1])b.plate(b.chest(1),[[s*5.6,99],[s*13,99],[s*12.6,90],[s*5.8,90]],dark,b.trunk)
      trousers(b,0x4c4a45,0x3a3935)
      b.shoes(0x2f4a3d,0x16201d,{top:33,cuff:0x4d7a5f})
    }},

  // Bettý at Sæból: silver hair in a bun, a petrol coat, and the red scarf
  // with a lamb on it. She looks stern until she smiles.
  betty:{name:'Bettý',build:{height:167,head:.97,shoulder:.89,girth:.99,waist:.95,hip:1.02,limb:.88},jaw:'heart',skin:rose,habit:'folded',beat:12,
    head(b) {
      b.head3(rose,{top:false})
      b.nose(rose,'fine')
      b.eyes({iris:0x639598,tired:1},rose)
      b.brows(0x5a4241,{tilt:.7,thick:1.1})
      b.mouth('stern',0x9f4c4b)
      b.ears(rose,0xb4d9df)
      b.hair(deg=>Math.abs(deg)<25?21.6-deg*.05:Math.abs(deg)<70?20.4-(Math.abs(deg)-25)*.2:7,(deg,t)=>1.9+1.5*Math.sin(Math.PI*(.2+.7*t))+(deg<0?.5:0),
        strands(0xabc0cc,0xd5e0e4,0x8ba1b3,0xfff4df),{rows:3,crown:2.8})
      b.lock([b.skullAt(-34,21.4,1.6),b.skullAt(-8,24.4,3),b.skullAt(24,23.4,3),b.skullAt(52,17.4,2.2)],4.2,1.5,0xfff4df)
      b.ball([-2,32.4,-8.6],[6.2,5.4,5.8],strands(0xabc0cc,0xfff4df,0x8196a6),'head',8,4)
    },
    clothes(b) {
      const coat=0x1f5a6c, dark=0x183f52, light=0x2f7183, scarf=0xde4145, deep=0xa32438
      b.torso((i,row)=>i===3||i===4||i===10||i===11||row===0?dark:coat)
      b.skirt(50,4.6,(i,row)=>row===0?dark:i%4===3?dark:coat)
      b.sleeves(row=>row===6?light:row===5?dark:coat)
      b.lapels(light,{from:134,to:106,wide:9,gap:5})
      for(const y of [100,90,80])b.ball(b.chest(1.1)(2.6,y),[1.1,1.1,.6],0xffbf68,b.trunk,5,3)
      b.legs(0x27303e)
      b.shoes(0x233b48,0x101b26,{top:30,cuff:0x2f7183})
      // The scarf: a thick roll round the neck and a pointed fold on the chest.
      b.loft([{y:132*b.k,rx:12.4,rz:10.4},{y:136.5*b.k,rx:12.8,rz:11},{y:140.5*b.k,rx:9.8,rz:8.9}],columns(10),(i,row)=>row?scarf:i%2?deep:scarf,'chest','none')
      b.plate(b.chest(2.6),[[-11.4,133],[0,136],[11.4,133],[6,121],[0,113.5],[-6,121]],deep,'chest')
      b.plate(b.chest(3),[[-10.6,133],[0,136],[10.6,133],[5.4,123.4],[0,118],[-5.4,123.4]],scarf,'chest')
      b.ribbon(b.chest(3.4),[[-8.6,129],[-5.6,126.6],[-2.8,128],[0,125.4],[2.8,128],[5.6,126.6],[8.6,129]],.9,0xffab80,'chest')
      b.plate(b.chest(3.7),[[-1.9,121.2],[1.3,121.4],[1.9,119.4],[-1.7,119]],0xfff4e6,'chest')
    }},

  // Logi, 15, 184 cm: fair curls over short sides, a lopsided smile and a
  // teal racing jacket with ivory shoulders.
  logi:{name:'Logi Bróðir',build:{height:184,head:.94,shoulder:.98,girth:.86,waist:.86,hip:.9,limb:.92},jaw:'lean',skin:{base:0xf6b68f,light:0xffdbb2,mid:0xd77e62,deep:0xa4563f,blush:0xee9f7f},habit:'pocket',beat:17,
    head(b) {
      const skin=looks.logi.skin
      b.head3(skin,{top:false})
      b.nose(skin,'fine')
      b.eyes({iris:0x3d8fb5},skin)
      b.brows(0x8a6238,{tilt:.25,thick:1.2})
      b.mouth('wry',0xa8523f)
      b.ears(skin,0xd8f2f6)
      // Short faded sides first, then the mop on top.
      b.hair(deg=>Math.abs(deg)<52?20.5:Math.abs(deg)<80?13.6:6.8,()=>1.15,(_,row)=>row<1?0xb98c5e:0x9a7448,{rows:3,crown:1})
      b.curls(deg=>Math.abs(deg)<56?19.4+1.6*Math.sin(deg*.12):21.6,(deg,t)=>2.2+.8*Math.sin(Math.PI*t)+(Math.abs(deg)<70?1.1*(1-t):0),
        (i,row)=>pick([0xe0c283,0xd2ae6c,0xeed79c],i*2+row),{rows:5,n:22,crown:4.6,bump:1.7})
    },
    clothes(b) {
      const teal=0x079495, navy=0x15344a, ivory=0xf9efda, orange=0xff7740, light=0x49d2bd
      b.torso((i,row)=>(i===0||i===14)&&row>4?ivory:row===0?navy:row>=5?ivory:row===2&&i!==0&&i!==14?navy:i===3||i===11?navy:teal)
      b.ribbon(b.chest(.7),[[-17.6,106],[-10,117.6],[-3,108]],2.6,ivory,'chest')
      b.ribbon(b.chest(.7),[[17.6,106],[10,117.6],[3,108]],2.6,ivory,'chest')
      b.sleeves((row,i)=>row<=1?ivory:row===2?(i<4?orange:ivory):row===3?navy:row===6?navy:row===5&&i%4===0?light:teal,.94)
      for(const s of [1,-1])b.ribbon(b.chest(.8),[[s*7,134.6],[s*13,132.4],[s*18,128]],1.6,orange,'chest')
      b.collar((i)=>i===0||i===7?light:navy,{gap:32,low:130,high:141.6,spread:1.18,n:8})
      b.loft([{y:133*b.k,rx:8.2,rz:7.6},{y:139*b.k,rx:7.3,rz:6.9,z:.2}],columns(8),0xe9e0cf,'chest','none')
      b.zip(ink,80,128,1.2)
      b.plate(b.chest(1.3),[[-1.5,130],[1.5,130],[1.4,123],[-1.4,123]],orange,'chest')
      trousers(b,0x1c2b40,0x142033,light)
      b.shoes(0xf4f1ea,0xff7740,{cuff:teal,toe:0xffffff})
    }},

  // Gummi í Ástúni: thin as a rake under the red cap, ginger stubble and blue
  // overalls with a spanner in the pocket. He has thick round glasses that
  // slide down his nose, a yellow pair up on the cap and a red one in the
  // pocket, and never knows where his glasses are.
  gummi:{name:'Gummi í Ástúni',build:{height:180,head:.97,shoulder:.9,girth:.72,waist:.8,hip:.86,limb:.8},jaw:'lean',skin:ruddy,habit:'hips',beat:15,slips:true,
    head(b) {
      b.head3(ruddy,{stubble:0xb96a48,top:false})
      b.nose(ruddy,'long')
      b.eyes({iris:0x428e98,big:1.32},ruddy)
      b.brows(0x823e29,{tilt:.35,thick:1.5,rise:1.7})
      b.swayAt=[0,b.headY+13*b.hs,13*b.hs]
      roundGlasses(b,{y:12.7,z:14.2,rim:(_,row)=>row>8||row<2?0x3c5480:0x17233b,bind:'sway',glint:0xe6fbff,arms:true})
      b.mouth('smile',0x713331)
      b.ears(ruddy)
      b.moustache(0x8f4d34,{wide:5,deep:1.1,droop:.7,y:7})
      b.curtain(58,()=>7,()=>1,strands(0x8f4d34,0xb9713f,0xa45b42),{top:18.4,rows:2,n:6})
    },
    hat(b) {
      b.cap((i,row)=>row>2?0xd94326:i>11||i<2?0xe84c28:i<5?0xc93a28:0xb5332b,0xf25526,0x712637)
      const badge=(u:number,v:number):P=>{const q=b.skullAt(u,19,3.8);return [q[0],v+1.4,q[2]-.1*Math.max(0,v-25)]}
      b.plate(badge,[[-13,25],[13,25],[14,20.8],[-14,20.8]],cream,'head')
      for(const [u,v] of [[-9,24],[0,21.9],[9,24]] as const)b.plate(badge,[[u-4.4,v+1],[u+4.4,v+1],[u+4.4,v-1],[u-4.4,v-1]].map(([p,q])=>[p,q] as const),ink,'head')
      roundGlasses(b,{y:26.4,z:15.6,r:4.3,thick:.8,apart:5,lean:.36,n:9,rim:0xffc531,bind:'head',lens:0x8fd3ea,glint:0xf2fdff})
    },
    clothes(b) {
      const blue=0x3f5f9e, dark=0x2b467c, light=0x6f97d0
      b.torso(jacket(blue,dark,0x223446,4,blue))
      b.lapels(light,{from:137,to:113,wide:8.4,gap:4})
      b.collar((i)=>i<1||i>5?light:blue,{gap:26,low:132,high:142,spread:1.2,n:7})
      b.sleeves((row)=>row===2?0xf8b15b:row===6?dark:blue,1.02)
      b.zip(0xb5c8ce,80,112,1)
      b.plate(b.chest(1),[[5,118],[14.5,117],[14.2,107],[5.2,107.6]],dark,'chest')
      b.ribbon(b.chest(1.6),[[7.6,113],[7.6,121.6]],1.5,0xccdfe6,'chest')
      b.ribbon(b.chest(1.6),[[6.2,124.4],[6.9,121.8],[8.4,121.8],[9.1,124.4]],1.1,0xccdfe6,'chest')
      b.ribbon(b.chest(1.8),Array.from({length:9},(_,i)=>[11.2+2.9*Math.cos(i*Math.PI/4),119.4+2.9*Math.sin(i*Math.PI/4)] as const),1.25,0xff5a4a,'chest')
      b.ribbon(b.chest(2),[[13.2,121.4],[15.4,125.6],[14.8,127]],1.1,0xff5a4a,'chest')
      trousers(b,blue,dark)
      b.shoes(0x3a2c26,0x171c24,{top:22,cuff:0x5d4536})
    }},

  // Mummi, Jói's brother: black hair on end, goggles pushed up on an orange
  // strap, two days of stubble and a teal work jacket.
  brodir:{name:'Mummi',build:{height:178,head:1,shoulder:1.05,girth:1.08,waist:1.02,limb:1.05},jaw:'square',skin:copper,habit:'hips',beat:14,lid:.18,
    head(b) {
      b.head3(copper,{stubble:0x8d5347})
      b.nose(copper,'square')
      b.eyes({iris:0x66899f,tired:1},copper)
      b.brows(0x151c30,{tilt:.9,thick:1.6})
      b.mouth('wry',0x642f2a)
      b.ears(copper)
      b.hair(deg=>Math.abs(deg)<48?21.4:Math.abs(deg)<84?14:6.4,(deg,t)=>1.6+1.1*noise(deg*2,t)+.8*t,strands(0x151c30,0x394a61,0x222838),{rows:3,crown:2})
    },
    hat(b) {
      const tints=[0x151c30,0x394a61,0x222838]
      b.spikes([[-150,20,6,8],[-112,21,7,-10],[-74,23,7.5,-10],[-40,27,7,-12],[-8,28.6,6.4,-10],[26,28.4,7,12],[58,26,8,14],[92,23,8,14],[126,21,7,10],[176,20,6.4,0],[-100,14,5.6,-12],[106,14,6,12]],3.6,(i,row)=>tints[(i+row)%3])
      b.goggles(0xe47633,0x374153,0x2d6a82,0x9fe6f0,22.6)
    },
    clothes(b) {
      const teal=0x167a83, dark=0x124054, tan=0xedb078
      b.torso(jacket(teal,dark,0x213345,4))
      b.lapels(0x49a7a2,{from:137,to:111,wide:8.6,gap:4})
      b.collar((i)=>i<1||i>5?0x49a7a2:dark,{gap:26,low:132,high:142.4,spread:1.2,n:7})
      b.sleeves(row=>row===2?tan:row===5?dark:row===6?dark:teal,1.04)
      b.ribbon(b.round(.6),[[52,121],[90,118],[130,118],[180,118],[230,118],[270,118],[308,121]],3,tan,'chest')
      b.plate(b.chest(1),[[5.4,116],[14.8,114.6],[14.4,104.8],[5.6,105.4]],0x214953,'chest')
      b.ribbon(b.chest(1.5),[[6.6,113],[13.4,112.2]],.9,0x5dbed2,'chest')
      b.ribbon(b.chest(1.1),[[-1.2,112],[1.6,106]],2,0xe78245,'chest')
      trousers(b,0x2b3d4c,0x1e2d3a,0xedb078)
      b.shoes(0x33302f,0x12181f,{top:22,cuff:0x57504b})
    }},

  // Siggi á Sæbóli: the ribbed green hat, a walrus moustache with sideburns,
  // and a tan collar on a moss-green jacket.
  siggi:{name:'Siggi á Sæbóli',build:{height:176,head:1.02,shoulder:1,girth:1.14,waist:1.16},jaw:'round',skin:ruddy,habit:'braces',beat:12,
    head(b) {
      b.head3(ruddy,{top:false})
      b.nose(ruddy,'round')
      b.eyes({iris:0x749d8a,tired:1},ruddy)
      b.brows(0x6b5243,{thick:1.5})
      b.mouth('grin')
      b.ears(ruddy)
      b.moustache(0xe9e2d0,{wide:7.4,deep:2.1,droop:2.2,y:7.4})
      for(const s of [1,-1])b.lock([b.skullAt(s*74,15,.6),b.skullAt(s*72,9.6,1.1),b.skullAt(s*62,3.6,.9)],2.6,1.1,0xd2ccc1)
      b.dome([[20,1.06],[25,1.09],[29.4,.98],[32.6,.7],[34.2,.36]],34.9,(i)=>i%2?0x4a7d58:0x2f5d45,{slant:2.4})
      const rib=(lift:number)=>(deg:number,y:number):P=>b.skullAt(deg,y,lift)
      b.loft([17.6,19.6,23.4,24.8].map((y,i)=>{const p=b.skullAt(90,y-1,[1.2,3,3,1.6][i]), q=b.skullAt(0,y-1,[1.2,3,3,1.6][i]);return {y,rx:p[0],rz:q[2]}}),columns(16),(i,row)=>row===1?(i%2?0x3f7359:0x356650):0x2d5a45,'head','none')
      b.plate(rib(3.5),[[-13,23.4],[11,23.4],[12,18.8],[-13,18.8]],0xf8ba5c,'head')
      b.plate(rib(3.8),[[-9,19.6],[-1,22.6],[8,19.6]],0x874633,'head')
    },
    clothes(b) {
      const green=0x44715d, dark=0x2c4f48, tan=0xcc7936
      b.torso(jacket(green,dark,0xb8d2be,4))
      b.lapels(tan,{from:138,to:110,wide:9.6,gap:3.6})
      b.collar((i)=>i%2?tan:0xaf602f,{gap:24,low:131,high:143,spread:1.28,n:7})
      b.sleeves(row=>row===6?tan:row===5?dark:green,1.08)
      for(const y of [104,95,86])b.ball(b.chest(.9)(1.4,y),[1.1,1.1,.6],0xe9bb65,b.trunk,5,3)
      trousers(b,0x4a4437,0x39342b)
      b.shoes(rubber,0x101b26,{top:32,cuff:0x465843})
    }},

  // Guðni: silver-streaked hair swept back, a broad dark beard going grey and
  // a sheepskin collar on a blue jacket.
  gudni:{name:'Guðni',build:{height:181,head:1.02,shoulder:1.12,girth:1.14,waist:1.08,limb:1.08},jaw:'square',skin:copper,habit:'folded',beat:11,lid:.12,
    head(b) {
      b.head3(copper)
      b.nose(copper,'square')
      b.eyes({iris:0x66899f,tired:1},copper)
      b.brows(0x4e3d3a,{tilt:.8,thick:1.7})
      b.mouth('line',0x642f2a)
      b.ears(copper)
      b.hair(deg=>Math.abs(deg)<40?23.6-Math.abs(deg)*.02:Math.abs(deg)<84?16.6:6.4,(deg,t)=>1.7+1.8*Math.sin(Math.PI*(.15+t*.6))+.5*noise(deg*2,t),
        (i,row)=>i>2&&i<12&&row<2?(i%3?0x8d8784:0xa4a4a0):strands(0x514245,0x6a5a5a,0x5b4a4c)(i,row),{rows:3,crown:3.4})
      b.beard({drop:5.2,rise:2.3,tint:(i,row)=>i>2&&i<5&&row?0x82919e:strands(0x493842,0x5a4a52,0x3c2f38)(i,row)})
      b.moustache(0x54434a,{wide:6.2,deep:1.5,droop:1.6,y:6.7})
      b.lock([b.face(1.4)(-2,2.2),b.face(2.6)(-.5,-.5),[0,-6.4,10.6]],3,1.4,0xc9c3ad,'jaw')
    },
    clothes(b) {
      const blue=0x254c78, dark=0x172945, fleece=0xf2d7a8
      b.torso(jacket(blue,dark,0x162635,3))
      b.sleeves((row,i)=>row===6?fleece:row===5?dark:row===2&&i%2?0x416b9c:blue,1.1)
      b.lapels(fleece,{from:138,to:106,wide:10.4,gap:3.8,lift:1.6,notch:false})
      b.collar((i)=>i%2?fleece:0xfff1d1,{gap:24,low:130,high:143.5,spread:1.42,n:9})
      b.ribbon(b.round(.6),[[40,116],[80,115],[130,115],[180,115],[230,115],[280,115],[320,116]],.9,0x7497bf,'chest')
      b.ball(b.chest(.9)(1.6,102),[1.2,1.2,.6],0xffb560,b.trunk,5,3)
      trousers(b,0x3a4450,0x2b333d)
      b.shoes(0x3b3029,0x151b22,{top:30,cuff:0x5d4b3c})
    }},

  // Mundi: tweed flat cap, round wire glasses and a long white beard.
  mundi:{name:'Mundi',build:{height:173,head:1,shoulder:.92,girth:1,waist:1.04,limb:.94},jaw:'lean',skin:peach,habit:'clasped',beat:10,
    head(b) {
      b.head3(peach,{top:false})
      b.nose(peach,'long')
      b.eyes({iris:0x587f9c,open:.9,tired:1},peach)
      b.brows(0xfff4dd,{thick:1.9,rise:.3})
      b.mouth('line',0x783e35)
      b.ears(peach)
      b.curtain(58,()=>5.6,(deg,t)=>1.2+.5*noise(deg*3,t),strands(0xe5e0cc,0xfcf1d4,0x9dabb8),{top:18.6,rows:2,n:6})
      b.beard({drop:9.4,rise:2.2,span:100,point:4.6,tint:strands(0xfff8dd,0xdfded3,0xb9c3cc,0xf3ecd6)})
      b.moustache(0xfff8dd,{wide:5.6,deep:1.5,droop:2.1,y:7})
      b.glasses(0x2b2a32,{r:3.3})
      // The cap is broad and low, pulled forward over a short peak.
      b.dome([[18.6,1.04],[21.4,1.22],[24.6,1.2],[27.6,.82]],28.8,(i,row)=>pick([0x77695c,0x827466,0x6e6055],i*2+row),{slant:2.6,ahead:2.4})
      b.peak(0x8d806d,0x40373c,18.9,9.6,58)
    },
    clothes(b) {
      const coat=0x965341, dark=0x703933, check=0xe79c68, olive=0x5b654e
      b.torso((i,row)=>(i===0||i===14)&&row>3?0xe5bb82:(i+row)%4===0?0xa8634b:row===0||i%5===3?dark:coat)
      for(const y of [90,108,122])b.ribbon(b.round(.5),[[34,y],[80,y],[130,y],[180,y],[230,y],[280,y],[326,y]],.8,check,b.trunk)
      for(const x of [-13,13])b.ribbon(b.chest(.5),[[x,78],[x,96],[x*1.05,112],[x,124]],.8,check,b.trunk)
      b.lapels(olive,{from:138,to:108,wide:8.8,gap:3.4,notch:false})
      b.collar(olive,{gap:24,low:132,high:142,spread:1.2,n:7})
      b.sleeves((row,i)=>row===6?olive:(i+row)%4===0?check:(i+row)%2?coat:dark,1)
      trousers(b,0x554638,0x433629)
      b.shoes(0x4a3327,0x1a1714,{top:26,cuff:0x6b4d39})
    }},

  // Halli í Hrauni: a red beard you can see across the valley, eyes shut with
  // laughter, and a lopapeysa.
  halli:{name:'Halli í Hrauni',build:{height:183,head:1.02,shoulder:1.12,girth:1.16,waist:1.12,limb:1.08},jaw:'square',skin:peach,habit:'hips',beat:16,
    head(b) {
      b.head3(peach)
      b.nose(peach,'round')
      b.laughing()
      b.brows(0x8a3d20,{thick:1.6,rise:.5})
      b.ears(peach)
      const red=[0xc9481c,0xf0702a,0xa83a18,0xff9346]
      b.hair(deg=>Math.abs(deg)<46?21.6:Math.abs(deg)<84?13:6.4,(deg,t)=>2+1.2*noise(deg*2.2,t)+1.2*t,strands(...red),{rows:3,crown:3})
      b.spikes([[-58,21,7,-12],[-32,23,8,-10],[-6,24,8.4,8],[22,23.4,8,12],[50,21,7,12],[96,20,6.6,12],[-96,20,6.6,-12],[-20,28,7,-8],[18,28,7,10],[150,20,6,8],[-150,20,6,-8]],4,(i,row)=>red[(i+row)%4])
      b.beard({top:deg=>Math.abs(deg)<30?2.8:11,drop:6.4,rise:3,span:106,tint:strands(...red)})
      b.moustache(0xe5642a,{wide:6.8,deep:1.8,droop:1.3,y:7.2})
      b.mouth('grin')
    },
    clothes(b) {
      const wool=0xead9b4, blue=0x47567c, deep=0x2f3b5c, rust=0xbf4a2e
      b.torso((i,row)=>row===6?blue:row===5?(i%2?wool:blue):row===4?(i%2?deep:wool):row===0?blue:wool)
      const zig=(y:number,tint:number,wide=1.5)=>b.ribbon(b.round(.6),Array.from({length:21},(_,i)=>[i*18,y+(i%2?1.9:-1.9)] as const),wide,tint,'chest')
      zig(122,cream)
      zig(114.4,rust,1.2)
      b.collar((i)=>i%2?blue:0x7f8bb0,{gap:0,low:131,high:143,spread:1.2,n:10})
      b.sleeves((row,i)=>row===1?(i%2?blue:wool):row===2?(i%2?deep:wool):row===6?blue:row===5?(i%2?rust:wool):wool,1.12)
      trousers(b,0x39414d,0x2a313b)
      b.shoes(0x4b3626,0x191613,{top:26,cuff:0x8a6a4c})
    }},

  // Mummi Sigurvins, the radio: long brown hair, sunglasses, a goatee and a
  // leather jacket. His guitar comes separately (castGuitar).
  sigurvins:{name:'Mummi Sigurvins',build:{height:181,head:.99,shoulder:1,girth:.94,waist:.92},jaw:'lean',skin:peach,habit:'easy',beat:18,
    head(b) {
      b.head3(peach)
      b.nose(peach,'long')
      b.brows(0x4b2b27,{thick:1.3})
      b.mouth('grin')
      b.ears(peach)
      const hair=[0x5a3228,0x7e4730,0x43252a,0x96592f]
      b.hair(deg=>Math.abs(deg)<24?21.8:Math.abs(deg)<62?19:8,(deg,t)=>2.1+1.3*noise(deg*2,t)+.9*t,strands(...hair),{rows:3,crown:3.2})
      b.curtain(64,deg=>-6.4-1.6*Math.cos(deg*.2),(deg,t)=>2+1.6*t+.8*noise(deg*3,t),strands(...hair),{top:19,rows:4,n:8})
      b.lock([b.skullAt(-30,24,2),b.skullAt(-52,20,3),b.skullAt(-74,12,3),b.skullAt(-80,3.6,3)],3,1.4,(_,r)=>hair[r%4])
      b.lock([b.skullAt(6,25,2),b.skullAt(40,22,3),b.skullAt(70,14,2.8),b.skullAt(78,4,2.8)],3.2,1.4,(_,r)=>hair[(r+1)%4])
      // Wraparound shades, the one pair of eyes nobody sees.
      const on=b.face(1.4)
      for(const s of [1,-1]) {
        b.plate(on,[[s*1,14.8],[s*9.6,15.4],[s*9.4,12.2],[s*6.6,10.5],[s*2.6,10.9],[s*1.2,12.6]],0x7a2346,'head')
        b.plate(b.face(1.7),[[s*2.6,14.2],[s*6,14.5],[s*4.4,11.6],[s*2.8,12.2]],0xd9597a,'head')
        b.ribbon((u,v)=>b.skullAt(u,v,1.2),[[s*42,14.6],[s*68,14],[s*92,12.8]],1.2,0x241a2c,'head')
      }
      b.ribbon(on,[[-10,15.4],[-4,15.3],[0,14.7],[4,15.3],[10,15.4]],1.1,0x241a2c,'head')
      b.moustache(0x5a3228,{wide:4.6,deep:.9,droop:1.3,y:7.3})
      b.lock([b.face(.6)(0,3.4),b.face(1.2)(0,1),[0,-3.4,10.8]],2.9,1.2,0x5a3228,'jaw',.8)
    },
    clothes(b) {
      const hide=0x2b2838, dark=0x1c1a28, shirt=0xb82a3c, edge=0x6f6790
      b.torso(jacket(hide,dark,shirt,3))
      b.lapels(0x3d384f,{from:138,to:107,wide:10,gap:4.2,lift:1.3})
      for(const s of [1,-1])b.ribbon(b.chest(1.9),[[s*10,133],[s*13.2,127],[s*2.4,109]],.8,edge,'chest')
      b.collar((i)=>i<1||i>5?0x3d384f:hide,{gap:27,low:132,high:142,spread:1.22,n:7})
      b.sleeves(row=>row===6?edge:row===4?dark:hide,.98)
      b.plate(b.chest(1.1),[[-2.2,124],[2.2,124],[0,119.4]],0xffc664,'chest')
      // The strap runs from his left shoulder to the right hip.
      b.ribbon(b.round(1.5),[[46,132],[30,122],[8,110],[-18,98],[-40,90]],3.4,0xd9862c,b.trunk)
      trousers(b,0x2c3a55,0x202b42)
      b.shoes(0x2a2026,0x12101a,{top:24,cuff:0x47363d})
    }},

  // Halla Signý: a long fair bob, a wide sea-green collar, red drops in her
  // ears and sunglasses when the hot tub calls for them.
  halla:{name:'Halla Signý',build:{height:169,head:.97,shoulder:.88,girth:.93,waist:.88,hip:.98,limb:.86},jaw:'heart',skin:rose,habit:'hips',beat:14,suit:0x0f7f86,
    head(b) {
      b.head3(rose)
      b.nose(rose,'fine')
      b.eyes({iris:0x4b8d86},rose)
      b.brows(0x8a5526,{thick:1.15,rise:.2})
      b.mouth('smile',0xb54b4e)
      const hair=[0xe09a3c,0xffcf79,0xc47a2c,0xf4b757]
      b.hair(deg=>Math.abs(deg)<18?22:Math.abs(deg)<64?20.6-(Math.abs(deg)-18)*.12:9,(deg,t)=>2.2+1.4*Math.sin(Math.PI*(.2+.7*t)),strands(...hair),{rows:3,crown:3})
      b.curtain(60,deg=>-3.6-2*Math.sin(deg*.9),(deg,t)=>2.2+2.6*t+.5*noise(deg*4,t),strands(...hair),{top:19.6,rows:4,n:10})
      b.lock([b.skullAt(-16,25,2),b.skullAt(-40,21,3.2),b.skullAt(-60,13,3),b.skullAt(-64,3,3.6)],3.6,1.5,(_,r)=>hair[r%4])
      b.lock([b.skullAt(-8,25.6,2),b.skullAt(34,22.6,3.2),b.skullAt(58,14,3),b.skullAt(62,2,3.8)],3.8,1.5,(_,r)=>hair[(r+1)%4])
      for(const s of [1,-1])b.tube([b.skullAt(s*64,6,4),b.skullAt(s*64,3.8,4.2),b.skullAt(s*64,1.2,4)],[[0,0],[1.3,.8],[0,0]],0xe0453a,'head',4)
    },
    clothes(b) {
      const green=0x12696c, dark=0x0b4750, light=0x49b0a4
      b.torso((i,row)=>row===0||i===3||i===4||i===10||i===11?dark:green)
      b.sleeves(row=>row===6?light:row===5?dark:green,.96)
      // A wide folded roll collar.
      b.loft([{y:130*b.k,rx:13.4,rz:10.8},{y:136*b.k,rx:13.8,rz:11.6},{y:142*b.k,rx:9.8,rz:9}],columns(10),(i,row)=>row?(i%2?0x379b92:light):(i%2?light:0x2a817d),'chest','none')
      b.ribbon(b.chest(.9),[[-9,128],[-4,119],[0,115.6],[4,119],[9,128]],.7,0xffc98a,'chest')
      b.plate(b.chest(1.4),[[-1.6,115.4],[0,117.4],[1.6,115.4],[0,112.6]],0xe0453a,'chest')
      trousers(b,0x2a3b58,0x1d2a43)
      b.shoes(0x8a4a2d,0x2a1a16,{top:26,cuff:0xb9683f})
    }},

  // Kristján Óskar, two metres tall: fair hair on end, arms like gateposts
  // and the blue basketball shirt with the lightning on it.
  oskar:{name:'Kristján Óskar',build:{height:200,head:.97,shoulder:1.2,girth:1.16,waist:.96,hip:1.02,limb:1.28},jaw:'square',skin:peach,habit:'easy',beat:12,lid:.15,
    head(b) {
      b.head3(peach)
      b.nose(peach,'square')
      b.eyes({iris:0x3a84a7},peach)
      b.brows(0x94562a,{tilt:.7,thick:1.7})
      b.mouth('wry',0x8a4038)
      b.ears(peach)
      const hair=[0xdfa248,0xffdc80,0xc28540,0xfff3be]
      b.hair(deg=>Math.abs(deg)<48?21.4:Math.abs(deg)<84?14.6:7,(deg,t)=>1.3+.9*noise(deg*2,t)+t,strands(...hair),{rows:3,crown:2.4})
      b.spikes([[-60,21.6,6.6,-10],[-36,23,7.6,-8],[-12,24,8,-6],[14,24,8,8],[40,23,7.6,10],[64,21.6,6.6,10],[-24,28.4,6.8,-8],[20,28.4,6.8,8],[100,21,6,10],[-100,21,6,-10],[160,20,5.6,8],[-160,20,5.6,-8]],4,(i,row)=>hair[(i+row)%4])
    },
    clothes(b) {
      const blue=0x314d86, dark=0x1c2c53, gold=0xffaf39
      b.torso((i,row)=>row===6||row===5&&(i<2||i>12||i===7||i===6)?peach.base:row===0||i===3||i===11?dark:blue)
      for(const [tint,lift,drop] of [[cream,.7,0],[gold,.9,2.6]] as const)b.ribbon(b.chest(lift),[[-12.6-drop*.2,134],[-8,126-drop],[0,117-drop],[8,126-drop],[12.6+drop*.2,134]],1.7,tint,'chest')
      b.plate(b.chest(.9),[[1.8,112],[6.2,112.6],[3.2,106.6],[6,106.8],[-2.6,96],[-.2,103.8],[-3.4,103.6]],gold,b.trunk)
      b.sleeves((row,i)=>row===0?blue:row===3||i===2&&row>2?peach.mid:row===1?peach.light:peach.base,1.02)
      trousers(b,dark,0x141f3c,gold)
      b.shoes(0xf2efe6,0x314d86,{cuff:gold,toe:0xffffff})
    }},

  // Kristján Guðmunds keeps his helmet on: red, ivory and graphite with a
  // sea-green visor.
  kristjanG:{name:'Kristján Guðmunds',build:{height:179,head:1,shoulder:1.04,girth:1,waist:.96},jaw:'square',skin:peach,habit:'folded',beat:13,visor:true,
    head(b) {
      const red=0xe84a2c, ivory=0xfdf0d5, dark=0x232a3c
      b.ball([0,14.4,-.4],[17.4,18.2,18.2],(i,row)=>i===0||i===15?dark:i===2||i===13?ivory:i===1||i===14?red:i===3||i===12?dark:row>3?ivory:i%3?0x343d52:red,'head',16,7)
      const on=(lift:number)=>(deg:number,y:number):P=>{
        const v=(y-14.4)/18.2, c=Math.sqrt(Math.max(.04,1-v*v)), a=deg*Math.PI/180
        return [(17.4+lift)*c*Math.sin(a),y,(18.2+lift)*c*Math.cos(a)-.4]
      }
      // Behind the visor he is a friendly man with milk to fetch.
      const slot=[-60,-45,-30,-15,0,15,30,45,60]
      b.ribbon(on(.7),slot.map(d=>[d,14.1+Math.abs(d)*.005] as const),slot.map(d=>9.4-Math.abs(d)*.05),dark,'head')
      b.ribbon(on(1),slot.slice(1,-1).map(d=>[d,14.1+Math.abs(d)*.005] as const),[6,7,7.8,8,7.8,7,6],peach.base,'head')
      b.plate(on(1.7),[[-2.6,15.4],[2.6,15.4],[6,11.2],[-6,11.2]],peach.light,'head')
      for(const s of [1,-1]) {
        const ring=(rx:number,ry:number,x:number,y:number,n:number)=>Array.from({length:n},(_,i)=>[s*(x+rx*Math.cos(2*Math.PI*i/n)),y+ry*Math.sin(2*Math.PI*i/n)] as const)
        b.plate(on(1.3),ring(9.6,1.75,20,13.9,10),0xfff6e6,'head')
        b.plate(on(1.45),ring(4.6,1.5,19,13.9,8),0x4d7f8c,'head')
        b.plate(on(1.6),ring(2.5,.85,19,13.9,6),ink,'head')
        b.plate(on(1.7),ring(1,.35,17.4,14.5,4),0xffffff,'head')
        b.ribbon(on(1.6),[[s*9,14.6],[s*20,15.9],[s*31,14.4]],[.4,.9,.4],ink,'head')
        b.ribbon(on(1.5),[[s*8,16.9],[s*20,17.7],[s*33,16.6]],[1,1.2,.5],0x6b4630,'head')
      }
      // The visor hangs on its own joint, at the ears.
      b.swayAt=[0,b.headY+15.4*b.hs,b.hs]
      b.ribbon(on(2.3),[[-74,14.6],[-62,14.5],[-48,14.4],[-32,14.2],[-16,14],[0,14],[16,14],[32,14.2],[48,14.4],[62,14.5],[74,14.6]],[5,7.4,9.2,10.2,10.6,10.8,10.6,10.2,9.2,7.4,5],0x1d6f7a,'sway')
      b.ribbon(on(2.6),[[-62,17],[-48,17.6],[-34,18],[-20,18.1],[-8,18]],[.8,1.6,2.2,1.6,.8],0x8fe6e4,'sway')
      b.ribbon(on(2.8),[[-56,11],[-42,11.9],[-28,12.6],[-10,10.8],[14,12.8],[25,11.6],[36,10.6],[58,11.6]],1.4,0x123a4c,'sway')
      b.tube([on(-.4)(-38,4.6),[0,2.4,19.4],on(-.4)(38,4.6)],[[2.2,3.4],[2.9,3.8],[2.2,3.4]],(i)=>i%2?red:dark,'head',5,[0,1,0])
      b.ribbon((u,v)=>[u,v,21.8-Math.abs(u)*.35],[[-6,4.4],[0,1.6],[6,4.4]],1.5,ivory,'head')
      for(const s of [1,-1])b.ball([s*17.2,13.6,2.4],[1.6,3.5,3.5],(i,row)=>row===1?0xe9bb65:red,'head',8,4)
    },
    clothes(b) {
      const dark=0x202638, graphite=0x343d52, red=0xe13c28, ivory=0xfdf0d5
      b.torso((i,row)=>row===5?(i%3?red:ivory):i===0||i===14?graphite:row===3&&i!==7?graphite:dark)
      for(const s of [1,-1])b.plate(b.chest(1),[[s*7,134],[s*18,127],[s*16,118],[s*5.4,124]],red,'chest')
      for(const s of [1,-1])b.ribbon(b.chest(1.4),[[s*8,132],[s*14,125],[s*9,122]],1.8,ivory,'chest')
      b.zip(0x5dbed2,84,130,1)
      b.sleeves((row,i)=>row===0?red:row===1?(i%2?ivory:red):row===3?graphite:row===6?red:dark,1.06)
      trousers(b,dark,graphite,red)
      b.shoes(0x161b28,0x0c1018,{top:33,cuff:red})
    }},

  // Eyrún Mamma: the high ponytail with a violet band, a wide smile and a
  // plum training jacket with lilac panels.
  eyrun:{name:'Eyrún Mamma',build:{height:173,head:.95,shoulder:.9,girth:.88,waist:.84,hip:.96,limb:.86},jaw:'heart',skin:{base:0xf8b994,light:0xffe0c0,mid:0xdc8a6b,deep:0xa65a48,blush:0xf19c86},habit:'hips',beat:17,
    head(b) {
      const skin=looks.eyrun.skin, hair=[0x8a6540,0xd9b878,0x6b4a33,0xf0d79c]
      b.head3(skin)
      b.nose(skin,'fine')
      b.eyes({iris:0x4a92ad},skin)
      b.brows(0x5c3c28,{thick:1.25,rise:.2})
      b.mouth('grin',0xc65a5c,0x8c3440)
      b.ears(skin,0xf6d98e)
      b.hair(deg=>Math.abs(deg)<20?22.4:Math.abs(deg)<70?21-(Math.abs(deg)-20)*.2:7.4,(deg,t)=>1.3+.9*Math.sin(Math.PI*(.2+.7*t)),strands(0x6b4a33,0x8a6540,0x5a3f2e,0xb08a58),{rows:3,crown:2})
      // The tail swings from its own joint.
      const root:P=[-4.6,29.4,-10.6]
      b.swayAt=[root[0]*b.hs,b.headY+root[1]*b.hs,root[2]*b.hs]
      b.ball(root,[3.2,2.9,2.8],0x9a5fc4,'sway',6,3)
      b.tube([root,[-10.6,32.4,-14.4],[-17.2,26,-15.4],[-18.6,11,-13.6],[-16.4,-3,-10.6],[-13,-12,-8.6]],[[2.4,2.2],[4,3.2],[5.2,3.8],[5.4,3.6],[4.2,2.6],[0,0]],i=>mixed(hair[i%4],hair[1],.5),'sway',6)
      for(const s of [1,-1])b.lock([b.skullAt(s*38,21.4,1),b.skullAt(s*56,15,1.4),b.skullAt(s*62,7,1.6)],1.2,.8,hair[1])
    },
    clothes(b) {
      const plum=0x34253f, dark=0x221a2d, lilac=0xb98adf, deep=0x7d4fa6, steel=0x5f7fa6
      b.torso((i,row)=>row===0?deep:i===3||i===11?lilac:row===5?steel:i===2||i===12?deep:i===0||i===14?dark:plum)
      b.collar((i)=>i<1||i>5?lilac:deep,{gap:22,low:131,high:143,spread:1.16,n:7})
      b.zip(0xd9c6f2,82,134,1)
      b.sleeves((row,i)=>row<=1?steel:i<3?lilac:row===6?deep:plum,.92)
      trousers(b,dark,0x18121f,lilac)
      b.shoes(0xf6effb,0x9a5fc4,{cuff:lilac,toe:0xffffff})
    }},

  // Gauja: a yellow side ponytail, ski goggles on her forehead and a pink
  // jacket with a navy collar.
  gauja:{name:'Gauja',build:{height:168,head:.96,shoulder:.88,girth:.92,waist:.9,hip:.97,limb:.88},jaw:'lean',skin:rose,habit:'easy',beat:18,
    head(b) {
      const hair=[0xf7c044,0xffe9a4,0xd9912f,0xf8d06a]
      b.head3(rose)
      b.nose(rose,'fine')
      b.eyes({iris:0x5397bc},rose)
      b.brows(0x996037,{thick:1.15,rise:.3})
      b.mouth('grin')
      b.ears(rose)
      b.hair(deg=>Math.abs(deg)<24?20.4:Math.abs(deg)<66?19-(Math.abs(deg)-24)*.1:7.4,(deg,t)=>1.8+1.1*Math.sin(Math.PI*(.2+.7*t)),strands(...hair),{rows:3,crown:2.4})
      const root:P=[-11.6,22,-7.6]
      b.swayAt=[root[0]*b.hs,b.headY+root[1]*b.hs,root[2]*b.hs]
      b.tube([root,[-18.6,22,-8.6],[-22.4,12,-7],[-21.6,-1,-4],[-17.6,-11,-1]],[[2.4,2.2],[4.2,3.4],[4.9,3.8],[3.9,3],[0,0]],i=>mixed(hair[i%4],hair[0],.5),'sway',6)
      b.ball(root,[2.9,2.9,2.6],0xef3261,'sway',6,3)
      b.goggles(0xcc1e50,0xcc1e50,0x135787,0x47ccd9,22.2)
    },
    clothes(b) {
      const pink=0xef3261, dark=0x921b55, navy=0x2e3970, cyan=0x66e7f2
      b.torso((i,row)=>row===0||row===2&&i!==0&&i!==14?dark:i===3||i===11?dark:pink)
      b.lapels(navy,{from:137,to:108,wide:8.6,gap:3,notch:false})
      b.ribbon(b.chest(1.5),[[-9,132],[0,112],[9,132]],2,cyan,'chest')
      b.collar((i)=>i%2?navy:0x3d4a8a,{gap:24,low:131,high:143,spread:1.22,n:7})
      b.sleeves((row,i)=>row===2?(i%2?cream:pink):row===6?navy:row===5?dark:pink,.98)
      for(const s of [1,-1])b.ribbon(b.chest(.8),[[s*17,122],[s*10,117],[s*13,106]],1.7,cream,'chest')
      trousers(b,navy,0x222b57,cyan)
      b.shoes(0xf2efe6,0xcc1e50,{top:26,cuff:0x66e7f2})
    }},

  // Una: the swinging auburn bob, gold hoops, a striped cream jumper and an
  // orange kerchief.
  una:{name:'Una',build:{height:165,head:.98,shoulder:.88,girth:1,waist:.97,hip:1.04,limb:.88},jaw:'heart',skin:peach,habit:'hips',beat:15,
    head(b) {
      const hair=[0xa8543b,0x843e31,0xe59759,0x6a2f30]
      b.head3(peach)
      b.nose(peach,'round')
      b.eyes({iris:0x487974},peach)
      b.brows(0x713328,{thick:1.2,rise:.3})
      b.mouth('grin')
      b.hair(deg=>deg<-10?21.6:deg<34?20.4:Math.abs(deg)<66?18.4:8,(deg,t)=>2.4+1.6*Math.sin(Math.PI*(.2+.7*t)),strands(...hair),{rows:3,crown:3.4})
      b.curtain(56,()=>-2.8,(deg,t)=>2.4+2.4*t+1.8*t*t+.4*noise(deg*4,t),strands(...hair),{top:19.8,rows:4,n:10})
      b.lock([b.skullAt(-14,26,2),b.skullAt(22,23,3.2),b.skullAt(48,17,3.2),b.skullAt(58,9,3)],4.2,1.6,(_,r)=>r?0xa8543b:0xe59759)
      b.lock([b.skullAt(-20,25,2),b.skullAt(-44,20,3),b.skullAt(-58,12,3)],3.4,1.5,0x843e31)
      for(const s of [1,-1])b.ribbon((u,v)=>b.skullAt(s*(62+u),v,4.2),Array.from({length:8},(_,i)=>[7*Math.sin(i*2*Math.PI/7),4+2.4*Math.cos(i*2*Math.PI/7)] as const),.9,0xffc664,'head')
    },
    clothes(b) {
      const wool=0xeed6ad, shade=0xb87c65, green=0x2e6864, scarf=0xdb5939, deep=0x932735
      b.torso((i,row)=>row===0?green:i===3||i===4||i===10||i===11?0xd6b48d:row===6?scarf:wool)
      const zig=(y:number,tint:number)=>b.ribbon(b.round(.6),Array.from({length:17},(_,i)=>[i*22.5,y+(i%2?2.4:-2.4)] as const),2,tint,b.trunk)
      zig(117,green)
      zig(99,shade)
      b.sleeves((row,i)=>row===6?green:row===3?(i%2?green:wool):wool,1)
      b.loft([{y:130.5*b.k,rx:13.2,rz:10.6},{y:135.5*b.k,rx:13,rz:11},{y:140*b.k,rx:9.4,rz:8.6}],columns(10),(i,row)=>row?scarf:i%2?deep:scarf,'chest','none')
      b.plate(b.chest(2.4),[[-8,132],[0,134],[8,132],[3.6,124],[-1,120.6],[-5,124.6]],scarf,'chest')
      b.skirt(47,6,(i,row)=>row===0?0x8a3a2e:i%3?0xb04a35:0x99402f,84)
      b.legs(0x3b4a45)
      b.shoes(0x6b3a2a,0x241613,{top:27,cuff:0x8a4f38})
    }},
}

/** Siggi and Halla Signý in the pot: bare shoulders, and whatever they never take off on their heads. */
export function bathing(b:Body,{skin,suit}:Look) {
  const trunks=0xe0453a
  b.torso((i,row)=>row===0?suit??trunks:suit!==undefined&&row<5?suit:i===3||i===4||i===10||i===11?mixed(skin.base,skin.mid,.35):row>4&&(i<2||i>12)?skin.light:skin.base)
  if(suit!==undefined)for(const s of [1,-1])b.ribbon(b.chest(.6),[[s*7.4,122],[s*7.8,128],[s*8,132.6]],2.2,suit,'chest')
  else for(const s of [1,-1])b.ribbon(b.chest(.4),[[s*3,119],[s*8.4,115.6],[s*13.6,118.4]],.9,mixed(skin.base,skin.mid,.6),'chest')
  b.sleeves((row,i)=>i===2||i===3?mixed(skin.base,skin.mid,.3):skin.base,.86)
  b.legs((i,row)=>row>3?suit??trunks:skin.base)
  b.shoes(skin.base,skin.mid,{top:10})
}

/** Work wear on a building site: a hard hat and a reflective vest over the person's own clothes. */
export function workWear(b:Body,hat:number) {
  const vest=0xd4f02a, dark=0xb3cf1c, stripe=0xf2f6f2
  const hoops=b.torsoHoops.slice(1,7).map(h=>({...h,rx:h.rx+2,rz:h.rz+2.4}))
  b.loft(hoops,columns(15).map(a=>a+12),(i,row)=>row===1||row===3?stripe:i%2?vest:dark,b.trunk,'none')
  b.ribbon(b.chest(2.9),[[0,88],[0,108],[0,128]],1,0x5a6a1a,b.trunk)
  b.inHead(()=>{
    b.hair(()=>19.4,(_,t)=>2.6+.9*Math.sin(Math.PI*(.3+t*.6)),hat,{rows:3,crown:5.4})
    b.ball([0,32.6,-1.2],[3.2,2.8,11.2],hat,'head',8,4)
    b.peak(hat,0x2a2f38,18.6,6.4,88)
  })
}
