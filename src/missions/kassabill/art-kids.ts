import * as T from 'three'
import { tr } from '../../i18n'
import { CastFigure, perform, type Act, type CastId, type Pose, type Seat } from '../../cutscene-cast'
import { looks, type Look } from '../../cast-people'
import { mixed, skins, type Body } from '../../cast-body'
import type { P } from '../../cast-kit'
import { bone, empty, enamel, leaf, Make, redPaint, sky, sun, Wobble, type Shelf } from './kit'
import { plain, type Traits } from './cart'
import type { Drive3 } from './art-cart'

// The children of the other farms and what they have built. Each car is who
// drives it: two who pull each to their own side, one who would rather fly, one
// with iron wheels, one with a rocket, and one with strong legs.

const {peach,rose,copper}=skins
const tones=(...list:number[])=>(i:number)=>list[i%list.length]
interface Sketch {name:string,height:number,head?:number,girth?:number,skin:Look['skin'],jaw?:Look['jaw'],iris:number,hair:readonly number[],style:'bob'|'short'|'braids'|'curls',jumper:number,band:number,legs:number,boots:number,freckles?:boolean,hat:(b:Body)=>void,beat:number,grin?:boolean}
/** Colander, pail, pan and melon: whatever keeps a head whole. */
const pot=(tint:number,rim:number,knob?:number)=>(b:Body)=>{
  b.dome([[17.2,1.22],[18.6,1.24],[19.2,1.15],[24,1.17],[29,1.12],[32.5,.9]],33.6,(_,row)=>row<2?rim:tint,{slant:1.5})
  if(knob!==undefined)b.ball([0,34.4,-.6],[1.7,1.5,1.7],knob,'head',8,4)
  strap(b)
}
const strap=(b:Body)=>{for(const s of [1,-1])b.ribbon((deg:number,y:number)=>b.skullAt(deg,y,.9),[[s*84,17],[s*70,8],[s*40,1]],1.3,0x5a3b2a,'head')}
const melon=(b:Body)=>{b.dome([[17.6,1.17],[20.5,1.23],[25,1.19],[29.5,1],[32.4,.66]],33.4,(i,row)=>row===0?0xbfe08a:i%3===0?0x7fbf4a:0x2f7d3a,{slant:2});strap(b)}
const colander=(b:Body)=>{b.dome([[17,1.24],[18.4,1.26],[19,1.15],[22,1.17],[25,1.16],[28,1.08],[31,.86]],32.4,(i,row)=>row<2?0xdfe6ea:(i+row)%2?0x8f9ba3:0xcdd7dd,{slant:1.5});for(const s of [1,-1])b.tube([[s*15.6,19,-3],[s*18.6,20,0],[s*15.6,19,3]],[[.8,.8],[.9,.9],[.8,.8]],redPaint,'head',5);strap(b)}
const flyer=(b:Body)=>{b.dome([[11,1.1],[15,1.13],[19,1.13],[24,1.12],[28.5,.98],[31.6,.62]],32.6,(i,row)=>row===0?0xe9d3ab:i%4===0?0x6f4526:0x8a5830,{slant:5});for(const s of [1,-1])b.ball([s*13.4,8,0],[2.4,4.6,3.6],0x8a5830,'head',8,5);b.goggles(0x3a2a20,0xd8a23a,0x3f9fc4,0xd8f4ff,22.6)}
const souwester=(b:Body)=>{b.dome([[15.2,1.62],[16.6,1.42],[18.6,1.16],[24,1.18],[28.6,1.02],[31.6,.66]],32.8,(i,row)=>row===0?0xd99a12:i%5===2?0xf0b21c:0xffc629,{slant:3.2,ahead:-1});strap(b)}

