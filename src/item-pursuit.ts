import { amp } from './item-core'
import { carHalf, keepShot, running, warningTime, type ItemHost } from './item-seam'
import type { ItemShot } from './race-items'

// What the farm's own weapons have in common: running after somebody, and
// hanging over somebody. Both warn a second and a quarter before they strike,
// and both can be driven away from.

export const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x))
export const wrap=(delta:number,length:number)=>delta-Math.round(delta/length)*length

/** Somebody no blow reaches just now. */
export const safe=(host:Pick<ItemHost,'states'>, index:number)=>{
  const s=host.states[index]
  return s.shield>0 || s.immune>0 || !!running(s,'jumper') || !!running(s,'elf')
}
/** The nearest live car behind within range, or -1. */
export function behind(host:Pick<ItemHost,'racers'|'live'>, index:number, range:number) {
  let seat=-1
  for(let j=0;j<host.racers.length;j++){
    if(j===index || !host.live(j))continue
    const gap=host.racers[index].distance-host.racers[j].distance
    if(gap>0 && gap<range){seat=j;range=gap}
  }
  return seat
}
/** The car ahead an attack would reach, for the light in the sights and the rivals. */
export function sights(host:ItemHost, index:number, range:number, guarded:boolean, lane=Infinity) {
  const target=host.next(index,range)
  if(target<0 || safe(host,target)!==guarded)return -1
  return Math.abs(host.racers[target].lateral-host.racers[index].lateral)<=lane ? target : -1
}
/** Metres driven since the front item was drawn. */
export const carried=(host:ItemHost, index:number)=>
  host.racers[index].distance-(host.states[index].rack[0]?.drawnAt ?? host.racers[index].distance)

export interface Chase {
  // Metres a second faster than its quarry, near and far.
  least:number
  most:number
  // Metres a second across the road.
  side:number
  // Seconds before the blow from which it keeps its line.
  dodge:number
}
/** Runs after shot.target, forwards or backwards. The racer it caught, or keepShot. */
export function pursue(host:ItemHost, shot:ItemShot, dt:number, chase:Chase, width:number=carHalf.width) {
  const target=shot.target
  if(target<0 || !host.live(target)){
    host.clearWarning(shot)
    host.move(shot,dt)
    return keepShot
  }
  const d=host.racers[target], reach=amp(shot.heat)
  const gap=wrap(d.distance-shot.distance,host.length), direction=Math.sign(gap) || 1
  const closing=clamp(Math.abs(gap)*.34,chase.least,chase.most)*reach
  // Never through the ground of a standing road: a quarry that stands still is still reached.
  shot.speed=Math.max(0,d.speed+direction*closing)
  const eta=Math.max(0,Math.abs(gap)-carHalf.length)/closing
  shot.sideSpeed=eta<chase.dodge ? 0 : clamp((d.lateral-shot.lateral)*3,-chase.side,chase.side)
  if(host.warned(shot)===undefined && eta<warningTime)host.alert(shot,target)
  host.move(shot,dt)
  const struck=host.contact(shot,width,target), warned=host.warned(shot)
  return struck>=0 && warned!==undefined && warned+1e-8>=chase.dodge ? struck : keepShot
}

// Hanging over somebody. The life of the shot tells everybody what it is doing:
// above over+after it is on its way, then it hangs there with its shadow on the
// car, holds its line for the last lock seconds, and strikes when after is left.
export interface Hover {
  // Seconds it may look for its quarry, hangs over it, holds still, and stays afterwards.
  flight:number
  over:number
  lock:number
  after:number
  side:number
  // How far off centre it still gets the car, across and along the road.
  reach:number
  along:number
}
export const hoverLife=(h:Hover)=>h.flight+h.over+h.after
export type HoverPhase='way'|'over'|'lock'|'after'
export const hoverPhase=(h:Hover, life:number):HoverPhase=>
  life>h.over+h.after ? 'way' : life>h.lock+h.after ? 'over' : life>h.after ? 'lock' : 'after'
/** Seconds since it struck, or before it does (negative). */
export const hoverClock=(h:Hover, life:number)=>h.after-life

/** One tick of it. The racer under it on the very tick it strikes; else keepShot. */
export function hover(host:ItemHost, shot:ItemShot, dt:number, h:Hover) {
  const phase=hoverPhase(h,shot.life), target=shot.target
  if(phase==='after'){
    // The tick it struck was the one its life passed h.after.
    if(shot.life+dt<=h.after || target<0 || !host.live(target)){glide(host,shot,dt);return keepShot}
    const d=host.racers[target]
    const caught=Math.abs(d.lateral-shot.lateral)<=h.reach*amp(shot.heat) && Math.abs(wrap(d.distance-shot.distance,host.length))<=h.along
    host.clearWarning(shot)
    glide(host,shot,dt)
    return caught ? target : keepShot
  }
  if(target<0 || !host.live(target)){
    // Nobody under it: it flies off.
    host.clearWarning(shot)
    if(phase!=='way')shot.life=Math.min(shot.life,h.after)
    glide(host,shot,dt)
    return keepShot
  }
  const d=host.racers[target], gap=wrap(d.distance-shot.distance,host.length)
  if(phase==='lock'){glide(host,shot,dt);return keepShot}
  if(phase==='way'){
    shot.speed=d.speed+clamp(gap*1.7,14,64)
    shot.sideSpeed=clamp((d.lateral-shot.lateral)*3,-14,14)
    if(gap<1.6){
      shot.life=h.over+h.after
      host.alert(shot,target)
    }else if(shot.life-dt<=h.over+h.after)shot.life=h.after
  }else{
    shot.speed=Math.max(0,d.speed+clamp(gap*7,-16,16))
    shot.sideSpeed=clamp((d.lateral-shot.lateral)*5,-h.side,h.side)
  }
  glide(host,shot,dt)
  return keepShot
}
function glide(host:ItemHost, shot:ItemShot, dt:number) {
  host.move(shot,dt)
}
