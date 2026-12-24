import { parts, type Part } from './bakery-station'
import { kinds, type Kind } from './bakery-shapes'

// Where the bread was left, and which moulds it came out of. The save of the
// drawn bakery (v1, v2) is read once: whoever had begun there begins again, and
// so does whoever was left in a part that is no longer baked.

export const breadKey='sandur.bakery.v3'
const old=['sandur.bakery.v2','sandur.bakery.v1'] as const
export interface Bread {v:3,part:Part,kinds:Kind[]}
type Slot=Pick<Storage,'getItem'|'setItem'|'removeItem'>
const slot=():Slot|undefined=>{try {return typeof window==='undefined'?undefined:window.localStorage} catch {return undefined}}
export const fresh=():Bread=>({v:3,part:'mix',kinds:[]})
export function readBread(store:Slot|undefined=slot()):Bread {
  try {
    const kept=JSON.parse(store?.getItem(breadKey)??'null') as Partial<Bread>|null
    for(const key of old)store?.removeItem(key)
    if(!kept||kept.v!==3||!parts.includes(kept.part as Part))return fresh()
    return {v:3,part:kept.part!,kinds:(Array.isArray(kept.kinds)?kept.kinds:[]).filter((k):k is Kind=>kinds.includes(k)).slice(0,3)}
  } catch {return fresh()}
}
export function keepBread(bread:Bread,store:Slot|undefined=slot()) {
  try {store?.setItem(breadKey,JSON.stringify(bread))} catch {/* Play goes on without a store. */}
}