function sketch({name,height,head=.86,girth=1.02,skin,jaw='round',iris,hair,style,jumper,band,legs,boots,freckles,hat,beat,grin}:Sketch):Look {
  return {name,build:{height,head,shoulder:.86,girth,waist:1.06*girth,hip:1,limb:.98},jaw,skin,habit:'easy',beat,
    head(b) {
      b.head3(skin);b.nose(skin,'fine');b.eyes({iris,open:1.12},skin);b.brows(hair[2]??hair[0],{thick:1.1,rise:.35});b.mouth(grin?'grin':'smile');b.ears(skin)
      const shade=tones(...hair)
      if(style==='curls')b.curls(deg=>Math.abs(deg)<34?20.5:Math.abs(deg)<76?17:5.6,()=>2.4,shade,{crown:2.6,bump:1.6})
      else b.hair(deg=>Math.abs(deg)<26?19.6:Math.abs(deg)<68?18.4-(Math.abs(deg)-26)*.1:style==='bob'?5:7,(_,t)=>1.6+1*Math.sin(Math.PI*(.2+.7*t)),shade,{rows:3,crown:2.2})
      if(style==='bob')b.curtain(62,()=>1.2,(_,t)=>1.8+t*1.4,shade,{top:18,rows:3,n:9})
      if(style==='braids')for(const s of [1,-1]) {
        b.lock([[s*12.4,11,-3.6],[s*15.4,5,-3],[s*16.4,-2,-1.6],[s*15.6,-9,0]],2.5,2.3,shade);b.ball([s*15.7,-7.2,-.3],[1.9,1.3,1.9],band,'head',7,3)
      }
      if(freckles)for(const s of [1,-1])for(const [x,y] of [[4.2,9.4],[5.8,8.6],[6.9,9.8]] as const) {const p=b.skullAt(s*x*4.4,y,.35);b.ball(p,[.34,.34,.2],mixed(skin.mid,0xa8603a,.5),'head',5,3)}
    },
    hat,
    clothes(b) {
      const dark=mixed(jumper,0x101820,.28)
      // A jersey with a knitted yoke, as every child in the west has one.
      b.torso((i,row)=>row===0?dark:row===5?(i%2?band:jumper):row===6?(i%2?jumper:band):row===3&&i%4===1?band:jumper)
      b.collar(tones(band,dark),{gap:6,low:132,high:139,spread:1.06,n:9})
      b.sleeves((row,i)=>row===6?dark:row===1?(i%2?band:jumper):row===5?band:jumper,1.06)
      b.legs((i,row)=>row===0||i===3?mixed(legs,0x101820,.25):legs)
      b.shoes(boots,0x23272e,{top:26,cuff:mixed(boots,0xffffff,.35)})
    }}
}
const people:Record<string,Look>={
  'kid-vala':sketch({name:'Vala',height:114,skin:peach,iris:0x4d8fc4,hair:[0xf0cf7a,0xe2b85c,0xf6dc98],style:'braids',jumper:0xd8443c,band:bone,legs:0x35507a,boots:0xffc629,freckles:true,hat:pot(0xd8443c,bone,0x2a2f38),beat:19,grin:true}),
  'kid-vesteinn':sketch({name:'Vésteinn',height:114,skin:peach,iris:0x4d8fc4,hair:[0xf0cf7a,0xe2b85c,0xf6dc98],style:'short',jumper:0x2f78b7,band:bone,legs:0x5a4a3a,boots:0xffc629,freckles:true,hat:pot(0x2f78b7,bone,0x2a2f38),beat:17,grin:true}),
  'kid-soley':sketch({name:'Sóley',height:124,skin:rose,jaw:'heart',iris:0x4f9a6a,hair:[0xb5552f,0x9a4326,0xd0713c],style:'braids',jumper:0x4f9f66,band:0xffd66b,legs:0x4a3f63,boots:0xb8412f,freckles:true,hat:flyer,beat:15}),
  'kid-gisli':sketch({name:'Gísli',height:130,girth:.94,skin:rose,jaw:'lean',iris:0x6b7f8c,hair:[0x6a4a32,0x553a28,0x7d5a3e],style:'short',jumper:0x5e6a72,band:0xe9e2d0,legs:0x2b3b4c,boots:0x2f7d5a,hat:souwester,beat:12}),
  'kid-disa':sketch({name:'Dísa',height:92,head:.8,girth:1.14,skin:peach,iris:0x7a5a3a,hair:[0x8a5a34,0x74492a,0xa87244],style:'curls',jumper:0xf0a03c,band:0xfff3d9,legs:0xc9557f,boots:0x4aa3d8,hat:melon,beat:22,grin:true}),
  'kid-bjossi':sketch({name:'Bjössi',height:146,head:.95,girth:1.34,skin:copper,jaw:'square',iris:0x5a4632,hair:[0x3a2c24,0x2c211b,0x4b392e],style:'curls',jumper:0x8b4a2f,band:0xf1d79a,legs:0x3b4636,boots:0x3a3f45,hat:colander,beat:10}),
}
Object.assign(looks,people)

