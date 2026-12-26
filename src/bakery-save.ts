import { parts, type Part } from './bakery-station'
import { cakes, toppings, type Topping } from './bakery-cake'
import { write } from './party/album'

// Where the lummur were left, how far that part had come, and what has been put
// on them. The saves of the bread (v1 to v3) are removed: whoever had begun
// there begins at the basin.

export const bakeryKey='sandur.bakery.v4'
const old=['sandur.bakery.v3','sandur.bakery.v2','sandur.bakery.v1'] as const
export interface BakerySave {v:4,part:Part,/** One for each plate, in order; the same one twice if he likes. */ tops:Topping[],/** How far that part had come, in the part's own measure; 0 is its beginning. */ far:number}
type Slot=Pick<Storage,'getItem'|'setItem'|'removeItem'>
const slot=():Slot|undefined=>{try {return typeof window==='undefined'?undefined:window.localStorage} catch {return undefined}}
export const fresh=():BakerySave=>({v:4,part:'mix',tops:[],far:0})
export function readBakery(store:Slot|undefined=slot()):BakerySave {
  try {
    const kept=JSON.parse(store?.getItem(bakeryKey)??'null') as Partial<BakerySave>|null
    for(const key of old)store?.removeItem(key)
    if(!kept||kept.v!==4||!parts.includes(kept.part as Part))return fresh()
    return {v:4,part:kept.part!,tops:(Array.isArray(kept.tops)?kept.tops:[]).filter((k):k is Topping=>toppings.includes(k)).slice(0,cakes/2),far:typeof kept.far==='number'&&kept.far>0&&kept.far<=99?kept.far:0}
  } catch {return fresh()}
}
export function keepBakery(kept:BakerySave,store:Slot|undefined=slot()) {
  try {if(store)write(store,bakeryKey,JSON.stringify(kept))} catch {/* Play goes on without a store. */}
}
