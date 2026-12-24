import { tr } from './i18n'
import { graphics, tiers, type Graphics, type Tier } from './graphics'

// The Graphics page's lens: a close-up of the CX-30's front wheel on a wet
// road at night, drawn for each preset. It shows only what the presets
// change (decision 6.5), derived from the presets themselves in
// src/graphics.ts: how round the rims are and how sharp the plate is (model
// detail), glints on the wet road (shader detail), the amount of spray
// (particle detail), how sharp the far road stays (texture filtering) and,
// where someone switched it down by hand, edge smoothing (MSAA). A change wipes
// across in the direction of the arrow that was pressed. It is a drawing of
// the presets, not a render from the engine, so it needs no WebGL and no
// image, and works the same in the single-file build. Its stylesheet comes in
// through src/graphics-panel.css, so this module loads in node tests.

const step = {low:0, medium:1, high:2} as const
export type Lens = {rimSides:number, plateBlur:number, glints:number, spray:number, farBlur:number, smoothEdges:boolean}
export function lensOf(g:Graphics):Lens {
  return {
    rimSides:[9,16,48][step[g.model]],
    plateBlur:[1.6,.7,0][step[g.model]],
    glints:[2,5,9][step[g.shader]],
    spray:[3,7,12][step[g.particles]],
    farBlur:g.filter>=16?0:g.filter>=8?.9:g.filter>=4?1.7:2.6,
    smoothEdges:g.msaa>=4,
  }
}
export const presetLens = (tier:Tier)=>lensOf(graphics({quality:tier}))

export const lensCaption = (tier:Tier)=>({
  low:tr('Fastest · less glint and spray','Hraðast · minni glampi og úði'),
  medium:tr('Balanced · more glint and spray','Jafnvægi · meiri glampi og úði'),
  high:tr('Best looking · deep shadows, speed blur, most glint and spray','Fallegast · djúpir skuggar, hraðaþoka, mestur glampi og úði'),
})[tier]

// The wipe travels the way the arrow points: Right reveals from the left edge.
export const wipe = (delta:number)=>[delta<0?'inset(0 0 0 100%)':'inset(0 100% 0 0)','inset(0 0 0 0)']

const glintAt = [[262,182],[96,186],[352,170],[200,192],[52,174],[312,188],[150,178],[396,182],[236,170]]
const sprayAt = [[60,150],[40,138],[74,128],[28,158],[52,118],[84,146],[20,130],[66,110],[36,104],[10,148],[90,124],[46,90]]
const farAt = [[336,188,10],[364,150,7],[386,121,5],[402,100,3.6],[413,86,2.6],[421,76,1.8]]

function rim(sides:number) {
  const point = (i:number, r:number)=>{
    const a = Math.PI*2*i/sides - Math.PI/2
    return (158+Math.cos(a)*r).toFixed(1)+' '+(142+Math.sin(a)*r).toFixed(1)
  }
  const ring = (r:number)=>'M'+Array.from({length:sides},(_,i)=>point(i,r)).join('L')+'Z'
  const spokes = Array.from({length:5},(_,i)=>{
    const a = Math.PI*2*i/5 - Math.PI/2
    const x = (r:number)=>(158+Math.cos(a)*r).toFixed(1), y = (r:number)=>(142+Math.sin(a)*r).toFixed(1)
    return 'M'+x(10)+' '+y(10)+'L'+x(37)+' '+y(37)
  }).join('')
  return `<path fill="#14181e" d="${ring(54)}"/><path fill="#c8d3dc" d="${ring(40)}"/><path fill="#5d6873" d="${ring(33)}"/>
    <path class="gp-spokes" fill="none" stroke="#e8f0f6" stroke-width="7" stroke-linecap="round" d="${spokes}"/>
    <path fill="#2b3036" d="${ring(10)}"/><path fill="#ac0922" stroke="none" d="M146 118h10l-2 14h-6Z"/>`
}

