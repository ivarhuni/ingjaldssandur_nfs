import { write } from './party/album'
import { setGraphics, type Graphics, type Tier } from './graphics'
import { readParts } from './parts'
import { validBest, type StageBest } from './descent-timing'
import { cars, hasBolt, makeTune, isTractor } from './cars'
import { localGridSize } from './race'
import { racingTracks } from './tracks'
import type { Car, Track, Tune } from './types'
import { isSplitChoice, type SplitChoice } from './split-layout'

export const skies = ['aurora','sunset','day','rain'] as const
// The circuit layout generation that records and Cup rounds are earned on.
// Each earlier generation keeps its boards in its own archive below.
export type CourseVersion = 4 | 5
// Version 5 has the great places and their tricks (src/race-tricks.ts).
export const courseVersion: CourseVersion = 5

export interface Result { place:number, time:number, car:string, wins:number }
type CircuitBoard = 'results' | 'assistedResults'
type CircuitBoards = Record<CircuitBoard,Record<string,Result>>
type PlacementGrids<Size extends number> = Record<CircuitBoard,Record<string,Size>>
export interface Profile {
  itemHints?:number
  paintVersion:1
  courseVersion:CourseVersion
  shortCircuits?:CircuitBoards
  longCircuits?:CircuitBoards & { placementGrids:PlacementGrids<4|24> }
  familyCircuits?:CircuitBoards & { placementGrids:PlacementGrids<12> }
  stuntCircuits?:CircuitBoards & { placementGrids:PlacementGrids<12> }
  later?:LaterSave
  placementGrids:PlacementGrids<typeof localGridSize>
  car:string
  track:string
  level:'rookie' | 'club' | 'pro'
  manual:boolean
  assist:boolean
  winter:boolean
  light: typeof skies[number]
  camera:number
  // The camera two players share. It starts outside the car, whatever one driver chose alone.
  pairCamera:number
  // Saves from before 1 kept whatever the camera button was left on: they start outside once.
  cameraVersion:1
  // Two players' split screen (.studio/t3/split/design.md section 6): side by
  // side by default, as Mario Kart; top and bottom; or together and apart.
  split:SplitChoice
  master:number
  music:number
  sfx:number
  quality:Tier | 'performance'
  graphics?: Partial<Graphics>
  motion:boolean
  // The title scene's season at Brekka; 'auto' follows the date in Iceland (src/title-season.ts).
  titleSeason:'auto' | 'spring' | 'summer' | 'autumn' | 'winter'
  tunes: Record<string, Tune>
  results: Record<string, Result>
  assistedResults: Record<string, Result>
  roamLight: Profile['light']
  trialLight: Profile['light']
  trialLevel: Profile['level']
  stageBests: Record<string, StageBest>
  assistedStageBests: Record<string, StageBest>
}

// A newer build's circuit boards and the fields this build does not know,
// carried untouched through this build's saves so that build gets them back.
export type LaterSave = Readonly<Record<string, unknown>> & { readonly courseVersion: number }
const boardFields = ['results','assistedResults','placementGrids']

function laterSave(value: unknown, current: number): LaterSave|undefined {
  const later = value as LaterSave
  if (later && typeof later === 'object' && !Array.isArray(later) &&
      Number.isInteger(later.courseVersion) && later.courseVersion > current) return later
}

export const key = 'need-for-sandur.v1'
/** Records, stars and settings. Throws where there is no room even without the photographs. */
export const keepProfile = (p: Profile, store: Pick<Storage,'getItem'|'setItem'|'removeItem'> = localStorage) => write(store, key, JSON.stringify(p))
export const palette = ['#f7f8f9','#ff471e','#dc122b','#f7cc39','#127459','#33e2ed','#475cdf','#af53ed','#1a2027']

export function liveryColors(car:Car) {
  return [...new Set([car.accent,...(isTractor(car)?['#dc122b','#f7f8f9','#1a2027']:palette)])]
}

