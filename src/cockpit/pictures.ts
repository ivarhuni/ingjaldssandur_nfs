import { face, type Paint } from './prints'
import type { Sign } from './signals'

// The pictures on the lamps and the faces of the dials, painted once.

const tau=2*Math.PI
type G=CanvasRenderingContext2D

const flame='M12 1C13 6 19 9 19 15A7 7.4 0 0 1 5 15C5 11 8 10 9 6C10 8 11 8.6 12 9.4C12.8 6.6 12.6 3.6 12 1Z', arrow='M13 3L2 12L13 21V15.4H22V8.6H13Z'
const inks:Partial<Record<Sign,string>>={ rocket:'#ff2a1c', shield:'#35dcff', flame:'#2fc8ff', skid:'#ffb21c', drop:'#5fb4ff', beam:'#46f07c', crown:'#ffd02e', flag:'#ffffff', left:'#3dff74', right:'#3dff74', brake:'#ff3020', shift:'#ff2a1c' }

/** One warning lamp: a bright picture on dark glass. */
export const lampPicture=(sign:Sign):Paint=>(g,w,h)=>{
  g.fillStyle='#050607'; g.fillRect(-4,-4,w+8,h+8)
  const s=w/24*.86
  g.translate(w*.07,h*.07); g.scale(s,s)
  drawSign(g,sign)
}

/** The picture itself, 24 wide and high. */
export function drawSign(g:G, sign:Sign, ink=inks[sign] ?? '#fff') {
  g.fillStyle=g.strokeStyle=ink
  g.lineCap=g.lineJoin='round'
  const fill=(d:string)=>g.fill(new Path2D(d)), line=(d:string,wide:number)=>{ g.lineWidth=wide; g.stroke(new Path2D(d)) }
  if (sign==='rocket') { fill('M12 0C16.4 3.4 18 8 17.4 13.6L21 18V23L15.6 19.6H8.4L3 23V18L6.6 13.6C6 8 7.6 3.4 12 0Z'); g.fillStyle='#fff'; g.beginPath(); g.arc(12,9,2.7,0,tau); g.fill(); g.fillStyle='#ffc22e'; fill('M9.4 21H14.6L12 25Z') }
  else if (sign==='shield') { fill('M12 0L22 3.4V11C22 17.6 18 22 12 24.4C6 22 2 17.6 2 11V3.4Z'); g.strokeStyle='#04222c'; line('M7 11.6L11 15.6L17.4 7.6',3) }
  else if (sign==='flame') { fill(flame); g.fillStyle='#eaffff'; fill('M12.2 11C12.8 13.6 15.4 14.6 15.4 17.6A3.4 3.6 0 0 1 8.6 17.6C8.6 15.2 11.4 14.6 12.2 11Z') }
  else if (sign==='skid') { fill('M6.6 1H17.4L19.8 7H21V13H18.4V15H15.6V13H8.4V15H5.6V13H3V7H4.2Z'); g.fillStyle='#050607'; fill('M8 3H16L17.4 7H6.6Z'); line('M7 17.4C4 19.4 10 21.4 7 24',2.2); line('M17 17.4C14 19.4 20 21.4 17 24',2.2) }
  else if (sign==='drop') { fill('M12 0C17 7 20.4 11 20.4 15.6A8.4 8.4 0 0 1 3.6 15.6C3.6 11 7 7 12 0Z'); g.strokeStyle='#e8f6ff'; line('M7.4 16.4A5 5 0 0 0 11 20.6',2) }
  else if (sign==='beam') { fill('M12 3.4C20 3.4 23.4 7.6 23.4 12C23.4 16.4 20 20.6 12 20.6C10 16 10 8 12 3.4Z'); for (let i=0;i<5;i++) line('M8 '+(4.4+i*3.8)+'L0.8 '+(5.8+i*3.8),1.8) }
  else if (sign==='crown') { fill('M0.6 6L7 12L12 2L17 12L23.4 6L21 20.6H3Z'); g.fillStyle='#fff6c8'; for (const x of [6.4,12,17.6]) { g.beginPath(); g.arc(x,17,1.6,0,tau); g.fill() } }
  else if (sign==='flag') { g.fillRect(1.4,1,2.2,23); for (let i=0;i<5;i++) for (let j=0;j<4;j++) { g.fillStyle=(i+j)%2 ? '#101214' : '#ffffff'; g.fillRect(3.6+i*4,1+j*3.8,4,3.8) } }
  else if (sign==='left' || sign==='right') { if (sign==='right') { g.translate(24,0); g.scale(-1,1) } fill(arrow) }
  else if (sign==='brake') { g.beginPath(); g.arc(12,12,10,0,tau); g.lineWidth=2.6; g.stroke(); g.fillRect(10.5,5.6,3,8.2); g.beginPath(); g.arc(12,17,1.8,0,tau); g.fill() }
  else { g.beginPath(); g.arc(12,12,10,0,tau); g.fill() }
}