export type RivalId='twins'|'glider'|'fishtub'|'potty'|'mangle'
export interface Rival {
  readonly id:RivalId
  name():string
  farm:string
  readonly crew:readonly string[]
  readonly tint:number
  readonly traits:Traits
}
const roll=(over:Partial<Traits['roll']>)=>({...plain.roll,...over})
export const rivals:readonly Rival[]=[
  {id:'twins',name:()=>tr('Vala and Vésteinn','Vala og Vésteinn'),farm:'Sæból',crew:['kid-vala','kid-vesteinn'],tint:0xd8e0e4,traits:{...plain,mass:1.7,drag:.82,grip:.9,roll:roll({scree:.85})}},
  {id:'glider',name:()=>'Sóley',farm:'Hraun',crew:['kid-soley'],tint:0xff8a2a,traits:{...plain,mass:.7,drag:1.05,float:.95,turn:1.15}},
  {id:'fishtub',name:()=>'Gísli',farm:'Álfadalur',crew:['kid-gisli'],tint:0x6f94a8,traits:{...plain,mass:1.45,drag:.86,grip:.78,roll:roll({planks:.4,gravel:.8,mud:2.4})}},
  {id:'potty',name:()=>'Dísa',farm:'Arnarnes',crew:['kid-disa'],tint:0xf4f1ea,traits:{...plain,mass:.55,drag:1.1,turn:1.3,push:1.2}},
  {id:'mangle',name:()=>'Bjössi',farm:'Ástún',crew:['kid-bjossi'],tint:0xe2c79a,traits:{...plain,mass:1.5,drag:1.1,push:1.9,grip:1.2}},
]

type Mood='ride'|'wave'|'cheer'|'laugh'|'point'|'push'
export class Kid {
  readonly figure:CastFigure
  readonly root:T.Group
  mood:Mood='ride'
  since=0
  private acts:Act[]=[]
  private stamp=''
  /** Centimetres from sole to crown. */
  readonly tall:number
  /** Where the hands belong while riding, in the figure's own space. */
  constructor(id:string,material:T.Material,into:T.Object3D,readonly seat:Seat|undefined,private readonly hands?:{L:P,R:P}) {
    this.figure=new CastFigure(id as CastId,material)
    this.tall=people[id]?.build.height??115
    this.root=empty(id,into)
    this.root.rotation.y=Math.PI
    this.root.add(this.figure.root)
  }
  feel(mood:Mood,t:number,arm:'L'|'R'='R') {
    const stamp=mood+arm
    if(stamp===this.stamp)return
    this.stamp=stamp;this.mood=mood;this.since=t
    const hold:Act[]=this.hands?[{do:'hold',t:-10,at:mood==='wave'||mood==='point'?{[arm==='R'?'L':'R']:this.hands[arm==='R'?'L':'R']}:this.hands}]:[]
    this.acts=mood==='ride'?hold
      :mood==='wave'?[...hold,{do:'wave',t,arm},{do:'smile',t}]
      :mood==='cheer'?[{do:'cheer',t},{do:'laugh',t:t+.4,dur:2}]
      :mood==='laugh'?[...hold,{do:'laugh',t}]
      :mood==='point'?[...hold,{do:'point',t,arm,toward:[arm==='R'?-3:3,1,2]},{do:'laugh',t:t+.3}]
      :hold
  }
  pose(t:number,tweak?:(p:Pose)=>void) {
    const p=perform(this.figure,this.acts,t,{seat:this.seat})
    tweak?.(p)
    this.figure.pose(p)
  }
}

