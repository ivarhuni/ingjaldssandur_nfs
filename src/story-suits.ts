import { CylinderGeometry } from 'three'
import type { StoryId } from './story-book'
import { blue, cream, type Figure, gold, ink, red, sky } from './story-figure'

export type SuitId = StoryId | 'kubb'
type Colours = {body:number, sleeve:number, stripe:number, trim:number, badge:number}

// Recognisable at a distance by colour blocking, then by the embroidered
// picture in the two-shot. Every panel joins its existing moving surface.
export const suits:Record<SuitId,Colours>={
  sheep:     {body:0x077776,sleeve:cream,   stripe:0x66e7cf,trim:gold,    badge:0xb2203a},
  mow:       {body:0x209750,sleeve:0x12594b,stripe:0xccf35b,trim:cream,   badge:0x113e37},
  rake:      {body:blue,    sleeve:blue,    stripe:sky,     trim:gold,    badge:red},
  bale:      {body:0xffb41f,sleeve:0xa04924,stripe:cream,   trim:0xff662a,badge:0x803324},
  wrap:      {body:0x7b4ed4,sleeve:0x453479,stripe:0xfca2de,trim:0x8bf7ed,badge:0x48296e},
  rubbish:   {body:0x0289ad,sleeve:ink,     stripe:cream,   trim:0xff7522,badge:0x143867},
  feed:      {body:0x94264a,sleeve:0x581d45,stripe:0xff8976,trim:gold,    badge:cream},
  bonfire:   {body:0x342c87,sleeve:0x643cc7,stripe:0x4ff6ce,trim:gold,    badge:0x171948},
  snowmobile:{body:0x6ec9ee,sleeve:0x16469b,stripe:cream,   trim:0x125ca8,badge:0x143c8c},
  rally:     {body:0xff631f,sleeve:ink,     stripe:cream,   trim:gold,    badge:ink},
  kubb:      {body:0x193f73,sleeve:0xf59b1c,stripe:gold,    trim:0x4becd7,badge:0x10384e},
}

