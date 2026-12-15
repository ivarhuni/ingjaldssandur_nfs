import { setGraphics, type Graphics, type Tier } from './graphics'
import { readParts } from './parts'
import { validBest, type StageBest } from './descent-timing'
import { cars, makeTune, isTractor } from './cars'
import { localGridSize } from './race'
import { racingTracks } from './tracks'
import type { Car, Track, Tune } from './types'

export const skies = ['aurora','sunset','day','rain'] as const
export const courseVersion = 4

export interface Result { place:number, time:number, car:string, wins:number }
type CircuitBoard = 'results' | 'assistedResults'
type CircuitBoards = Record<CircuitBoard,Record<string,Result>>
type PlacementGrids<Size extends number> = Record<CircuitBoard,Record<string,Size>>
export interface Profile {
  paintVersion:1
  courseVersion:typeof courseVersion
  shortCircuits?:CircuitBoards
  longCircuits?:CircuitBoards & { placementGrids:PlacementGrids<4|24> }
  familyCircuits?:CircuitBoards & { placementGrids:PlacementGrids<12> }
  placementGrids:PlacementGrids<typeof localGridSize>
  car:string
  track:string
  level:'rookie' | 'club' | 'pro'
  manual:boolean
  assist:boolean
  winter:boolean
  light: typeof skies[number]
  camera:number
  master:number
  music:number
  sfx:number
  quality:Tier | 'auto' | 'performance'
  graphics?: Partial<Graphics>
  motion:boolean
  tunes: Record<string, Tune>
  results: Record<string, Result>
  assistedResults: Record<string, Result>
  roamLight: Profile['light']
  trialLight: Profile['light']
  trialLevel: Profile['level']
  stageBests: Record<string, StageBest>
  assistedStageBests: Record<string, StageBest>
}

export const key = 'need-for-sandur.v1'
export const palette = ['#f7f8f9','#ff471e','#dc122b','#f7cc39','#127459','#33e2ed','#475cdf','#af53ed','#1a2027']

export function liveryColors(car:Car) {
  return [...new Set([car.accent,...(isTractor(car)?['#dc122b','#f7f8f9','#1a2027']:palette)])]
}

