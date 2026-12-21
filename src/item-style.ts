import { amp, heatFor, type Heat } from './item-core'
import { streamLife } from './item-gatling'
import { rocketSpeed } from './item-rocket'
import { lobSpeed } from './item-mine'
import { baleBomb } from './item-balebomb'
import { isAirborne } from './race-jumps'
import { raceStunts } from './race-stunts'
import type { Track } from './types'
import type { ItemDriver, ItemShot } from './race-items'
import type { Running } from './item-rack'

export const styleTag={slide:1,release:2,air:4,draft:8,caught:16,block:32,catch:64,fuse:128,fumble:256} as const
export const sparkTime={early:.08,late:.25,guest:.35,help:.4}
export const wakeTime={fill:1.5,help:1.1,bot:2,ready:4,boost:.9,cycle:4.5}
export interface Launch {
  heat:Heat
  tags:number
  // Age of the press, even if a reel or the hitch delayed the launch.
  age:number
  speed:number
  shots?:ItemShot[]
  run?:Running
}

export function shotStyle(track:Track,d:ItemDriver,window:number,draft:boolean,caught:boolean,preview=false):Launch {
  const air=isAirborne(track,d.distance), slide=d.slide
  const releaseTier=air ? 0 : slide && slide.released<=window+1e-9 ? slide.releasedTier
    : preview && slide?.on ? slide.tier : 0
  const sliding=!air && slide?.on
  const tags=(releaseTier ? styleTag.release : sliding ? styleTag.slide : 0) |
    (air ? styleTag.air : 0) | (draft ? styleTag.draft : 0) | (caught ? styleTag.caught : 0)
  return {heat:heatFor({sliding,releaseTier,airborne:air,sog:draft,caught}),tags,age:0,speed:d.speed}
}

// A thumb may lift a few ticks after the shot. Grow live projectiles in
// place: neither relaunch them nor replay any already delivered hit.
export function promote(launch:Launch,tier:Heat) {
  const heat=heatFor({releaseTier:tier,sog:!!(launch.tags&styleTag.draft),caught:!!(launch.tags&styleTag.caught)})
  if(!heat || heat<=launch.heat)return false
  launch.heat=heat
  launch.tags=(launch.tags&~styleTag.slide)|styleTag.release
  const reach=amp(heat)
  if(launch.run)launch.run.heat=heat
  for(const shot of launch.shots ?? []){
    if(shot.kind==='gatling.stream'){
      const extra=streamLife(heat,shot.level)-streamLife(shot.heat,shot.level)
      shot.life+=extra
      if(launch.run)launch.run.left+=extra
    }else if(shot.speed>0){
      if(shot.kind==='bazooka.rocket')shot.speed=rocketSpeed(launch.speed,reach)
      if(shot.kind==='mine.mine')shot.speed=lobSpeed(launch.speed,reach)*(shot.fraction ?? 1)
      if(shot.kind==='balebomb.bale')shot.speed=Math.max(launch.speed+baleBomb.lead*reach,baleBomb.least*reach)
    }
    shot.heat=heat
  }
  return true
}

export function wakeLeader(track:Track,drivers:readonly ItemDriver[],i:number,live:(j:number)=>boolean) {
  const d=drivers[i]
  if(d.speed<20 || isAirborne(track,d.distance))return -1
  const station=d.distance%track.length
  for(const loop of raceStunts(track).loops)if(station>=loop.start && station<loop.end)return -1
  let nearest=24, leader=-1
  for(let j=0;j<drivers.length;j++){
    if(i===j || !live(j))continue
    const car=drivers[j], gap=car.distance-d.distance
    if(gap>=6 && gap<=nearest && Math.abs(car.lateral-d.lateral)<=1.6){
      nearest=gap
      leader=j
    }
  }
  return leader
}