function emblem(f:Figure,id:SuitId) {
  // A bevel seats the edge of the badge against the curved chest.
  const disc=(color:number,z:number,top:number,base:number,depth:number)=>
    f.add(color,new CylinderGeometry(top,base,depth,16).rotateX(Math.PI/2).translate(0,15,z))
  disc(suits[id].trim,9,7.45,8.15,2.1)
  disc(suits[id].badge,10.12,6.8,7.05,.2)
  const z=10.32
  switch(id) {
    case 'sheep':
      f.oval(gold,0,19,z,1.3,1.5,.35,0,8)
      f.oval(cream,0,11,z,1.45,1.42,.32,0,8)
      f.patch(gold,z+.1,[-5,12],[-3.6,14],[-3,17],[-1.5,18.5],[1.5,18.5],[3,17],[3.6,14],[5,12])
      f.patch(cream,z+.2,[-2.6,14],[-2.1,16.7],[-1,17.2],[-1.5,14])
      break
    case 'mow':
      f.patch(0xc4fa51,z,[-1,9],[-.8,13],[-4.6,15],[-5,18],[-2,17],[-.5,15],[1,18],[4.8,19],[4.3,15],[1,13],[1,9])
      f.patch(cream,z+.1,[0,14],[4,18],[1.5,14.5])
      break
    case 'rake':
      f.patch(gold,z,[-1,20],[5,20],[1,16],[4,16],[-3.5,9.5],[-1.5,14],[-4.5,14])
      break
    case 'bale':
      f.line(gold,.88,[.3,15,z],[1,16,z],[-1.7,16,z],[-2,14,z],[1,12.5,z],
        [3.6,15,z],[1,19,z],[-3.5,18,z],[-5,14,z],[-2,10.7,z],[3,10.7,z])
      break
    case 'wrap':
      f.patch(0xff94d3,z,[-4,11],[4,11],[4,16],[4.7,16],[4.7,17.5],[-4.7,17.5],[-4.7,16],[-4,16])
      f.patch(cream,z+.1,[-1,11],[1,11],[1,17.5],[3.5,19],[1.7,20.3],[0,18.5],[-1.7,20.3],[-3.5,19],[-1,17.5])
      break
    case 'rubbish':
      f.oval(cream,-1,15,z,4,4.65,.38,-.22,12)
      f.oval(ink,-.2,16.8,z+.36,1.1,1.35,.24,0,8)
      f.patch(0xff7729,z+.5,[1,16.5],[3.6,16],[5.8,13.7],[1,13])
      f.patch(gold,z+.6,[1,16.5],[2,16.25],[2.5,13.2],[1,13])
      break
    case 'feed':
      f.patch(0xd82442,z,[0,10],[-5,15],[-5,17.5],[-3,19.3],[-1.5,19],[0,17.5],[1.5,19],[3,19.3],[5,17.5],[5,15])
      break
    case 'bonfire':
      f.patch(gold,z,[-3,12],[-3,18],[4,20],[4,14],[2.6,14],[2.6,17.6],[-1.6,16.3],[-1.6,12])
      for(const s of [-1,1])f.oval(gold,s*2.8-.5,12.8+s,z+.1,2,1.6,.35,.4,10)
      break
    case 'snowmobile':
      for(let i=0;i<6;i++) {
        const a=i*Math.PI/3, c=Math.cos(a),s=Math.sin(a)
        const p=(x:number,y:number):[number,number]=>[x*c+y*s,15+y*c-x*s]
        f.patch(cream,z,...[p(-.7,0),p(-.7,2.5),p(-2,3.5),p(-1.5,4.5),p(-.7,4),p(-.7,6),
          p(.7,6),p(.7,4),p(1.5,4.5),p(2,3.5),p(.7,2.5),p(.7,0)])
      }
      break
    case 'rally':
      for(let i=-2;i<2;i++)for(let j=-2;j<2;j++)if((i+j)%2===0) {
        const x=2.35*i,y=15+2.35*j
        f.patch(cream,z,[x,y],[x+2.35,y],[x+2.35,y+2.35],[x,y+2.35])
      }
      break
    case 'kubb':
      f.patch(gold,z,[-4,11],[-5,18],[-2,16],[0,20.5],[2,16],[5,18],[4,11])
      f.patch(red,z+.1,[-1.4,14],[0,15.8],[1.4,14],[0,12.2])
      break
  }
}

export function racingJacket(f:Figure,id:SuitId) {
  const {body,trim,stripe}=suits[id]
  f.loft(body,[[-4,13.2,8.5],[0,14.5,9],[8,13.9,8.5],[19,16,9.8],[23,15.8,9.2],[26,11,7.5]])
  f.loft(ink,[[.5,14.6,9.21],[4.5,14.6,9.21]])
  f.oval(0xe5ecf2,0,2.5,9.2,2.7,1.82,.5)
  f.loft(ink,[[23,13.3,9.7],[27,10,8.8],[29,9.5,8.4]])
  for(const s of [-1,1]) {
    f.line(stripe,1.45,[13*s,22,5],[11.2*s,17,7.05],[9.7*s,10,6.5],[10*s,5,6])
    f.line(cream,.56,[10*s,23.1,7.1],[12*s,22.5,6],[14*s,21.3,4])
  }
  if(id==='sheep'||id==='feed'){
    for(let i=-3;i<=3;i++)f.oval(cream,i*3.7,23.8+.24*i*i,9.1-.45*i*i,2.85,2.3,2.25,0,8)
  }else if(id==='snowmobile'||id==='bonfire'){
    f.loft(stripe,[[23,13.6,9.85],[25.6,11.7,9.5]])
    f.loft(trim,[[5,14.25,9],[6.7,14.25,8.95]])
  }
  emblem(f,id)
}
