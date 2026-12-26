// Its stylesheet (src/flow.css) is imported by src/main.ts, so this module
// loads in node tests.
// One motion vocabulary for every menu screen (see .studio/t3/menu/proposal-flow.md).
// A screen change lifts the outgoing screen into a layer under #ui, so the
// world cross-fades, the old cards leave along the chevrons, shared pictures
// fly to their new place and the new cards deal in. Everything is Web
// Animations on transform, translate, scale and opacity, created before the
// next paint, so input is live from the first frame and nothing waits.

export type FlowDir = 'fwd'|'back'
export const EASE_OUT = 'cubic-bezier(.16,1,.3,1)'
export const EASE_IN = 'cubic-bezier(.5,0,.75,0)'
// A small overshoot for things that land: pictures, the plate, values.
export const POP = 'cubic-bezier(.3,1.45,.55,1)'

// A damped spring sampled into linear(): about 6 % overshoot, settled by 1.0.
export function springEasing(damping=.62, samples=28) {
  const w = 2*Math.PI*1.35, wd = w*Math.sqrt(1-damping*damping)
  const points:string[] = []
  for (let i=0;i<=samples;i++) {
    const t = i/samples
    const x = i===samples ? 1 : 1-Math.exp(-damping*w*t)*(Math.cos(wd*t)+damping*w/wd*Math.sin(wd*t))
    points.push(x.toFixed(4))
  }
  return 'linear('+points.join(',')+')'
}
export const SPRING = springEasing()
if (typeof document!=='undefined') document.documentElement.style.setProperty('--spring', SPRING)

// Screens that belong to the front end. Racing, pause and results keep their
// instant swaps: a held throttle must never see a menu sliding about.
const menus = new Set(['home','players','split','story-setup','story-atlas','shelf','films','driver','playlist','cup','events',
  'activity','language','lan','map','trial','garage','settings','graphics','controls','credits','tour','training-controls'])
export const isMenu = (screen:string)=>menus.has(screen)
export const flows = (from:string,to:string)=>from!==to && menus.has(from) && menus.has(to)

let live:{ghost:HTMLElement,anims:Animation[]}|undefined
let pending:HTMLElement|undefined
let dealt:Animation[] = []

export function finishFlow() {
  pending?.remove()
  pending = undefined
  if (live) {
    for (const anim of live.anims) anim.finish()
    live.ghost.remove()
    live = undefined
  }
  for (const anim of dealt) anim.finish()
  dealt = []
}

// Move (not clone) the outgoing screen into a layer beside <body>, tagged with
// its own screen so its CSS keeps matching while <body> moves on.
export function captureFlow(ui:HTMLElement, from:string) {
  finishFlow()
  const ghost = document.createElement('div')
  ghost.className = 'ui-ghost '+ui.className
  ghost.dataset.screen = from
  ghost.setAttribute('aria-hidden','true')
  ghost.inert = true
  ghost.style.cssText = ui.style.cssText
  const paint = getComputedStyle(ui).backgroundImage
  if (paint && paint!=='none') ghost.style.backgroundImage = paint
  ghost.append(...ui.childNodes)
  // No selector and no focus may land in the leaving screen.
  for (const el of ghost.querySelectorAll('[data-act],[id]')) { el.removeAttribute('data-act'); el.removeAttribute('id') }
  document.documentElement.append(ghost)
  pending = ghost
  return ghost
}

// Cards, rows and panels that deal in, in reading order.
const ITEMS = [
  ':scope > .mast', ':scope > .inner-head', ':scope > footer', '.launch > h1', '.menu > button',
  '.player-choice', '.seat-hero', '.seat-actions > *', '.cup-grid > button', '.cup-tools > *', '.cup-lineup',
  ':scope > .cup-info', '.settings-book > :not(.slab)', '.side-panel:not(.settings-book) > :not(.slab)', '.event-menu > :not(.slab)',
  ':scope > .map-space', '.credits > *', '#music-room > *', '.split-setup > *',
].join(',')

type Deal = {from?:'left'|'right', base?:number, step?:number, distance?:number, skip?:Set<Element>}
export function dealIn(ui:HTMLElement, {from='right', base=40, step=30, distance=5, skip}:Deal={}) {
  const sign = from==='right'?1:-1
  const dx = sign*distance*innerWidth/100
  const anims:Animation[] = []
  const items = [...ui.querySelectorAll<HTMLElement>(ITEMS)]
  const set = new Set<Element>(items)
  const flying = [...skip ?? []]
  // A card that holds a flying picture deals in piece by piece around it, so
  // the picture is never hidden by its card's fade.
  const queue:Element[] = []
  const visit = (el:Element) => {
    if (flying.some(s=>s===el || s.contains(el))) return
    if (flying.some(s=>el.contains(s))) { for (const child of el.children) visit(child); return }
    if (el.getClientRects().length) queue.push(el)
  }
  for (const el of items) {
    let up = el.parentElement, nested = false
    while (up && up!==ui) { if (set.has(up)) {nested=true;break} up = up.parentElement }
    if (!nested) visit(el)
  }
  queue.forEach((el,i)=>anims.push(el.animate([{translate:dx+'px 0',opacity:0},{translate:'0 0',opacity:1}],
    {duration:430,delay:base+Math.min(i,12)*step,easing:EASE_OUT,fill:'backwards'})))
  dealt.push(...anims)
  return anims
}

