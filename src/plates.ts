import type { Car } from './types'
import { enamel, plateArtwork, type PlateStyle } from './plate-art'
import type { Steps } from './steps'
export { plateStyles, validPlateStyle, type PlateStyle } from './plate-art'

type Id = Car['id']

// Deliberate duplicates give the garage a familiar set of family
// inscriptions. Keep the casting independent of paint, kit and language.
export const grandpaName='Jói Afi'
// The original preset may still be stored on another driver or on a
// second seat. Compare only the whole label and preserve custom casing.
export function familyPlate(label:string) {
  switch(label.normalize('NFC')) {
    case 'Jói á Brekku':return grandpaName
    case 'Mummi Bróðir':return 'Mummi'
    default:return label
  }
}
const original = {
  cx30: grandpaName,
  volvo: 'Siggi á Sæbóli',
  lancer: 'Mummi Sigurvins',
  legacy01: 'Bettý',
  legacy03: 'Bræðurnir',
  corolla: 'Þaum',
  cx3: 'RAKUR',
  rover: 'Yfirvaldið',
  massey: 'Guðni',
  'massey-rally': 'Mundi',
  'massey-rod': 'Aron Máni',
  'massey-super': 'RAKUR',
  'massey-max': 'Bræðurnir',
  motorbike: 'Kristján Guðmunds',
  lundi: 'Aron Máni',
  toggi: grandpaName,
} as const satisfies Record<Id,string>

export type PlateName = string
export const plateOptions: readonly string[] = [...new Set(Object.values(original))]

// No markup, control characters, whitespace tricks or invisible names, including over LAN.
export function validPlate(value:unknown):value is PlateName {
  return typeof value==='string' && value.length>=1 && value.length<=18 &&
    value===value.normalize('NFC') && /^[A-Za-zÀ-ÖØ-öø-ÿ0-9]+(?:[ -][A-Za-zÀ-ÖØ-öø-ÿ0-9]+)*$/u.test(value)
}
const ids = Object.keys(original) as Id[]
const current: Record<Id,PlateName> = { ...original }
const grid = {...current}
let personal:{id:Id,style:PlateStyle}|undefined
export function plateStyle(id:Id):PlateStyle {
  return personal?.id===id ? personal.style : 'classic'
}
export const plateNames: Readonly<Record<Id,PlateName>> = current
const plateFont = '800 100px "Barlow Condensed", Arial, sans-serif'

// Film and garage previews can select a repeatable cast before making the
// vehicle atlases. Zero selects the original assignments.
export function setPlateSeed(seed:number) {
  personal=undefined
  Object.assign(current,original)
  let state = seed >>> 0
  for (let i=ids.length-1;state && i>0;i--) {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    const a = ids[i], b = ids[Math.floor((state >>> 0) * (i+1) / 4294967296)]
    const name = current[a]
    current[a] = current[b]
    current[b] = name
  }
  Object.assign(grid,current)
}

export function setPlate(id:Id, name:PlateName) {
  if (current[id] === name) return
  const other = ids.find(key => current[key] === name)
  if (!other) throw new RangeError('Unknown number plate')
  current[other] = current[id]
  current[id] = name
}

// Keep a neutral copy of the grid. Switching the player's vehicle must
// never leave their personal inscription on their former car.
export function applyDriverPlate(id:Id,name:string,style:PlateStyle='classic') {
  if(!validPlate(name)) throw new RangeError('Invalid number plate')
  personal={id,style}
  Object.assign(current,grid)
  const equals=(label:string)=>label.toLowerCase()===name.toLowerCase()
  const displaced=ids.find(other=>other!==id && equals(current[other]))
  if(displaced)current[displaced]=current[id]
  current[id]=name
  for(const other of ids) if(other!==id && equals(current[other])) {
    current[other]=plateOptions.find(label=>!equals(label) && !Object.values(current).includes(label)) ??
      (equals('RAKUR')?'Þaum':'RAKUR')
  }
}

// The mesh generator paints synchronously. Restore even on a failed preview.
export function withPlate<T>(id:Id,name:string,make:()=>T,style?:PlateStyle):T {
  if(!validPlate(name)) throw new RangeError('Invalid number plate')
  const old=current[id], previous=personal
  if(style)personal={id,style}
  else if(old!==name)personal=undefined
  current[id]=name
  try {return make()} finally {current[id]=old;personal=previous}
}

/** The same for a build that pauses. Between its steps the plate in force is back. */
export function* platedSteps<T>(id:Id,name:string,steps:Steps<T>,style?:PlateStyle):Steps<T> {
  for(;;) {
    const step=withPlate(id,name,()=>steps.next(),style)
    if(step.done) return step.value
    yield
  }
}

