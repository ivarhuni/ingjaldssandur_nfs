import { Group, type Object3D } from 'three'
import { makeSilk } from './race-silk'
import { forkSteps } from './race-fork-art'
import { pieceKinds, type ArtContext, type KindId, type PieceArt } from './set-piece'
import { coursePieces, PieceCulling } from './set-piece-director'
import type { SceneState } from './replay'
import type { Track } from './types'
import type { SkyLight } from './sky'
import type { ValleySky } from './galvanized'
import { drain, type Steps } from './steps'

// Kinds build in the order today's fords, rings and ramps always have, so
// the shared art keeps its draw order; later kinds follow.
const buildOrder: readonly KindId[] = ['ford', 'orbit', 'air', 'bank', 'ripple', 'dress']
// Children in the order the course root has always held them.
const childOrder: readonly KindId[] = ['air', 'orbit', 'ford', 'bank', 'ripple', 'dress']

type SilkRamps = Object3D & { setSilk?: (mask:number|undefined)=>void }

export type Prizes='none'|'forks'|'all'
type StuntCourse=ReturnType<typeof stuntSteps> extends Steps<infer C> ? C : never

export function stuntCourse(track:Track, light:SkyLight, winter:boolean, prizes:Prizes, sky?:ValleySky):StuntCourse {
  return drain(stuntSteps(track,light,winter,prizes,sky))
}

export function* stuntSteps(track:Track, light:SkyLight, winter:boolean, prizes:Prizes, sky?:ValleySky) {
  const root=new Group()
  const ctx:ArtContext={light,winter,prizes,sky}
  const pieces=coursePieces(track)
  const art=new Map<KindId,PieceArt>()
  for(const id of buildOrder) {
    const kind=pieceKinds[id]
    if(kind.stub)continue
    art.set(id,kind.build(track,pieces.filter(p=>p.kind===id),ctx))
    yield
  }
  // The silk lane is painted on the first air piece's ramp deck.
  const ramps=art.get('air')?.root.getObjectByName('Festival jump ramps') as SilkRamps | undefined
  const silk=prizes==='all' && ramps?.setSilk ? makeSilk(track,ramps.setSilk) : undefined
  const forks=yield* forkSteps(track,prizes!=='none')
  root.add(forks,...childOrder.flatMap(id=>art.get(id)?.root ?? []))
  if(silk)root.add(silk.root)
  const parts=buildOrder.flatMap(id=>art.get(id) ?? [])
  const culling=new PieceCulling(track,parts.map(a=>a.root))
  function update(dt:number, scene:SceneState, motion:boolean, bumper=false, ghost=NaN, ghostLateral=NaN, hidden=0) {
    silk?.update(scene,motion,bumper)
    for(const part of parts)part.update(dt,scene,motion,ghost,ghostLateral,hidden)
    culling.update(scene.player.distance)
  }
  function reset() {
    silk?.reset()
    for(const part of parts)part.reset()
    culling.reset()
  }
  return {root,update,reset}
}