export class RivalModel {
  readonly root=new T.Group()
  readonly body:T.Group
  readonly kids:Kid[]=[]
  private readonly spin:T.Object3D[]=[]
  private readonly turnY:T.Object3D[]=[]
  private readonly nod=new Wobble(150,4.6)
  private readonly side=new Wobble(120,4)
  private readonly heave=new Wobble(220,7)
  private readonly wag=new Wobble(80,2.6)
  private readonly soft?:T.Object3D
  private turned=0
  private crank=0
  /** The bottles of the rocket, one after the other. */
  readonly bottles:T.Object3D[]=[]
  constructor(readonly rival:Rival,shelf:Shelf,cast:T.Material) {
    this.root.name=rival.id
    this.body=empty('Body',this.root)
    const {id}=rival, m=new Make(shelf), body=this.body
    const wheel=(x:number,y:number,z:number,r:number,draw:(m:Make)=>void)=>{const w=empty('Wheel',body,x,y,z), k=new Make(shelf);draw(k);k.done('Wheel',w);w.userData.r=r;this.spin.push(w);return w}
    const rubber=(r:number,thick:number,hub:number)=>(k:Make)=>{k.ring('paint',r-thick,thick,[0,0,0],0x22262c,[0,Math.PI/2,0],26);k.add('metal',new T.CylinderGeometry(r-thick*1.3,r-thick*1.3,thick*1.1,20),{turn:[0,0,Math.PI/2],tint:hub});k.box('paint',[thick*1.3,.05,r*1.2],[0,0,0],hub);k.box('paint',[thick*1.3,r*1.2,.05],[0,0,0],hub)}
    if(id==='twins') {
      // The milk tank from the cowshed, on barrow wheels, painted like the cow.
      m.sheet('metal',30,14,(u,v)=>{const a=u*Math.PI*2, z=(v-.5)*2, k=Math.sqrt(Math.max(0,1-Math.abs(z)**5));return [Math.sin(a)*.52*k,.78+Math.cos(a)*.47*k,-z*1.22]},0xe4ebee)
      for(const z of [-.72,0,.72])m.ring('metal',.505,.02,[0,.78,z],0xa9b6bd,[0,0,0],36)
      for(const [a,z,r] of [[1.2,-.35,.2],[-1.3,.3,.24],[1.5,.55,.16],[-1.1,-.5,.17],[.7,.95,.13]] as const)m.ball('paint',[r*.35,r,r*1.25],[Math.sin(a)*.5,.78+Math.cos(a)*.455,z],0x23272e,[0,0,-a+Math.PI/2])
      for(const z of [-.34,.42])m.ring('metal',.27,.035,[0,1.24,z],0xa9b6bd,[Math.PI/2,0,0],26)
      m.pipe('metal',.05,[[0,.45,-1.12],[0,.36,-1.3],[.0,.2,-1.32]],0xa9b6bd);m.ball('paint',[.05,.05,.05],[0,.5,-1.2],redPaint)
      m.bar('driftwood',.05,[-.62,.27,-.75],[.62,.27,-.75]);m.bar('driftwood',.05,[-.62,.27,.8],[.62,.27,.8])
      for(const x of [-.32,.32])for(const z of [-.75,.8])m.box('driftwood',[.09,.3,.12],[x,.4,z])
      // A tail of rope, and a cow's bell under the spout.
      m.pipe('cloth',.022,[[0,.95,1.2],[0,.9,1.42],[.05,.6,1.5]],0xf2e2b4);m.ball('cloth',[.05,.09,.05],[.05,.55,1.5],0x5a3b2a)
      for(const [x,z] of [[-.62,-.75],[.62,-.75],[-.62,.8],[.62,.8]] as const)wheel(x,.27,z,.27,rubber(.27,.06,redPaint))
      ;[-.34,.42].forEach((z,i)=>{
        const s=empty('Wheel to steer',body,0,1.33,z-.34), k=new Make(shelf)
        k.ring('paint',i?.13:.19,.02,[0,0,0],i?sun:0x23272e,[-.5,0,0],24);k.bar('metal',.014,[0,0,0],[0,-.22,.04],0x8d979d);k.box('paint',[i?.24:.36,.02,.02],[0,0,0],i?sun:0x23272e,[-.5,0,0]);k.done('Steering',s)
        this.turnY.push(s)
        const kid=new Kid(rival.crew[i],cast,body,{height:.3,reach:.2,drop:.3},{L:[.15,.66,.28],R:[-.15,.66,.28]})
        kid.root.position.set(0,.66,z);this.kids.push(kid)
      })
    } else if(id==='glider') {
      m.box('planks',[.42,.05,1.7],[0,.34,0],0xf0dcb4);m.bar('driftwood',.036,[-.6,.3,.6],[.6,.3,.6]);m.box('cloth',[.44,.1,.42],[0,.42,.28],0x4aa3d8,[0,0,0],.04);m.box('cloth',[.44,.42,.09],[0,.66,.52],0x4aa3d8,[-.18,0,0],.04)
      m.bar('metal',.022,[-.62,.35,.62],[0,1.78,.1],0xc9d2d8);m.bar('metal',.022,[.62,.35,.62],[0,1.78,.1],0xc9d2d8);m.bar('metal',.022,[0,.36,-.8],[0,1.78,.1],0xc9d2d8);m.bar('metal',.018,[-.5,.95,-.32],[.5,.95,-.32],0xc9d2d8)
      wheel(0,.22,-.82,.22,rubber(.22,.045,sky));for(const s of [-1,1])wheel(s*.64,.24,.6,.24,rubber(.24,.045,sky))
      // The tent: two orange panels, blue hems, guy ropes and the window still in it.
      const wing=empty('Wing',body,0,1.78,.1), k=new Make(shelf)
      for(const s of [-1,1]) {
        k.sheet('cloth',12,8,(u,v)=>{const x=s*u*1.95, z=-1.05+u*1.05+v*(1.75-u*.95);return [x,-.1-u*.16+.2*Math.sin(v*Math.PI)*(1-u*.4)+.05*Math.sin(u*Math.PI*3),z]},0xff8a2a)
        k.bar('metal',.02,[0,-.06,-1.05],[s*1.95,-.24,0],0xc9d2d8);k.bar('metal',.016,[0,-.02,.0],[s*1.4,-.1,-.1],0xc9d2d8)
        k.pipe('cloth',.02,[[s*1.95,-.24,0],[s*1.95,-.28,.8]],0x2f6fb0);k.sheet('cloth',3,3,(u,v)=>[s*(.55+u*.45),.075+.03*Math.sin(v*3)-.02*u,-.25+v*.42],0x2f6fb0)
        for(const z of [0,.5])k.pipe('cloth',.006,[[s*1.9,-.25,z],[s*1.1,-.8,.35],[s*.5,-1.4,.52]],0xf2e2b4)
      }
      k.bar('metal',.02,[0,-.04,-1.05],[0,-.02,.72],0xc9d2d8)
      k.done('Tent wing',wing);this.soft=wing
      const kid=new Kid(rival.crew[0],cast,body,{height:.13,reach:.42,drop:.1},{L:[.3,.58,.52],R:[-.3,.58,.52]});kid.root.position.set(0,.34,.26);this.kids.push(kid)
    } else if(id==='fishtub') {
      const profile=(z:number)=>z<-.55?.2+(z+1.15)/.6*.28:z>.0?.48-(z)*.16:.48
      for(const [inner,tint] of [[0,0x5f8496],[.045,0x84a6b5]] as const)for(const s of [-1,1])m.sheet('paint',18,4,(u,v)=>{const q=s*(inner?-1:1), z=-1.15+(q>0?u:1-u)*2.3;return [s*(profile(z)-inner)*(1+.08*v),.34+v*.46,z]},tint)
      for(const [z,s] of [[-1.15,-1],[1.15,1]] as const)m.box('paint',[profile(z)*2.08,.48,.05],[0,.57,z],0x5f8496,[s*.02,0,0])
      m.sheet('paint',2,18,(u,v)=>{const z=-1.15+v*2.3;return [(u-.5)*2*profile(z),.36,z]},0x4f7080)
      for(const s of [-1,1])m.pipe('paint',.035,Array.from({length:9},(_,i)=>{const z=-1.15+i/8*2.3;return [s*profile(z)*1.09,.81,z] as const}),0x3f5f70,24)
      // Iron from the old whaling station's track. It sings, and it throws sparks.
      for(const z of [-.7,.75]) {m.bar('iron',.04,[-.6,.24,z],[.6,.24,z],0x7a4a30);m.box('driftwood',[.7,.1,.16],[0,.3,z])}
      for(const [x,z] of [[-.56,-.7],[.56,-.7],[-.56,.75],[.56,.75]] as const)wheel(x,.24,z,.24,k=>{const s=Math.sign(x);k.add('iron',new T.CylinderGeometry(.24,.24,.1,26),{turn:[0,0,Math.PI/2],tint:0xb98a68});k.add('iron',new T.CylinderGeometry(.285,.285,.025,26),{at:[-s*.06,0,0],turn:[0,0,Math.PI/2],tint:0x9a6a4a});for(let i=0;i<5;i++){const a=i/5*6.28;k.add('paint',new T.CylinderGeometry(.045,.045,.106,10),{at:[0,Math.sin(a)*.14,Math.cos(a)*.14],turn:[0,0,Math.PI/2],tint:0x33272a})}})
      m.bar('driftwood',.025,[0,.8,.9],[0,2.1,1.0]);m.sheet('cloth',5,3,(u,v)=>[.03+u*.62,2.05-v*.4,1.0+.05*Math.sin(u*6)],0x23272e);m.ball('paint',[.09,.1,.02],[.3,1.86,1.0],bone)
      m.bar('driftwood',.03,[.46,.75,.2],[.72,.1,.85],0xe2c79a)
      const kid=new Kid(rival.crew[0],cast,body,{height:.12,reach:.55,drop:.06},{L:[.42,.5,.22],R:[-.42,.5,.22]});kid.root.position.set(0,.38,.3);this.kids.push(kid)
    } else if(id==='potty') {
      m.box('planks',[.5,.05,1.05],[0,.21,0],0xffc94a);m.box('planks',[.5,.05,.16],[0,.25,-.45],redPaint)
      m.turned('paint',[[0,0],[.2,0],[.27,.08],[.29,.26],[.33,.3],[.335,.325],[.29,.33],[.255,.29],[.23,.1],[0,.06]],{at:[0,.235,.05],tint:enamel},26);m.ring('paint',.332,.017,[0,.562,.05],0x2f6fb0,[Math.PI/2,0,0],30)
      m.pipe('paint',.022,[[.3,.5,.05],[.44,.48,.05],[.43,.32,.05],[.27,.32,.05]],0x2f6fb0)
      m.pipe('driftwood',.02,[[0,.24,-.42],[0,.75,-.36]]);m.bar('driftwood',.022,[-.24,.76,-.36],[.24,.76,-.36]);for(const s of [-1,1])m.bar('paint',.03,[s*.18,.76,-.36],[s*.27,.76,-.36],redPaint)
      for(const [x,z] of [[-.27,-.38],[.27,-.38],[-.27,.4],[.27,.4]] as const)wheel(x,.11,z,.11,rubber(.11,.032,sun))
      for(let i=0;i<5;i++) {
        const b=empty('Bottle',body,(i%3-1)*.15,.36+Math.floor(i/3)*.16,.62), k=new Make(shelf);b.rotation.x=.12
        k.turned('paint',[[0,-.2],[.065,-.2],[.07,-.05],[.07,.08],[.03,.17],[.03,.21],[0,.21]],{turn:[Math.PI/2,0,0],tint:[leaf,0xff8a2a,redPaint,leaf,0x7a3f1e][i]},16);k.box('paint',[.143,.143,.1],[0,0,-.01],bone,[0,0,.4],.03);k.done('Bottle',b);this.bottles.push(b)
      }
      m.pipe('cloth',.014,[[-.24,.42,.6],[0,.62,.6],[.24,.42,.6]],0xf2e2b4)
      const kid=new Kid(rival.crew[0],cast,body,{height:.1,reach:.33,drop:.32},{L:[.2,.31,.34],R:[-.2,.31,.34]});kid.root.position.set(0,.5,.02);this.kids.push(kid)
    } else {
      // Granny's mangle on an iron bed: he treads, the rollers turn, and it still wrings.
      for(const s of [-1,1]) {m.pipe('metal',.028,[[s*.46,.34,-1.0],[s*.46,.36,0],[s*.46,.34,1.0]],0x3f7f6a);m.pipe('metal',.03,[[s*.46,.3,-1],[s*.46,1.12,-1.02],[s*.3,1.22,-1.02]],0x3f7f6a);m.ball('metal',[.05,.05,.05],[s*.46,1.17,-1.02],0xd8b45a);m.bar('metal',.03,[s*.46,.3,1],[s*.46,.95,1],0x3f7f6a);m.ball('metal',[.05,.05,.05],[s*.46,1,1],0xd8b45a)}
      for(let i=0;i<4;i++)m.bar('metal',.014,[-.3+i*.2,.34,-1.02],[-.3+i*.2,1.2,-1.02],0x3f7f6a)
      m.bar('metal',.02,[-.46,1.22,-1.02],[.46,1.22,-1.02],0x3f7f6a);m.box('cloth',[.86,.12,1.0],[0,.42,.5],0xb9cfe4,[0,0,0],.05);m.box('cloth',[.86,.125,.12],[0,.42,.4],0x5b7fae,[0,0,0],.04)
      for(const s of [-1,1])m.box('iron',[.06,.62,.14],[s*.4,.72,-.55],0x4a7f72)
      m.box('iron',[.9,.07,.14],[0,1.05,-.55],0x4a7f72);m.turned('metal',[[0,0],[.02,0],[.02,.18],[.1,.19],[.1,.215],[0,.22]],{at:[0,1.07,-.55],tint:0xd8b45a},14)
      m.box('planks',[.6,.05,.4],[0,.55,-.8],0xe2c79a,[.3,0,0])
      for(const y of [.68,.9]) {const r=empty('Roller',body,0,y,-.55), k=new Make(shelf);k.add('planks',new T.CylinderGeometry(.1,.1,.72,18),{turn:[0,0,Math.PI/2],tint:0xf0dcb4});for(const x of [-.2,.05,.25])k.box('paint',[.03,.205,.03],[x,0,0],0xc59a62);k.done('Roller',r);r.userData.r=y>.8?-.1:.1;this.spin.push(r)}
      const crank=empty('Crank',body,0,.62,-.2), k=new Make(shelf)
      for(const s of [-1,1]) {k.bar('metal',.018,[s*.12,0,0],[s*.12,s*.15,0],0xc9d2d8);k.box('driftwood',[.13,.03,.09],[s*.19,s*.15,0],0xd2a46a)}
      k.bar('metal',.02,[-.12,0,0],[.12,0,0],0xc9d2d8);k.ring('metal',.13,.014,[.07,0,0],0xd8b45a,[0,Math.PI/2,0],20);k.done('Crank',crank);this.turnY.push(crank)
      for(const [x,z] of [[-.58,-.82],[.58,-.82],[-.58,.8],[.58,.8]] as const)wheel(x,.3,z,.3,rubber(.3,.05,0x3f7f6a))
      m.bar('driftwood',.034,[-.58,.3,-.82],[.58,.3,-.82]);m.bar('driftwood',.034,[-.58,.3,.8],[.58,.3,.8])
      const kid=new Kid(rival.crew[0],cast,body,{height:.2,reach:.5,drop:.14},{L:[.26,.56,.52],R:[-.26,.56,.52]});kid.root.position.set(0,.36,.42);this.kids.push(kid)
    }
    m.done(id,body)
  }
  private clock=0
  shake(dt:number,{v,lean,rattle,air,open}:Drive3,push:number) {
    this.clock+=dt
    const t=this.clock, {id}=this.rival, buzz=rattle*Math.min(1,v/9)*(air?.2:1), rough=buzz*(Math.sin(t*37)+Math.sin(t*51)+Math.sin(t*24))
    this.body.position.y=.03*this.heave.step(dt,-push*2+rough*12)
    this.body.rotation.x=this.nod.step(dt,rough*1.4+(air?-1.5:0))
    this.body.rotation.z=this.side.step(dt,-lean*v*1.3+buzz*8*Math.sin(t*29))
    if(this.soft){this.soft.rotation.x=this.wag.step(dt,rough*2+push*.4-open*10)*1.3;this.soft.rotation.z=this.side.at*1.6;this.soft.scale.y=1+.35*open+.05*Math.sin(t*9)}
    this.turned+=v*dt
    for(const w of this.spin)w.rotation.x=-this.turned/(w.userData.r as number)*(w.name==='Roller'?.35:1)
    this.crank+=dt*(2+v*.35)
    if(id==='mangle')this.turnY[0].rotation.x=-this.crank
    // Each of the twins steers to their own side.
    if(id==='twins')this.turnY.forEach((s,i)=>{s.rotation.z=(i?1:-1)*(.55+.4*Math.sin(t*1.7))-lean*.5})
    else if(id!=='mangle')for(const s of this.turnY)s.rotation.z=-lean
  }
  jolt(hard:number) {this.heave.kick(-hard*4);this.wag.kick(hard*.5);this.nod.kick(hard*.12)}
  pose(t:number,lean:number,v:number,bounce:number) {
    const {id}=this.rival
    this.kids.forEach((kid,i)=>kid.pose(t+i*.7,p=>{
      const own=id==='twins'?(i?1:-1)*(.16+.12*Math.sin(t*1.7)):0
      p.tilt-=lean*.42+own
      p.look.roll+=lean*.2
      p.lean+=.1+Math.min(.22,v*.008)+bounce
      if(id==='mangle')p.lean+=.08*Math.sin(this.crank*2)
      p.rise+=Math.max(0,bounce)*.12
    }))
  }
}
