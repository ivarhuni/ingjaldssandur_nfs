import { farmFinish } from './farm-finish'
import type { Frame } from './farm-kit'
import { standBarn } from './farm-stand'

const sides = [-1,1]
const roofPaint = [0x9f6b57,0x936150,0x89594a,0xa16a52]
const plasterPaint = [0xd1c9b2,0xd9d0bc,0xd0c7b5,0xd6d0be]
const lime = 0xd5cebb
const steel = 0x64655e

// Four small northeast-facing gables in survey fig. 6 and the drone view at
// 00:52. The cross roof on the southwest side is visible from the hillside.
// https://skraning.minjastofnun.is/Verkefni_1761.pdf#page=10
// https://www.youtube.com/watch?v=WA1I7DGZRIk&t=52s
// https://www.flickr.com/photos/petroarktos/7755019346/
export function saebolWestBarn(p: Frame, w: number, d: number) {
  if (standBarn(p, 'barn-west', w, d, [-1.9, d / 2 + 1.6, 9, 4.6, .1])) return
  const { quad, glass, finish } = farmFinish(p)
  const pitch = w/4, back = d*.284, depth = d-back, eave = 2.59, rise = 1.14
  const block = p.at(0,0,back/2)
  const cross = p.at(0,0,-depth/2,Math.PI/2)
  p.shade(w+4,d+4)

  // The plaster finish models runoff under a sill. Use the same effect
  // below the eave and keep the streaks in the surface of the wall.
  function plaster(f: Frame, tint: number, width: number, h: number, drips = [width]) {
    const x = width/2
    for (let i=0;i<drips.length;i++) {
      const u = drips[i]
      const a = i>0 ? (drips[i-1]+u)/2 : -x
      const b = i<drips.length-1 ? (u+drips[i+1])/2 : x
      const v = (-h-.4)*.76
      quad(f,tint,[4,.0,.098,.06],[a,-.4,.023,a-u,v],[b,-.4,.023,b-u,v],
        [b,h,.023,b-u,0],[a,h,.023,a-u,0])
    }
    quad(f,0x898579,[3,0,0,0],[-x,-.4,.039,-x,-.4],[x,-.4,.039,x,-.4],
      [x,.18,.039,x,.18],[-x,.18,.039,-x,.18])
  }

  // The backing prisms and slabs preserve all five ridges beyond the
  // range of the shared metal, plaster and glass finish.
  function roof(f: Frame, width: number, length: number, h: number, rise: number, bay: number) {
    const rear = bay<0, run = width/2, span = length/2+.145
    const angle = Math.atan2(rise,run), sheet = Math.hypot(run,rise)
    const top = h+rise+.049, outside = top+.096/Math.cos(angle)
    f.shape('gable',rear ? 0x9f9e96 : lime,0,h,0,width,rise,length)
    f.box(0x945f52,0,outside-.035,0,.151,.137,2*span)
    for (const s of sides) {
      const flank = f.at(0,0,0,s*Math.PI/2)
      const metal = rear ? 0x98604c : roofPaint[bay]
      f.box(metal,s*run/2,top-rise/2,0,sheet,.133,2*span,-s*angle)
      const offset = (bay*3+s)*3.27
      function cover(a: number, b: number, tint: number, lift: number) {
        const y = outside+lift
        quad(flank,tint,[7,.131,0,0], [a,y-rise,run,a+offset,0],[b,y-rise,run,b+offset,0],
          [b,y,0,b+offset,sheet],[a,y,0,a+offset,sheet])
      }
      cover(-span,span,metal,0)
      if (rear && s>0) {
        cover(-span,-span+1.36,0xb1a89a,.024)
        cover(span-3.51,span-2.9,0xc3a393,.024)
      } else if (!rear && (bay===2 || s<0)) {
        const edge = -s*(span-1.45-bay*.21)
        cover(edge-.44,edge+.44,bay===2 ? 0xb9aca0 : 0xac7961,.024)
      }
      for (const t of sides) {
        if (!rear && t<0) continue
        f.box(steel,s*run/2,top-rise/2,t*span,sheet,.154,.092,-s*angle)
      }
    }
  }

  block.box(lime,0,(eave-.41)/2,0,w,eave+.41,depth)
  for (const s of sides) {
    const flank = block.at(s*w/2,0,0,s*Math.PI/2)
    plaster(flank,0xb4ad99,depth,eave,[-.31*depth,-.068*depth,.32*depth])
    flank.box(0x6e5546,0,eave-.04,.033,depth+.27,.175,.158)
  }
  for (let i=0;i<4;i++) {
    const bay = block.at((i-1.5)*pitch,0,0)
    roof(bay,pitch,depth,eave,rise,i)
    const face = bay.at(0,0,depth/2), x = pitch/2
    const tint = plasterPaint[i]
    const windowY = 2.43
    quad(face,tint,[5,windowY,.691,.406],[-x,-.4,.022,-x,-.4],[x,-.4,.022,x,-.4],
      [x,eave,.022,x,eave],[-x,eave,.022,-x,eave])
    quad(face,tint,[5,windowY,.691,.406],[-x,eave,.022,-x,eave],[x,eave,.022,x,eave],
      [.001,eave+rise,.022,.001,eave+rise],[-.001,eave+rise,.022,-.001,eave+rise])
    quad(face,0x96907f,[3,0,0,0],[-x,-.4,.036,-x,-.4],[x,-.4,.036,x,-.4],
      [x,.18,.036,x,.18],[-x,.18,.036,-x,.18])
    face.box(0x5a675e,0,windowY,.047,1.47,.869,.124)
    face.box(0x243130,0,windowY,.104,1.30,.72,.056)
    glass(face.at(0,windowY,.153),1.3,.72,0,true)
    face.box(0x8f9581,0,windowY,.173,.061,.746,.064)
    face.box(steel,0,windowY-.437,.113,1.55,.082,.237)
    // The dark lower recesses sit below the joins between the gables.
    if (i>0) {
      const door = face.at(-x,0,0)
      door.box(0x52463b,0,.943,.049,1.05,1.94,.126)
      door.box(0x62483c,0,.902,.126,.874,1.82,.074)
      quad(door,0x785448,[6,1.86,0,0],[-.433,0,.186,0,0],[.433,0,.186,.866,0],
        [.433,1.8,.186,.866,1.8],[-.433,1.8,.186,0,1.8])
      quad(door,0xb9a58c,[5,0,.09,0],[-.27,1.87,.04,-.28,-1.1],[.26,1.87,.04,.28,-1.1],
        [.34,eave,.04,.28,0],[-.33,eave,.04,-.28,0])
      door.box(0x564740,.301,.91,.206,.072,.152,.044)
    }
  }

  // The approach from the grid sees this older rendered wall. The light
  // repairs and streaks below the rusty sheets follow the 2012 rear view.
  const high = 3.22
  cross.box(0xb7b1a5,0,(high-.41)/2,0,back,high+.41,w)
  roof(cross,back,w,high,.87,-1)
  const rear = cross.at(back/2,0,0,Math.PI/2)
  plaster(rear,0xb3ada0,w,high,[-.41*w,-.16*w,-.105*w,.13*w,.3*w])
  rear.box(0x6e5145,0,high-.031,.052,w+.29,.183,.165)
  for (const s of sides) plaster(cross.at(0,0,s*w/2,s>0 ? 0 : Math.PI),0xa29e94,back,high)
  for (const [center,width,low,tint] of [
    [-.42,1.47,1.72,0xc0b8aa],[.13,2.2,1.47,0xbcb9b1],[.39,1.67,.89,0xb1b0aa],
  ]) {
    const a = center*w-width/2, b = a+width
    quad(rear,tint,[4,.0,.09,.06],[a+.088,low,.045,-width/2,low-high],[b-.044,low+.108,.045,width/2,low-high],
      [b,high,.045,width/2,0],[a,high,.045,-width/2,0])
  }
  finish('Sæból 1 · four barn gables')
}
