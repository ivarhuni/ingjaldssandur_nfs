import { type ItemKind as WeaponKind } from './item-core'
import { legacyBehaviours, standIns, type LegacyKind } from './item-legacy'
import { swapped, type ItemBehaviour } from './item-seam'
import type { ItemKind, ItemShot, ItemState } from './race-items'

// The weapon registry. A weapon is one behaviour file plus its slot in the
// roster at the end of this file; RaceItems calls the hooks and owns nothing
// kind-specific beyond the legacy prizes it still hosts for the Training
// Ground. The contract lives in item-seam.ts.
// Load order rule: this module loads every weapon module before RaceItems
// exists, so a weapon or show module imports only types from race-items.ts,
// track-powers.ts, item-behaviours.ts and item-show.ts. Values it needs come
// from item-seam.ts, item-core.ts or the host. test/item-behaviours.test.ts
// greps the imports.
export { keepShot, spendShot, type ItemBehaviour, type ItemHost, type LegacyItems, type StrikeOptions } from './item-seam'

const hooks=['use','step','collide','forecast','bot','validShot'] as const
const optionalHooks=['tick','drawn','block','sample'] as const

export class ItemBehaviours {
  private readonly legacy=new Map<string,ItemBehaviour>()
  private readonly weapons=new Map<string,ItemBehaviour>()
  private readonly legacyShots=new Map<string,ItemBehaviour>()
  private readonly weaponShots=new Map<string,ItemBehaviour>()

  constructor(legacy:readonly ItemBehaviour[], weapons:readonly ItemBehaviour[]=[]) {
    for(const entry of legacy)this.add(entry,'legacy')
    for(const entry of weapons)this.add(entry)
  }

  // Refuses an entry with a missing hook, a second entry for a kind, a shot
  // kind another entry launches (in either table), a weapon shot not named
  // "<kind>.<name>", and a replacement of a kind that is not a legacy prize.
  add(entry:ItemBehaviour, table:'legacy'|'weapon'='weapon') {
    const weapon=table==='weapon'
    const into=weapon ? this.weapons : this.legacy, shots=weapon ? this.weaponShots : this.legacyShots
    if(!entry || typeof entry.kind!=='string' || !entry.kind)throw new Error('An item behaviour needs a kind')
    const kind=entry.kind
    for(const hook of hooks)if(typeof entry[hook]!=='function')throw new Error(`${kind} has no ${hook} hook`)
    for(const hook of optionalHooks)if(entry[hook]!==undefined && typeof entry[hook]!=='function')throw new Error(`${kind}'s ${hook} is not a hook`)
    if(!Array.isArray(entry.replaces) || !Array.isArray(entry.shots))throw new Error(`${kind} needs replaces and shots lists`)
    if(typeof entry.aimBack!=='boolean' || typeof entry.guard!=='boolean')throw new Error(`${kind} needs aimBack and guard`)
    if(entry.charges!==undefined && !(Number.isInteger(entry.charges) && entry.charges>=1 && entry.charges<=8))throw new Error(`${kind} charges must be 1 to 8`)
    if(entry.spacing!==undefined && !(entry.spacing>=0))throw new Error(`${kind} spacing must be seconds`)
    if(entry.duration!==undefined && !(entry.duration>0 && entry.duration<=60))throw new Error(`${kind} duration must be seconds`)
    if(into.has(kind))throw new Error(`${kind} is already registered`)
    for(const legacy of entry.replaces)if(!this.legacy.has(legacy))throw new Error(`${kind} replaces unknown ${legacy}`)
    for(const shot of entry.shots){
      if(weapon && !shot.startsWith(kind+'.'))throw new Error(`${kind} shot ${shot} must be named ${kind}.<name>`)
      const other=this.legacyShots.get(shot) ?? this.weaponShots.get(shot)
      if(other)throw new Error(`${kind} and ${other.kind} both launch ${shot}`)
    }
    into.set(kind,entry)
    for(const shot of entry.shots)shots.set(shot,entry)
    return ()=>{
      if(into.get(kind)!==entry)return
      into.delete(kind)
      for(const shot of entry.shots)shots.delete(shot)
    }
  }

  // Legacy decks look up today's prizes first; circuits look up weapons first.
  get(kind:string, legacyDeck=false):ItemBehaviour|undefined {
    return legacyDeck ? this.legacy.get(kind) ?? this.weapons.get(kind) : this.weapons.get(kind) ?? this.legacy.get(kind)
  }
  // Shot kinds are unique across both tables.
  forShot(kind:string):ItemBehaviour|undefined {
    return this.weaponShots.get(kind) ?? this.legacyShots.get(kind)
  }
  isWeapon(kind:string|null|undefined) {return !!kind && this.weapons.has(kind)}
  hasLegacy(kind:string|null|undefined) {return !!kind && this.legacy.has(kind)}
  isLegacy(entry:ItemBehaviour) {return this.legacy.get(entry.kind)===entry}
  get armed() {return this.weapons.size>0}

