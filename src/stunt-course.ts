import { Group } from 'three'
import { makeSilk } from './race-silk'
import { makeFords } from './race-fords'
import { makeJumpArt } from './race-jump-art'
import { makeForkArt } from './race-fork-art'
import { makeRaceLoops } from './race-loop-art'
import type { SceneState } from './replay'
import type { Track } from './types'
import type { SkyLight } from './sky'
import type { ValleySky } from './galvanized'

export function stuntCourse(track:Track, light:SkyLight, winter:boolean, prizes:'none'|'forks'|'all', sky?:ValleySky) {
  const root=new Group()
  const water=makeFords(track,light,winter,sky)
  const loops=makeRaceLoops(track)
  const jumps=makeJumpArt(track,prizes==='all')
  const silk=prizes==='all'?makeSilk(track,jumps.setSilk):undefined
  root.add(makeForkArt(track,prizes!=='none'),jumps,loops,water.root)
  if(silk)root.add(silk.root)
  function update(dt:number, scene:SceneState, motion:boolean, bumper=false) {
    silk?.update(scene,motion,bumper)
    water.update(dt,scene,motion)
    loops.update(scene,motion)
  }
  function reset() {
    silk?.reset()
    water.reset()
    loops.reset()
  }
  return {root,update,reset}
}
