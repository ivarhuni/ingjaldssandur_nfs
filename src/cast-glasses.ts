import type { Body, CastJoint } from './cast-body'
import type { P, Tint } from './cast-kit'

// Glasses with a body of their own: round rims as thick as a finger, for the
// man at Ástún who owns three pairs and is always looking for them.

interface Rims {
  /** Middle of the bridge in the head's own centimetres, eyes at 13. */
  y:number, z:number
  /** From the middle of the rim to its outside, and how thick it is. */
  r?:number, thick?:number
  /** Between the middles of the two lenses, halved. */
  apart?:number
  /** Radians the pair leans back at the top. */
  lean?:number
  rim:Tint, bind:CastJoint
  /** Glass that nobody looks through: closed with a colour. */
  lens?:number
  glint?:number
  /** The arms run back to the ears. */
  arms?:boolean
  /** Corners of a rim. */
  n?:number
}
export function roundGlasses(b:Body,{y,z,r=4.7,thick=.78,apart=5.35,lean=.1,rim,bind,lens,glint,arms,n=11}:Rims) {
  const tip=Math.sin(lean), up=Math.cos(lean)
  // The pair is flat and bends a little round the face.
  const at=(u:number,v:number,out=0):P=>[u,y+v*up+out*tip,z-v*tip+out*up-.022*u*u]
  const ring=(s:number,k:number,n:number)=>Array.from({length:n},(_,i)=>{const a=2*Math.PI*i/n;return [s*apart+k*Math.sin(a),k*Math.cos(a)] as const})
  for(const s of [1,-1]) {
    const path=ring(s,r,n).map(([u,v])=>at(u,v))
    b.tube([...path,path[0]],Array.from({length:n+1},()=>[thick,thick*1.15] as const),rim,bind,4)
    if(lens!==undefined)b.plate((u,v)=>at(u,v,.1),ring(1,r-thick*.4,8).map(([u,v])=>[u-apart+s*apart,v] as const),lens,bind)
    // The sky in the glass, at the upper edge where it hides no eye.
    if(glint!==undefined)b.plate((u,v)=>at(u,v,.42),([[-.62,.36],[-.16,.8],[.1,.78],[-.5,.14]] as const).map(([u,v])=>[s*apart+u*r,v*r] as const),glint,bind)
    if(arms)b.tube([at(s*(apart+r),.6),[s*13.6,y+1.7,z-7.5],[s*14.2,y+1.9,-1]],[[thick*.8,thick],[thick*.7,thick*.8],[thick*.5,thick*.6]],rim,bind,4,[1,0,0])
  }
  b.tube([at(-(apart-r)-.2,1),at(0,1.7,.3),at(apart-r+.2,1)],[[thick*.8,thick*.8],[thick*.95,thick*.95],[thick*.8,thick*.8]],rim,bind,4,[0,1,0])
}
