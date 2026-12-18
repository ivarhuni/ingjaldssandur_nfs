import type { Group } from 'three'
import type { Kit } from './index'

function eye(k:Kit,parent:Group) {
  const { white, cyan, blue, red, ink }=k
  return k.part('Glass-eye rocket',parent,()=>{
    k.turn([0,0,0],'z',8,[
      [-.85,0],[-.82,.103,cyan],[-.73,.187,blue],[-.67,.215,ink],
      [-.49,.26,red],[.18,.26,white],[.268,.26,red],[.38,.244,ink],
      [.712,.147,blue],[.81,.15,ink],[.84,.103,cyan],[.85,0,blue],
    ])
    for (let i=0;i<4;i++) {
      const a=Math.PI*(i+.5)/2
      k.fin([0,0,.06],a,.13,.443,.675,.069,cyan,white)
    }
    k.face(white,[-.091,.038,-.83],[-.043,.09,-.826],[-.027,.024,-.848])
  },0,0,0)
}

export function homing(k:Kit) {
  const { ink, steel, white, cyan, blue }=k
  const left=k.unit('left'), right=k.unit('right')
  k.part('Cradle',left,()=>{
    k.foot()
    k.box(steel,[0,.23,0],[.46,.166,.69])
    for (const s of [-1,1]) {
      k.box(ink,[s*.245,.286,-.125],[.146,.19,.82])
      k.box(cyan,[s*.245,.332,-.125],[.147,.063,.831])
    }
  },0,0,0)
  const frame=k.rake(left,.535,12,.85)
  const round=eye(k,frame)
  k.anchors.charges=[round]
  k.mark(round,'exhaust',0,0,.85)

  k.part('Radar mast',right,()=>{
    k.foot()
    k.turn([0,0,0],'y',10,[
      [.134,.168],[.208,.144,ink],[.243,.144,cyan],[.28,.092,blue],
      [.496,.067,white],[.55,.101,ink],[.582,0,steel],
    ])
  },0,0,0)
  const dish=k.anchors.dish=k.part('Seeker dish',right,()=>{
    // Concave white scoop, a bright receiver and a stepped cyan back.
    k.turn([0,0,0],'z',12,[
      [-.25,0],[-.225,.045,cyan],[-.163,.043,ink],[-.029,.022,steel],
      [-.05,.109,cyan],[-.14,.226,white],[-.144,.25,ink],
      [-.091,.25,cyan],[.019,.159,white],[.06,.118,blue],[.065,.084,ink],[.072,0,cyan],
    ])
  },0,.557,0)
  dish.rotation.order='YXZ'
  dish.rotation.x=.51
  k.animate=(seconds,fire=0,count=fire>0?0:1,yaw)=>{
    dish.rotation.y=yaw ?? Math.sin(seconds*2*Math.PI*1.2)*40*Math.PI/180
    round.visible=count>0
  }
}

export function seeker(k:Kit) {
  eye(k,k.root)
  k.mark(k.root,'exhaust',0,0,.85)
}
