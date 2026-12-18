import * as T from 'three'
import type { Kit } from './index'

const pink=0xff4eae

export function gatling(k:Kit) {
  const { ink, steel, white, trim, blue, cyan, ice }=k
  const left=k.unit('left'), right=k.unit('right')
  for (const rail of [left,right]) k.part('Drum stand',rail,()=>{
    k.box(ink,[0,.072,0],[.51,.144,.46])
    k.box(steel,[0,.174,0],[.314,.184,.44])
  },0,0,0)
  k.anchors.sill=k.part('Feed chute',k.unit('bridge'),()=>{
    k.box(ink,[0,.081,0],[1.28,.11,.221])
    k.box(pink,[0,.091,0],[1.28,.043,.225])
  },0,0,0)
  const frame=k.rake(left,.409,6,1.675)
  // A tapered blue back leaves the six moving barrel shoulders exposed.
  k.part('Breech',frame,()=>{
    k.turn([0,0,0],'z',10,[
      [.116,0],[.116,.217,ink],[.17,.224,blue],[.21,.219,cyan],
      [.43,.138,blue],[.512,.113,ink],[.53,.075,steel],[.54,0,blue],
    ])
  },0,0,0)
  const spin=k.anchors.spin=k.part('Six-barrel rotor',frame,()=>{
    for (let i=0;i<6;i++) {
      const a=i*Math.PI/3
      k.turn([.216*Math.cos(a),.216*Math.sin(a),0],'z',5,[
        [-1.67,0],[-1.675,.039,ink],[-1.675,.064,white],[-1.494,.064,ink],
        [-1.43,.064,i ? cyan : trim],[.158,.064,i%2 ? ice : white],[.193,0,steel],
      ])
    }
    k.turn([0,0,0],'z',12,[
      [-1.415,0],[-1.415,.307,ink],[-1.38,.33,trim],[-1.29,.33,trim],
      [-1.254,.283,trim],[-1.254,0,ink],
    ])
    k.box(trim,[.25,0,-.045],[.057,.079,.34])
  },0,0,0)
  const drum=k.part('Ball drum',right,()=>{
    k.turn([0,0,0],'z',10,[
      [-.35,0],[-.35,.296,ink],[-.281,.3,cyan],[.018,.3,blue],
      [.067,.30,ink],[.08,.274,steel],[.08,0,ink],
    ])
    for (let i=0;i<5;i++) {
      const a=i*2*Math.PI/5
      const x=.177*Math.cos(a), y=.177*Math.sin(a)
      for (let j=0;j<2;j++) ballFaces(k,(i+j)%2 ? white : pink,.102,x,y,.16+j*.209)
      k.box(ink,[.287*Math.cos(a),.287*Math.sin(a),.234],[.024,.041,.358],a)
    }
    ballFaces(k,pink,.10,0,0,.445)
    k.turn([0,0,0],'z',10,[
      [.402,.274],[.402,.3,ink],[.45,.3,blue],[.458,.266,white],[.4,.266,ink],
    ])
  },0,.48,0)
  k.animate=(seconds,fire=0)=>{
    spin.rotation.z=seconds*(1.5+fire*11.5)
    drum.rotation.z=seconds*(.38+fire*2)
  }
}

function ballFaces(k:Kit, color:number, radius:number, x=0,y=0,z=0) {
  // Put one pole upright for a five-facet ink cap at the bottom.
  const g=new T.IcosahedronGeometry(radius).rotateZ(Math.atan((Math.sqrt(5)-1)/2))
  const p=g.getAttribute('position')
  const point=(i:number):[number,number,number]=>[x+p.getX(i),y+p.getY(i),z+p.getZ(i)]
  let glint=true
  for (let i=0;i<p.count;i+=3) {
    const h=p.getY(i)+p.getY(i+1)+p.getY(i+2)
    const high=glint && h>radius*1.7
    k.face(h < -radius*1.7 ? k.ink : high ? k.white : color,point(i),point(i+1),point(i+2))
    if (high) glint=false
  }
  g.dispose()
}
export function paintball(k:Kit) {
  k.part('Paintball',k.root,()=>ballFaces(k,pink,.18),0,0,0)
}
export function snowball(k:Kit) {
  k.part('Snowball',k.root,()=>ballFaces(k,0xe8fbff,.18),0,0,0)
}