export function lensArt(tier:Tier, lens:Lens = presetLens(tier)) {
  const edges = lens.smoothEdges ? 'geometricPrecision' : 'crispEdges'
  return `<svg class="gp-art gp-${tier}" viewBox="0 0 440 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <path fill="#0b1726" d="M0 0h440v96H0Z"/>
    <path fill="#16202b" d="M0 96h440v104H0Z"/>
    <g class="gp-far" style="filter:blur(${lens.farBlur}px)">
      <path fill="#253545" d="M250 200L404 82h22L440 98V200Z"/>
      ${farAt.map(([x,y,w])=>`<path fill="#f3e9c6" d="M${x} ${y}l${(w*.9).toFixed(1)} ${(-w*1.3).toFixed(1)}h${(w*.5).toFixed(1)}l${(-w*.9).toFixed(1)} ${(w*1.3).toFixed(1)}Z"/>`).join('')}
      <circle fill="#ffe6a6" cx="424" cy="72" r="2.2"/><circle fill="#ffe6a6" cx="432" cy="73" r="1.6"/>
    </g>
    <path fill="#2a3a4c" opacity=".55" d="M0 170q120-14 250-6l-40 36H0Z"/>
    <g shape-rendering="${edges}">
      <path fill="#ac0922" d="M0 40q140-22 300 10l34 18q10 6 8 22l-4 30H226q-10-66-68-66-60 0-70 66H0Z"/>
      <path fill="#d4223a" d="M0 52q140-18 296 8l-3 6Q150 40 0 62Z"/>
      <path fill="#07090c" d="M88 120q8-60 70-60 62 0 70 60Z"/>
      ${rim(lens.rimSides)}
      <path fill="#1d2228" d="M226 108h114v14H226Z"/>
    </g>
    <path fill="#fff6d8" d="M296 66l34 6 4 12-38-6Z"/>
    <path fill="#ffe9a8" opacity=".22" d="M334 72L440 52v60Z"/>
    <g class="gp-plate" style="filter:blur(${lens.plateBlur}px)">
      <rect fill="#f4f6f8" x="262" y="92" width="62" height="16" rx="2"/>
      <path fill="#1b2430" d="M268 96h8v8h-8Zm12 0h8v8h-8Zm16 0h8v8h-8Zm12 0h8v8h-8Z"/>
    </g>
    <g class="gp-glints">${glintAt.slice(0,lens.glints).map(([x,y],i)=>
      `<path style="animation-delay:${(i*.17).toFixed(2)}s" fill="#fffbe8" d="M${x} ${y-5}l1.3 3.7 3.7 1.3-3.7 1.3-1.3 3.7-1.3-3.7-3.7-1.3 3.7-1.3Z"/>`).join('')}</g>
    <g class="gp-spray">${sprayAt.slice(0,lens.spray).map(([x,y],i)=>
      `<circle style="animation-delay:${(-i*.13).toFixed(2)}s" fill="#d9e6ef" opacity=".5" cx="${x}" cy="${y}" r="${(5+(i%3)*2.5).toFixed(1)}"/>`).join('')}</g>
  </svg>`
}

let shown: Tier|undefined
export function mountGraphicsPreview(ui:HTMLElement, tier:Tier, delta:number) {
  const card = document.createElement('figure')
  card.className = 'graphics-preview'
  card.setAttribute('aria-hidden','true')
  card.innerHTML = `<div class="gp-lens" data-tier="${tier}">${tiers.map(t=>lensArt(t)).join('')}</div><figcaption>${lensCaption(tier)}</figcaption>`
  ui.append(card)
  const lens = card.firstElementChild as HTMLElement
  const layer = (t:Tier)=>lens.querySelector<SVGSVGElement>('.gp-'+t)!
  const before = shown
  shown = tier
  for (const t of tiers) layer(t).style.visibility = t===tier || (t===before && before!==tier) ? 'visible' : 'hidden'
  if (!before || before===tier || !delta) return
  const incoming = layer(tier), outgoing = layer(before)
  incoming.style.zIndex = '1'
  outgoing.style.zIndex = '0'
  const clip = incoming.animate({clipPath:wipe(delta)},{duration:460,easing:'cubic-bezier(.16,1,.3,1)'})
  clip.id = 'graphics-wipe'
  const shine = document.createElement('i')
  shine.className = 'gp-shine'
  lens.append(shine)
  shine.animate({translate:delta<0?['130% 0','-30% 0']:['-30% 0','130% 0'],opacity:[0,1,0]},{duration:520,easing:'ease-out',fill:'forwards'})
  void clip.finished.then(()=>{ if (lens.isConnected) outgoing.style.visibility = 'hidden' },()=>{})
}
