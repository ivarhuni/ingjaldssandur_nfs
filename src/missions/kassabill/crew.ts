import * as T from 'three'
import { makeHeroes, type Hero, type HeroPair } from '../../story-acting-rig'
import { heroPose, type HandShape, type HeroAct, type HeroPose } from '../../story-acting'
import { empty, Make, redPaint, type Shelf } from './kit'
import type { CartModel } from './art-cart'

// Aron in front with the rope in both hands, grandfather behind him in Adda
// Langamma's chair. They lean, tuck, push with their feet and hold on.

export interface Riding {t:number,lean:number,v:number,tuck:number,push:number,stride:number,brake:number,air:boolean,open:number,rattle:number,joy:number}
const mix=(a:number,b:number,k:number)=>a+(b-a)*k
const fist=(x:number,y:number,z:number,out=.7):HandShape=>({of:'chest',at:[x,y,z],by:'fist',fingers:[-Math.sign(x)*.3,.3,.9],palm:[-Math.sign(x)*.8,-.4,.2],elbow:[Math.sign(x)*out,-.8,-.3],curl:[.8,1,1,1,1]})
const up=(x:number,y:number,z:number):HandShape=>({of:'chest',at:[x,y,z],by:'palm',fingers:[Math.sign(x)*.2,1,0],palm:[0,0,1],elbow:[Math.sign(x),-.3,-.1],curl:[.1,.05,.05,.05,.1]})

export class Crew {
  readonly pair:HeroPair
  readonly aron:T.Group
  readonly afi:T.Group
  readonly hammer:T.Group
  private readonly hats:T.Object3D[]=[]
  constructor(shelf:Shelf) {
    // The suits of the feast, so nobody changes clothes on the way there.
    this.pair=makeHeroes('rally')
    this.aron=empty('Aron rides',this.pair.root);this.afi=empty('Afi rides',this.pair.root)
    this.aron.add(this.pair.aron.rig);this.afi.add(this.pair.joi.rig)
    // The pair comes standing side by side; here each has a place of his own.
    for(const h of [this.pair.aron,this.pair.joi]){h.rig.position.set(0,0,0);h.rig.rotation.set(0,0,0)}
    // Helmets from the kitchen: a colander and a big copper pot.
    const a=new Make(shelf), j=new Make(shelf)
    a.turned('metal',[[15.4,0],[16.6,.4],[16.7,1],[14.6,1.4],[13.6,6],[10.6,10.4],[5,12.8],[0,13.3]],{tint:0xd9e2e7},30)
    for(let r=0;r<3;r++)for(let i=0;i<12-r*3;i++) {const b=(i+r*.5)/(12-r*3)*Math.PI*2, e=.42+r*.36, x=14.2*Math.cos(e), y=2.6+10.4*Math.sin(e);a.ball('paint',[.75,.75,.75],[Math.sin(b)*x,y,Math.cos(b)*x],0x2a3138)}
    for(const s of [-1,1])a.pipe('paint',1,[[s*16.2,.6,-3.6],[s*20,1.4,-2.4],[s*20,1.4,2.4],[s*16.2,.6,3.6]],redPaint)
    j.turned('metal',[[15.2,0],[16,.5],[15.6,1.2],[15,2],[15.2,10],[14.2,12.6],[11,13.4],[0,13.7]],{tint:0xc8713a},30)
    j.ring('metal',15.4,.6,[0,2,0],0xe39a5a,[Math.PI/2,0,0]);j.ball('metal',[1.7,1.5,1.7],[0,14.8,0],0xe39a5a)
    for(const s of [-1,1]) {j.pipe('metal',1.1,[[s*15,8,-3],[s*19.4,8.4,-2.4],[s*19.4,8.4,2.4],[s*15,8,3]],0xe39a5a)}
    for(const [rig,m,y] of [[this.pair.aron.rig,a,18.5],[this.pair.joi.rig,j,22.5]] as const) {
      const head=rig.getObjectByName('Head') as T.Group, hat=empty('Kitchen helmet',head,0,y,-.6)
      hat.rotation.x=-.12;hat.scale.setScalar(m===a?1.3:1.2)
      m.done('Helmet',hat);this.hats.push(hat)
    }
    this.hammer=empty('Hammer',this.pair.joi.hand(0))
    const h=new Make(shelf);h.bar('planks',1.3,[0,-8,0],[0,20,0],0xd2a46a);h.box('metal',[3.6,4,11],[0,21,1],0x9aa4ab,[0,0,0],.6);h.done('Hammer',this.hammer);this.hammer.visible=false
  }
  /** Pots off in the workshop, pots on for the race. */
  helmets(on:boolean) {for(const h of this.hats)h.visible=on}
  /** They sit down in a car. */
  board(cart:CartModel) {
    cart.seatAron.add(this.aron);cart.seatAfi.add(this.afi)
    for(const g of [this.aron,this.afi]) {g.position.set(0,0,0);g.rotation.set(0,Math.PI,0)}
    this.aron.position.set(0,-.02,.22);this.afi.position.set(0,-.03,.02)
  }
  /** They stand on their own feet in the world. */
  leave(into:T.Object3D) {into.add(this.aron,this.afi)}

