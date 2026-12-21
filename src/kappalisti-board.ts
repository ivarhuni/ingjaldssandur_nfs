import * as T from 'three'
import { parcel } from './christmas-world-sites'
import { FarmKit } from './farm-kit'
import type { FieldContext } from './field'
import { driverPortrait } from './driver-art'
import { tr } from './i18n'
import { ladder, readLadder, rivalDriver, rungs, type Ladder, type Rung } from './kappalisti'

// The same chalk strokes appear on the porch, in the close-up at the end
// and under the player's fingers. Coordinates are in a 700 × 840 slate.
export const chalk=['','#e1ffff','#ffcb4e','#a9bbff','#add9f7','#dfadff','#82eabb','#fff395','#ffaf6d']
export const boardTitle=()=>tr("Racers’ List",'Kappalistinn')
export const rivalName=(n:Rung)=>n===1?tr('The Ghost','Draugurinn'):
  ladder[n].drivers.map(id=>rivalDriver(id).name).join(tr(' and ',' og '))
const cream='#fffbe4'
const stroke=(d:string,colour=cream,width=4,extra='')=>
  `<path d="${d}" stroke="${colour}" stroke-width="${width}" fill="none" ${extra}/>`
const ring=(x:number,y:number,r:number,c=cream)=>
  `<circle cx="${x}" cy="${y}" r="${r}" stroke="${c}" stroke-width="4" fill="#132b2d"/>`

// A child draws a bent roof and two heads, one a little taller than the other.
export const familySketch=stroke('M5 52 8 28 29 25 41 9 80 7 93 24 114 28 117 50 100 53 96 45 85 42 79 52 39 54 32 45 19 45 16 56Z M33 28 90 26 M52 26v-5m14 4v-7','#ff886d',3)+
  ring(26,52,9)+ring(89,51,9)+ring(51,18,4)+ring(68,16,5)
export const goldStar=`<path d="m40 4 9 23 27 2-20 17 6 26-22-14-24 13 8-25L4 28l26-2Z" fill="#ffc132" stroke="#ffe788" stroke-width="4"/>
  ${stroke('M19 31 31 30 39 13M25 58l4-11','#fff7bf',3)}`
const tick=stroke('M5 40 25 65Q40 34 72 9','#9affcd',12)+stroke('M4 38 26 61 68 10',cream,3)
const wheels=(rear=12,front=12,colour=cream)=>
  ring(28,52,rear,colour)+ring(106,52,front,colour)+ring(28,52,rear*.35,colour)+ring(106,52,front*.35,colour)