// Two sides of one screen (the shelf and the map): the old one goes, the new
// one comes, nothing slides, and the picture in focus flies to its place.
export function flipFlow(ui:HTMLElement, ghost:HTMLElement) {
  if (pending!==ghost) { ghost.remove(); return 0 }
  pending = undefined
  const anims:Animation[] = [
    ghost.animate({opacity:[1,0]},{duration:110,easing:EASE_IN,fill:'forwards'}),
    ...[...ui.children].map(el=>el.animate({opacity:[0,1]},{duration:200,easing:EASE_OUT,fill:'backwards'})),
  ]
  const flying = share(ui,ghost,anims,360)
  settleGhost(ghost,anims)
  return flying.size
}

// Pictures named alike on both screens fly across.
function share(ui:HTMLElement, ghost:HTMLElement, anims:Animation[], duration:number) {
  const flying = new Set<Element>()
  for (const el of ui.querySelectorAll<HTMLElement>('[data-share]')) {
    const old = ghost.querySelector<HTMLElement>('[data-share="'+el.dataset.share+'"]')
    if (!old) continue
    const a = old.getBoundingClientRect(), b = el.getBoundingClientRect()
    if (!a.width || !b.width) continue
    // A card in focus is larger than it was laid out: what is moved inside it moves by its measure.
    const home = el.parentElement, k = home?.offsetWidth ? home.getBoundingClientRect().width/home.offsetWidth : 1
    // Written after everything has been measured, or the page is laid out twice in one frame.
    old.style.visibility = 'hidden'
    const dx = (a.left+a.width/2-(b.left+b.width/2))/k, dy = (a.top+a.height/2-(b.top+b.height/2))/k
    anims.push(el.animate([{translate:dx+'px '+dy+'px',scale:(a.width/b.width)+' '+(a.height/b.height)},{translate:'0 0',scale:'1 1'}],
      {duration,easing:POP,fill:'backwards'}))
    flying.add(el)
  }
  return flying
}
function settleGhost(ghost:HTMLElement, anims:Animation[]) {
  live = {ghost,anims}
  void Promise.all(anims.map(a=>a.finished)).then(()=>{
    if (live?.ghost!==ghost) return
    ghost.remove()
    live = undefined
  },()=>{})
}

// The new backdrop comes up over the old one; the old cards slide off along
// the chevrons; pictures named alike on both screens fly across; the rest of
// the new screen deals in from the side it is heading to.
export function playFlow(ui:HTMLElement, ghost:HTMLElement, dir:FlowDir) {
  if (pending!==ghost) { ghost.remove(); return 0 }
  pending = undefined
  const anims:Animation[] = []
  const sign = dir==='fwd'?1:-1
  const vw = innerWidth/100
  const oldCover = ghost.querySelector<HTMLElement>(':scope > .cover')
  const cover = ui.querySelector<HTMLElement>(':scope > .cover')
  const world = (el:HTMLElement|null)=>el?getComputedStyle(el).backgroundImage:getComputedStyle(ui).backgroundImage
  const same = !!oldCover && !!cover && world(oldCover)===world(cover)
  const worldMs = same ? 320 : 560
  if (cover) anims.push(cover.animate({opacity:[0,1]},{duration:worldMs,easing:'ease-out',fill:'backwards'}))
  else {
    // Screens that paint #ui itself fade that paint in on a stand-in layer.
    const paint = getComputedStyle(ui).backgroundImage
    if (paint && paint!=='none') {
      const bg = document.createElement('div')
      bg.className = 'flow-bg'
      bg.style.backgroundImage = paint
      ui.style.backgroundImage = 'none'
      ui.prepend(bg)
      const fade = bg.animate({opacity:[0,1]},{duration:worldMs,easing:'ease-out'})
      anims.push(fade)
      void fade.finished.finally(()=>{bg.remove();ui.style.removeProperty('background-image')}).catch(()=>{})
    }
  }
  anims.push(ghost.animate({opacity:[1,0]},{duration:worldMs+90,easing:'ease-in',fill:'forwards'}))
  for (const el of ghost.children) {
    if (el.classList.contains('cover') || el.classList.contains('flow-bg')) continue
    anims.push(el.animate([{translate:'0 0',opacity:1},{translate:(-sign*3.5*vw)+'px 0',opacity:0}],
      {duration:180,easing:EASE_IN,fill:'forwards'}))
  }
  const flying = share(ui,ghost,anims,600)
  anims.push(...dealIn(ui,{from:sign>0?'right':'left',base:90,skip:flying}))
  settleGhost(ghost,anims)
  return flying.size
}

