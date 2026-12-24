import { Vector3 } from 'three'
import { amp } from './item-core'
import { running } from './item-seam'
import type { ItemShow } from './item-show'
import { homeModel } from './item-home-models'

// Where a surfing car throws water on High: metres ahead of its middle and out
// to either side, how deep it goes in there, and whether it is a bow.
const throws = [[3.2,1.05,1.05,true],[.5,2.55,1.35,true],[-2.2,3.1,1,false]] as const
const at=new Vector3(), ahead=new Vector3(), right=new Vector3()

// How the Alda looks: a surfboard on the roof while held, and while it runs
// a curling crest of water round the car. A car the crest shoves throws up
// a small splash (an S pop).
export const waveShow:ItemShow = {
  kind:'wave',
  icon:`<path d="M5 74C29 71 15 19 57 11C76 7 91 19 94 36Q84 28 74 37C56 56 81 68 95 66Q76 96 48 87Q34 82 20 88Z" fill="#17dce9" stroke="#ebffff" stroke-width="5" stroke-linejoin="round"/>
    <path d="M9 75C37 72 29 27 62 24Q39 43 49 64Q59 81 90 70Q74 93 44 82Q30 76 21 85Z" fill="#147be0"/>
    <path d="M81 29C50 38 72 71 89 68Q44 80 55 43Q60 28 81 29Z" fill="#0349a3"/>
    <path d="M26 46Q36 8 66 12Q86 13 94 35Q79 26 78 41Q68 40 67 33Q57 36 55 28Q42 32 39 27Z" fill="#fff"/>
    <path d="M21 76Q38 72 38 54Q42 78 21 76M40 73Q55 82 72 78Q57 89 40 73" fill="#90faff"/>
    <path d="M10 80Q22 94 42 87T84 87Q66 97 45 94T10 80" fill="white"/>
    <circle cx="19" cy="38" r="6" fill="#b1ffff"/><circle cx="29" cy="20" r="4" fill="#fff"/>
  `,
  color:0x10d7ff,
  mount:()=>homeModel('wave'),
  car(state,view){
    const run=running(state,'wave')
    const {water}=view.layer
    if(!run){
      if(water)for(let i=0;i<throws.length*2;i++)water.leave(view.index*8+i)
      return
    }
    const reach=amp(run.heat), {position,quaternion}=view.root
    view.model?.animate(view.motion ? view.time : 0,reach,run.level)
    // One view throws for both halves of a split screen.
    if(!water || view.seat || view.prime || !view.dt)return
    ahead.set(0,0,-1).applyQuaternion(quaternion)
    right.set(1,0,0).applyQuaternion(quaternion)
    const wide=reach*(1+.5*(run.level-1)), speed=view.speed ?? 0
    for(let side=-1;side<=1;side+=2)for(let i=0;i<throws.length;i++){
      const [along,out,deep,bow]=throws[i]
      at.copy(position).addScaledVector(ahead,along*reach).addScaledVector(right,side*out*wide)
      water.wheel(view.index*8+i*2+(side>0 ? 1 : 0),at,ahead,right,side,speed,0,view.dt,deep*reach,bow,view.own ? .62 : .4)
    }
  },
  blast(event,view){
    if(event.kind!=='blast')return false
    const o=view.origin
    view.layer.blasts.blast(event.id,'S','wave',o.x,o.y,o.z,1.5,'circuit',view.quiet,event.age,view.surface,view.water,view.normal)
    return true
  },
}