export const motorSketch=(n:Rung)=>{
  const c=chalk[n]
  if(n>=7)return stroke('M8 29Q27 18 49 31L43 6 19 6 22 26M14 4 50 4M49 25 114 26 115 41 95 46 45 50M90 24 89 8 96 6M28 13 28 24M67 43 70 32M80 43 82 32',c,4)+wheels(21,14,c)
  if(n===4)return stroke('M15 21 42 21 68 38 87 12 102 12 108 25 86 26 80 49 61 54 29 51 45 28M93 22 106 50M79 12 69 5M59 31 68 20 83 21',c,4)+wheels(16,16,c)
  const roof=n===6?'M8 49 10 11 79 13 96 30':n===5?'M8 49 7 22 37 9 75 11 96 30':'M8 49 7 31 23 27 43 11 77 13 96 30'
  return stroke(roof+' 123 33 128 50 9 52 M16 31 95 30 M58 15 57 29 M121 40 128 40',c,4)+
    (n===2?stroke('M14 29 14 20M2 20 27 19',c):'')+wheels(12,12,c)
}
const face=(id:string,x:number,y:number,size:number)=>driverPortrait(id).replace('<svg ',`<svg x="${x}" y="${y}" width="${size}" height="${size}" `)
const row=(n:Rung,marks:Ladder,earned?:Rung)=>{
  const colour=chalk[n], name=rivalName(n), pair=n===7
  const racers=n===1?`<g transform="translate(25 16) scale(.94)">${motorSketch(1)}</g>`:
    ladder[n].drivers.map((id,i)=>face(id,pair?23+52*i:43,4,87)).join('')
  const cars=n===1?(marks[1]?familySketch:''):motorSketch(n)
  // Stamp the chalk on this row itself. A separate badge in screen
  // coordinates briefly makes a finish look like two earned ticks.
  const stamp=(icon:string)=>earned===n?`<g class="fresh-chalk">${icon}</g>`:icon
  const won=marks[n]==='gold'
  const award=marks[n]?`<g transform="translate(575 17) scale(.82)">${won?tick:stamp(tick)}</g>`+
    (won?`<g transform="translate(618 6) scale(.88)">${stamp(goldStar)}</g>`:''):''
  return `<g transform="translate(0 ${15+(n-1)*97})">
    ${stroke(`M13 93Q200 ${88+n} 676 91`,'#b6d9c576',2)}
    ${racers}
    <text x="183" y="60" fill="${cream}" font-family="Barlow Condensed, sans-serif" font-weight="800" font-style="italic"
      font-size="${name.length>14?29:34}" textLength="${Math.min(244,name.length*16)}" lengthAdjust="spacingAndGlyphs">${name}</text>
    <g transform="translate(444 15) scale(.9)">${cars}</g>${award}
  </g>`
}
export function boardArt(marks:Ladder,earned?:Rung) {
  // Dry chalk left in the tooth of the slate, always the same on replay.
  const grain=Array.from({length:250},(_,i)=>{
    const x=(71*i+252*i*i)%697, y=37*i%831
    return `M${x} ${y}l${3+i%15} -1`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 840" width="1400" height="1680"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <defs><radialGradient id="slate" cx=".34" cy=".4" r=".7"><stop stop-color="#315656"/><stop offset="1" stop-color="#122a30"/></radialGradient></defs>
    <path fill="url(#slate)" d="M0 0H700V840H0Z"/>
    ${stroke(grain,'#cee2d207',2)}
    ${rungs.map(n=>row(n,marks,earned)).join('')}
    <g transform="translate(292 786) scale(.8)">${familySketch}</g>
    ${stroke('M159 814L264 811m-9-6 11 7-9 8M409 811l102 1m-93-8-11 7 10 10','#fff2cc9a',3)}
  </svg>`
}

// Local +Z faces the yard. Place the centre at hand height, e.g. y = 1.27.
// The front is one atlas. Marks can be updated for a scene without rebuilding
// the frame. Loading an older atlas late must never erase a newer tick.
export function chalkboard(marks=readLadder()) {
  const root=new T.Group()
  root.name='Kappalistinn'
  const wood=new T.MeshStandardMaterial({color:0x92552e,roughness:.85})
  const part=(w:number,h:number,d:number,x:number,y:number,z:number,material:T.Material)=>{
    const m=new T.Mesh(new T.BoxGeometry(w,h,d),material)
    m.position.set(x,y,z)
    root.add(m)
  }
  const surface=new T.MeshBasicMaterial({color:0x183631})
  part(1.6,1.92,.045,0,0,0,surface)
  for(const side of [-1,1]) {
    part(.085,2.08,.096,.841*side,0,0,wood)
    part(1.6,.08,.096,0,side,0,wood)
  }
  part(1.7,.04,.17,0,-.975,.071,wood)
  part(.094,.018,.018,.39,-.944,.1,new T.MeshStandardMaterial({color:cream}))
  part(.076,.018,.018,.24,-.944,.1,new T.MeshStandardMaterial({color:0xffce44}))
  let version=0
  const redraw=(progress:Ladder)=>{
    if(typeof Image==='undefined')return
    const rev=++version
    new T.TextureLoader().load('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(boardArt(progress)),texture=>{
      if(rev!==version){texture.dispose();return}
      texture.colorSpace=T.SRGBColorSpace
      surface.map?.dispose()
      surface.map=texture
      surface.color.set(0xffffff)
      surface.needsUpdate=true
    })
  }
  surface.addEventListener('dispose',()=>{version++})
  redraw(marks)
  return {root,redraw}
}

// Mount below the tall north window beside the door. Use the same parcel
// and raised floor as the hall, even when a scene changes the map origin.
export function porchBoard(ctx:Pick<FieldContext,'ground'|'track'|'light'|'root'>,marks=readLadder()) {
  const {p,d}=parcel(new FarmKit(ctx.ground,ctx.light),ctx,'vonarland')
  const board=chalkboard(marks)
  board.root.position.copy(p.point(2.05,1.18,d/2+.115))
  board.root.rotation.y=p.yaw
  board.root.scale.setScalar(.81)
  ctx.root.add(board.root)
  return board
}
