import * as T from 'three'
import { driverPortrait } from './driver-art'
import { storyPortrait } from './story-portraits'
import { tr } from './i18n'

export type Clue=1|2|3|4|5

// The same uneven crayon strokes on the paper, on the page, and in the
// flashback in the cellar. The first cup has a crooked ear.
const drawing=[
  ['#fec654','M8 16L36 14Q34 38 23 37Q12 37 8 16Z'],
  ['none','M10 20Q-1 15 3 26L14 31 M35 21Q41 10 42 23Q43 30 32 30 M22 37L23 45 M14 46L30 44'],
  ['none','M43 34L62 30M54 24L62 30L55 38'],
  ['#8db95e','M66 44Q77 11 94 15Q111 17 117 43Z'],
  ['#a86b44','M81 44L82 30Q90 23 99 30L100 44Z'],
  ['none','M86 35L87 36 M96 29L96 43 M74 43L108 45'],
] as const
const crayon='#263b55',paper='#fff3d6'
/** A4 and A5 share the same 24 × 16 cm picture, front towards +z. */
export function clueNote() {
  const page=typeof document==='undefined'?undefined:document.createElement('canvas')
  const c=page?.getContext('2d')
  if(!page||!c)return new T.Mesh(new T.PlaneGeometry(.24,.16),new T.MeshBasicMaterial({color:paper,side:T.DoubleSide}))
  page.width=600;page.height=400
  c.scale(5,5)
  c.fillStyle=paper;c.fillRect(0,0,120,80)
  c.strokeStyle='#e9d2ab';c.lineWidth=.45
  for(let y=6;y<80;y+=8){c.beginPath();c.moveTo(0,y);c.lineTo(120,y);c.stroke()}
  c.translate(0,9)
  c.lineWidth=2.7;c.lineJoin='round';c.lineCap='round'
  for(const [ink,d] of drawing) {
    const p=new Path2D(d)
    if(ink!=='none'){c.fillStyle=ink;c.fill(p)}
    c.strokeStyle=crayon;c.stroke(p)
    c.save();c.translate(.86,.4);c.globalAlpha=.35;c.stroke(p);c.restore()
  }
  const map=new T.CanvasTexture(page)
  map.colorSpace=T.SRGBColorSpace
  const mesh=new T.Mesh(new T.PlaneGeometry(.24,.16),new T.MeshBasicMaterial({map,side:T.DoubleSide}))
  mesh.name='Bikar, ör og lítil hurð í hól'
  return mesh
}

const scraps=[
  '<path fill="white" d="M24 11Q48 4 74 22L64 74L49 68L42 75L26 67L10 71Z"/><path fill="#2889cb" d="M42 35C22 6 15 46 35 42C7 52 39 70 42 50C52 73 72 38 51 42C73 21 38 13 42 35Z"/><circle fill="#ffd562" cx="42" cy="42" r="6"/>',
  '<circle fill="#f49826" cx="42" cy="68" r="8"/><circle fill="#ffe49c" cx="42" cy="14" r="7"/><path fill="#ffbd36" d="M13 64C8 57 21 55 21 40Q21 16 42 16Q64 16 63 40C63 55 77 57 71 64Z"/><path fill="none" stroke="#fff7d0" d="M31 40Q30 30 38 27M22 56H60"/>',
  '<path fill="#78c55c" d="M41 35Q7 25 22 7L37 22Q26 -4 49 6L46 24Q62 4 68 15Q69 27 41 35Z"/><path fill="#ffb235" d="M42 77Q3 53 17 34Q30 20 52 30Q46 39 56 41Q50 52 68 52Q63 65 42 77Z"/><path stroke="none" fill="#b33765" d="M16 42Q44 47 55 40L52 31Q19 20 16 42Z"/>',
  '<path fill="#ffc85e" d="M29 56C29 44 15 45 15 29A27 24 0 1 1 69 29C69 44 55 46 55 56Z"/><path fill="#6d9cc0" d="M30 57H55L52 74H33Z"/><path stroke="white" fill="none" d="M38 54L31 28L42 36L53 28L46 54M24 25L30 18"/>',
]
export function cluePicture(n:Clue) {
  const art=n===5?'<g transform="translate(0,18) scale(.7)" stroke-width="4">'+drawing.map(([fill,d])=>'<path fill="'+fill+'" d="'+d+'"/>').join('')+'</g>':scraps[n-1]
  return '<svg viewBox="0 0 84 84" aria-hidden="true" stroke="'+crayon+'" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">'+art+'</svg>'
}

const duck='<svg viewBox="0 0 80 80" aria-hidden="true"><path fill="#9d6539" stroke="#362337" stroke-width="4" d="M8 44Q30 50 39 36Q29 6 55 11Q70 14 67 30L78 37L65 40Q66 71 39 71Q13 72 8 44Z"/><path fill="#f6ce91" d="M13 50Q52 32 49 53Q44 67 13 50M46 25Q60 10 65 30L50 36Z"/><circle cx="56" cy="27" r="4"/></svg>'
export function suspectsPage(bike:boolean,shore:boolean) {
  const lineup=[driverPortrait('kristjan'),duck,storyPortrait('kristjan')]
  return '<div aria-label="'+tr('Suspects','Grunaðir')+'" style="display:flex;gap:.72em">'+lineup.map((pic,i)=>{
    const cleared=[bike,shore,false][i]
    return '<div style="position:relative;overflow:hidden;width:4.6em;height:4.6em;border-radius:50%;border:.19em solid #ffefd0;background:#f0bd67">'+
      '<div style="position:absolute;inset:0;filter:brightness(.24);transform:translateX(11%)">'+pic+'</div>'+
      '<div style="position:absolute;inset:0 7% 0 0">'+pic+'</div>'+
      (cleared?'<svg viewBox="0 0 100 100" style="position:absolute;inset:0"><path stroke="#fdf6de" stroke-width="8" stroke-linecap="round" d="M16 24L80 84M84 19L21 85"/></svg>':
        '<b style="position:absolute;right:.15em;bottom:0;font:900 2.4em/1 Barlow;color:white;text-shadow:0 2px 4px #102538">?</b>')+'</div>'
  }).join('')+'</div>'
}


// The white crosshair and the condensation on the tablet glass bridge
// the two different skies of the yard and live drone. Fades on scene time.
export function droneGlass(hud:HTMLElement) {
  if(typeof document==='undefined')return
  const glass=document.createElement('div')
  glass.style.cssText='position:absolute;inset:0;pointer-events:none;z-index:1;display:grid;place-items:center'
  glass.innerHTML='<svg viewBox="0 0 100 100" width="12vmin" height="12vmin"><path d="M12 50H42M58 50H88M50 12V42M50 58V88" stroke="white" stroke-width="3" fill="none"/></svg>'
  const layer=hud.querySelector('.cutscene')??hud
  layer.append(glass)
  return {frame(t:number){
    const k=1-T.MathUtils.smoothstep(t,.27,1.46)
    glass.style.opacity=String(k*T.MathUtils.smoothstep(t,-1.12,-.81))
    glass.style.background='radial-gradient(ellipse at center,#e4f5fa1c,#d8edf6b0),rgba(211,232,242,'+
      (.09+.28*Math.exp(-((t+.79)**2)/.029)+.15*(1-T.MathUtils.smoothstep(t,-.3,0)))+')'
  },dispose(){glass.remove()}}
}
