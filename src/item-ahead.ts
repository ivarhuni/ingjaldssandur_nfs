import { aheadNow, aheadSteps } from './ahead'
import { deckFor } from './item-core'
import { toyOf } from './cockpit/holder'
import { farmParts } from './item-farm-show'
import { worldModel } from './item-farm-world'
import { baleFlight } from './item-home-models'
import { build, type ItemModel, type ModelKind } from './item-models'
import { fineItems } from './item-models/coat'
import { inSteps } from './item-models/shade'
import { itemShows } from './item-show'
import type { Steps } from './steps'

// Every weapon a race can deal, forged and shaded behind the menu. The shapes
// are kept by name (item-models/index.ts), so the race finds each of them made.
// They come in the order of TrackPowers: two models that share a part get its
// shade from the one that was made first.

const flying:readonly ModelKind[]=['rocket','seeker','mineDrop','snowball','fireworkRocket']
const ready=new Set<boolean>(), decks=new Set<string>()

const made=(what:string, make:()=>ItemModel)=>aheadSteps('weapons',making(make),what)
function* making(make:()=>ItemModel):Steps<void> {
  // Whatever ends this, also half way through its shade, the model gives back what it holds.
  let model:ItemModel|undefined
  try {
    yield* inSteps(()=>model=make())
    yield
  } finally { model?.dispose() }
}

export function* itemSteps(track:string):Steps<void> {
  const fine=fineItems()
  if(!ready.has(fine)) {
    yield* aheadSteps('weapons',inSteps(baleFlight),'bale')
    for(const kind of flying) yield* made(kind,()=>build(kind))
    for(const part of farmParts()) yield* made(part,()=>worldModel(part))
    for(const {kind,mount} of itemShows.all()) if(mount!==undefined) yield* made(kind+' mount',typeof mount==='function' ? mount : ()=>build(mount))
    ready.add(fine)
  }
  // The toys on the dash are cast from the same shapes.
  if(decks.has(track)) return
  for(const kind of deckFor(track)) {
    aheadNow('toys',()=>void toyOf(kind),'toy '+kind)
    yield
  }
  decks.add(track)
}
