import * as T from 'three'
import type { Look, Room, Seat } from './road'
import { box, cage, clock, crate, facing, grab, put, rivets, rocker, shift, tapeDeck, toggle, turn } from './dash-parts'
import type { Prints } from './prints'
import { alloy, ease, enamel, gloss, mix, profile, shell, through, Trim, type P, type Stuff } from './trim'

// Two older kinds of dash, below the pad: the slab with everything let into
// one upright board, and the open shelf of a machine made to work.

export interface Front {
  t:Trim, r:Room, look:Look, seat:Seat, prints:Prints
  /** The front edge of the pad across the car, and how the dash bows down to the doors. */
  zf:number, half:number, nose:(x:number)=>number, crown:(x:number)=>number
}
/** Metal that was never painted, dulled by hands. */
export const raw:Stuff={ paint:0xb4b9bc, rough:.40, metal:.42, skin:'brushed', deep:1 }

/** One board from door to door: great square outlets, a tape deck, a clock and a row of keys. */
export function slabFront({t,r,look,seat,prints,zf,half,nose,crown}:Front) {
  const b=r.belt, cx=seat.eye.x, deep=.026
  // Under the lip the board stands back, then the dash comes forward again as a shelf for the knees.
  t.sheet(look.band,72,8,(u,v)=>{ const x=mix(-half,half,u), a=v*Math.PI/2; return [x,b-.064-.008*Math.sin(a)+crown(x),nose(x)-.015-(deep-.015)*(1-Math.cos(a))] },{to:[0,-.4,1],shade:()=>.7})
  t.sheet(look.band,72,10,(u,v)=>{ const x=mix(-half,half,u); return [x,b-.072-.108*v+crown(x),nose(x)-deep] },{to:[0,0,1],shade:(_,v)=>mix(.62,.95,ease(0,.35,v))})
  const low=profile([[-deep,-.180],[-deep+.004,-.187],[.004,-.190],[.014,-.196],[.017,-.208],[.012,-.224],[-.002,-.30],[-.06,-.38],[-.20,-.46]],.4)
  t.sheet(look.face,72,28,(u,v)=>{ const x=mix(-half,half,u), [z,y]=low(v); return [x,b+y+crown(x),nose(x)+z] },{to:[0,.3,1],shade:(_,v)=>mix(.95,.10,ease(.2,1,v))})
  t.tube(look.bright,k=>{ const x=mix(-half+.004,half-.004,k); return [x,b-.1925+crown(x),nose(x)+.0085] },.0016,40,8,[0,1,0],false)
  const at=(x:number,y:number,yaw=0)=>turn(0,yaw,0,[x,b+y+crown(x),nose(x)-deep+.0005]), grille=shell(0x1c1a18,.42)
  crate(t,at(-half+.080,-.112,.10),.100,.060,grille,6,4)
  crate(t,at(cx+.265,-.112),.098,.060,grille,6,4)
  crate(t,at(half-.080,-.112,-.10),.100,.060,grille,6,4)
  const deck=.205*r.wide/.75
  tapeDeck(t,prints,at(deck,-.104).multiply(new T.Matrix4().makeTranslation(0,0,.004)),.186,.054)
  for (let i=0;i<5;i++) rocker(t,at(deck-.076+i*.038,-.1575),.030,.024,[0xffb26a,0xffb26a,0x6dffa8,0xffb26a,0xff4a30][i])
  clock(t,prints,at(Math.min(deck+.150,half-.170),-.118),.035,shell(0x161412,.4))
  // A long mat of rubber on the shelf keeps small things from sliding.
  t.sheet(shell(0x151413,.9),30,1,(u,v)=>{ const x=mix(cx+.34,half-.05,u); return [x,b-.1868+crown(x),nose(x)+mix(-.018,.002,v)] },{to:[0,1,0]})
}

/** A rolled rail, an open shelf the width of the car, and a panel of bare metal under it. */
export function shelfFront({t,r,look,seat,zf,half,nose,crown}:Front) {
  const b=r.belt, cx=seat.eye.x, top=-.062, floor=-.146, back=-.150
  const across=(k:number)=>mix(-half,half,k)
  // The shelf: its roof, its back, its floor. Light falls in from the front only.
  for (const [from,to] of [[-half,cx-.192],[cx+.192,half]]) t.sheet(look.lower,24,3,(u,v)=>{ const x=mix(from,to,u); return [x,b+top+.002+crown(x),nose(x)+mix(-.012,back,v)] },{to:[0,-1,0],shade:(_,v)=>mix(.45,.12,v)})
  t.sheet(look.lower,48,4,(u,v)=>{ const x=across(u); return [x,b+mix(top,floor,v)+crown(x),nose(x)+back] },{to:[0,0,1],shade:(_,v)=>mix(.14,.28,v)})
  t.sheet(shell(0x26282a,.9),48,6,(u,v)=>{ const x=across(u); return [x,b+floor+crown(x),nose(x)+mix(back,.002,v)] },{to:[0,1,0],shade:(_,v)=>mix(.22,.85,v)})
  // Its lip, rolled, and the panel down to the knees.
  t.tube(look.face,k=>{ const x=across(k); return [x,b+floor-.002+crown(x),nose(x)+.004] },()=>[.0085,.0095],56,14,[0,1,0],false)
  const low=profile([[.0055,-.154],[.004,-.165],[.002,-.22],[-.02,-.27],[-.16,-.42]],.4)
  t.sheet(look.face,56,20,(u,v)=>{ const x=across(u), [z,y]=low(v); return [x,b+y+crown(x),nose(x)+z] },{to:[0,0,1],shade:(_,v)=>mix(1,.12,ease(.35,1,v))})
  rivets(t,k=>{ const x=mix(cx+.24,half-.03,k); return [x,b-.170+crown(x),nose(x)+.0042] },[0,0,1],9,.0042)
  rivets(t,k=>{ const x=mix(cx+.24,half-.03,k); return [x,b-.040+crown(x),nose(x)+.0005] },[0,0,1],9,.0036)
  // Two posts carry the rail.
  for (const x of [cx+.215,half-.02]) t.block(look.face,[x,b+(top+floor)/2+crown(x),nose(x)-.006],[.014,.092,.022],.004)
}

/** What a driver takes along on a long day: a map, a torch, a rag. They lie on the shelf. */
export function shelfThings({t,r,half,nose,crown}:Front, map=true) {
  const y=r.belt-.146, paper={paint:0xece2c4,rough:.8}, x0=.30*r.wide/.75
  if (map) {
    const roll=through([[x0-.02,y+.021+crown(x0),nose(x0)-.030],[x0+.13,y+.021+crown(x0),nose(x0)-.052]])
    t.tube(paper,roll,.0195,3,24,[0,1,0])
    t.tube({paint:0x4d8a5c,rough:.7},k=>roll(mix(.28,.34,k)),.0199,1,24,[0,1,0],false)
    t.tube({paint:0xc4402c,rough:.6},k=>roll(mix(.70,.74,k)),.0202,1,24,[0,1,0],false)
  }
  const tx=Math.min(half-.12,x0+.205), torch=turn(0,-.9,0,[tx,y+.018+crown(tx),nose(tx)-.040])
  t.turn(torch,24,[[-.060,0],[-.060,.0125,enamel(0xe4b41f)],[.018,.0125,enamel(0xe4b41f)],[.034,.0185,enamel(0xe4b41f)],[.046,.0190,shell(0x15161a,.4)],[.047,.0165,alloy()],[.040,0,gloss(0xf4f6f0,.05)]])
}
export { alloy, cage, facing, grab, put, shift, toggle }
