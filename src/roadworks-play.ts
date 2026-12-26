import { write } from './party/album'
import { tr } from './i18n'

// Vegavinna: a landslide has taken Road 624 and the digger, the lorry and the
// roller make it anew. Here is what the game remembers of it. No three.js, no DOM.

export type MachineKind='tracked'|'wheeled'|'hauler'|'truck'|'dozer'|'roller'
type Spec={kind:MachineKind,readonly name:string}
const machine=(kind:MachineKind,en:string,is:string):Spec=>({kind,get name(){return tr(en,is)}})
/** All that stand there. The three of roadSteps do the work, the others wait beside the road. */
export const roadMachines:readonly Spec[]=[
  machine('tracked','Tracked excavator','Beltagrafa'),
  machine('wheeled','Wheeled excavator','Hjólagrafa'),
  machine('hauler','Dump truck','Búkolla'),
  machine('truck','Truck','Vörubíll'),
  machine('dozer','Bulldozer','Jarðýta'),
  machine('roller','Road roller','Vegvaltari'),
]
/** The five steps of the work, each with the machine that does it. */
export const roadSteps:readonly MachineKind[]=['tracked','hauler','tracked','hauler','roller']
/** The look at the place before the work begins (scripts/aron-stills.mjs skips it). */
export const openingSeconds=6, firstHeroSeconds=1

export const roadworksKey='sandur.roadworks.v2'
const legacyKey='sandur.roadworks.v1'
type Store=Pick<Storage,'getItem'|'setItem'>
/** completed: the road was mended once, and stays so. step: where an unfinished visit goes on. */
export type Saved={completed:boolean,active:boolean,step:number}
const empty=():Saved=>({completed:false,active:false,step:0})
const pending=new WeakMap<Store,string>()
const unavailable:Store={getItem:()=>null,setItem:()=>{throw Error('Storage unavailable')}}
function localStore() {
  if(typeof window==='undefined')return
  try{return window.localStorage}catch{return unavailable}
}
const integer=(x:unknown,lo:number,hi:number):x is number=>Number.isInteger(x)&&(x as number)>=lo&&(x as number)<=hi
export function readRoadworks(store:Store|undefined=localStore()):Saved {
  const result=empty()
  if(!store)return result
  try {
    const saved=JSON.parse(pending.get(store)??store.getItem(roadworksKey)??'null')
    if(!saved) {
      // An old record keeps only the fact that the road was once mended.
      const old=JSON.parse(store.getItem(legacyKey)??'null')
      result.completed=old?.completed===true
      return result
    }
    result.completed=saved.completed===true
    if(saved.active!==true||!integer(saved.step,0,roadMachines.length-1))return result
    // An older visit had six steps.
    return {...result,active:true,step:Math.min(saved.step,roadSteps.length-1)}
  } catch {return empty()}
}
/** Keeps where they are. A store that is full or closed costs nothing but the memory. */
export function saveRoadworks(saved:Saved,store:Store|undefined=localStore()) {
  if(!store)return
  const text=JSON.stringify({v:2,...saved})
  pending.set(store,text)
  try {write(store,roadworksKey,text);pending.delete(store)} catch {/* kept in pending for this visit */}
}
