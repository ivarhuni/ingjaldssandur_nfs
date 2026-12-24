import * as T from 'three'
import type { Kitchen, View } from './bakery-kitchen'
import { mouth } from './bakery-room'
import { ease, mix, near, type Ask, type Station } from './bakery-station'
import { Make } from './bakery-make'
import { carve, egg, melt } from './bakery-skin'
import type { Loaf } from './bakery-shapes'
import type { Shape } from './bakery-shape'

// The old oven. The three breads go in on the peel; hold, and the bellows
// breathe on the fire; the breads rise a little and go from pale to gold, and
// when they are gold they come out by themselves. Nothing burns.

/** Both mittens, the whole of the bellows and the mouth of the oven. */
const handy:View={eye:[-.62,1.50,-.40],aim:[-2.25,1.00,-1.10],fov:46}
/** As brown as they come out. */
export const golden=.48
/** Seconds of one breath of the bellows. */
const breath=1.2
const inner={x:-2.74,y:mouth.sill+.012,z:mouth.z} as const
/** Where the peel comes from, below the lens and past the table's end. */
const outer=-.55

export class Oven implements Station {
  readonly id='oven'
  done=false
  ask:Ask
  readonly patience=12
  readonly root=new T.Group()
  phase:'in'|'bake'|'out'='in'
  heat=.15
  bake=0
  private t=0
  private pump=0
  private wind=0
  private rose=0
  private foggy=false
  private readonly flames:T.Mesh[]=[]
  private readonly peel=new T.Group()
  private readonly bellows=new T.Group()
  private readonly lungs:T.Group[]=[]
  private door=Math.PI/2
  constructor(k:Kitchen,private readonly shape:Shape) {
    const paint=k.room.paint
    this.root.name='Bakehouse · oven work'
    // Fire: tongues that lick, on two logs.
    const f=new Make();f.add(carve((x,y,z)=>{const s=Math.max(0,Math.min(1,y/.30)),c=.030*Math.sin(s*5);return melt(egg(x,y,z,0,.055,0,.055,.055,.045),egg(x,y,z,c,.13,0,.040*(1-s*.75)+.004,.17,.034*(1-s*.75)+.004),.04)},[-.08,-.01,-.07],[.09,.32,.07],.012),[0,0,0],{tone:0xff7a1c,stuff:'glow',rough:3.4},(_x,y)=>y<.05?0xffd27a:y<.13?0xffa033:y<.21?0xff6a18:0xd93a0c)
    const flame=f.mesh(paint,'Oven · flame')
    for(let i=0;i<9;i++){const m=i?flame.clone():flame;m.position.set(-3.12+.05*(i%2),mouth.sill+.03,mouth.z-.26+.065*i);this.root.add(m);this.flames.push(m)}
    const l=new Make()
    for(let i=0;i<4;i++)l.bar([-3.10+.045*(i%2),mouth.sill+.03+.05*Math.floor(i/2),mouth.z-.30+.02*i],[-3.06-.04*(i%2),mouth.sill+.035+.05*Math.floor(i/2),mouth.z+.30-.03*i],.034,{tone:0x2a1710,stuff:'stone'},.030,9)
    for(let i=0;i<26;i++)l.add(new T.IcosahedronGeometry(.016+.012*((i*.37)%1),0),[-3.14+.22*((i*.618)%1),mouth.sill+.016,mouth.z-.30+.60*((i*.37)%1)],{tone:i%3?0xff5a18:0xffa040,stuff:'glow',rough:1.7})
    this.root.add(l.mesh(paint,'Oven · embers'))
    // The peel: an oar for bread.
    const p=new Make();p.box([0,0,-.17],[.30,.014,.36],{tone:0xc79560,stuff:'wood',grain:2},.006);p.bar([0,.004,0],[0,.02,1.15],.016,{tone:0xb98550,stuff:'wood',grain:2})
    this.peel.add(p.mesh(paint,'Oven · peel'));this.peel.rotation.order='YXZ';this.peel.visible=false;this.root.add(this.peel)
    // Bellows of leather and brass.
    for(const s of [-1,1]){const b=new Make();b.add(carve((x,y,z)=>Math.max(melt(egg(x,0,z,0,0,.02,.105,1,.135),egg(x,0,z,0,0,-.12,.035,1,.07),.05),Math.abs(y-s*.012)-.007),[-.13,-.03,-.20],[.13,.03,.18],.009),[0,0,0],{tone:0x8a5a30,stuff:'wood',grain:2});b.bar([0,s*.012,.13],[0,s*.018,.32],.014,{tone:0x7b4a26,stuff:'wood',grain:2});b.add(new T.TorusGeometry(.055,.006,6,24).rotateX(Math.PI/2),[0,s*.022,.02],{tone:0xc79a4a,stuff:'copper'});const g=new T.Group();g.add(b.mesh(paint,'Oven · bellows'));this.bellows.add(g);this.lungs.push(g)}
    const n=new Make();n.turned([0,0,-.16],[[.034,0],[.030,.05],[.013,.09],[.011,.19],[.014,.195],[0,.195]],{tone:0xc79a4a,stuff:'copper',turn:[-Math.PI/2,0,0]},16)
    n.add(carve((x,y,z)=>melt(egg(x,y,z,0,0,.02,.092,.034,.122),egg(x,y,z,0,0,-.11,.030,.022,.06),.05),[-.11,-.05,-.19],[.11,.05,.16],.011),[0,0,0],{tone:0x5a2c1a,rough:.55,stuff:'plain'})
    this.bellows.add(n.mesh(paint,'Oven · bellows leather'));this.bellows.visible=false;this.root.add(this.bellows)
    k.house.add(this.root)
  }
  private get load():readonly Loaf[] { return this.shape.loaves }
  begin(k:Kitchen) {
    this.done=false;this.bake=0;this.rose=0;this.heat=.2;this.wind=0;this.foggy=true;this.go('in');this.ask='hold'
    k.shown=false;k.look(handy,.8)
    for(const l of this.load){l.root.visible=true;l.brown(0)}
    this.bellows.position.set(-1.90,.955,-.57);this.bellows.rotation.set(-.12,.80,0,'YXZ');this.bellows.visible=true
  }
  end() { this.peel.visible=this.bellows.visible=false }
  private go(phase:Oven['phase']) { this.phase=phase;this.t=0 }
  /** Where a bread lies: 0 where the peel comes from, 1 in the oven. */
  private lie(e:number,from:number) {
    const s=.80*(1+.20*this.rose)
    this.load.forEach((l,i)=>{
      l.root.position.set(mix(from,inner.x,e)+[.02,-.10,.02][i],inner.y+.012+.10*Math.sin(e*Math.PI)*(1-e),inner.z+(i-1)*.235)
      l.root.rotation.y=Math.PI/2+.12*(i-1);l.root.scale.set(s,s*(1+.06*this.rose),s)
    })
  }
  private carry(k:Kitchen,x:number,y:number) {
    this.peel.position.set(x+.17,y,inner.z+.02);this.peel.rotation.set(0,Math.PI/2,0)
    k.red.to(x+.89,y+.056,inner.z+.02,.95).aim(0,1.45,0);k.blue.to(x+.59,y+.056,inner.z+.05,.95).aim(0,1.3,0)
  }
  update(dt:number,k:Kitchen) {
    this.t+=dt
    const {t}=this,{blue,red,gummi}=k,down=k.pedal.down&&this.phase==='bake'
    for(const h of k.hands)h.pull=1.7
    this.wind=near(this.wind,down?1:0,9,dt)
    this.heat=near(this.heat,this.phase==='bake'?(down?1:.34):.30,down?1.5:.9,dt)
    k.hum.fire=.25+.75*this.heat
    k.fire=.35+1.15*this.heat+.25*this.wind*Math.sin(this.pump)
    this.flames.forEach((m,i)=>{const w=k.time*(7+i%3)+i*1.7,s=(.36+.80*this.heat)*(.80+.24*Math.sin(w)+.12*Math.sin(w*2.3));m.scale.set(.75+.35*this.heat+.10*Math.sin(w*1.3),s,.8);m.rotation.set(.10*Math.sin(w*.7),0,-.20*this.wind*(.6+.4*Math.sin(w))+.10*Math.sin(w*.9))})
    gummi.look.set(-2.4,1,mouth.z)
    // The door swings back against the bricks, and there is the fire.
    this.door=near(this.door,-1.42,7,dt);k.room.ovenDoor.rotation.y=this.door
    // One breath after the other while somebody holds; let go, and they rest where they are.
    const was=this.pump
    this.pump+=dt*2*Math.PI/(breath*(1+.07*Math.sin(Math.floor(was/(2*Math.PI))*2.4)))*this.wind
    const gap=.075+.055*Math.cos(this.pump)
    this.lungs[0].rotation.x=gap*1.6;this.lungs[1].rotation.x=-gap*1.6
    // It sounds when they begin to close.
    if(this.phase==='bake'&&down&&Math.floor((this.pump-.1)/(2*Math.PI))!==Math.floor((was-.1)/(2*Math.PI)))k.sound()?.puff?.(this.heat)
    if(this.phase==='in') {
      // The lens turns first; then the peel comes along past the table with all three.
      const e=ease((t-.50)/.95),out=ease((t-1.50)/.5)
      if(t>=.45){this.shape.clear();this.lie(e,outer);this.peel.visible=t<2.0;this.carry(k,mix(mix(outer,inner.x,e),outer,out),inner.y+.004+.10*Math.sin(e*Math.PI)*(1-e))}
      else {blue.to(-1.1,.80,-1.0,.4);red.to(-.75,.80,-1.0,.4)}
      if(t>2.0){this.peel.visible=false;this.go('bake')}
    } else if(this.phase==='bake') {
      this.bake=Math.min(golden+.005,this.bake+dt*(.012+.030*this.heat*this.heat))
      this.rose=near(this.rose,ease(this.bake/golden),2.4,dt)
      for(const l of this.load)l.brown(this.bake)
      this.lie(1,outer)
      const in_=ease(t/.45)
      red.to(mix(-1.2,-1.72,in_),.985+gap*.9,mix(-.5,-.39,in_),.97).aim(-.1,.7,-.2);blue.to(mix(-1.4,-1.74,in_),.905-gap*.9,mix(-.5,-.37,in_),.97).aim(-.1,.7,2.9)
      if(this.bake>=golden){this.ask=undefined;this.go('out')}
    } else {
      // Out on the peel, gold and steaming.
      const inn=ease(t/.45),e=1-ease((t-.50)/.9),rest=-1.92
      this.peel.visible=true
      this.lie(e,rest);this.carry(k,mix(outer,mix(rest,inner.x,e),inn),inner.y+.004)
      if(t>.8&&(k.time*6)%1<dt*6)k.air.puff('steam',this.load[Math.floor(k.time*3)%this.load.length].root.position.x,inner.y+.16,inner.z+((k.time*3.3)%1-.5)*.4,.035,.18,{vy:.4,rise:.12,grow:.16,life:1.4})
      // All that steam, and he has his nose in it.
      if(this.foggy&&t>.95){this.foggy=false;gummi.steam();k.air.puff('steam',gummi.head.x+.12,gummi.head.y-.05,gummi.head.z+.22,.09,.45,{vy:.25,rise:.1,grow:.25,life:1.2})}
      if(t>=1.45&&t-dt<1.45)gummi.act('thumb',1.6)
      if(t>3.95&&!this.done)this.done=true
    }
  }
}
