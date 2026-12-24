import { Group } from 'three'
import { forkSteps } from './race-fork-art'
import { pieceKinds, type ArtContext, type KindId, type PieceArt } from './set-piece'
import { coursePieces, PieceCulling } from './set-piece-director'
import type { SceneState } from './replay'
import type { Track } from './types'
import type { SkyLight } from './sky'
import type { ValleySky } from './galvanized'
import { yardClock } from './yard-material'
import { drain, type Steps } from './steps'

// Kinds build in the order today's fords, rings and ramps always have, so
// the shared art keeps its draw order; later kinds follow.
const buildOrder: readonly KindId[] = ['ford', 'orbit', 'air', 'bank', 'ripple', 'dress']
// Children in the order the course root has always held them.
const childOrder: readonly KindId[] = ['air', 'orbit', 'ford', 'bank', 'ripple', 'dress']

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
    const own=pieces.filter(p=>p.kind===id)
    if(kind.ahead)yield* kind.ahead(track,own,ctx)
    art.set(id,kind.build(track,own,ctx))
    yield
  }
  const forks=yield* forkSteps(track,prizes!=='none',{light,winter})
  root.add(forks,...childOrder.flatMap(id=>art.get(id)?.root ?? []))
  const parts=buildOrder.flatMap(id=>art.get(id) ?? [])
  const culling=new PieceCulling(track,parts.map(a=>a.root))
  let seconds=0
  function update(dt:number, scene:SceneState, motion:boolean, bumper=false, ghost=NaN, ghostLateral=NaN, hidden=0) {
    // Flags, chasing lamps and boards of lights; every 200 s they start over.
    yardClock(seconds=(seconds+dt)%200,motion)
    for(const part of parts)part.update(dt,scene,motion,ghost,ghostLateral,hidden)
    culling.update(scene.player.distance)
  }
  function reset() {
    yardClock(seconds=0)
    for(const part of parts)part.reset()
    culling.reset()
  }
  return {root,update,reset}
}
