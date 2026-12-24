import type { Car } from '../types'
import type { Look } from './road'
import { raw } from './dash-front'
import type { DialDress } from './dials'
import { alloy, chrome, cloth, enamel, gloss, leather, shell, soft, type Stuff } from './trim'

// How each car dresses its cabin. The shape follows the car's own measurements;
// this is its age, its colours and its instruments.

/** The pile of a rally car's dash: it swallows every reflection. */
const felt=(paint:number):Stuff=>({ paint, rough:.98, skin:'velour', deep:.45 })
const carbon:Stuff={ paint:0x34373d, rough:.17, skin:'woven', deep:.9 }

export type Dress = Look & { accent:string, screen:boolean }

const modern=(band:number, seam:number, accent:string):Dress => ({
  era:'modern', top:soft(0x4b4d52), band:leather(band,.5), face:leather(0x43454b,.6), lower:shell(0x303237,.7), seam:cloth(seam),
  bright:alloy(0xbfc5cc,.28), cloth:0x54555c, seat:leather(band,.55), rim:.184, dials:'digital', accent, screen:true, line:Number('0x'+accent.slice(1)),
})
const nineties=(plastic:number, seat:number, lining=0x77746c):Dress => ({
  era:'nineties', top:soft(plastic), band:shell(0x2b2d33,.45), face:soft(plastic), lower:shell(plastic,.75), seam:cloth(plastic),
  bright:shell(0x3c3f45,.35), cloth:lining, seat:cloth(seat), rim:.187, dials:'round', accent:'#ff8a3c', screen:false,
})

export function lookOf(car:Car):Dress {
  switch (car.id) {
    case 'cx30': return { ...modern(0x7c1822,0xe04a50,'#ff4a2a'), dials:'round', top:soft(0x3c3e43), face:leather(0x34363b,.6) }
    case 'cx3': return { ...modern(0x2d5f6c,0x33cfe0,'#33e2ed'), dials:'round', turbines:true, top:soft(0x474e54), cloth:0x3d4349 }
    case 'lundi': return { ...modern(0xe2622a,0xffffff,'#ff7a30'), era:'concept', top:soft(0x2f5262), face:leather(0xe8e4da,.5), cloth:0x5f7a86, post:leather(0x2b4654,.6) }
    // Everything that shines on the road is matt black, everything else a weave of carbon.
    case 'lancer': return { ...nineties(0x4b4d52,0x5a5d64,0x5c5e63), top:felt(0x35373c), band:carbon, face:soft(0x4b4d52) }
    // Stripped to the paint: no lining, no carpets, a cage.
    case 'legacy01': return { ...nineties(0x3f4146,0x1f3f86), top:felt(0x2e3035), band:shell(0x1a1b1f,.5), post:enamel(0x8c1420,.30), bare:enamel(0x8c1420,.34), bright:alloy(0xb4bac2,.3), seam:cloth(0xffc42a) }
    case 'legacy03': return { ...nineties(0x4c4e53,0x2f5c4e), band:alloy(0x8f979f,.34), cloth:0x6d6a63 }
    case 'corolla': return { ...nineties(0x837a6b,0x7a6f5e,0x968d7c), band:shell(0x5f574b,.5) }
    // Brown from the floor to the roof, and square.
    case 'volvo': return { ...nineties(0x4d4640,0x8a6240,0x8a7d66), era:'eighties', shape:'slab', top:soft(0x6a5036), band:shell(0x4a3a2a,.55), face:soft(0x72563a), lower:shell(0x55422f,.7), bright:alloy(0xb9b2a4,.3), seat:cloth(0x7d5a3a), rim:.196, accent:'#ffb25a' }
    // A tough thing for ice and mountains, painted like a digger.
    case 'toggi': return { era:'utility', shape:'shelf', top:shell(0x2e3136,.6), band:enamel(0xe9ab1c,.3), face:enamel(0xe9ab1c,.3), lower:shell(0x25272a,.7), seam:cloth(0x232527),
      bright:alloy(0xa8adb2,.4), cloth:0x6c6f72, post:enamel(0xe0a21a,.34), seat:shell(0x2a2b2d,.55), rim:.215, dials:'round', accent:'#f3c754', screen:false }
    default: return { era:'utility', shape:'shelf', top:enamel(0x5f7468,.42), band:enamel(0x5f7468,.42), face:raw, lower:shell(0x303234,.8), seam:cloth(0x232527),
      bright:alloy(0xa8adb2,.4), cloth:0x8c8a7d, post:enamel(0x5a6f62,.40), seat:shell(0x2a2b2d,.55), rim:.215, dials:'round', accent:'#f3c754', screen:false, halves:car.id==='rover' }
  }
}