export function readProfile(raw: string|null): Profile {
  const p: Profile = {paintVersion:1,courseVersion,car:cars[0].id,track:'brekka',level:'rookie',manual:false,winter:false,assist:false,camera:0,light:'aurora',
    master:.7,music:.4,sfx:.85,quality:'high',motion:true,tunes:{},results:{},assistedResults:{},
    placementGrids:{results:{},assistedResults:{}},
    roamLight:'day',trialLevel:'rookie',trialLight:'sunset',stageBests:{},assistedStageBests:{}}
  let data
  try { data = JSON.parse(raw || '{}') ?? {} } catch { data = {} }
  if (cars.some(c => c.id === data.car)) p.car = data.car
  if (typeof data.track === 'string') p.track = data.track
  if (['rookie','club','pro'].includes(data.level)) p.level = data.level
  if (skies.includes(data.light)) p.light = data.light
  if (['low','medium','high','performance','auto'].includes(data.quality)) p.quality = data.quality
  if (data.graphics && typeof data.graphics === 'object') setGraphics(p, data.graphics)
  if ([0,1,2].includes(data.camera)) p.camera = data.camera
  for (const k of ['manual','motion','assist','winter'] as const) if(typeof data[k] === 'boolean') p[k] = data[k]
  for (const k of ['master','music','sfx'] as const)
    if(Number.isFinite(data[k])) p[k] = Math.min(1,Math.max(0,data[k]))
  if (skies.includes(data.roamLight)) p.roamLight = data.roamLight
  if (skies.includes(data.trialLight)) p.trialLight = data.trialLight
  if (['rookie','club','pro'].includes(data.trialLevel)) p.trialLevel = data.trialLevel
  for(const c of cars) {
    for(const field of ['stageBests','assistedStageBests'] as const) {
      const best = data[field]?.[c.id]
      if(validBest(best)) p[field][c.id] = best
    }
    const t = p.tunes[c.id] = makeTune(c)
    const saved = data.tunes?.[c.id]
    if(!saved) continue
    Object.assign(t, readParts(c, saved))
    if (['street','rally','turbo'].includes(saved.kit)) t.kit = saved.kit
    for (const k of ['wing','neon'] as const) if(typeof saved[k] === 'boolean') t[k] = saved[k]
    // Older saves wrote every factory colour, even for cars never driven.
    // After the first save, yellow on a Lancer is a deliberate garage choice.
    const oldYellow = c.id==='lancer' && data.paintVersion==null && saved.paint==='#f7cc39'
    if (!oldYellow && !isTractor(c) && palette.includes(saved.paint)) t.paint = saved.paint
    if (liveryColors(c).includes(saved.accent)) t.accent = saved.accent
  }
  // Every generation of circuit layouts uses the same location IDs.
  // A time or placing is comparable only on the layout where it was earned.
  const records=(value:unknown, gridSize:number)=>{
    const dest:Record<string,Result>={}
    if(!value || typeof value!=='object' || Array.isArray(value)) return dest
    for(const [id,entry] of Object.entries(value)) {
      const q = entry as Result
      if (/^[a-z0-9-]+$/.test(id) && q && Number.isFinite(q.time) && q.time>0 &&
          Number.isInteger(q.place) && q.place>=1 && q.place<=gridSize &&
          cars.some(c=>c.id===q.car) && Number.isInteger(q.wins) && q.wins>=0)
        dest[id]={place:q.place,car:q.car,time:q.time,wins:q.wins}
    }
    return dest
  }
  const archive=(value:Partial<CircuitBoards>|undefined,size:number)=>{
    const results=records(value?.results,size), assistedResults=records(value?.assistedResults,size)
    if(Object.keys(results).length || Object.keys(assistedResults).length) return {results,assistedResults}
  }
  const original=archive(data.courseVersion==null || data.courseVersion===1 ? data : data.shortCircuits,4)
  if(original) p.shortCircuits=original
  const extended=data.courseVersion===2 ? data : data.longCircuits
  const previous=archive(extended,24)
  if(previous) {
    const placementGrids:PlacementGrids<4|24>={results:{},assistedResults:{}}
    for(const board of ['results','assistedResults'] as const) {
      for(const [id,result] of Object.entries(previous[board])) {
        // Untagged places beyond fourth could only be earned in a 24-car race.
        placementGrids[board][id]=result.place>4 || extended.placementGrids?.[board]?.[id]===24 ? 24 : 4
      }
    }
    p.longCircuits={...previous,placementGrids}
  }
  // Both the family circuits and their longer successors have twelve seats.
  // Only the course version distinguishes their times and placings.
  const fixedGrid=<Size extends number>(value:Partial<CircuitBoards>|undefined,size:Size)=>{
    const boards=archive(value,size)
    if(!boards) return
    const placementGrids:PlacementGrids<Size>={results:{},assistedResults:{}}
    for(const board of ['results','assistedResults'] as const) {
      for(const id of Object.keys(boards[board])) placementGrids[board][id]=size
    }
    return {...boards,placementGrids}
  }
  const family=fixedGrid(data.courseVersion===3 ? data : data.familyCircuits,12)
  if(family) p.familyCircuits=family
  if(data.courseVersion===courseVersion) Object.assign(p,fixedGrid(data,localGridSize))
  return p
}

export function circuitRecords(p: Profile, assisted=p.assist) {
  return assisted ? p.assistedResults : p.results
}

// The trophy is for winning at this location across any of its layouts.
export function circuitWon(p:Profile, id:string, assisted=p.assist) {
  const board=assisted?'assistedResults':'results'
  return !!(p[board][id]?.wins || p.familyCircuits?.[board][id]?.wins ||
    p.longCircuits?.[board][id]?.wins || p.shortCircuits?.[board][id]?.wins)
}

export function stageRecords(p: Profile, assisted=p.assist) {
  return assisted ? p.assistedStageBests : p.stageBests
}

export function ghostKey(car: Car, assisted: boolean) {
  return assisted ? 'assist:'+car.id : car.id
}

export function record(p: Profile, track: Track, car:Car, place:number, time:number, assisted=p.assist) {
  if(!racingTracks.some(t=>t.id===track.id && t.at===track.at && t.length===track.length && t.laps===track.laps)) return false
  if(!Number.isInteger(place) || place<1 || place>localGridSize || !Number.isFinite(time) || time<=0) return false
  const results = circuitRecords(p, assisted)
  const best = results[track.id]
  const grids = p.placementGrids[assisted?'assistedResults':'results']
  const pb = !best || best.time > time
  results[track.id] = {
    place: best && grids[track.id]===localGridSize ? Math.min(place,best.place) : place,
    time: pb ? time : best.time, car: pb ? car.id : best.car,
    wins:(best?.wins ?? 0) + Number(place === 1),
  }
  grids[track.id]=localGridSize
  return pb
}

export function clock(seconds?: number) {
  if (seconds === undefined) return '—'
  const ms = Math.round(seconds*1000)
  return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0')
}
