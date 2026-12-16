import { tr } from './i18n'

export const title = 'Need For Speed: Ingjaldssandur'

// The enamel plates and the menu share a 64-unit cap height. Flat shoulders,
// inset counters and the cut corners of the route shield carry across both.
export const glyph: Record<string,string> = {
  N:'M0 64V0H17L40 34V0H57V64H40L17 30V64Z',
  E:'M0 64V0H50L47 14H18V25H45L42 38H18V50H50L47 64Z',
  D:'M0 64V0H39L55 12Q58 15 58 21V45Q58 51 54 54L40 64ZM18 50H32L40 44V20L32 14H18Z',
  F:'M0 64V0H50L47 15H18V27H44L41 41H18V64Z',
  O:'M0 47V17Q0 13 4 10L17 0H42L55 10Q59 13 59 17V47Q59 51 55 54L42 64H17L4 54Q0 51 0 47ZM18 44L25 50H34L41 44V20L34 14H25L18 20Z',
  R:'M0 64V0H42L55 10Q58 13 58 17V30L45 42L61 64H40L26 44H18V64ZM18 30H34L40 25V19L34 14H18Z',
  S:'M0 64L3 49H36V41L10 36L1 27V12L16 0H55L52 15H20V23L46 28L55 37V52L40 64Z',
  P:'M0 64V0H42L55 10Q58 13 58 17V29Q58 33 55 36L42 46H18V64ZM18 32H34L40 27V19L34 14H18Z',
  ':':'M0 8H19V25H0ZM0 43H19V60H0Z',
  I:'M0 0H19V64H0Z',
  G:'M0 48V16Q0 13 4 10L17 0H57L54 14H25L18 20V44L25 50H40V39H30L33 26H58V64H17L4 54Q0 51 0 48Z',
  J:'M0 40H18V46L23 50H30L36 45V0H54V51L38 64H14L0 53Z',
  A:'M0 64L14 8L25 0H47L62 64H43L41 53H21L19 64ZM24 40H38L33 15H30Z',
  L:'M0 0H18V49H48L45 64H0Z',
  U:'M0 0H18V44L25 50H34L41 44V0H59V48Q59 51 55 54L42 64H17L4 54Q0 51 0 48Z',
  6:'M0 52V14L13 0H44V13H20L15 18V25H35L45 35V53L34 64H12ZM15 38V49L18 52H27L30 49V40L28 38Z',
  2:'M0 64V40L30 23V16L27 13H0V0H34L45 11V30L15 47V51H45V64Z',
  4:'M0 52V39L17 0H32L16 39H30V22H44V39H49V52H44V64H30V52Z',
}

type Print = { d:string, fill:string, x:number, y:number, sx:number, sy:number }
const widths: Record<string,number> = { I:19, J:54, E:50, F:50, L:48, S:55, A:62, R:61, ':':19, 6:45, 2:45, 4:49 }
const rake = Math.tan(9*Math.PI/180)

function letters(text:string,x:number,y:number,w:number,h:number,fill:string):Print[] {
  const tracking=6
  const widthsAtSize=[...text].map(ch=>widths[ch]??58)
  const sx=w/(widthsAtSize.reduce((sum,n)=>sum+n+tracking,0)-tracking)
  return [...text].map((ch,i)=>{
    const mark={d:glyph[ch],x,y,sx,sy:h/64,fill}
    x+=(widthsAtSize[i]+tracking)*sx
    return mark
  })
}

const white='#f8fcff', red='#ff542b', navy='#061120'
const plates:Print[]=[
  {d:'M11 0H101Q112 0 112 11V86Q112 97 101 97H11Q0 97 0 86V11Q0 0 11 0Z',x:0,y:11,sx:1,sy:1,fill:white},
  {d:'M7 7H105V90H7ZM11 11V86H101V11Z',x:0,y:11,sx:1,sy:1,fill:navy},
  ...letters('624',16,31,80,57,navy),
  ...letters('NEED',131,9,207,100,white),
  ...letters('FOR',359,28,127,81,white),
  ...letters('SPEED:',505,9,302,100,white),
  ...letters('INGJALDSSANDUR',0,122,814,129,red),
]

// Paths only. The same SVG also decodes in an Image without page styles,
// font loading, fragment identifiers or external resources.
export const logo = `<svg xmlns="http://www.w3.org/2000/svg" class="wordmark" width="860" height="260" viewBox="0 0 860 260" fill-rule="evenodd" aria-label="${title}" role="img">
  <title>${title}</title>
  <g transform="translate(43 0) skewX(-9)">
    ${plates.map(p=>`<path transform="translate(${p.x} ${p.y}) scale(${p.sx} ${p.sy})" fill="${p.fill}" d="${p.d}"/>`).join('')}
  </g></svg>`

function paint(ctx:CanvasRenderingContext2D,marks:Print[]) {
  for (const p of marks) {
    ctx.save()
    ctx.translate(p.x,p.y)
    ctx.scale(p.sx,p.sy)
    ctx.fillStyle=p.fill
    ctx.fill(new Path2D(p.d),'evenodd')
    ctx.restore()
  }
}

export function paintLogo(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number) {
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(w/860,h/260)
  ctx.transform(1,0,-rake,1,43,0)
  paint(ctx,plates)
  ctx.restore()
}

// Keep the slanted cap line inside each reserved part of the texture atlas.
export function paintWord(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,w:number,h:number,color:string) {
  ctx.save()
  ctx.transform(1,0,-rake,1,x+h*rake,y)
  paint(ctx,letters(text,0,0,w-h*rake,h,color))
  ctx.restore()
}

export const flag = () => `<svg class="iceland" role="img" aria-label="${tr('Iceland','Ísland')}" viewBox="0 0 25 18">
 <path fill="#0956ab" d="M0 0h25v18H0z"/><path stroke="white" stroke-width="4" d="M9 0v18M0 9h25"/><path stroke="#ec2440" stroke-width="2" d="M9 0v18M0 9h25"/></svg>`
