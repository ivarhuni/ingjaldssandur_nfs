import type * as T from 'three'
import type { BlastSurface, ItemBlasts } from './item-blasts'
import type { ItemModel, ModelKind, MountFit } from './item-models'
import { swapped } from './item-seam'
import type { ItemEvent, ItemKind, ItemShot, ItemState } from './race-items'
import type { Flames } from './flames'
import type { FordSplash } from './ford-splash'
import type { SmokeBalls } from './smoke-balls'
import type { SmokeThreads } from './smoke-thread'
import type { Sparks } from './sparks'

// How a weapon looks: one entry per kind, one slot in the roster below.
// Today's prizes keep their art in hud-item-art.ts and track-powers.ts. A
// show module imports only types from race-items.ts and track-powers.ts
// (the load order rule in item-behaviours.ts).
//
// Hooks run once per view per frame (twice in split screen, each on its
// own seat's clock), so they are stateless per view and idempotent per
// event or shot id. Per-race state goes in layer.memory. A shot reaches
// the show of the item that launched it (shotItem), never by its name.

// The circuit item layer a show draws into, once per race scene.
export interface ShowLayer {
  readonly root:T.Object3D
  readonly blasts:ItemBlasts
  // High only: smoke and fire with a volume, written anew every frame by every
  // hook that draws some, and sparks that fly on by themselves once thrown.
  readonly smoke?:SmokeBalls
  // What something leaves behind on its way: laid once, it swells and drifts by itself.
  readonly threads?:SmokeThreads
  readonly flames?:Flames
  readonly sparks?:Sparks
  // The water a surfing car throws, where the deck has a wave.
  readonly water?:FordSplash
  // This scene's own state for a show, made on first use. A Retry keeps
  // the scene, so reset what a new race must not inherit in frame().
  memory<M>(kind:ItemKind, create:()=>M):M
}
// What every hook sees about the view it draws. seat is the split-screen
// view (0 alone); prime is the warm-up frame, which emits nothing.
export interface FrameView {
  // Seconds since this seat's last frame on High, for what is thrown; 0 while the race stands still.
  readonly dt?:number
  readonly seat:number
  readonly prime:boolean
  readonly motion:boolean
  readonly time:number
  readonly layer:ShowLayer
}
// One shot this frame, on its banked road frame. Positions are world space.
export interface ShotView extends FrameView {
  readonly gap:number
  readonly own:boolean
  readonly origin:T.Vector3
  readonly basis:T.Quaternion
  readonly normal:T.Vector3
  // Write the middle of the shot here as drawn, and a hot one gets its fire
  // round that point (item-heat-show.ts). Left alone, it gets none.
  readonly at?:T.Vector3
}
// One hit, block, blast or use event at its road point.
export interface BlastView extends Omit<ShotView,'gap'|'at'> {
  readonly quiet:boolean
  readonly surface:BlastSurface
  readonly water:boolean
}
// One car, after the renderer posed it. Read the pose from root.position,
// root.quaternion and root.scale: matrixWorld is a frame stale. index is
// the racer in this view's numbering; hidden is the viewing seat's own car
// in bumper view. model is this show's mount on this car, already a child
// of root and fitted; the layer shows it while the seat holds the kind or
// runs it, and racks it by state.charges.
export interface CarView extends FrameView {
  readonly index:number
  readonly own:boolean
  readonly hidden:boolean
  readonly root:T.Object3D
  readonly fit:MountFit
  readonly model?:ItemModel
  // Metres a second.
  readonly speed?:number
}