// --- the focus slab ---------------------------------------------------------
// One vermilion slab per list that slides and springs from row to row, so
// focus moves like a gear lever rather than blinking.
export function mountSlabs(ui:HTMLElement) {
  for (const list of ui.querySelectorAll<HTMLElement>('[data-slab]')) {
    if (list.querySelector(':scope > .slab')) continue
    const slab = document.createElement('i')
    slab.className = 'slab'
    slab.setAttribute('aria-hidden','true')
    list.prepend(slab)
  }
}

export function moveSlab(ui:HTMLElement, target:Element|null, delay=0) {
  const list = target instanceof HTMLElement ? target.closest<HTMLElement>('[data-slab]') : null
  for (const other of ui.querySelectorAll<HTMLElement>('[data-slab] > .slab')) {
    if (other.parentElement===list) continue
    if (other.dataset.on) {
      delete other.dataset.on
      other.animate({opacity:[1,0]},{duration:140,fill:'forwards'})
    }
  }
  if (!list || !(target instanceof HTMLElement) || target.parentElement!==list) return
  const slab = list.querySelector<HTMLElement>(':scope > .slab')
  if (!slab) return
  const to = {x:target.offsetLeft,y:target.offsetTop,w:target.offsetWidth,h:target.offsetHeight}
  const end:Keyframe = {transform:'translate('+to.x+'px,'+to.y+'px)',width:to.w+'px',height:to.h+'px',opacity:1}
  const visible = !!slab.dataset.on
  let start:Keyframe
  if (visible) {
    const cs = getComputedStyle(slab)
    start = {transform:cs.transform==='none'?'none':cs.transform,width:cs.width,height:cs.height,opacity:1}
  } else start = {transform:'translate('+(to.x-28)+'px,'+to.y+'px)',width:to.w+'px',height:to.h+'px',opacity:0}
  for (const anim of slab.getAnimations()) anim.cancel()
  slab.dataset.on = '1'
  slab.animate([start,end],{duration:visible?360:300,delay,easing:visible?SPRING:EASE_OUT,fill:'both'})
}

// A resized window moves the rows under a slab that was placed in pixels.
// Put it straight on its row again; one that is not shown takes no room.
export function settleSlab(ui:HTMLElement) {
  const list = document.activeElement?.closest('[data-slab]')
  for (const slab of ui.querySelectorAll<HTMLElement>('[data-slab] > .slab')) {
    if (slab.dataset.on && slab.parentElement===list) {
      moveSlab(ui,document.activeElement)
      for (const anim of slab.getAnimations()) anim.finish()
    } else for (const anim of slab.getAnimations()) anim.cancel()
  }
}

// --- values that move in place ------------------------------------------------
type Value = {text:string, meter?:string}
export function readValues(ui:HTMLElement) {
  const values = new Map<string,Value>()
  for (const row of ui.querySelectorAll<HTMLElement>('[data-cycle][data-act]')) {
    const strong = row.querySelector('strong')
    values.set(row.dataset.act!,{text:strong?.textContent?.trim() ?? '',meter:row.querySelector<HTMLElement>('.setting-meter')?.style.getPropertyValue('--volume')})
  }
  return values
}

const number = (text:string)=>/^-?\d+(\s*%)?$/.test(text)?parseInt(text,10):NaN
export function tweenValue(ui:HTMLElement, before:Map<string,Value>, name:string, d:number) {
  const row = ui.querySelector<HTMLElement>('[data-act="'+name+'"]')
  const was = before.get(name)
  if (!row || !was) return
  const meter = row.querySelector<HTMLElement>('.setting-meter')
  const now = meter?.style.getPropertyValue('--volume')
  if (meter && was.meter && now && was.meter!==now)
    meter.animate({'--volume':[was.meter,now]} as PropertyIndexedKeyframes,{duration:380,easing:EASE_OUT})
  const strong = row.querySelector('strong')
  const node = strong && [...strong.childNodes].find(n=>n.nodeType===Node.TEXT_NODE && n.textContent?.trim())
  if (!strong || !node) return
  const text = node.textContent!.trim()
  if (text===was.text) return
  const span = document.createElement('span')
  span.className = 'flow-value'
  span.textContent = text
  node.replaceWith(span)
  const a = number(was.text), b = number(text)
  if (Number.isFinite(a) && Number.isFinite(b)) {
    const suffix = text.replace(/^-?\d+/,''), start = performance.now()
    const step = (t:number)=>{
      const k = Math.min(1,(t-start)/240)
      span.textContent = Math.round(a+(b-a)*(1-(1-k)**3))+suffix
      if (k<1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
    span.animate({scale:[1.22,1]},{duration:260,easing:POP})
  } else span.animate([{translate:(d*.9)+'em 0',opacity:0},{translate:'0 0',opacity:1}],{duration:300,easing:POP})
}
