import * as T from 'three'
import type { PropDeclaration } from './arena-signal'

/**
 * Car-bump fleck colour at an age in seconds, linear RGB. In the town the
 * tape yellow belongs to breakables alone (A5), so flecks run white to ice
 * blue there; the ring keeps its hot orange.
 */
export function fleckTint(age:number, town:boolean, out=new T.Color()) {
  return town ? out.setRGB(Math.max(.18,1-age*1.6),Math.max(.75,1-age*.5),1)
    : out.setRGB(1,Math.max(.12,1-age*2.3),.036)
}

/** What the town round draws beyond the set and the toys, for the A5 lint. */
export function townEffects():PropDeclaration[] {
  const colours:number[]=[]
  for(let age=0;age<=.53;age+=.01) colours.push(fleckTint(age,true).getHex())
  return [{id:'Impact flecks',class:'car',colours}]
}