// `current` is the layout generation this build races. Only tests pass a
// later one, to read today's saves as the next generation will.
export function readProfile(raw: string|null, current: CourseVersion = courseVersion): Profile {
  const p: Profile = {paintVersion:1,courseVersion:current,car:cars[0].id,track:'brekka',level:'rookie',manual:false,winter:false,assist:false,camera:0,pairCamera:0,cameraVersion:1,split:'side',light:'aurora',
    master:.7,music:.4,sfx:.85,quality:'high',motion:true,tunes:{},results:{},assistedResults:{},
    placementGrids:{results:{},assistedResults:{}},
    roamLight:'day',trialLevel:'rookie',trialLight:'sunset',stageBests:{},assistedStageBests:{},titleSeason:'auto'}
  let data
  try { data = JSON.parse(raw || '{}') ?? {} } catch { data = {} }
  if (!data || typeof data !== 'object' || Array.isArray(data)) data = {}
  // Back on the build that wrote the carried fields: restore them.
  const back = laterSave(data.later, current - 1)
  const returned = back?.courseVersion === current && !(data.courseVersion >= current) ? back : undefined
  if (returned) {
    data = {...data}
    for (const [k, v] of Object.entries(returned)) if (!boardFields.includes(k) && !(k in data)) data[k] = v
  }
  const newer = laterSave(data, current)
  if (newer) {
    const known = new Set([...Object.keys(p),...boardFields,'graphics','later',
      'shortCircuits','longCircuits','familyCircuits','stuntCircuits'])
    const carried:Record<string,unknown> = {courseVersion:newer.courseVersion}
    for (const [k, v] of Object.entries(newer)) if (boardFields.includes(k) || !known.has(k)) carried[k] = v
    p.later = carried as LaterSave
  } else {
    const kept = laterSave(data.later, current)
    if (kept) p.later = kept
  }
  if (cars.some(c => c.id === data.car)) p.car = data.car
  if (typeof data.track === 'string') p.track = data.track
  if (['rookie','club','pro'].includes(data.level)) p.level = data.level
  if (skies.includes(data.light)) p.light = data.light
  // 'auto' was what the first builds wrote for somebody who had never chosen, and it drew Low. He gets High, like everybody new.
  if (['low','medium','high','performance'].includes(data.quality)) p.quality = data.quality
  if (data.graphics && typeof data.graphics === 'object') setGraphics(p, data.graphics)
  if (data.cameraVersion === 1 && [0,1,2,3].includes(data.camera)) p.camera = data.camera
  if ([0,1,2,3].includes(data.pairCamera)) p.pairCamera = data.pairCamera
  if (isSplitChoice(data.split)) p.split = data.split
  if(typeof data.itemHints==='number' && Number.isInteger(data.itemHints) && data.itemHints>=0 && data.itemHints<16384)p.itemHints=data.itemHints
  for (const k of ['manual','motion','assist','winter'] as const) if(typeof data[k] === 'boolean') p[k] = data[k]
  for (const k of ['master','music','sfx'] as const)
    if(Number.isFinite(data[k])) p[k] = Math.min(1,Math.max(0,data[k]))
  if (skies.includes(data.roamLight)) p.roamLight = data.roamLight
  if (skies.includes(data.trialLight)) p.trialLight = data.trialLight
  if (['rookie','club','pro'].includes(data.trialLevel)) p.trialLevel = data.trialLevel
  if (['auto','spring','summer','autumn','winter'].includes(data.titleSeason)) p.titleSeason = data.titleSeason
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
    if (hasBolt(c) && typeof saved.bolt === 'boolean') t.bolt = saved.bolt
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
  // The set-piece circuits retire the version 4 boards.
  if(current>4) {
    const stunt=fixedGrid(data.courseVersion===4 ? data : data.stuntCircuits,12)
    if(stunt) p.stuntCircuits=stunt
  }
  // A newer build's save keeps this layout's boards in its archive.
  const own = data.courseVersion===current ? data : returned ?? (newer && current===4 ? data.stuntCircuits : undefined)
  if(own) Object.assign(p,fixedGrid(own,localGridSize))
  return p
}

// Archived boards, newest layout first. Each holds the same location IDs.
function archives(p:Profile) {
  return [p.stuntCircuits,p.familyCircuits,p.longCircuits,p.shortCircuits]
}

// Current and archived boards, for anything earned on any layout.
export function circuitBoards(p:Profile): readonly CircuitBoards[] {
  return [p,...archives(p)].filter((b):b is CircuitBoards=>!!b)
}

// The record from the most recent earlier layout, shown as "Old layout".
export function archivedRecord(p:Profile, id:string, assisted=p.assist): Result|undefined {
  const board=assisted?'assistedResults':'results'
  for(const boards of archives(p)) {
    const found=boards?.[board][id]
    if(found) return found
  }
}

export function circuitRecords(p: Profile, assisted=p.assist) {
  return assisted ? p.assistedResults : p.results
}

// The trophy is for winning at this location across any of its layouts.
export function circuitWon(p:Profile, id:string, assisted=p.assist) {
  const board=assisted?'assistedResults':'results'
  return circuitBoards(p).some(boards=>!!boards[board][id]?.wins)
}

export function stageRecords(p: Profile, assisted=p.assist) {
  return assisted ? p.assistedStageBests : p.stageBests
}

export function ghostKey(car: Car, assisted: boolean) {
  return assisted ? 'assist:'+car.id : car.id
}

/** The circuit as this build races it, over its full distance. */
export const onCourse = (track:Pick<Track,'id'|'at'|'length'|'laps'>) =>
  racingTracks.some(t=>t.id===track.id && t.at===track.at && t.length===track.length && t.laps===track.laps)

export function record(p: Profile, track: Track, car:Car, place:number, time:number, assisted=p.assist) {
  if(!onCourse(track)) return false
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

/** The next view. Two players on one screen turn a camera of their own, and both see it. */
export function turnCamera(p:Pick<Profile,'camera'|'pairCamera'>,pair:boolean,d=1) {
  const which=pair?'pairCamera':'camera'
  return p[which]=(p[which]+d+4)%4
}
