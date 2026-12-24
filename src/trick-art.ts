import * as T from 'three'
import { activeGraphics } from './graphics'
import { ahead, taken } from './made-ahead'
import { poseLoop } from './piece-orbit'
import type { ArtContext, PieceArt, PieceSpec } from './set-piece'
import type { Steps } from './steps'
import { terrainFor } from './terrain-height'
import { makeTrackFrame } from './tracks'
import type { Track } from './types'
import { CodLimbs } from './cod-limbs'
import { buildCod, codSteps } from './yard-cod'
import { buildHelix, helixSteps } from './yard-helix'
import { buildWhale, whaleSteps } from './yard-whale'
import { loopHead, loopPaint, loopColumns, loopKeyWidth, polish } from './yard-loop'
import { yardMesh } from './yard-kit'
import { carrySkins, yardMaterial } from './yard-material'
import { TrickWater, type Spout } from './trick-water'

// The three great places as they stand on the course: one draw each for what
// is built, one for the water. What teaches the move stands in trick-signs.ts.

/** What one place may cost: draws (the cod has five limbs that move), and triangles of the close and of the plain copy. */
export const placeBudget = {draws:7,near:260000,far:60000,programs:2} as const

const placeName = (spec:PieceSpec) => spec.profile+' '+spec.start+' '+activeGraphics().model
/** Builds the great places a step at a time, for makeTrickArt to take. */
export function* tricksAhead(track:Track, specs:readonly PieceSpec[]):Steps<void> {
  const land = terrainFor(track), detail = activeGraphics().model!=='low', ground = (x:number,z:number) => land.height(x,z)
  for(const spec of specs) {
    const seed = Math.round(spec.start)
    if(spec.profile==='helix') yield* ahead(track,placeName(spec),helixSteps(track,spec,ground,seed,detail))
    else if(spec.profile==='cod') yield* ahead(track,placeName(spec),codSteps(track,spec,ground,seed,detail))
    else if(spec.profile==='whale') yield* ahead(track,placeName(spec),whaleSteps(track,spec,(d,f)=>poseLoop(track,spec,d,0,f,0),ground,seed,detail))
  }
}

export function makeTrickArt(track:Track, specs:readonly PieceSpec[], {light,winter}:ArtContext):PieceArt {
  const root = new T.Group(), land = terrainFor(track), detail = activeGraphics().model!=='low'
  root.name = 'Great places'
  const ground = (x:number,z:number) => land.height(x,z), waters:TrickWater[] = [], fish:CodLimbs[] = []
  for(const spec of specs) {
    const place = new T.Group(), seed = Math.round(spec.start)
    place.name = spec.id
    // The director hides it beyond the distance its silhouette reads from.
    place.userData.piece = spec.id
    const add = (geometry:T.BufferGeometry, material:T.Material, name:string) => {
      const mesh = carrySkins(yardMesh(geometry,material,70))
      mesh.name = name
      mesh.castShadow = mesh.receiveShadow = true
      place.add(mesh)
    }
    let spouts:Spout[] = []
    if(spec.profile==='helix') {
      const made = taken(track,placeName(spec),()=>buildHelix(track,spec,ground,seed,detail)), geometry = made.yard.geometry()
      polish(geometry,made)
      add(geometry,yardMaterial({light,winter,deck:{head:loopHead,body:loopPaint,key:'festival-loop',uniforms:{
        loopWidth:{value:made.half},loopLong:{value:made.long},loopPlate:{value:made.plate},keyWidth:{value:loopKeyWidth(made.half)},
        keyAlong:{value:[-99,-99,-99]},keyPressure:{value:new Float32Array(3*loopColumns)},
      }}}),'Double helix')
    } else if(spec.profile==='cod') {
      const made = taken(track,placeName(spec),()=>buildCod(track,spec,ground,seed,detail))
      const skin = yardMaterial({light,winter})
      add(made.yard.geometry(),skin,'Great cod')
      const limbs = new CodLimbs(track,made.limbs,skin,spec.start+made.mouth,spec.start+made.out)
      fish.push(limbs)
      place.add(limbs.root)
      spouts = codSpouts(track,spec,made.mouth,made.out,made.half,ground)
    } else if(spec.profile==='whale') {
      const made = taken(track,placeName(spec),()=>buildWhale(track,spec,(d,f)=>poseLoop(track,spec,d,0,f,0),ground,seed,detail))
      add(made.yard.geometry(),yardMaterial({light,winter}),'Whale bones')
      spouts = whaleSpouts(track,spec,made.half,ground)
    }
    if(spouts.length) {
      const water = new TrickWater(spouts,track.length,light)
      waters.push(water)
      place.add(water.mesh)
    }
    root.add(place)
  }
  return {
    root,
    update(dt,scene,motion) { for(const water of waters) water.update(dt,scene,motion); for(const cod of fish) cod.update(dt,scene,motion) },
    reset() { for(const water of waters) water.reset(); for(const cod of fish) cod.reset() },
  }
}

const up = new T.Vector3(0,1,0)
/** Up through the gaps beside the road, all the way round the ring, and a wall of it on the side of the sea. */
function whaleSpouts(track:Track, spec:PieceSpec, half:number, ground:(x:number,z:number)=>number):Spout[] {
  const out:Spout[] = [], frame = makeTrackFrame(), normal = new T.Vector3()
  for(let i=0;i<16;i++) {
    const station = spec.start+spec.span*(.30+.40*i/15), side = i%2 ? 1 : -1
    track.at(station,frame)
    poseLoop(track,spec,station,0,frame,0)
    normal.crossVectors(frame.right,frame.forward).normalize()
    out.push({station:station-6,foot:frame.position.clone().addScaledVector(frame.right,side*(half+1.2)).addScaledVector(normal,-1.4),
      way:normal.clone().addScaledVector(frame.right,side*.16).addScaledVector(frame.forward,.18).normalize(),high:9.5+2*Math.sin(i*1.7),wide:1.5,swell:i,calm:0})
  }
  for(let i=0;i<8;i++) {
    const station = spec.start+spec.span*(.34+.32*i/7)
    track.at(station,frame)
    const foot = frame.position.clone().addScaledVector(frame.right,(i%2 ? 1 : 1.35)*(2*half+7))
    foot.y = ground(foot.x,foot.z)-.4
    out.push({station:spec.start+spec.span*(.12+.05*i),foot,way:up.clone().addScaledVector(frame.right,-.22).normalize(),high:9+5*Math.abs(Math.sin(i*2.1)),wide:2.6,swell:i*.8,calm:.42})
  }
  return out
}
/** Where its belly parts the river. */
function codSpouts(track:Track, spec:PieceSpec, mouth:number, out:number, half:number, ground:(x:number,z:number)=>number):Spout[] {
  const spouts:Spout[] = [], frame = makeTrackFrame()
  for(let i=0;i<14;i++) {
    const side = i%2 ? 1 : -1, s = mouth-3+(out-mouth)*.62*Math.floor(i/2)/6
    track.at(spec.start+s,frame)
    const foot = frame.position.clone().addScaledVector(frame.right,side*(half+3.4))
    foot.y = ground(foot.x,foot.z)-.3
    spouts.push({station:spec.start+mouth-24+2*i,foot,way:up.clone().addScaledVector(frame.right,side*.30).normalize(),high:8+3*Math.abs(Math.sin(i*1.9)),wide:1.9,swell:i*.7,calm:.34})
  }
  return spouts
}
