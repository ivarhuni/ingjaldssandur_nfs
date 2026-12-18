import type { Object3D } from 'three'
import type { Kit } from './index'

function charge(k:Kit, parent:Object3D, x:number, y:number, z:number) {
  const { white, trim, red, ink, lemon }=k
  return k.part('Straight rocket',parent,()=>{
    k.turn([0,0,0],'z',7,[
      [-.76,0],[-.56,.086,red],[-.45,.104,red],[-.4,.104,ink],
      [.225,.104,white],[.295,.104,trim],[.41,.086,ink],[.55,.092,red],
      [.56,.067,ink],[.57,0,lemon],
    ])
    for (let i=0;i<4;i++) k.fin([0,0,.04],i*Math.PI/2,.08,.16,.51,.036,red)
  },x,y,z)
}

export function bazooka(k:Kit) {
  const { ink, steel, blue, cyan, white, trim, lemon } = k
  const left=k.unit('left'), right=k.unit('right')
  k.part('Tube support',left,()=>{
    k.foot()
    k.box(steel,[0,.24,0],[.33,.29,.49])
  },0,0,0)
  const frame=k.rake(left,.615,12,1.35)
  const tube=k.part('Flared tube',frame,()=>{
    k.turn([0,0,0],'z',10,[
      [-1.35,0],[-1.35,.224,ink],[-1.36,.273,trim],[-1.32,.288,ink],
      [-1.16,.288,steel],[-1.12,.252,cyan],[-1.04,.252,ink],
      [.31,.252,blue],[.39,.252,white],[.55,.252,ink],[.75,.25,steel],
      [.98,.33,blue],[1.05,.33,ink],[1.055,.286,trim],[.96,.217,ink],
      [.943,.114,ink],[.944,0,lemon],
    ])
    k.chevrons(.241,0,-.78,.062,white)
    k.box(ink,[0,.318,-.14],[.18,.22,.30])
    k.box(trim,[0,.425,-.14],[.19,.055,.31])
    k.box(cyan,[0,.341,.013],[.108,.065,.012])
  },0,0,0)
  k.mark(tube,'exhaust',0,0,1.055)

  k.part('Rack base',right,()=>k.foot(.62),0,0,0)
  const rack=k.part('Open rack',right,()=>{
    k.box(ink,[0,0,0],[.66,.094,1.08])
    for (const s of [-1,1]) {
      k.box(blue,[s*.3,.112,-.03],[.075,.218,.95])
      k.box(trim,[s*.3,.203,-.03],[.076,.049,.96])
      k.box(steel,[s*.137,.195,-.02],[.064,.42,.102],s*.45)
    }
    k.box(ink,[0,.363,0],[.32,.056,.35])
  },0,.215,0)
  rack.rotation.x=frame.rotation.x
  // Inboard to outboard. The top rocket sits slightly further forward.
  const rounds=k.anchors.charges=[
    charge(k,rack,-.178,.201,.019),charge(k,rack,0,.467,-.186),charge(k,rack,.178,.201,.019),
  ]
  k.animate=(seconds,fire=0,count=3)=>{
    tube.position.z=.12*fire
    rack.position.y=.215+.009*Math.sin(seconds*4)
    rack.position.z=.04*fire
    for (let i=0;i<3;i++) rounds[i].visible=i<count
  }
}

export function rocket(k:Kit) {
  charge(k,k.root,0,0,0)
  k.mark(k.root,'exhaust',0,0,.57)
}