export interface Hand {
  /** The ground of a dial, its marks and its red end. */
  ground:string, ink:string, hot:string
  font:string
  /** Fine lines, broad bars or blocks as on a tractor. */
  marks:'fine'|'bold'|'field'
  /** A tortoise stands where it is slow, a hare where it is fast. */
  animals?:boolean
  /** A thin ring inside the marks. */
  halo?:string
}
export interface Scale { top:number, step:number, parts:number, hot?:number, name?:string, label?:(v:number)=>string, picture?:'fuel'|'flame'|'warm'|'skid'|'fan' }

/** Three quarters of a round, from the lower left over the head to the lower right. */
export const sweepFrom=.75*Math.PI, sweepOver=1.5*Math.PI

export const dialPicture=(k:Hand, s:Scale):Paint=>(g,w)=>{
  const R=w/2, at=(v:number)=>sweepFrom+sweepOver*v, spot=(a:number,r:number):[number,number]=>[R+Math.cos(a)*R*r,R+Math.sin(a)*R*r]
  const pale=k.ground>'#8', small=w<260
  g.fillStyle=k.ground; g.fillRect(-4,-4,w+8,w+8)
  // The ground is a little lighter in the middle, and turned: fine rings catch the light.
  const wash=g.createRadialGradient(R,R*.82,0,R,R,R)
  wash.addColorStop(0,pale ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.10)'); wash.addColorStop(.6,'rgba(255,255,255,0)'); wash.addColorStop(1,pale ? 'rgba(60,40,10,.28)' : 'rgba(0,0,0,.55)')
  g.fillStyle=wash; g.fillRect(-4,-4,w+8,w+8)
  g.lineWidth=1; g.strokeStyle=pale ? 'rgba(0,0,0,.035)' : 'rgba(255,255,255,.030)'
  for (let r=6;r<R*.52;r+=4) { g.beginPath(); g.arc(R,R,r,0,tau); g.stroke() }
  if (k.halo) { g.lineWidth=R*.018; g.strokeStyle=k.halo; g.beginPath(); g.arc(R,R,R*(small ? .50 : .43),sweepFrom,sweepFrom+sweepOver); g.stroke() }
  // The hot end.
  if (s.hot!==undefined) { g.lineWidth=R*(k.marks==='field' ? .15 : .06); g.strokeStyle=k.hot; g.beginPath(); g.arc(R,R,R*(k.marks==='field' ? .84 : .905),at(s.hot/s.top),at(1)); g.stroke() }
  if (k.marks==='field') {
    // Fields of colour: slow, brisk, fast.
    g.lineWidth=R*.15
    for (const [a,b,c] of [[0,.36,'#3f9a4b'],[.36,s.hot===undefined ? .72 : s.hot/s.top,'#e8b52c'],...(s.hot===undefined ? [[.72,1,'#d8412c']] : [])] as [number,number,string][]) { g.strokeStyle=c; g.beginPath(); g.arc(R,R,R*.84,at(a),at(b)); g.stroke() }
  }
  const count=Math.round(s.top/s.step), all=count*s.parts, bold=k.marks!=='fine'
  g.lineCap='butt'
  for (let i=0;i<=all;i++) {
    const v=i/all, long=i%s.parts===0, a=at(v), red=s.hot!==undefined && v*s.top>=s.hot-1e-6
    g.strokeStyle=red && k.marks!=='field' ? k.hot : k.ink
    g.lineWidth=R*(long ? (bold ? .042 : .026) : .013)
    g.beginPath(); g.moveTo(...spot(a,.945)); g.lineTo(...spot(a,long ? (bold ? .77 : .80) : .87)); g.stroke()
  }
  g.textAlign='center'; g.textBaseline='middle'
  if (s.label) for (let i=0;i<=count;i++) {
    const v=i*s.step, text=s.label(v)
    if (!text) continue
    g.fillStyle=s.hot!==undefined && v>=s.hot-1e-6 && k.marks!=='field' ? k.hot : k.ink
    g.font=k.font.replace('$',String(Math.round(R*(small ? .27 : bold ? .215 : .185)))) 
    g.fillText(text,...spot(at(i/count),k.marks==='field' ? .60 : .625))
  }
  if (s.name) { g.fillStyle=k.ink; g.globalAlpha=.72; g.font='600 '+Math.round(R*.11)+'px '+face; g.fillText(s.name,R,R*1.40); g.globalAlpha=1 }
  if (k.animals && !small && s.name==='km/h') {
    g.fillStyle=k.ink
    const put=(d:string,a:number,size:number)=>{ const [x,y]=spot(a,.33); g.save(); g.translate(x-size*12,y-size*12); g.scale(size,size); g.fill(new Path2D(d)); g.restore() }
    put('M3 15C3 9 8 6 12.6 6C17 6 20 9.4 20.4 14L23 12.2C24.6 12.4 24.6 15 23 15.6L20.6 16.4L19 20H16.4L16 17.4H8L7.4 20H4.8L4.4 17.2L1.4 17Z',at(.10),R*.0125)
    put('M1.6 17C3.4 13 7 11.4 11 11.4C13 11.4 15 11 16.4 9.6L13.8 3C15.4 2.6 17.4 5.4 18.2 8.2L18.4 2.6C20 3.2 20.4 6.4 20 9L23.4 11.6C23.2 13.4 20.6 13.8 18.6 13.6L19.4 18.6H16.8L15 15.6L9 15.8L6.6 19.4L2.8 20.4L5 17Z',at(.90),R*.0135)
  }
  if (s.picture==='skid' || s.picture==='fan') {
    g.save(); g.translate(R,R*1.52)
    if (s.picture==='skid') { g.scale(R*.018,R*.018); g.translate(-12,-12); drawSign(g,'skid',k.ink) }
    else { g.fillStyle=k.ink; for (let i=0;i<5;i++) { g.rotate(tau/5); g.beginPath(); g.ellipse(R*.05,-R*.13,R*.055,R*.10,.6,0,tau); g.fill() } }
    g.restore()
  } else if (s.picture) {
    g.save(); g.translate(R-R*.24,R*1.28); g.scale(R*.02,R*.02); g.fillStyle=s.picture==='flame' ? '#36c6ff' : k.ink
    g.fill(new Path2D(s.picture==='flame' ? flame : s.picture==='fuel' ? 'M4 2H14V11H16V17A1.4 1.4 0 0 0 18.8 17V9L16.4 6.4L17.8 5L21 8.4V17.4A3.6 3.6 0 0 1 13.8 17.4V13V22H4ZM6 4.4V9H12V4.4Z' : 'M10 2A2.4 2.4 0 0 1 14 2V13A5 5 0 1 1 10 13ZM17 4H21V6H17ZM17 8H21V10H17Z'))
    g.restore()
  }
}