  // What a v2 deck column deals: its weapon once registered, else today's
  // stand-in, else nothing.
  resolve(column:WeaponKind):ItemKind|null {
    return this.weapons.has(column) ? column : standIns[column]
  }

  // Runs run() with exactly these weapons registered, whatever the roster
  // holds, then puts the roster back, also on a throw. Today's prizes stay.
  // For tests: seam and deck tests then pass whichever slices are in. An
  // async run keeps the swap until its promise settles.
  withWeapons<T>(entries:readonly ItemBehaviour[], run:()=>T):T {
    const weapons=new Map(this.weapons), shots=new Map(this.weaponShots)
    this.weapons.clear()
    this.weaponShots.clear()
    return swapped(()=>{for(const entry of entries)this.add(entry)},run,()=>{
      this.weapons.clear()
      this.weaponShots.clear()
      for(const [kind,entry] of weapons)this.weapons.set(kind,entry)
      for(const [kind,entry] of shots)this.weaponShots.set(kind,entry)
    })
  }

  // The wire accepts a shot only from an item on this race's deck.
  validShot(shot:ItemShot, available:readonly ItemKind[]) {
    const owner=this.forShot(shot.kind)
    return !!owner && available.includes(owner.kind) && owner.validShot(shot)
  }
}

export const canAimBack=(kind:ItemKind, legacyDeck=false)=>itemBehaviours.get(kind,legacyDeck)?.aimBack ?? false
export const defensive=(kind:ItemKind|null, legacyDeck=false)=>!!kind && (itemBehaviours.get(kind,legacyDeck)?.guard ?? false)
// The HUD's clock for an item still running after use.
export function activeFraction(kind:ItemKind, state:Pick<ItemState,'activeLeft'>, legacyDeck=false) {
  const duration=itemBehaviours.get(kind,legacyDeck)?.duration
  return duration ? Math.min(1,Math.max(0,state.activeLeft/duration)) : 0
}
// The item a shot came from, for warnings, hits and their labels.
export const shotItem=(kind:string)=>(itemBehaviours.forShot(kind)?.kind ?? kind) as ItemKind
// A kind both rosters name is the weapon on circuits and today's prize in
// Training; labels, icons and tints all follow this.
export const showsWeapon=(kind:ItemKind, legacyDeck=false)=>itemBehaviours.isWeapon(kind) &&
  !(legacyDeck && itemBehaviours.hasLegacy(kind))

// ---- The roster ------------------------------------------------------------
// One slot per slice. A slice replaces only its own "none yet" line with its
// imports and a const of the same name, e.g.
//   import { bazooka, homing } from './item-rocket'; const rockets=[bazooka,homing]
// The comment lines between slots stay untouched, so parallel slices merge.
// Shared tests pick their own roster (test/item-roster.ts): today's deck
// tests run on none, seam tests on their stubs. A slice's tests go in its
// own test files.
// I5 Basúka, Eltiflaug
import { rocketBehaviours } from './item-rocket'; const rockets=rocketBehaviours
// I6 Tundurdufl, Hvellur, Vörn
import { mine } from './item-mine'; import { shockwave } from './item-shockwave'; import { guard } from './item-guard'; const defences:readonly ItemBehaviour[]=[mine,shockwave,guard]
// I7 Boltabyssa
import { gatling } from './item-gatling'; const gatlings:readonly ItemBehaviour[]=[gatling]
// I8 Rakettureið, Áramótaraketta
import { ride } from './item-ride'; import { firework } from './item-firework'; const catchUps:readonly ItemBehaviour[]=[ride,firework]
// I9 Heyrúllubomba, Alda, Þotuhreyfill, Túrbó
import { balebomb } from './item-balebomb'; import { wave } from './item-wave'; import { jet } from './item-jet'; import { turbo } from './item-turbo'; const specials:readonly ItemBehaviour[]=[balebomb,wave,jet,turbo]
// The farm's ten: five to throw, five to hide in
import { egg } from './item-egg'; import { slurry } from './item-slurry'; import { waffle } from './item-waffle'; import { crane } from './item-crane'; import { ram } from './item-ram'
import { jumper } from './item-jumper'; import { umbrella } from './item-umbrella'; import { balloon } from './item-balloon'; import { elf } from './item-elf'; import { geyser } from './item-geyser'
const farm:readonly ItemBehaviour[]=[egg,slurry,waffle,crane,ram,jumper,umbrella,balloon,elf,geyser]
// ---- end of roster slots
export const itemBehaviours=new ItemBehaviours(legacyBehaviours,[...rockets,...defences,...gatlings,...catchUps,...farm,...specials])
export type { LegacyKind }