  ride(r:Riding) {
    const {t,lean,v,tuck,push,stride,brake,air,open,rattle,joy}=r
    const shiver=rattle*Math.min(1,v/12)*Math.sin(t*41)
    const sit=(who:'aron'|'joi',seat:number):HeroPose=>heroPose(who,[{who,do:'sit',t:-9}] as HeroAct[],t,undefined,Infinity,{seat})
    {
      const p=sit('aron',13), beat=Math.max(0,Math.sin(stride*Math.PI*2))
      p.sway+=-lean*.34;p.roll+=lean*.16;p.yaw+=-lean*.22
      p.lean+=.12+tuck*.42+push*(.12+.16*beat)-(air?.12:0)-brake*.2
      p.pitch+=-.1-tuck*.36+(air?-.1:0)+shiver*.03
      p.boots=[1.42+push*.3*beat,1.42+push*.3*beat]
      p.breath+=shiver*.5
      p.crest+=Math.sin(t*19)*Math.min(1,v/14)
      p.face=joy>.3||air||v>9?'grin':'smile'
      const hold=1-Math.max(open*.9,joy)
      for(const i of [0,1]) {
        const s=i?1:-1
        p.hands[i].layers.push({shape:fist(s*10,-9+(i?1:-1)*lean*4,23+(i?-1:1)*lean*5-tuck*3),w:1})
        if(hold<1)p.hands[i].layers.push({shape:up(s*17,28+2*Math.sin(t*9+i),4),w:1-hold})
        p.hands[i].curl=hold>.5?[.8,1,1,1,1]:[.1,.05,.05,.05,.1]
      }
      this.pair.aron.apply(p)
    }
    {
      const p=sit('joi',47), beat=Math.max(0,Math.sin(stride*Math.PI*2+.5))
      p.sway+=-lean*.26;p.roll+=lean*.12;p.yaw+=-lean*.12
      p.lean+=.05+tuck*.3+push*.1-brake*.3-(air?.1:0)
      p.pitch+=-.02-tuck*.24
      p.boots=[.35+push*(.5*beat-.2)+brake*.8,.35+push*(.5*Math.max(0,-Math.sin(stride*Math.PI*2))-.2)+brake*.8]
      p.breath+=shiver*.4
      p.face=joy>.3||air?'grin':'smile'
      for(const i of [0,1]) {
        const s=i?1:-1
        // On the arms of the chair, or on the hat when it flies.
        const high=Math.max(joy,i===1&&air?.8:0)
        p.hands[i].layers.push({shape:{of:'chest',at:[s*27,-13,20],by:'palm',fingers:[0,-.2,1],palm:[0,-1,0],elbow:[s*.9,-.5,-.6],curl:[.5,.7,.7,.7,.7]},w:1})
        p.hands[i].curl=[.5,.7,.7,.7,.7]
        if(high>0){p.hands[i].layers.push({shape:up(s*24,i===1&&joy<.3?44:46+2*Math.sin(t*8+i),i===1&&joy<.3?4:8),w:high});if(high>.5)p.hands[i].curl=[.1,.05,.05,.05,.1]}
      }
      this.hammer.visible=false
      this.pair.joi.apply(p)
    }
  }
  /** Standing, walking about, or anything a scene wants. */
  act(hero:Hero,acts:readonly HeroAct[],t:number,seat?:number,tweak?:(p:HeroPose)=>void) {
    const p=heroPose(hero.who,acts,t,undefined,Infinity,seat===undefined?{}:{seat})
    tweak?.(p)
    hero.apply(p)
  }
}
