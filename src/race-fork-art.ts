import * as T from 'three'
import { ranged } from './descent-scenery'
import { activeGraphics } from './graphics'
import { raceStunts } from './race-stunts'
import type { SkyLight } from './sky'
import { drain, type Steps } from './steps'
import { terrainFor } from './terrain-height'
import type { Track } from './types'
import { yardMesh } from './yard-kit'
import { buildFork, islandSteps } from './yard-fork'
import { carrySkins, yardMaterial } from './yard-material'

export interface ForkLook { light?:SkyLight, winter?:boolean }

export function makeForkArt(track:Track,competitive=true,look:ForkLook={}):T.Group {
  return drain(forkSteps(track,competitive,look))
}

/** Two draws where the road parts: the gantry with its boards, and the wall between the ways. */
export function* forkSteps(track:Track,competitive:boolean,{light='day',winter=false}:ForkLook={}):Steps<T.Group> {
  const group=new T.Group()
  group.name='Race forks'
  const {forks}=raceStunts(track)
  if(!forks.length)return group
  const paint=yardMaterial({light,winter}),detail=activeGraphics().model!=='low'
  const land=terrainFor(track),ground=(x:number,z:number)=>land.height(x,z)
  for(const [i,fork] of forks.entries()) {
    const add=(name:string,geometry:T.BufferGeometry,reach:number,far:number)=>{
      const mesh=carrySkins(yardMesh(geometry,paint,reach))
      mesh.name=name
      mesh.castShadow=mesh.receiveShadow=true
      group.add(ranged(mesh,far))
    }
    yield
    add('Fork · gantry',buildFork(track,fork,competitive,ground,41+i,detail).geometry(),75,800)
    yield
    add('Fork · wall between the ways',(yield* islandSteps(track,fork,competitive,61+i,detail)).geometry(),45,420)
  }
  return group
}