export interface ItemShow {
  readonly kind:ItemKind
  // HUD art, SVG markup in a 100 by 100 box.
  readonly icon:string
  // World accent for warnings, use rings and trails.
  readonly color:number
  // The model a holding car carries: a shared kind or the show's own
  // builder. item-mounts.ts places it per vehicle.
  readonly mount?:ModelKind | (()=>ItemModel)
  // true: the user's own use sends the launch boom through the impact bus.
  readonly launch?:boolean
  // Build meshes once into the layer. No material after this call.
  attach?(layer:ShowLayer):void
  // Before this frame's shots: reset instance counts.
  frame?(view:FrameView):void
  projectile?(shot:ItemShot, view:ShotView):void
  // Draw this item's blast for an event; false leaves the kit's blast.
  blast?(event:ItemEvent, view:BlastView):boolean
  // A use event of this kind, for muzzle flashes and launch effects.
  use?(event:ItemEvent, view:BlastView):void
  // Every car, every frame, for car-attached effects.
  car?(state:ItemState, view:CarView):void
}

const optional=['attach','frame','projectile','blast','use','car'] as const

export class ItemShows {
  private readonly entries=new Map<string,ItemShow>()
  constructor(entries:readonly ItemShow[]=[]) {for(const entry of entries)this.add(entry)}
  add(entry:ItemShow) {
    if(!entry || typeof entry.kind!=='string' || !entry.kind)throw new Error('An item show needs a kind')
    const kind=entry.kind
    if(typeof entry.icon!=='string' || !entry.icon)throw new Error(kind+' needs an icon')
    if(!Number.isInteger(entry.color))throw new Error(kind+' needs a colour')
    if(entry.mount!==undefined && typeof entry.mount!=='string' && typeof entry.mount!=='function')throw new Error(kind+' mount is a model kind or a builder')
    if(entry.launch!==undefined && typeof entry.launch!=='boolean')throw new Error(kind+' launch is a flag')
    for(const hook of optional)if(entry[hook]!==undefined && typeof entry[hook]!=='function')throw new Error(`${kind}'s ${hook} is not a hook`)
    if(this.entries.has(kind))throw new Error(kind+' already has a show')
    this.entries.set(kind,entry)
    return ()=>{if(this.entries.get(kind)===entry)this.entries.delete(kind)}
  }
  get(kind:string|null|undefined) {return kind ? this.entries.get(kind) : undefined}
  // As ItemBehaviours.withWeapons: exactly these shows for run(), for tests.
  withShows<T>(entries:readonly ItemShow[], run:()=>T):T {
    const saved=new Map(this.entries)
    this.entries.clear()
    return swapped(()=>{for(const entry of entries)this.add(entry)},run,()=>{
      this.entries.clear()
      for(const [kind,entry] of saved)this.entries.set(kind,entry)
    })
  }
  all() {return [...this.entries.values()]}
}

// ---- The roster ------------------------------------------------------------
// One slot per slice, as in item-behaviours.ts. A slice replaces only its
// own "none yet" line, e.g.
//   import { bazookaShow, homingShow } from './rocket-show'; const rockets=[bazookaShow,homingShow]
// I5 Basúka, Eltiflaug
import { rocketShows } from './item-rocket-show'; const rockets=rocketShows
// I6 Tundurdufl, Hvellur, Vörn
import { mineShow } from './item-mine-show'; import { shockwaveShow } from './item-shockwave-show'; import { guardShow } from './item-guard-show'; const defences:readonly ItemShow[]=[mineShow,shockwaveShow,guardShow]
// I7 Boltabyssa
import { gatlingShow } from './item-gatling-show'; const gatlings:readonly ItemShow[]=[gatlingShow]
// I8 Rakettureið, Áramótaraketta
import { rideShow } from './item-ride-show'; import { fireworkShow } from './item-firework-show'; const catchUps:readonly ItemShow[]=[rideShow,fireworkShow]
// I9 Heyrúllubomba, Alda, Þotuhreyfill, Túrbó
import { balebombShow } from './item-balebomb-show'; import { waveShow } from './item-wave-show'; import { jetShow } from './item-jet-show'; import { turboShow } from './item-turbo-show'; const specials:readonly ItemShow[]=[balebombShow,waveShow,jetShow,turboShow]
// Ten jokes from the farm
import { farmShows } from './item-farm-show'
// ---- end of roster slots
export const itemShows=new ItemShows([...rockets,...defences,...gatlings,...catchUps,...specials,...farmShows])
