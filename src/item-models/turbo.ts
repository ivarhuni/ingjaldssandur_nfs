import { Vector3 } from 'three'
import type { Kit, Part } from './index'

export function turbo(k:Kit) {
  const { ink, blue, cyan, white, ice, steel, lemon, trim, red } = k
  const flames:Part[]=k.anchors.flames=[], pilots:Part[]=[]
  for (const s of [-1,1]) {
    const rail=k.unit(s<0?'left':'right')
    k.part('Boost bottle',rail,()=>{
      k.foot()
      k.turn([0,.4,0],'z',10,[
        [-.87,0],[-.87,.146,ink],[-.756,.146,steel],[-.736,.241,ice],[-.605,.295,blue],
        [-.475,.296,cyan],[-.366,.296,ink],[.05,.296,blue],[.13,.297,white],
        [.18,.312,ink],[.327,.312,steel],[.401,.254,ink],[.536,.331,blue],
        [.591,.34,ice],[.616,.289,ink],[.617,0,cyan],
      ])
      k.chevrons(.284,.4,-.306,.089,white)
    },0,0,0)
    const jet=k.mark(rail,s<0?'exhaust':'secondExhaust',0,.4,.617)
    jet.quaternion.setFromUnitVectors(new Vector3(0,0,1),new Vector3(s*.51,.095,1).normalize())
    pilots.push(k.part('Pilot',jet,()=>{
      k.turn([0,0,0],'z',10,[[0,.17],[.096,.111,cyan],[.17,0,white]])
    },0,0,0))
    // Stretch along the splayed socket, preserving the hot white base.
    const flame=k.part('Boost flame',jet,()=>{
      const ring = (i:number,t:number,r:number):[number,number,number] => {
        const a=i*Math.PI/5
        return [Math.cos(a)*r,Math.sin(a)*r,t]
      }
      for (let i=0;i<10;i++) {
        const end = (j:number) => j%2 ? .585 : .304
        k.face(white,ring(i,0,.227),ring(i+1,0,.227),ring(i+1,.21,.271),ring(i,.21,.271))
        k.face(lemon,ring(i,.21,.271),ring(i+1,.21,.271),ring(i+1,end(i+1),.217),ring(i,end(i),.217))
        k.face(trim,ring(i,end(i),.217),ring(i+1,end(i+1),.217),ring(i+1,.754,.171),ring(i,.754,.171))
        k.face(red,ring(i,.754,.171),ring(i+1,.754,.171),ring(i+1,1.01,.111),ring(i,1.01,.111))
        k.face(i%2 ? trim : red,ring(i,1.01,.111),ring(i+1,1.01,.111),ring(0,1.37,0))
      }
    },0,0,0)
    flame.visible=false
    flames.push(flame)
  }
  k.animate=(seconds,fire=0)=>{
    for (let i=0;i<2;i++) {
      const flicker=Math.sin(43*seconds+i*2)
      pilots[i].visible=fire===0
      pilots[i].scale.z=1+.13*flicker
      flames[i].visible=fire>0
      flames[i].scale.z=1+.15*flicker
    }
  }
}
