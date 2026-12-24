import type { ItemKind as WeaponKind } from './item-core'
import type { ItemBehaviour } from './item-seam'
import type { ItemShot } from './race-items'

// Today's eleven prizes behind the weapon seam. Their rules stay inside
// RaceItems, reached through ItemHost.legacy, so the simulation is the same
// tick for tick. The Training Ground keeps them; I12 retires the lot.
export const practiceItemKinds = ['bale','tyre','oil','turbo','shield','magnet'] as const
const circuitItems = [...practiceItemKinds,'spring','parcel'] as const
export const itemKinds = [...circuitItems,'wool','wave','jet'] as const
export type LegacyKind = typeof itemKinds[number]

export function circuitDeck(id:string):readonly LegacyKind[] {
  switch(id){
    case 'brekka':return [...circuitItems,'wool']
    case 'saebol':return [...circuitItems,'wave']
    case 'airport':return [...circuitItems,'jet']
    default:return circuitItems
  }
}

// The v2 draw deals deckFor() columns. A column whose weapon is not yet
// registered deals today's prize in its place, or nothing.
export const standIns:Readonly<Record<WeaponKind,LegacyKind|null>> = {
  bazooka:'tyre', homing:'bale', gatling:null, mine:'oil', shockwave:'parcel', shield:'shield', turbo:'turbo',
  ride:null, firework:null, balebomb:'wool', wave:'wave', jet:'jet',
  egg:null, slurry:null, waffle:null, crane:null, ram:null, jumper:null, umbrella:null, balloon:null, elf:null, geyser:null,
}

// The thrown prizes and what the wire accepts for each: a slick only at
// rest, a parcel never flying backwards.
const thrown:Partial<Record<LegacyKind,(shot:ItemShot)=>boolean>> = {
  bale:()=>true, tyre:()=>true, oil:shot=>shot.speed===0, parcel:shot=>shot.speed>=0,
}
const aimsBack:readonly LegacyKind[] = ['bale','tyre','parcel']
const guards:readonly LegacyKind[] = ['shield','wool','spring']

function legacy(kind:LegacyKind):ItemBehaviour {
  const valid=thrown[kind]
  const aimBack=aimsBack.includes(kind)
  return {
    kind, replaces:[], shots:valid ? [kind] : [], aimBack, guard:guards.includes(kind),
    use:(host,index,{dt,back})=>host.legacy.use(index,kind,dt,back),
    step:(host,shot,dt)=>host.legacy.step(shot,dt),
    collide:(host,shot,racer)=>host.legacy.strike(racer,shot),
    forecast:aimBack ? (host,index,guarded)=>host.legacy.forecast(index,guarded) : ()=>-1,
    bot:(host,index)=>host.legacy.bot(index),
    validShot:valid ? shot=>shot.kind===kind && valid(shot) : ()=>false,
  }
}

export const legacyBehaviours:readonly ItemBehaviour[] = itemKinds.map(legacy)
