import { itemKinds, type ItemKind } from './item-core'

// Photographs of the race weapons themselves (scripts/menu-renders.mjs), so a
// prize in a window is the same solid object that stands on the roof. Vite
// needs each address written out to pack the file.
const shots:Record<ItemKind,string>={
  bazooka:new URL('./art/items/bazooka.webp',import.meta.url).href,
  homing:new URL('./art/items/homing.webp',import.meta.url).href,
  gatling:new URL('./art/items/gatling.webp',import.meta.url).href,
  mine:new URL('./art/items/mine.webp',import.meta.url).href,
  shockwave:new URL('./art/items/shockwave.webp',import.meta.url).href,
  shield:new URL('./art/items/shield.webp',import.meta.url).href,
  turbo:new URL('./art/items/turbo.webp',import.meta.url).href,
  ride:new URL('./art/items/ride.webp',import.meta.url).href,
  firework:new URL('./art/items/firework.webp',import.meta.url).href,
  balebomb:new URL('./art/items/balebomb.webp',import.meta.url).href,
  wave:new URL('./art/items/wave.webp',import.meta.url).href,
  jet:new URL('./art/items/jet.webp',import.meta.url).href,
  egg:new URL('./art/items/egg.webp',import.meta.url).href,
  slurry:new URL('./art/items/slurry.webp',import.meta.url).href,
  waffle:new URL('./art/items/waffle.webp',import.meta.url).href,
  crane:new URL('./art/items/crane.webp',import.meta.url).href,
  ram:new URL('./art/items/ram.webp',import.meta.url).href,
  jumper:new URL('./art/items/jumper.webp',import.meta.url).href,
  umbrella:new URL('./art/items/umbrella.webp',import.meta.url).href,
  balloon:new URL('./art/items/balloon.webp',import.meta.url).href,
  elf:new URL('./art/items/elf.webp',import.meta.url).href,
  geyser:new URL('./art/items/geyser.webp',import.meta.url).href,
}
export const itemShot=(kind:string)=>(itemKinds as readonly string[]).includes(kind) ? shots[kind as ItemKind] : undefined

// A reel turns within a frame of its cog. Its pictures are decoded before the start.
const kept=new Map<string,HTMLImageElement>()
export function keepShots(kinds:readonly string[]=itemKinds) {
  if(typeof Image==='undefined')return
  for(const kind of kinds) {
    const src=itemShot(kind)
    if(!src || kept.has(kind))continue
    const image=new Image()
    image.src=src
    image.decode?.().catch(()=>{})
    kept.set(kind,image)
  }
}
