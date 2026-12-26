import { tr } from '../../i18n'
import { covers, ways, type Cover, type Way } from './course'
import { plain, type Traits } from './cart'
import { ownStorage } from '../../own-storage'
import { write } from '../../party/album'
import type { MissionBook } from '../save'

// What lies about on a farm and can be nailed on. Every find is good for some
// part of the way and bad for none of the fun.

export const slots=['body','wheels','nose','top'] as const
export type Slot=typeof slots[number]
export type PartId='tub'|'crate'|'barrow'|'pram'|'churns'|'runners'|'bonnet'|'door'|'tyre'|'umbrella'|'sail'|'bells'
export interface Part {
  readonly id:PartId
  readonly slot:Slot
  name():string
  /** What it changes, by factor; roll by kind of ground. */
  readonly does:Partial<Record<'mass'|'drag'|'grip'|'turn'|'push'|'bounce',number>>&{float?:number,roll?:Partial<Record<Cover,number>>}
  /** How much noise it makes, and which. */
  readonly sound:'clatter'|'creak'|'bell'|'cloth'|'thunk'
  /** For the row of little signs on the bench: heavy, quick, soft, flying, 0 to 3. */
  readonly good:'fast'|'fly'|'grip'|'bump'|'loud'
}
export const parts:readonly Part[]=[
  {id:'tub',slot:'body',name:()=>tr('Bath tub','Baðkar'),does:{mass:1.5,drag:.88,grip:.94,bounce:.7},sound:'clatter',good:'fast'},
  {id:'crate',slot:'body',name:()=>tr('Fish crate','Fiskikar'),does:{mass:.75,turn:1.12,push:1.15},sound:'thunk',good:'grip'},
  {id:'barrow',slot:'body',name:()=>tr('Wheelbarrow','Hjólbörur'),does:{mass:.95,turn:1.2,grip:.92,bounce:1.25},sound:'clatter',good:'bump'},
  {id:'pram',slot:'wheels',name:()=>tr('Pram wheels','Barnavagnshjól'),does:{drag:.94,roll:{gravel:.72,planks:.6,mud:1.25,scree:.95}},sound:'creak',good:'fast'},
  {id:'churns',slot:'wheels',name:()=>tr('Milk churns','Mjólkurbrúsar'),does:{mass:1.2,grip:1.25,roll:{mud:.6,scree:.8,stubble:.8,gravel:1.05}},sound:'clatter',good:'grip'},
  {id:'runners',slot:'wheels',name:()=>tr('Sled runners','Sleðameiðar'),does:{grip:.82,roll:{snow:.35,hay:.5,turf:.85,stubble:.95,mud:.8,gravel:1.25,scree:1.1}},sound:'creak',good:'fast'},
  {id:'bonnet',slot:'nose',name:()=>tr('Massey bonnet','Húdd af Massey'),does:{drag:.72,mass:1.18},sound:'clatter',good:'fast'},
  {id:'door',slot:'nose',name:()=>tr('Outhouse door','Kamarhurð'),does:{drag:.86,bounce:1.3},sound:'thunk',good:'fly'},
  {id:'tyre',slot:'nose',name:()=>tr('Fat tyre','Feitt dekk'),does:{drag:.95,bounce:1.7,push:1.05},sound:'thunk',good:'bump'},
  {id:'umbrella',slot:'top',name:()=>tr('Umbrella','Regnhlíf'),does:{drag:1.06,float:.75},sound:'cloth',good:'fly'},
  {id:'sail',slot:'top',name:()=>tr('Bed sheet sail','Lakasegl'),does:{drag:1.02,float:.45},sound:'cloth',good:'fast'},
  {id:'bells',slot:'top',name:()=>tr('Cow bells','Kúabjöllur'),does:{turn:1.05,grip:1.06},sound:'bell',good:'loud'},
]
export const partOf=(id:string)=>parts.find(p=>p.id===id)
export const inSlot=(slot:Slot)=>parts.filter(p=>p.slot===slot)
export type Build=Readonly<Record<Slot,PartId>>
export const firstBuild:Build={body:'tub',wheels:'pram',nose:'bonnet',top:'umbrella'}

/** How a cart of these things runs. */
export function traitsOf(build:Partial<Record<Slot,PartId>>):Traits {
  const t={...plain,roll:{...plain.roll}}
  for(const slot of slots) {
    const does=partOf(build[slot]??'')?.does
    if(!does)continue
    for(const k of ['mass','drag','grip','turn','push','bounce'] as const)t[k]*=does[k]??1
    t.float=Math.max(t.float,does.float??0)
    for(const c of covers)t.roll[c]*=does.roll?.[c]??1
  }
  return t
}

// ---------- its colour ----------
export const paints=[0xd51c29,0x2f86c9,0xffb51c,0x5aa84a,0xe0679a,0x8a5cc2] as const
/** Finger colours: the six pots, and white and soot. */
export const smears=[...paints,0xfdf8ec,0x23272e] as const

// ---------- the shed keeps it ----------
const key='sandur.kassabill.v1'
/** What fingers did: the side of the car, a line or a small or big hand, a colour, and places from 0 to 255. */
export type Mark=readonly number[]
export interface Shed {
  build:Build, paint:number, best:number, wins:number
  marks:Mark[]
  /** Times down the mountain. The first opens the wild way. */
  runs:number
  way:Way
}
export const mostMarks=40
export function readShed(store:Pick<Storage,'getItem'>|undefined=ownStorage()):Shed {
  const fresh:Shed={build:firstBuild,paint:0,best:0,wins:0,marks:[],runs:0,way:'heath'}
  try {
    const was=JSON.parse(store?.getItem(key)??'null') as Partial<Shed>|null
    if(!was||typeof was!=='object')return fresh
    const build={...firstBuild}
    for(const slot of slots) {const id=was.build?.[slot];if(id&&partOf(id)?.slot===slot)build[slot]=id}
    const whole=(v:unknown,most:number)=>typeof v==='number'&&Number.isFinite(v)?Math.floor(Math.max(0,Math.min(most,v))):0
    const marks=(Array.isArray(was.marks)?was.marks:[]).filter(m=>Array.isArray(m)&&m.length>4&&m.length<200&&m.length%2===1&&m.every(n=>Number.isInteger(n)&&n>=0&&n<256)&&m[0]<2&&m[1]<3&&m[2]<smears.length).slice(-mostMarks)
    const runs=whole(was.runs,9999)
    return {build,paint:whole(was.paint,5),best:whole(was.best,1e5),wins:whole(was.wins,999),marks,runs,way:runs&&ways.includes(was.way as Way)?was.way as Way:'heath'}
  } catch {return fresh}
}
/** Until 1.7.0 whoever left in the last picture had the rosette in the shed, and a place in the book after the finish: that is a race that was won. */
export function tellShed(book:Pick<MissionBook,'part'|'finish'>,store:Pick<Storage,'getItem'>|undefined=ownStorage()) {
  if(book.part('kassabill')===6&&readShed(store).wins)book.finish('kassabill')
}
export function keepShed(shed:Shed,store:Pick<Storage,'setItem'>|undefined=ownStorage()) {
  try {if(store)write(store,key,JSON.stringify(shed))} catch {/* a full or closed store never stops a race */}
}
