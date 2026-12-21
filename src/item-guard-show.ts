import * as T from 'three'
import { defenceFx } from './item-defence-fx'
import { guardTime, perfectWindow, reflectShot, reflectTime } from './item-guard'
import { InstancedModel } from './item-mine-show'
import { running } from './item-seam'
import type { CarView, FrameView, ItemShow, ShotView, ShowLayer } from './item-show'
import type { ItemShot, ItemState } from './race-items'

const aqua=0x47d9fb
const icon=`<circle cx="50" cy="52" r="41" fill="#47d9fb" fill-opacity=".35" stroke="#eafcff" stroke-width="4"/>
  <path d="M50 18Q63 26 77 27Q78 62 50 81Q22 62 23 27Q37 26 50 18Z" fill="#1689c1" stroke="#eafcff" stroke-width="4" stroke-linejoin="round"/>
  <path d="M50 21V78Q26 61 26 30Q39 28 50 21" fill="#21b8db"/>
  <path d="M37 48 47 58 65 37" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M20 30Q27 15 42 12" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
  <path d="M82 9 85 17 93 18 87 23 89 31 82 27 75 31 77 23 71 18 79 17Z" fill="#fffbe5"/>`

// The white flash of a perfect block: 0.15 s on the reflect. Its radius
// keeps it inside 12 % of the view from the chase lens (§2.7), and with
// Motion off it is drawn at half strength, as the kit's flash card is.
export const flashTime=.15
export const flashRadius=1.85
// The bubble the perfect window rides on, a little outside Vörn's dome.
const bubble=[1.65,1.22,2.86] as const

// Per seat: each racer's car, as car() last saw it (the renderer poses
// it before the shots are drawn), when its last reflect flash began on the
// kit's clock and whether the flash guard let it draw, and the last three
// flash starts. The flash keeps time by the reflected shot's own age, so
// it runs with Motion off too.
const seats=16
interface GuardMemory {cars:(T.Object3D|undefined)[][]; start:Float64Array[]; shown:Uint8Array[]; recent:Float64Array[]}
const freshMemory=():GuardMemory=>({cars:[[],[]],start:[0,1].map(()=>new Float64Array(seats).fill(-Infinity)),
  shown:[0,1].map(()=>new Uint8Array(seats)),recent:[0,1].map(()=>new Float64Array(3).fill(-Infinity))})
const memory=(layer:ShowLayer)=>layer.memory<GuardMemory>('shield',freshMemory)

const rockets=new WeakMap<object,InstancedModel>()
const at=new T.Matrix4(), place=new T.Vector3(), size=new T.Vector3(), turn=new T.Quaternion(), lift=new T.Vector3()
const about=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI)
const roll=new T.Quaternion(), nose=new T.Vector3(0,0,1)

// At most three flashes start in any one second per view (WCAG 2.3.1),
// counted with the kit's flash cards.
function allowFlash(layer:ShowLayer, seat:number, start:number) {
  const list=memory(layer).recent[seat]
  let recent=0
  for(const t of list)if(t>start-1 && t<=start)recent++
  for(const b of layer.blasts.ages())if(b.flash && b.age<1)recent++
  if(recent>=3)return false
  list.copyWithin(0,1)
  list[list.length-1]=start
  return true
}

// Vörn: the bubble is today's guard dome. While the perfect window is open
// an aqua rim tightens round it; a reflect flashes white round the car and
// the rocket flies nose first back the way it came.
export const guardShow:ItemShow={
  kind:'shield', icon, color:aqua, mount:'shield',
  attach(layer) {
    rockets.set(layer,new InstancedModel('seeker',8,'Vörn reflected rockets',layer.root))
    defenceFx(layer)
    memory(layer)
  },
  frame(view:FrameView) {
    rockets.get(view.layer)?.reset()
    defenceFx(view.layer).begin()
  },
  projectile(shot:ItemShot, view:ShotView) {
    const pool=rockets.get(view.layer)
    if(!pool)return
    place.copy(view.origin).addScaledVector(view.normal,1.1)
    turn.copy(view.basis).multiply(about)
    if(view.motion)turn.multiply(roll.setFromAxisAngle(nose,view.time*9))
    pool.add(at.compose(place,turn,size.setScalar(1.4)))
    // A fresh reflect flashes round the car that sent it back.
    const age=reflectTime.life-shot.life
    if(shot.kind!==reflectShot || view.prime || !(age>=0 && age<flashTime) || shot.owner<0 || shot.owner>=seats)return
    const m=memory(view.layer), car=m.cars[view.seat][shot.owner]
    const start=view.layer.blasts.time-age
    if(Math.abs(m.start[view.seat][shot.owner]-start)>.1){
      m.start[view.seat][shot.owner]=start
      m.shown[view.seat][shot.owner]=allowFlash(view.layer,view.seat,start) ? 1 : 0
    }
    if(!car || !car.visible || !m.shown[view.seat][shot.owner])return
    place.copy(lift.set(0,.7,0).applyQuaternion(car.quaternion)).add(car.position)
    at.compose(place,car.quaternion,size.setScalar(flashRadius))
    defenceFx(view.layer).shell('flash',at,0xffffff,(1-age/flashTime)*(view.motion ? .9 : .45),.85)
  },
  car(state:ItemState, view:CarView) {
    if(view.index>=0 && view.index<seats)memory(view.layer).cars[view.seat][view.index]=view.root
    const open=guardTime-state.shield
    if(view.hidden || !running(state,'shield') || state.shield<=0 || open>perfectWindow)return
    const u=open/perfectWindow, root=view.root
    const grow=1.12-.08*u
    place.copy(lift.set(0,.58,0).applyQuaternion(root.quaternion)).add(root.position)
    at.compose(place,root.quaternion,size.set(bubble[0]*grow,bubble[1]*grow,bubble[2]*grow))
    defenceFx(view.layer).shell('telegraph',at,aqua,(1-u)*(view.motion ? .8 : .4))
  },
}
