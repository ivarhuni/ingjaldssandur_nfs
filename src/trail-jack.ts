import * as T from 'three'
import { dark, red, steel, yellow, type Parts } from './story-machinery-parts'

// Gummi's jack: a red foot, a steel screw and a bar through its head to turn
// it with. It stands on the grass at the first stop, rides on the rack, and he
// lifts it off by the bar.

/** For a jack of size 1: half its height, how high over its middle the bar is, and from there to each end of it. */
export const jackHalf=.5, jackBar=.215, jackGrip=.56
/** Its size on the rack. */
export const jackSize=.6

/** Its shapes, k times the size, round its own middle: it stands on y = -jackHalf*k. */
export function jack(parts:Parts,k:number) {
  const at=(x:number,y:number,z=0):[number,number,number]=>[x*k,y*k,z*k]
  parts.box(dark,at(.68,.09,.56),at(0,-.455),.03*k)
  parts.add(red,new T.LatheGeometry([[.31,-.41],[.31,-.36],[.215,-.27],[.165,.03],[.20,.07],[.20,.15],[.10,.15]].map(([r,y])=>new T.Vector2(r*k,y*k)),28))
  // Four ribs from the foot up to the neck.
  for(let i=0;i<4;i++) {const a=Math.PI*(i/2+.25),c=Math.cos(a),s=Math.sin(a);parts.bar(red,.042*k,at(.29*c,-.38,.29*s),at(.165*c,.04,.165*s),8)}
  parts.bar(steel,.088*k,at(0,.12),at(0,.41),18)
  for(let i=0;i<6;i++)parts.add(i%2?0x8a9ba6:steel,new T.TorusGeometry(.09*k,.017*k,6,22).rotateX(Math.PI/2).translate(0,(.175+i*.034)*k,0))
  // The bar goes through under the plate that carries the tractor.
  parts.bar(steel,.034*k,at(-jackGrip,jackBar),at(jackGrip,jackBar),12)
  for(const s of [-1,1])parts.bar(yellow,.056*k,at(s*(jackGrip-.17),jackBar),at(s*(jackGrip+.02),jackBar),14)
  parts.box(steel,at(.27,.13,.27),at(0,jackBar),.02*k)
  parts.bar(steel,.15*k,at(0,.41),at(0,.45),20,.19*k)
  for(let i=0;i<4;i++) {const a=Math.PI*(i/2+.25);parts.box(steel,at(.075,.06,.075),at(.125*Math.cos(a),.47,.125*Math.sin(a)),.012*k)}
}
