import * as T from 'three'
import { activeGraphics } from './graphics'
import { loopHalfWidth } from './race-loops'
import { ahead, taken } from './made-ahead'
import { raceStunts } from './race-stunts'
import { trickPlaces } from './race-tricks'
import type { SceneState } from './replay'
import type { SkyLight } from './sky'
import type { Steps } from './steps'
import { terrainFor } from './terrain-height'
import type { Track } from './types'
import { yardMesh } from './yard-kit'
import { buildLoop, loopSteps, loopColumns, loopHead, loopKeyWidth, loopPaint, polish } from './yard-loop'
import { carrySkins, yardMaterial } from './yard-material'

const loopPlan = (track:Track, start:number, end:number):Parameters<typeof loopSteps> => {
  const land = terrainFor(track)
  return [track,start,end,(x,z)=>land.height(x,z),Math.round(start),activeGraphics().model!=='low']
}
const loopName = (start:number) => 'loop '+start+' '+activeGraphics().model
/** Builds the steel of every ring a step at a time, for makeRaceLoops to take. */
export function* loopsAhead(track:Track):Steps<void> {
  for(const {start,end} of steelRings(track)) yield* ahead(track,loopName(start),loopSteps(...loopPlan(track,start,end)))
}

// One draw for the whole ring: deck, girders, legs, stays, bulbs and flags.
// The deck's two coordinates are metres across from the middle and metres
// along the running surface, so nothing painted on it stretches in the ring.
function build(track:Track, start:number, end:number, root:T.Group, {light='day',winter=false}:LoopLook) {
  const made = taken(track,loopName(start),()=>buildLoop(...loopPlan(track,start,end)))
  const pressure = new Float32Array(loopColumns*made.stations.length)
  const material = yardMaterial({light,winter,deck:{head:loopHead,body:loopPaint,key:'festival-loop',uniforms:{
    loopWidth:{value:made.half},loopLong:{value:made.long},loopPlate:{value:made.plate},keyWidth:{value:loopKeyWidth(made.half)},
    keyAlong:{value:made.keys},keyPressure:{value:pressure},
  }}})
  const geometry = made.yard.geometry()
  polish(geometry,made)
  const mesh = carrySkins(yardMesh(geometry,material,60))
  mesh.name = 'Festival loop · steel deck and lattice'
  mesh.receiveShadow = true
  root.add(mesh)
  return {stations:made.stations,pressure}
}

export interface LoopLook { readonly light?:SkyLight, readonly winter?:boolean }
/** The rings that stand in steel; the great places have a build of their own. */
export const steelRings = (track:Track) => raceStunts(track).loops.filter(ring=>!trickPlaces(track).some(({spec})=>spec.start===ring.start))
export function makeRaceLoops(track:Track, look:LoopLook = {}) {
  const root = new T.Group()
  root.name = 'Festival loops'
  const loops = steelRings(track).map(({start,end})=>build(track,start,end,root,look))
  const width = loopKeyWidth(loopHalfWidth(track))
  function reset() {
    for (const loop of loops) loop.pressure.fill(0)
  }
  function update(scene:SceneState, motion:boolean) {
    reset()
    if (!motion || scene.countdown>0) return
    // Sample the visible pose, including on a replay seek. Tyres on the
    // same key share its response, so a pack never overexposes the brass.
    for (const {stations,pressure} of loops) for (const r of scene.racers) {
      if (r.finished!==null && scene.time-r.finished>3) continue
      const lap = r.distance-Math.floor(r.distance/track.length)*track.length
      for (let row=0;row<stations.length;row++) {
        const past = lap-stations[row]
        const tail = Math.max(6,r.speed*.21)
        if (past<-.9 || past>tail) continue
        const weight = T.MathUtils.smoothstep(past,-.9,0)*(1-T.MathUtils.smoothstep(past,1,tail))
        for (let col=0;col<loopColumns;col++) {
          const side = Math.abs((col-3)*width-r.lateral)
          const index = col*stations.length+row
          pressure[index] = Math.max(pressure[index],weight*(1-T.MathUtils.smoothstep(side,1.5,4.65)))
        }
      }
    }
  }
  return Object.assign(root,{update,reset})
}