// Language changes reload the document. Keep the same plates for that tab
// until it closes, even when several garages and races are opened.
if (typeof window !== 'undefined') {
  let seed = window.crypto.getRandomValues(new Uint32Array(1))[0] || 1
  try {
    const key = 'sandur.plate-seed'
    seed = (Number(window.sessionStorage.getItem(key)) >>> 0) || seed
    window.sessionStorage.setItem(key,String(seed))
  } catch { /* The in-memory assignment survives without storage. */ }
  setPlateSeed(seed)
}

// Match the illustrated Mazda's grille in the original 1672 × 941 artwork.
// A transparent layer with the same viewBox follows every CSS crop of the
// poster, including portrait mode. The plate itself uses the garage painter.
const posters=new WeakMap<HTMLElement,string>()
export async function installTitlePlate(root:HTMLElement, plate=current.cx30, style:PlateStyle='classic') {
  const key=style+'|'+plate
  posters.set(root,key)
  // Warm the garage's upright face alongside the italic menu lettering.
  await document.fonts?.load(plateFont,plate).catch(()=>{})
  if(posters.get(root)!==key)return
  const face = document.createElement('canvas')
  paintPlateFace(face,plate,style)
  const layer = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1672 941" width="1672" height="941">
    <g transform="matrix(1 -.014 -.07 1 715 556)">
      <rect x="-2" y="-1" width="144" height="42" rx="4" fill="#070916"/>
      <image width="140" height="37" preserveAspectRatio="none" href="${face.toDataURL()}"/>
      <rect width="140" height="37" fill="#183254" opacity=".15"/>
    </g>
  </svg>`
  root.style.setProperty('--title-plate',`url("data:image/svg+xml,${encodeURIComponent(layer)}")`)
}

/** A plate painted before its typeface arrives would keep the fallback. */
export const plateFontReady = () => document.fonts?.check(plateFont) ?? true

// Title, style previews and rewards use the same art as the vehicle, without
// changing the active seat or its inscription while a menu is being drawn.
export function paintPlateFace(canvas:HTMLCanvasElement,label:string,style:PlateStyle) {
  canvas.width=512
  canvas.height=128
  const ctx=canvas.getContext('2d')
  if(ctx && validPlate(label)) drawPlate(ctx,label,style,false)
}

export function paintPlate(c:CanvasRenderingContext2D,id:Id,
  x:number,y:number,width:number,height:number,style=plateStyle(id)) {
  c.save()
  c.translate(x,y)
  c.scale(width/512,height/128)
  drawPlate(c,current[id],style,id==='motorbike')
  c.restore()
}

function drawPlate(c:CanvasRenderingContext2D,label:string,style:PlateStyle,bike:boolean) {
  c.save()
  plateArtwork(c,style)
  c.textBaseline='alphabetic'
  // Fit the actual ink, including Icelandic accents and descenders. The
  // fallback system face can have very different metrics at first launch.
  c.textAlign = 'left'
  c.font = plateFont
  // Stack unusually wide inscriptions like a two-row motorcycle plate.
  // Use a word break where possible, preserving the complete inscription.
  const middle=Math.ceil(label.length/2)
  const split=label.split('').reduce((best,ch,i)=>ch===' '&&Math.abs(i-middle)<Math.abs(best-middle)?i:best,0)
  const at=split && (bike || Math.abs(split-middle)<=2) ? split : middle
  const stacked=(bike && !!split) || c.measureText(label).width>1020
  const lines=stacked?[label.slice(0,at).trim(),label.slice(at).trim()]:[label]
  const measures=lines.map(line=>c.measureText(line))
  const widthInk=Math.max(...measures.map(m=>m.actualBoundingBoxLeft+m.actualBoundingBoxRight))
  const heightInk=Math.max(...measures.map(m=>m.actualBoundingBoxAscent+m.actualBoundingBoxDescent))
  // One cap height for names with and without descenders. Preserve natural
  // proportions until the width would touch the flag or the bevel.
  const ref=c.measureText('H')
  const capHeight=ref.actualBoundingBoxAscent+ref.actualBoundingBoxDescent
  const sy=Math.min((stacked?35:69)/capHeight,(stacked?48:94)/heightInk)
  // The motorcycle maps this same texture onto a shorter, taller plate.
  const sx=Math.min(sy*(bike?1.85:1),(style==='classic'?407:387)/widthInk)
  c.fillStyle=enamel[style].ink
  measures.forEach((m,i)=>{
    c.save()
    const midY=stacked?36+i*56:63
    c.translate((style==='classic'?289:298)-sx*(m.actualBoundingBoxRight-m.actualBoundingBoxLeft)/2,
      midY+sy*(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2)
    c.scale(sx,sy)
    c.fillText(lines[i],0,0)
    c.restore()
  })
  c.restore()
}
