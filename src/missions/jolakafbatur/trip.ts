// Where on the way they are, on this machine: the step they come back to, and
// whether the presents have ever been given.

import { write } from '../../party/album'

export interface Trip {/** 1 to 4. */part:number,given:boolean}
const key='sandur.jolakafbatur.v1'
export function readTrip():Trip {
  try {
    const kept=JSON.parse(globalThis.localStorage?.getItem(key)??'{}') as Partial<Trip>
    return {part:Math.min(4,Math.max(1,Math.round(Number(kept.part))||1)),given:kept.given===true}
  } catch {return {part:1,given:false}}
}
export function keepTrip(more:Partial<Trip>) {
  try {if(globalThis.localStorage)write(globalThis.localStorage,key,JSON.stringify({...readTrip(),...more}))} catch {/* A full or forbidden store: the trip begins at home next time. */}
}
