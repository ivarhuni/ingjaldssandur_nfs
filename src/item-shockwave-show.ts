import * as T from 'three'
import { amp, blastSizes, heatColors } from './item-core'
import { defenceFx } from './item-defence-fx'
import { windUp } from './item-shockwave'
import type { BlastView, CarView, FrameView, ItemShow, ShowLayer } from './item-show'
import { running } from './item-seam'
import type { ItemEvent, ItemState } from './race-items'

// Hvellur's colour family: a white-hot core into violet, away from Vörn's
// aqua, the arena gold and the mine's red.
const violet=0x9b4dff
const whiteHot=0xf4e6ff
// The dust wall takes the ground the blast throws up: dust, spray, snow.
const dust=[0xe6d2ad,0xdbeeff,0xf6f8ff] as const
const icon=`<circle cx="50" cy="50" r="42" fill="#1a0b33" stroke="#f4e6ff" stroke-width="4"/>
  <circle cx="50" cy="50" r="31" fill="none" stroke="#5a22b8" stroke-width="7"/>
  <circle cx="50" cy="50" r="31" fill="none" stroke="#9b4dff" stroke-width="4" stroke-dasharray="14 8"/>
  <circle cx="50" cy="50" r="18" fill="none" stroke="#d4b3ff" stroke-width="5"/>
  <path d="M50 37 54 46 63 47 56 53 58 62 50 57 42 62 44 53 37 47 46 46Z" fill="#fffbe5"/>`

// The shock rides with the car that fired it, so the seat that fired it
// sees it from its own chase lens: the ring reaches the blast radius in
// 0.4 s, holds, and is gone by 0.6 s.
export const shockTime={grow:.4, end:.6} as const
const radius=blastSizes.shockwave!.radius
// The wind-up shell hugs the car, a little inside Vörn's bubble, so from
// the chase lens it stays under 35 % of the view height (§2.7).
const hug=[1.4,1.04,2.43] as const
// The wall's height to its radius: low while it is close to the car.
const wallRise=.26

const ease=(u:number)=>1-(1-u)*(1-u)
const smooth=(a:number,b:number,v:number)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t)}

// Per seat: each racer's car, as car() last saw it. The blast hook runs
// after the cars are posed in the same frame, and reads the event's own
// age, so the shock keeps time with Motion off too.
const seats=16
interface ShockMemory {cars:(T.Object3D|undefined)[][]}
const freshMemory=():ShockMemory=>({cars:[[],[]]})
const memory=(layer:ShowLayer)=>layer.memory<ShockMemory>('shockwave',freshMemory)

const at=new T.Matrix4(), place=new T.Vector3(), size=new T.Vector3(), lift=new T.Vector3()

// The shock round a car: a white-hot ring with a violet trail, and a dust
// wall at its front. With Motion off it shows at full size and only fades.
// A hot one reaches further and its trail burns in its flames' colour.
function shock(view:BlastView, car:T.Object3D, t:number, full:number, heat=0) {
  const fx=defenceFx(view.layer)
  const u=view.motion ? ease(Math.min(1,t/shockTime.grow)) : 1
  const fade=1-smooth(shockTime.grow,shockTime.end,t)
  const r=1.6+(full-1.6)*u
  at.compose(car.position,car.quaternion,size.set(r,1e-3,r))
  fx.ring('shock',at,whiteHot,fade)
  at.compose(car.position,car.quaternion,size.set(r*.9,1e-3,r*.9))
  fx.ring('shock',at,heat ? heatColors[heat] : violet,(heat ? 1 : .8)*fade)
  const wall=r*1.03
  at.compose(car.position,car.quaternion,size.set(wall,wallRise*r,wall))
  fx.ring('dust',at,dust[view.surface] ?? dust[0],fade)
}

export const shockwaveShow:ItemShow={
  kind:'shockwave', icon, color:violet, mount:'shockwave',
  attach(layer) {
    defenceFx(layer)
    memory(layer)
  },
  frame(view:FrameView) {defenceFx(view.layer).begin()},
  // No fireball (Opus §6.3): the kit's quiet L blast keeps its stars, ring
  // and ground light where the blast went off, with no word, and the shock
  // rides with the car that fired it, so its own chase lens sees it. A
  // popped projectile is the kit's S pop of sparks.
  blast(event:ItemEvent, view:BlastView) {
    if(event.kind!=='blast')return false
    const o=view.origin, blasts=view.layer.blasts
    blasts.blast(event.id,'L','shockwave',o.x,o.y,o.z,event.radius ?? radius,'circuit',true,event.age,view.surface,view.water,view.normal)
    blasts.hideWord(event.id,0)
    blasts.hideWord(event.id,1)
    const m=memory(view.layer), car=m.cars[view.seat][event.racer]
    if(car && event.age<shockTime.end)shock(view,car,event.age,event.radius ?? radius,event.heat)
    return true
  },
  car(state:ItemState, view:CarView) {
    if(view.index>=0 && view.index<seats)memory(view.layer).cars[view.seat][view.index]=view.root
    const run=running(state,'shockwave')
    if(!run || view.hidden)return
    // The wind-up: a violet shell swelling round the car and a ring drawn
    // in towards it.
    const fx=defenceFx(view.layer), root=view.root
    const p=Math.min(1,Math.max(0,1-run.left/windUp))
    const grow=view.motion ? .7+.3*p : .85
    place.copy(lift.set(0,.62,0).applyQuaternion(root.quaternion)).add(root.position)
    at.compose(place,root.quaternion,size.set(hug[0]*grow,hug[1]*grow,hug[2]*grow))
    fx.shell('windUp',at,violet,.35+.55*p,.12)
    const reach=(view.motion ? 6.5-3.5*p : 3.5)*amp(run.heat)
    at.compose(root.position,root.quaternion,size.set(reach,1e-3,reach))
    fx.ring('shock',at,run.heat ? heatColors[run.heat] : violet,.3+.5*p)
  },
}
