import { Quaternion, Vector3 } from 'three'
import { onCar } from './flames'
import { running } from './item-seam'
import type { ItemShow } from './item-show'

const at=new Vector3(), way=new Vector3(), turn=new Quaternion()

// How the Túrbó looks: the twin boost bottles on the roof while held, their
// flame cones lit for the whole boost. Speed streaks and the lens pull come
// from Chase, which reads the seat's item boost from the view the stage
// draws (Motion.view's itemBoost).
export const turboShow:ItemShow = {
  kind:'turbo',
  icon:`<path fill="#ff4b1b" stroke="#ffc044" stroke-width="4" stroke-linejoin="round" d="M5 41H56L67 17 95 51 37 88 48 62H5L20 52Z"/>
    <path fill="#ff9d17" d="M50 37 66 26 87 49 62 57Z"/>
    <path d="M39 6H79L54 37H80L19 94 34 57H12Z" stroke="#fff5bf" stroke-width="5" fill="#ffcb16" stroke-linejoin="round"/>
    <path d="M40 8H66L33 47H19Z" fill="#fff58e"/>
    <path d="M45 54H22L35 33H57L48 41H74L25 86Z" fill="#ff9911"/>
    <path d="M43 10H58L29 40ZM40 57 63 44 34 75Z" fill="#fffce4"/>`,
  color:0xffc147,
  mount:'turbo',
  car(state,view){
    const {model}=view, {flames}=view.layer
    if(!model || !running(state,'turbo'))return
    const time=view.motion ? view.time : 0
    model.animate(time,1)
    // On High the gas burns out of the bottles instead of the painted cones.
    if(!flames || view.prime || !model.anchors.flames)return
    for(const [i,cone] of model.anchors.flames.entries()){
      const jet=cone.parent!
      cone.visible=false
      if(view.hidden)continue
      way.set(0,0,1).applyQuaternion(turn.copy(view.root.quaternion).multiply(jet.quaternion))
      flames.burn(onCar(jet,model.root,view.root,at),way,2.1+.16*Math.sin(43*time+i*2),.23,0xff7a1e,.8,{lot:view.index*5+i})
    }
  },
}
