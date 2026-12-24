import { drawingScale, graphics, isCustom, preset, setGraphics, setPreset, tiers, type Tier } from './graphics'
import { tr } from './i18n'
import type { Profile } from './profile'
import './graphics-panel.css'

type Limits = { msaa:number, filter:number, samples:readonly number[] }
type Adjust = (action:string, label:string, value:string)=>string

export const graphicsTitle = ()=>tr('Graphics','Myndgæði')
const tierLabel = (tier:Tier)=>({
  low:tr('Low','Lág'), medium:tr('Medium','Miðlungs'), high:tr('High','Há'),
})[tier]

export function graphicsSummary(p:Profile) {
  if(isCustom(p)) return tr('Custom','Eigin stilling')
  if(p.quality==='performance') return tr('Performance','Afköst')
  return tierLabel(preset(p))
}

export function changeGraphics(p:Profile, name:string, delta:number) {
  const next = <T>(values:readonly T[], current:T)=>values[(values.indexOf(current)+delta+values.length)%values.length]
  const g = graphics(p)
  switch(name) {
    case 'preset': setPreset(p,next(tiers,preset(p)));break
    case 'msaa': setGraphics(p,{msaa:next([0,2,4,8] as const,g.msaa)});break
    case 'model': case 'shader': case 'particles': setGraphics(p,{[name]:next(tiers,g[name])});break
    case 'filter': setGraphics(p,{filter:next([1,2,4,8,16] as const,g.filter)});break
  }
}

// This is the requested render size. Adaptive scaling and the device's own
// limits can lower the actual frame size while driving.
export function updateGraphicsSize(p:Profile,ui:HTMLElement) {
  const target = ui.querySelector<HTMLElement>('[data-render-size]')!
  const update = ()=>{
    const scale = drawingScale(p,innerWidth,innerHeight,devicePixelRatio,16384)
    target.textContent = Math.floor(innerWidth*scale)+' × '+Math.floor(innerHeight*scale)
  }
  update()
  window.addEventListener('resize',update)
  return ()=>window.removeEventListener('resize',update)
}

export function graphicsPanel(p:Profile, adjust:Adjust, limits:Limits|undefined, paused:boolean) {
  const g = graphics(p)
  const base = preset(p)
  const custom = isCustom(p) || p.quality==='performance'
  const label = tr('Preset','Forstilling')
  const tierButtons = tiers.map((tier,index)=>
    `<i data-tier="${tier}" data-delta="${index-tiers.indexOf(base)}" class="${!custom && tier===base?'chosen':''}">${tierLabel(tier)}</i>`).join('')
  const row = (key:string, title:string, hint:string, value:string)=>adjust(key,title+'<small>'+hint+'</small>',value)
  const supported = limits?.samples.filter(n=>n>0).map(n=>n+'×').join(' / ')
  const device = limits
    ? tr('GPU support','Skjákort')+' · MSAA '+(supported || tr('Off','Af'))+' · '+tr('Filtering up to ','Síun að ')+limits.filter+'×'
    : tr('MSAA and texture filtering depend on your GPU.','Kantjöfnun og áferðarsíun ráðast af skjákortinu.')
  return `<section class="side-panel graphics-panel" aria-label="${graphicsTitle()}">
    <button class="adjust graphics-preset" data-act="preset" data-cycle="true" aria-label="${label} · ${graphicsSummary(p)}">
      <span>${label}${custom?'<b>'+graphicsSummary(p)+'</b>':''}</span>
      <strong aria-hidden="true">${tierButtons}</strong>
    </button>
    <div class="graphics-target">${tr('Target resolution','Áætluð upplausn')} <b data-render-size></b></div>
    ${row('msaa',tr('Multisampling Anti-Aliasing Mode','Kantjöfnun (MSAA)'),
      tr('Smooths edges on cars and fences.','Mýkir útlínur bíla og girðinga.'),g.msaa?g.msaa+'× MSAA':tr('Off','Af'))}
    ${row('model',tr('Model/Texture Detail','Gæði líkana og áferðar'),
      tr('Sharpens plates and rounds wheel rims.','Skerpir númeraplötur og mýkir útlínur felga.'),tierLabel(g.model))}
    ${row('shader',tr('Shader Detail','Gæði skyggingar'),
      tr('Adds glints to gravel and water.','Gefur möl og vatni glampa.'),tierLabel(g.shader))}
    ${row('particles',tr('Particle Detail','Gæði agna'),
      tr('Controls the amount of dust and spray.','Stýrir ryki og vatnsúða.'),tierLabel(g.particles))}
    ${row('filter',tr('Texture Filtering Mode','Áferðarsíun'),
      tr('Keeps the road sharp in the distance.','Heldur veginum skýrum í fjarska.'),g.filter===1?tr('Trilinear','Þrílínuleg'):g.filter+'× '+tr('Anisotropic','Misátta'))}
    <div class="graphics-notes">
      <p>${device}</p>
      ${paused?'<p>'+tr('Model, shader and particle changes apply at the next event.',
        'Breytingar á líkönum, skyggingu og ögnum taka gildi í næstu keppni.')+'</p>':''}
    </div>
  </section>`
}
