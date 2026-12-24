import { Vector3 } from 'three'
import { onCar } from './flames'
import { amp } from './item-core'
import { running } from './item-seam'
import type { ItemShow } from './item-show'
import { homeModel } from './item-home-models'

const at=new Vector3(), way=new Vector3()
/** The mouth of a pod in its rail's own axes (item-home-models.ts). */
const mouth=new Vector3(0,.5,.55)

// How the Þotuhreyfill looks: a turbine on the roof while held, and while
// it burns an afterburner with shock diamonds and the jet wash streaming
// back over the 12 m behind the car. A car caught in the wash puffs (an S pop).
export const jetShow:ItemShow = {
  kind:'jet',
  icon:`<g stroke-linejoin="round">
    <path d="M58 40Q80 34 97 50Q80 66 58 60Z" fill="#ff520e" stroke="#ffbb1a" stroke-width="4"/>
    <path d="M58 44 70 50 58 56ZM72 44 84 50 72 56Z" fill="#fff9a8"/>
    <path d="M6 30H50L62 38V62L50 70H6Z" fill="#afcbe4" stroke="#fff" stroke-width="5"/>
    <path d="M8 33H48L58 40H8Z" fill="#fff"/>
    <path d="M22 31V69M38 31V69" stroke="#ff3726" stroke-width="6"/>
    <ellipse cx="9" cy="50" rx="6" ry="19" fill="#092e55" stroke="#fff" stroke-width="3"/>
    <ellipse cx="9" cy="50" rx="3" ry="12" fill="#22ceed"/>
    <path d="M24 72 30 88H46L40 72Z" fill="#364c70" stroke="#fff" stroke-width="3"/>
  </g>
  <path d="M86 22Q94 18 98 24M88 78Q94 82 98 76M74 14Q80 10 84 15M74 86Q80 90 84 85" fill="none" stroke="#9ff6ff" stroke-width="4" stroke-linecap="round"/>`,
  color:0xff6818,
  mount:()=>homeModel('jet'),
  car(state,view){
    const run=running(state,'jet')
    const {model}=view, {flames}=view.layer
    if(!run || !model)return
    const time=view.motion ? view.time : 0, fire=amp(run.heat)
    model.animate(time,fire,run.level)
    if(!flames || view.prime || !model.anchors.flames)return
    // On High: an afterburner with standing shock diamonds.
    way.set(0,0,1).applyQuaternion(view.root.quaternion)
    for(const [i,cone] of model.anchors.flames.entries()){
      cone.visible=false
      if(!view.hidden)flames.burn(onCar(cone.parent!,model.root,view.root,at,mouth),way,2.7*fire*(1+.07*Math.sin(47*time+2*i)),.15,0xff7426,1,
        {lot:view.index*5+i,diamonds:1,ragged:.55,white:.95})
    }
  },
  blast(event,view){
    if(event.kind!=='blast')return false
    const o=view.origin
    view.layer.blasts.blast(event.id,'S','jet',o.x,o.y,o.z,1.5,'circuit',view.quiet,event.age,view.surface,view.water,view.normal)
    return true
  },
}
