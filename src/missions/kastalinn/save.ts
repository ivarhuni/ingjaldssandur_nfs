// What stays when somebody leaves: how far the hut is, its colour, and whether it
// stands finished on the silo.

import { ownStorage } from '../../own-storage'
import { write } from '../../party/album'

const key='sandur.kastalinn.v1'
export interface Kept {
  /** Steps that are done in the hut that is being built. */
  part:number
  /** 0 red, 1 blue, 2 yellow. */
  colour:number
  /** It has stood finished once: the valley may show it, in its colour. */
  done:boolean
}
export function readHut(store:Pick<Storage,'getItem'>|undefined=ownStorage()):Kept {
  try {
    const was=JSON.parse(store?.getItem(key)??'null') as Partial<Kept>|null, whole=(v:unknown,most:number)=>typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=most?v:0
    return {part:whole(was?.part,4),colour:whole(was?.colour,2),done:was?.done===true}
  } catch {return {part:0,colour:0,done:false}}
}
export function keepHut(kept:Kept,store:Pick<Storage,'setItem'>|undefined=ownStorage()) {
  try {if(store)write(store,key,JSON.stringify(kept))} catch {/* a full or closed store never stops the work */}
}
