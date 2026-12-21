import { carHalf, warningTime } from './item-seam'
import type { ItemDriver, ItemKind, ItemShot } from './race-items'

export const hitch={hold:.2,reach:4.4,tolerance:1.2,pelts:4}
export const trailable=(kind:ItemKind|null)=>kind==='bazooka'||kind==='homing'||kind==='balebomb'||kind==='mine'
export const catchable=(shot:ItemShot)=>shot.kind==='bazooka.rocket'||shot.kind==='homing.rocket'||
  shot.kind==='balebomb.bale'||shot.kind==='shield.reflect'

export function rearBlock(shot:ItemShot,d:ItemDriver,length:number) {
  const gap=d.distance-shot.distance
  return (catchable(shot) || shot.kind==='gatling.stream') && gap-Math.round(gap/length)*length>0
}

export const catchWindow={plain:.35,help:.6,guest:.45,fumble:.5,immune:.5}
export function glove(shots:readonly ItemShot[],d:ItemDriver,index:number,length:number) {
  let soonest=Infinity, incoming:ItemShot|undefined
  for(const shot of shots){
    if(shot.target!==index || !catchable(shot) || shot.owner===index)continue
    const gap=d.distance-shot.distance, delta=gap-Math.round(gap/length)*length
    const closing=Math.sign(delta)*(shot.speed-d.speed)
    if(closing<=0)continue
    const eta=Math.max(0,Math.abs(delta)-carHalf.length)/closing
    if(eta<soonest){soonest=eta;incoming=shot}
  }
  return incoming && soonest<=warningTime ? {eta:soonest,shot:incoming} : undefined
}