// Metal deep in a hood has nothing to mirror: a ring there is half lacquer.
const satin=(paint:number):Stuff=>({ paint, rough:.30, metal:.35, skin:'brushed', deep:.5 })
const sharp='italic 700 $px "Barlow Condensed","Helvetica Neue",Arial,sans-serif', plain='600 $px "Barlow Condensed","Helvetica Neue",Arial,sans-serif', heavy='800 $px "Barlow Condensed","Helvetica Neue",Arial,sans-serif'
const night={ ground:'#0b0c0e', ink:'#f2f4f0', hot:'#ff3a22' }

/** The instruments of each machine: a hand of their own, as every maker had. */
export function dialsOf(id:string, top:number):DialDress {
  const base:DialDress={ layout:'pair', hand:{...night,font:plain,marks:'fine'}, needle:0xff4a1c, hub:shell(0x0d0e10,.4), ring:shell(0x1a1b1e,.35), plate:shell(0x0d0e10,.55), glow:.55, dusk:0xffffff, top }
  if (id.startsWith('massey')) return { ...base, layout:'low', hand:{ground:'#0c0d0f',ink:'#fbf4e2',hot:'#e23a26',font:heavy,marks:'field',animals:true}, needle:0xfff4dc, ring:chrome(), plate:shell(0x17181b,.45), lip:.09, glow:.6, dusk:0xffd98a }
  switch (id) {
    // Three rings of metal round deep black, a red needle.
    case 'cx30': return { ...base, layout:'trio', hand:{...night,font:sharp,marks:'fine',halo:'#5a1016'}, needle:0xff2b1e, slim:true, ring:satin(0xdfe3e8), plate:shell(0x0a0a0c,.4), lip:.075, glow:.7 }
    case 'cx3': return { ...base, dusk:0x8ff4ff, layout:'wide', hand:{...night,font:sharp,marks:'bold',halo:'#0d5862'}, needle:0x35f0ff, slim:true, ring:satin(0x9fd0d8), plate:shell(0x0a0b0d,.4), glow:.7 }
    case 'lancer': return { ...base, dusk:0xffa24a, hand:{ground:'#eceae2',ink:'#141414',hot:'#d2200f',font:sharp,marks:'bold'}, needle:0xe0200c, ring:satin(0xb4bac2), glow:.34 }
    case 'legacy01': return { ...base, dusk:0xffb03a, hand:{...night,font:sharp,marks:'bold',halo:'#1d3f7c'}, needle:0xff5a1e, ring:satin(0x8f98a4), glow:.6 }
    case 'legacy03': return { ...base, dusk:0xff6a4a, hand:{...night,ink:'#ffe9d2',font:sharp,marks:'fine',halo:'#7a2c12'}, needle:0xffffff, slim:true, ring:satin(0xd2d7de), glow:.65 }
    case 'corolla': return { ...base, dusk:0x7ff2d8, hand:{ground:'#101413',ink:'#dff5e4',hot:'#ff6a3a',font:plain,marks:'fine'}, needle:0xffa22e, ring:shell(0x202226,.4), glow:.6 }
    case 'volvo': return { ...base, dusk:0x7dff8a, layout:'low', hand:{ground:'#0e0d0c',ink:'#fff3dc',hot:'#ff5a28',font:heavy,marks:'bold'}, needle:0xff7a1c, ring:shell(0x141312,.4), plate:shell(0x12110f,.6), lip:.03, glow:.5 }
    case 'rover': return { ...base, dusk:0xffe2a0, layout:'low', hand:{ground:'#11140f',ink:'#f4efda',hot:'#d8452a',font:plain,marks:'bold',animals:true}, needle:0xf6f1e0, ring:chrome(0xd8dce0,.14), plate:enamel(0x35493c,.4), lip:.10, glow:.45 }
    case 'toggi': return { ...base, dusk:0xd8ff6a, layout:'low', hand:{ground:'#f3ead2',ink:'#141414',hot:'#e23418',font:heavy,marks:'field',animals:true}, needle:0x18191b, ring:gloss(0xf2b41c,.3), plate:gloss(0x1d2126,.35), lip:.12, glow:.35 }
    default: return base
  }
}
