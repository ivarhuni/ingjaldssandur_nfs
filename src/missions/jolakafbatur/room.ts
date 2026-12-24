import * as T from 'three'
import { dice, empty, Make, mix, paints, smooth, type Stuff } from '../../sub-make'
import { bulb } from '../../sub-light'
import { Halos } from '../../sub-glow'

// The living room at Brekka on Christmas Eve: boards on the walls, seven
// candles in the window, the real sky outside it. +z is towards the lens; the
// floor is y 0.

/** One pane of the window, for the lens on its way out. */
export const pane={x:-1.09,y:1.78,z:-2.35} as const
export class Room {
  private readonly halos=new Halos(9)
  private readonly flames:T.Group[]=[]
  private t=0
  constructor(readonly root:T.Group,of:Stuff) {
    const m=new Make(of), roll=dice(31), cream=[0xead6ae,0xe4cda2,0xf0dfba,0xdfc698]
    // Boards on the wall behind and at the sides, a rail, a skirting, the ceiling with beams.
    const wide=7.6, back=-2.35, high=2.75, hole={x0:-2.05,x1:-.75,y0:1.05,y1:2.15}
    for(let i=0;i<48;i++) {
      const w=wide/48, x=-wide/2+(i+.5)*w, tint=cream[Math.floor(roll()*4)], board=(y0:number,y1:number)=>m.box([w-.008,y1-y0,.03],[x,(y0+y1)/2,back],{tint,finish:{rough:.55,metal:0}},.006)
      if(x>hole.x0&&x<hole.x1) {board(.98,hole.y0);board(hole.y1,high)} else board(.98,high)
      m.box([w-.008,.90,.036],[x,.49,back+.004],{tint:[0x8c2a22,0x7f241d,0x96322a][Math.floor(roll()*3)],finish:{rough:.45,metal:0}},.006)
    }
    m.box([wide,.07,.07],[0,.97,back+.03],{tint:0xfff4dc,finish:'enamel'},.015).box([wide,.11,.05],[0,.055,back+.03],{tint:0x4c1713,finish:'enamel'},.01).box([wide,.02,.1],[0,high-.05,back],{tint:0x3a2416},.0)
    for(const s of [-1,1])for(let i=0;i<34;i++) {const z=back+.09+i*.17;m.box([.03,high,.16],[s*wide/2,high/2,z],{tint:cream[Math.floor(roll()*4)],finish:{rough:.55,metal:0}},.006)}
    for(let i=0;i<26;i++)m.box([wide,.03,.21],[0,high+.03,back+.1+i*.22],{tint:0xc89a66,finish:'wood'},.004)
    for(const x of [-2.6,-.9,.8,2.5])m.box([.14,.18,6],[x,high-.06,.6],{tint:0x6a4020,finish:'wood'},.02)
    // Floor boards, and a rug of rags.
    for(let i=0;i<34;i++) {const x=-wide/2+(i+.5)*wide/34, cut=roll()*2-1;for(const [a,b] of [[back,cut],[cut,3.6]])m.box([wide/34-.006,.04,b-a-.006],[x,-.02,(a+b)/2],{tint:[0xa8703c,0x9c6634,0xb57c46,0x93602f][Math.floor(roll()*4)],finish:'wood'},.004)}
    for(let i=0;i<9;i++)m.turned([[.26+i*.13+.125,.004],[.26+i*.13+.115,.012],[.26+i*.13,.004]],{tint:[0xb8262a,0xf0e2c0,0x2a5a8a,0xe0a030,0x3a7a4a][i%5],finish:'cloth',at:[0,0,.9],size:[1.25,1,.9]},48)
    m.turned([[.26,.010],[0,.010]],{tint:0xb8262a,finish:'cloth',at:[0,0,.9],size:[1.25,1,.9]},40)
    // The window: frame, bars, a sill with seven candles, red curtains with two white bands at the hem.
    const cx=(hole.x0+hole.x1)/2, cy=(hole.y0+hole.y1)/2, w=hole.x1-hole.x0, h=hole.y1-hole.y0, white={tint:0xfff8ea,finish:'enamel'} as const
    for(const y of [hole.y0,hole.y1])m.box([w+.18,.09,.12],[cx,y,back+.02],white,.015)
    for(const x of [hole.x0,hole.x1])m.box([.09,h,.12],[x,cy,back+.02],white,.015)
    m.box([.035,h,.04],[cx,cy,back],white,.008).box([w+.34,.05,.28],[cx,hole.y0-.04,back+.12],white,.015)
    for(const s of [-1,1])m.sheet(26,44,(u,v)=>{const pull=1-.42*smooth(v,.25,.75)*(1-.3*smooth(v,.8,1)), x=cx+s*(w/2+.16-u*.42*pull);return [x,hole.y1+.16-v*1.30,back+.13+.035*Math.sin(u*24)*(1-.3*v)]},{finish:'cloth',shade:(_x,y,_z,c)=>{const up=y-hole.y1+1.14;c.set(up>.05&&up<.09||up>.12&&up<.14?0xfff0e2:0xb5141c)}},s<0)
    m.bar(.016,[hole.x0-.28,hole.y1+.17,back+.13],[hole.x1+.28,hole.y1+.17,back+.13],{tint:paints.brass,finish:'brass'})
    // The hill across the valley under the sky, with snow on it.
    const hill=new Make(of);for(const [far,high2,tint,glow] of [[-34,.3,0x2c4468,.20],[-24,-1.5,0x3d5a84,.22]] as const)hill.sheet(60,5,(u,v)=>{const x=(u-.5)*far*-3.2;return [x,mix(-9,high2+1.4*Math.sin(x*.11+far)+.7*Math.sin(x*.27+1)+.25*Math.sin(x*.8),v),far+v*-2]},{tint,finish:{rough:.9,metal:0,glow}})
    const far=hill.done('Hills across the valley',root,false);far.receiveShadow=false
    // Seven candles in an arch, as in every window in the country.
    for(let i=0;i<7;i++) {
      const k=(i-3)/3, x=cx+k*.40, y=hole.y0-.01+.20*(1-Math.abs(k));m.box([.018,y-hole.y0+.05,.02],[x,(y+hole.y0)/2-.02,back+.15],{tint:0xd8a565,finish:'wood'},.004).bar(.014,[x,y,back+.15],[x,y+.10,back+.15],{tint:0xfff6e4,finish:{rough:.5,metal:0,glow:.10}})
      const f=empty('Flame',root,x,y+.125,back+.15), b=new Make(of);b.turned([[0,-.022],[.008,-.012],[.0095,0],[.006,.018],[0,.040]],{tint:0xffc060,finish:'lamp'},10);b.done('Candle flame',f,false);this.flames.push(f)
    }
    m.box([.98,.03,.07],[cx,hole.y0-.01,back+.15],{tint:0xd8a565,finish:'wood'},.008)
    // A chest of drawers with a clock and a pot, hooks with woollen things, a shelf of books.
    const sx=1.0
    m.box([1.25,.86,.46],[sx,.45,back+.28],{tint:0x2f6a72,finish:{rough:.4,metal:0}},.02).box([1.33,.05,.52],[sx,.90,back+.29],{tint:0x8a5a30,finish:'wood'},.012)
    for(let r=0;r<3;r++)for(const c of [-1,1]) {m.box([.56,.22,.02],[sx+c*.30,.20+r*.255,back+.515],{tint:0x3a7f86,finish:{rough:.35,metal:0}},.012).ball(.022,[sx+c*.30,.20+r*.255,back+.54],{tint:paints.brass,finish:'brass'},12)}
    m.turned([[0,0],[.10,0],[.12,.04],[.10,.14],[.075,.20],[.08,.22],[.02,.25],[.02,.28],[0,.285]],{tint:0xd8262c,finish:'enamel',at:[sx-.42,.925,back+.28]},28).pipe(.014,[[sx-.32,1.02,back+.28],[sx-.24,1.06,back+.28],[sx-.21,1.14,back+.28]],{tint:0xd8262c,finish:'enamel'}).ring(.06,.012,[sx-.55,1.04,back+.28],{tint:0xd8262c,finish:'enamel'},20)
    m.turned([[0,0],[.13,0],[.14,.03],[.13,.06],[0,.06]],{tint:0xf4e8cc,finish:'enamel',at:[sx+.30,.925,back+.28]},24);for(let i=0;i<9;i++)m.ball([.034,.016,.034],[sx+.30+.07*Math.cos(i*2.4)*Math.sqrt(i/9),.99+(i>5?.03:0),back+.28+.07*Math.sin(i*2.4)*Math.sqrt(i/9)],{tint:0xb8702a,finish:'cloth'},10)
    m.box([1.25,.04,.24],[sx,1.86,back+.14],{tint:0x8a5a30,finish:'wood'},.01)
    let bx=sx-.56;while(bx<sx+.50) {const bw=.028+roll()*.035, bh=.18+roll()*.10;m.box([bw,bh,.16],[bx+bw/2,1.88+bh/2,back+.13],{tint:[0xb5262a,0x2a5a8a,0x3a7a4a,0xd8a030,0x7a4a8a,0xe8dcc0][Math.floor(roll()*6)],finish:{rough:.6,metal:0},turn:[0,0,roll()<.12?.14:0]},.006);bx+=bw+.004}
    for(let i=0;i<4;i++) {const x=sx-.45+i*.30;m.bar(.008,[x,1.70,back+.02],[x,1.68,back+.10],{tint:paints.brass,finish:'brass'});const t=[0xc4222a,0x2a6a9a,0xf0e2c0,0x3a7a4a][i];
      // Socks and mittens to dry.
      m.pipe(.045,[[x,1.64,back+.08],[x,1.50,back+.08],[x,1.42,back+.09],[x+.03,1.37,back+.11],[x+.10,1.355,back+.12]],{tint:t,finish:'cloth'},false,12).ring(.043,.017,[x,1.635,back+.08],{tint:0xfff4e0,finish:'cloth',turn:[Math.PI/2,0,0]},20).ball(.045,[x+.10,1.355,back+.12],{tint:0xfff4e0,finish:'cloth'},12)}
    // A chain of paper rings from beam to beam.
    for(let i=0;i<54;i++) {const u=i/53, x=mix(-3.4,3.4,u), y=2.52-.30*Math.sin(Math.PI*((u*2.5)%1));m.ring(.048,.007,[x,y,-1.55],{tint:[0xd21f2a,0x2a8a4a,0xffcf4a,0xf4f0e4][i%4],finish:{rough:.6,metal:0},turn:i%2?[0,Math.PI/2,0]:[0,0,0],size:[1,1,1.6]},18)}
    // The table, and what a wrapping table looks like.
    const top=Room.top
    for(let i=0;i<8;i++)m.box([3.2,.05,.146],[0,top-.025,-.525+i*.15],{tint:[0xb8793f,0xc28548,0xad6f38][i%3],finish:'wood'},.008)
    for(const x of [-1.46,1.46])for(const z of [-.46,.46])m.box([.09,.75,.09],[x,.375,z],{tint:0x8a5426,finish:'wood'},.012)
    m.box([3.0,.10,.98],[0,.70,0],{tint:0x8a5426,finish:'wood'},.01)
    // Rolls of paper, spools of ribbon, the scissors: along the front, clear of the work.
    for(const [x,y,z,a,tint] of [[-1.22,.028,.545,.03,0xc4161f],[-1.24,.028,.487,.01,0x1f7a45],[-1.20,.077,.516,-.03,0xe6a934]] as const) {const c=Math.cos(a), s=Math.sin(a);m.bar(.028,[x-.17*c,top+y,z+.17*s],[x+.17*c,top+y,z-.17*s],{tint,finish:{rough:.35,metal:0}});m.bar(.014,[x-.172*c,top+y,z+.172*s],[x+.172*c,top+y,z-.172*s],{tint:0xf4ead0,finish:'cloth'})}
    for(const [x,z,tint] of [[1.16,.46,0xffd257],[1.27,.51,0xe22b34],[1.18,.54,0xc4161f]] as const)m.turned([[.018,0],[.045,0],[.045,.006],[.036,.008],[.036,.032],[.045,.034],[.045,.040],[.018,.040]],{tint,finish:{rough:.3,metal:0},at:[x,top,z]},24)
    m.pipe(.006,[[1.36,top+.007,.50],[1.44,top+.007,.46],[1.56,top+.007,.53]],{tint:paints.steel,finish:'steel'},false,8).pipe(.006,[[1.36,top+.009,.45],[1.44,top+.009,.49],[1.56,top+.009,.43]],{tint:paints.steel,finish:'steel'},false,8);for(const z of [.53,.42])m.ring(.026,.007,[1.34,top+.008,z],{tint:0xd8262c,finish:'enamel',turn:[Math.PI/2,0,0]},20)
    // A lamp over it.
    m.bar(.006,[0,2.70,-.05],[0,2.42,-.05],{tint:paints.ink,finish:'rubber'}).turned([[.05,.10],[.09,.08],[.24,-.05],[.245,-.06],[.225,-.05],[.05,.06]],{tint:0xb5161d,finish:'enamel',at:[0,2.36,-.05]},40).ball(.055,[0,2.33,-.05],{tint:0xffe2a8,finish:'lamp'},18)
    // Stools for whoever needs one.
    m.turned([[0,.34],[.19,.34],[.20,.37],[.19,.40],[0,.40]],{tint:0x8a5426,finish:'wood',at:[-.60,-.04,-.86]},26);for(let i=0;i<3;i++) {const a=i*2.09+.5;m.bar(.022,[-.60+Math.cos(a)*.17,0,-.86+Math.sin(a)*.17],[-.60+Math.cos(a)*.10,.32,-.86+Math.sin(a)*.10],{tint:0x8a5426,finish:'wood'})}
    const mesh=m.done('Room',root);mesh.castShadow=false
    root.add(this.halos.points)
  }
  static readonly top=.80
  update(dt:number) {
    this.t+=dt
    const {t,flames,halos}=this
    flames.forEach((f,i)=>{const w=.92+.08*Math.sin(t*5+i*2)+.04*Math.sin(t*11+i);f.scale.set(1,w,1);f.rotation.z=.05*Math.sin(t*3+i);const k=.42*w;halos.set(i,f.position.x,f.position.y+.01,f.position.z+.02,.42,k,k*.56,k*.18)})
    halos.set(7,0,2.30,-.05,1.5,.5,.33,.14);halos.off(8);halos.done()
  }
  private readonly at=new T.Vector3()
  private lamp(x:number,y:number,z:number,reach:number,tint:number,power:number) {const p=this.root.localToWorld(this.at.set(x,y,z));bulb(p.x,p.y,p.z,reach,tint,power)}
  light() {
    const w=1+.02*Math.sin(this.t*7)
    this.lamp(0,2.18,.12,6.5,0xffe0b4,4.0);this.lamp(.5,2.0,2.6,8,0xffd2a0,2.6);this.lamp(-1.4,1.45,-1.85,3.4,0xffa85a,1.5*w);this.lamp(2.2,1.3,-.95,3.6,0xffb884,1.7);this.lamp(-2.8,1.6,.6,5,0xffc490,1.7)
  }
}
