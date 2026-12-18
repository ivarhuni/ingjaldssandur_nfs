import { makeTune } from './cars'
import { performance } from './performance'
import { RoamDrive, type Ground } from './roam-drive'
import type { StoryChapter, StoryId } from './story-book'
import { StoryChassis, type ChassisLand } from './story-chassis'
import type { Surface } from './story-surface'
import type { StoryVehicle } from './story-vehicle'
import type { Car } from './types'

// How a story body meets the ground. Grip is a friction coefficient, side
// and drive alike; rolling resistance is in m/s². Starting values for
// tuning, not measurements.
export type Handling = {
  readonly mu:Readonly<Record<Surface,number>>
  readonly roll:Readonly<Record<Surface,number>>
  // Gravity scale along the ground.
  readonly slope:number
  // Gravity scale in the air, for a floatier jump off an authored kicker.
  readonly air:number
  // Largest sideways slip as a share of forward speed.
  readonly slideCap:number
}
const water=.2
export const handlings = {
  car:{mu:{gravel:.78,grass:.62,snow:.32,packed:.45,sand:.55,water},
    roll:{gravel:.15,grass:.5,snow:.9,packed:.3,sand:1.6,water:4},slope:1,air:.8,slideCap:.35},
  tractor:{mu:{gravel:.72,grass:.66,snow:.4,packed:.42,sand:.52,water},
    roll:{gravel:.3,grass:.45,snow:.7,packed:.35,sand:1.1,water:4},slope:1,air:1,slideCap:.25},
  rover:{mu:{gravel:.8,grass:.66,snow:.4,packed:.48,sand:.62,water},
    roll:{gravel:.15,grass:.4,snow:.6,packed:.3,sand:.8,water:3},slope:1,air:.8,slideCap:.35},
  sled:{mu:{gravel:.45,grass:.4,snow:.5,packed:.44,sand:.3,water},
    roll:{gravel:2.2,grass:1.6,snow:.22,packed:.15,sand:2.5,water:5},slope:1,air:.72,slideCap:.45},
} as const satisfies Record<string,Handling>
export type HandlingId = keyof typeof handlings

// A disc in the world where a vehicle may leave the ground.
export type Kicker = {x:number,z:number,r:number}

// Speed caps in m/s, whatever the garage tune. Pinned to the stock-tune
// speeds the chapters had before they were in m/s.
export type StoryCaps = {
  // Cruising while guidance steers, and with a grown-up's hand on the stick.
  readonly guided:number
  readonly hand:number
  // Guided while turning hard towards the next mark.
  readonly turn:number
  // Mowing or raking a row, guided and by hand.
  readonly work?:{readonly guided:number,readonly hand:number}
  // Running a bale or wrap aboard.
  readonly load?:number
  // Over the bridge deck and the tight turn beyond it.
  readonly crossing?:number
}

// Each chapter's body and caps. A chapter switches to the chassis in its
// own rebuild.
type StoryProfile = {chassis:boolean,handling:HandlingId,kickers:readonly Kicker[],caps:StoryCaps}
const profile=(handling:HandlingId,caps:StoryCaps,chassis=false):StoryProfile=>({chassis,handling,kickers:[],caps})
const field={guided:5.6,hand:8.9}
export const storyProfiles:Record<StoryId,StoryProfile> = {
  sheep:profile('car',{guided:9.2,hand:12.8,turn:5.5}),
  mow:profile('tractor',{guided:12.1,hand:16.1,turn:4.8,work:field}),
  rake:profile('tractor',{guided:12.1,hand:16.1,turn:4.8,work:field}),
  bale:profile('tractor',{guided:14.2,hand:19,turn:5.7,load:8.5}),
  wrap:profile('tractor',{guided:12.9,hand:17.2,turn:5.2,load:7.7}),
  rubbish:profile('rover',{guided:12.9,hand:17.1,turn:5.1},true),
  feed:profile('tractor',{guided:12.1,hand:16.1,turn:4.8}),
  bonfire:profile('car',{guided:14.3,hand:19.1,turn:5.7}),
  snowmobile:profile('sled',{guided:20.8,hand:27,turn:6.2},true),
  rally:profile('car',{guided:42.2,hand:42.2,turn:5.5,crossing:14.7}),
}

// Full throttle on the car's stock spec, in m/s: the speed a story body
// reaches at full throttle without boost.
export function storyTop(car:Car) {
  return car.topSpeed/3.6*performance(makeTune(car)).top
}

export type StoryLand = Ground & ChassisLand

// The body a chapter drives, on the car's stock spec: in the Saga the
// garage tune changes the looks only.
export function storyBody(land:StoryLand,chapter:StoryChapter,car:Car,
  chassis=storyProfiles[chapter.id].chassis):StoryVehicle {
  const {handling,kickers}=storyProfiles[chapter.id]
  return chassis ? new StoryChassis(land,car,handlings[handling],chapter.winter,kickers) : new RoamDrive(land,car,makeTune(car))
}
