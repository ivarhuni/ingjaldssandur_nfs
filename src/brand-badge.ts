import type { Car } from './types'
import { glyph } from './wordmark'

// Original enamel drawings in a 168 × 110 frame. The garage and the
// baked vehicle graphics use exactly the same silhouettes and lettering.
type Layer = { d:string, fill:string, x?:number, y?:number, sx?:number, sy?:number, rake?:number }
const ink = '#081523', white = '#f9fdff', silver = '#bccedb', scarlet = '#f12330'
function oval(rx:number, ry:number, fill:string):Layer {
  return { fill, d:`M${84-rx} 55a${rx} ${ry} 0 1 0 ${2*rx} 0a${rx} ${ry} 0 1 0 ${-2*rx} 0` }
}
function lettering(word:string, x:number, y:number, width:number, height:number, rake=0):Layer[] {
  const sx = width / (word.length * 68 - 8)
  return [...word].map((ch,i)=>({
    d:ch==='V' ? 'M0 0H19L30 43L41 0H60L40 64H20Z' : glyph[ch],
    fill:white, x:x+i*68*sx, y, sx, sy:height/64, rake,
  }))
}
function ironMark():Layer[] {
  const serif:Record<string,string> = {
    V:'M0 0H32V10H25L34 42L46 10H39V0H61V10H55L35 64H22L5 10H0Z',
    O:'M0 32C0 -12 63 -12 63 32C63 76 0 76 0 32ZM21 32C21 63 42 63 42 32C42 1 21 1 21 32Z',
    L:'M0 0H36V10H28V53H44L48 38H55V64H0V53H7V10H0Z',
  }
  return [...'VOLVO'].map((ch,i)=>({d:serif[ch],fill:white,x:49+i*14,y:48,sx:.22,sy:.22}))
}
function star(x:number, y:number, w:number, h:number):Layer {
  return {fill:white, x, y, sx:w, sy:h, d:'M-1 0Q-.21 -.08 -.16 -.21L0 -1L.16 -.21Q.21 -.08 1 0Q.21 .08 .16 .21L0 1L-.16 .21Q-.21 .08 -1 0Z'}
}
const drawings:Record<string,Layer[]> = {
  Mazda:[
    oval(66,54,ink), oval(63,51,white), oval(53,41,ink),
    {fill:white,d:'M32 28Q56 39 70 44Q78 47 84 61Q90 47 98 44Q112 39 136 28L138 43Q92 55 84 82Q76 55 30 43Z'},
    {fill:silver,d:'M30 42Q73 55 84 82Q95 55 138 42L137 39Q92 52 84 71Q76 52 31 39Z'},
  ],
  Volvo:[
    oval(52,52,ink), oval(49,49,white), oval(37,37,ink),
    {fill:white,d:'M109 5H135V31L126 22L119 29L111 21L118 14Z'},
    {fill:'#18376e',d:'M46 45H122V65H46Z'}, ...ironMark(),
  ],
  Mitsubishi:[
    {fill:ink,d:'M84 0L106 38L89 68H125L147 106H102L84 76L66 106H21L43 68H79L62 38Z'},
    {fill:white,d:'M84 3L104 38L84 72L64 38ZM84 70H124L144 104H103L84 72L65 104H24L44 70Z'},
    {fill:scarlet,d:'M84 8L102 39L84 71L66 39ZM84 71L65 102H28L46 71ZM84 71H122L140 102H103Z'},
  ],
  Subaru:[
    oval(83,42,ink), oval(80,39,white), oval(73,33,'#064da2'),
    star(60,47,43,24), star(124,47,20,12), star(105,61,18,11),
    star(137,61,14,10), star(83,74,19,13), star(118,74,16,10),
  ],
  Toyota:[
    oval(81,52,ink), oval(78,49,white), oval(67,43,ink), oval(21,41,white), oval(13,30,ink),
    {fill:white,d:'M26 25C26 65 142 65 142 25L129 22C125 49 43 49 39 22Z'},
  ],
  'Land Rover':[
    oval(83,49,ink), oval(81,47,'#f2e3b8'), oval(75,41,'#00613c'),
    ...lettering('LAND',44,28,81,24,-14), ...lettering('ROVER',41,57,100,24,-14),
    {fill:white,d:'M126 36H145L143 42L124 48L135 42H124ZM39 61L29 67H37L35 73H20L22 67Z'},
  ],
  'Massey Ferguson':[
    {fill:ink,d:'M21 0H147L122 32H168L109 110L84 82L59 110L0 32H46Z'},
    {fill:white,d:'M25 2H143L117 34H164L109 108L84 78L59 108L4 34H51Z'},
    {fill:'#dc1127',d:'M30 5H138L113 37H159L109 105L84 73L59 105L9 37H55ZM48 14L66 37H102L120 14ZM27 46L59 89L78 65L62 46ZM141 46H106L90 65L109 89ZM74 46L84 58L94 46Z'},
  ],
  // A snow ridge and breaking wave over the same enamel as the nose badge.
  Sandur:[
    {fill:ink,d:'M9 20L35 2H133L159 20V73L120 106H48L9 73Z'},
    {fill:silver,d:'M15 23L37 8H131L153 23V70L118 100H50L15 70Z'},
    {fill:'#053e53',d:'M22 26L39 15H129L146 26V67L115 93H53L22 67Z'},
    {fill:'#ff812b',d:'M95 42A15 15 0 1 0 125 42A15 15 0 1 0 95 42Z'},
    {fill:white,d:'M27 63L72 21L95 48L106 37L133 63H115L106 54L94 63L72 39L60 50L72 48L63 61Z'},
    {fill:'#37d6ed',d:'M31 68Q53 59 81 68Q109 78 139 60Q116 88 81 78Q58 71 44 80Z'},
    {fill:white,d:'M55 84Q68 77 87 84Q101 88 118 81L111 88H60Z'},
  ],
  Eldur:[
    {fill:ink,d:'M83 1L149 17L135 69L84 109L33 69L19 17Z'},
    {fill:'#ff5c22',d:'M85 8L141 22L129 65L84 102L39 65L27 22L57 15L49 46L69 34Z'},
    {fill:white,d:'M76 23H127L117 39H83L77 48H106L96 62H69L65 69H96L84 86H38Z'},
  ],
}

// A mod or future make without artwork can still drive and open Hlaða.
const layers=(car:Car)=>Object.hasOwn(drawings,car.make)?drawings[car.make]:[]

export function brandBadge(car:Car) {
  const paths = layers(car).map(({d,fill,x=0,y=0,sx=1,sy=1,rake=0})=>
    `<path d="${d}" fill="${fill}" transform="translate(${x} ${y}) skewX(${rake}) scale(${sx} ${sy})"/>`).join('')
  return `<svg class="brand-badge" xmlns="http://www.w3.org/2000/svg" width="56" height="38" viewBox="0 0 168 110" fill-rule="evenodd" aria-hidden="true">${paths}</svg>`
}

export function paintBrand(ctx:CanvasRenderingContext2D,car:Car,x:number,y:number,w:number,h:number) {
  ctx.clearRect(x,y,w,h)
  for (const layer of layers(car)) {
    ctx.save()
    ctx.translate(x,y)
    ctx.scale(w/168,h/110)
    ctx.translate(layer.x??0,layer.y??0)
    if (layer.rake) ctx.transform(1,0,Math.tan(layer.rake*Math.PI/180),1,0,0)
    ctx.scale(layer.sx??1,layer.sy??1)
    ctx.fillStyle=layer.fill
    ctx.fill(new Path2D(layer.d),'evenodd')
    ctx.restore()
  }
}
