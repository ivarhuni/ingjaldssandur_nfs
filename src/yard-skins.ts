import * as T from 'three'
import { begun, notAhead } from './ahead'
import { activeGraphics } from './graphics'
import { advance, type Steps } from './steps'

// The surfaces of everything that was built along the course: steel, plate,
// timber, sheet, rubber, rope and stone, grown in art/trackside/skins.py and
// packed into public/trackside/yard.skins. They live in two texture arrays, so
// a whole ramp with all it is made of is one draw. Until the pictures are on
// the graphics card, or without the file, every surface has its mean colour.

export const skinNames = ['oxide', 'zinc', 'chequer', 'board', 'sleeper', 'sheet', 'concrete', 'tyre', 'rope', 'cloth',
  'stone', 'earth', 'net', 'buoy'] as const
export type Skin = typeof skinNames[number]
/** Metres that one picture covers, along u and along v. */
export const skinSize: Readonly<Record<Skin, readonly [number, number]>> = {
  oxide:[1.6,1.6], zinc:[1.2,1.2], chequer:[.6,.6], board:[2.4,.8], sleeper:[2.4,.72], sheet:[.912,1.8], concrete:[2.4,2.4],
  tyre:[1,.5], rope:[.24,.08], cloth:[1,1], stone:[1,1], earth:[2,2], net:[.8,.8], buoy:[1,1],
}
// Mean colour (sRGB) and roughness, for the time before the pictures are here.
const means:Readonly<Record<Skin, readonly [number,number,number,number]>> = {
  oxide:[.38,.29,.24,.69], zinc:[.6,.61,.62,.4], chequer:[.46,.45,.43,.6], board:[.581,.528,.456,.79], sleeper:[.24,.195,.16,.63],
  sheet:[.56,.54,.53,.49], concrete:[.49,.48,.45,.86], tyre:[.17,.16,.15,.81], rope:[.68,.63,.52,.9], cloth:[.87,.865,.84,.87],
  stone:[.365,.345,.3,.88], earth:[.41,.36,.3,.93], net:[.46,.46,.46,.88], buoy:[.87,.87,.86,.51],
}

interface Header { layers:{ name:Skin, a:[number,number], b:[number,number] }[] }

let bytes:ArrayBuffer|undefined, asked:Promise<void>|undefined
/** Hands in the file, as the offline page and a test do. */
export function deliverSkins(file:ArrayBuffer) {
  if(new DataView(file).getUint32(0,false)!==0x59524431) throw Error('Not a file of surfaces')
  bytes = file
}
/** Fetches the file. Never throws: without it things keep their plain colours. */
export function loadSkins(from = (import.meta.env?.BASE_URL ?? './') + 'trackside/yard.skins') {
  return asked ??= (async()=>{
    try {
      const inside = document.getElementById('yard-skins')?.textContent?.trim()
      if(inside) return deliverSkins(Uint8Array.from(atob(inside),c=>c.charCodeAt(0)).buffer)
      const answer = await fetch(from)
      if(!answer.ok) throw Error('yard.skins ' + answer.status)
      deliverSkins(await answer.arrayBuffer())
    } catch(reason) { console.warn('No surfaces for the constructions',reason) }
  })()
}
if(typeof document!=='undefined' && typeof document.getElementById==='function' && typeof fetch!=='undefined') void loadSkins()

const count = skinNames.length
function sheets(size:number, colour:boolean) {
  const t = new T.DataArrayTexture(null,size,size,count)
  t.name = colour ? 'Yard · colour' : 'Yard · relief'
  t.format = T.RGBAFormat
  t.type = T.UnsignedByteType
  t.colorSpace = colour ? T.SRGBColorSpace : T.NoColorSpace
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.unpackAlignment = 4
  // Room only. The pictures go in one layer at a time.
  t.source.dataReady = false
  t.needsUpdate = true
  return t
}

/** What the shader reads. One set for all scenes: the pictures outlive any course. */
export const yardUniforms = {
  yardColour:{value:null as T.Texture|null}, yardRelief:{value:null as T.Texture|null},
  /** 1 once the pictures are there. */
  yardOn:{value:0},
  yardMean:{value:skinNames.map(name=>{
    const [r,g,b,rough] = means[name], c = new T.Color().setRGB(r,g,b,T.SRGBColorSpace)
    return new T.Vector4(c.r,c.g,c.b,rough)
  })},
}

let size = 0, pictures:ImageBitmap[]|undefined, opening:Promise<void>|undefined
async function open(wanted:number) {
  const file = bytes!, n = new DataView(file).getUint32(4,true)
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file,8,n))) as Header, from = 8 + n
  const cut = async([at,length]:[number,number]) => createImageBitmap(new Blob([new Uint8Array(file,from+at,length)],{type:'image/webp'}),
    {premultiplyAlpha:'none', colorSpaceConversion:'none', ...(wanted<1024 ? {resizeWidth:wanted, resizeHeight:wanted, resizeQuality:'high'} as const : {})})
  const all = await Promise.all(skinNames.flatMap(name=>{
    const layer = head.layers.find(l=>l.name===name)
    if(!layer) throw Error('No surface ' + name)
    return [cut(layer.a),cut(layer.b)]
  }))
  size = wanted
  pictures = all
}

/** Before a draw: decodes the pictures the first time, then puts them on the graphics card. */
export function placeSkins(renderer:T.WebGLRenderer) {
  if(yardUniforms.yardOn.value) return
  if(!pictures) {
    warmSkins()
    return
  }
  try { for(placing ??= begun('yard',place(renderer,pictures)); !placing.next().done;); } catch(error) { again(error) }
}
/** The same a picture at a time. True when there is nothing left to do for now. */
export function placeAhead(renderer:T.WebGLRenderer, budgetMs:number) {
  if(yardUniforms.yardOn.value) return true
  if(!pictures) {
    void warmSkins()
    return true
  }
  try { return !!advance(placing ??= begun('yard',place(renderer,pictures)),budgetMs).done } catch(error) { again(error) }
  return true
}
let placing:Steps<void>|undefined, tries = 2
/** The pictures are closed by now: they are read anew, once. After that things keep their plain colours. */
function again(error:unknown) {
  notAhead('surfaces of the constructions',error)
  // Also those of a placing that never took its first step.
  for(const picture of pictures ?? []) picture.close()
  placing = pictures = undefined
  if(--tries) opening = undefined
}
const done = ()=>{ pictures = undefined }
function* place(renderer:T.WebGLRenderer, pictures:ImageBitmap[]):Steps<void> {
  const pair = [sheets(size,true),sheets(size,false)], at = new T.Vector3()
  let shown = false
  try {
    for(const sheet of pair) {
      sheet.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(),activeGraphics().filter)
      renderer.initTexture(sheet)
      // The smaller copies are made once, after the last layer.
      sheet.generateMipmaps = false
      yield
    }
    for(const [i,picture] of pictures.entries()) {
      const sheet = pair[i%2], source = new T.Texture(picture)
      sheet.generateMipmaps = i>=pictures.length-2
      at.z = i >> 1
      renderer.copyTextureToTexture(source,sheet,null,at)
      picture.close()
      yield
    }
    done()
    yardUniforms.yardColour.value = pair[0]
    yardUniforms.yardRelief.value = pair[1]
    yardUniforms.yardOn.value = 1
    shown = true
  } finally {
    // Nobody will ever show these. A closed picture may be closed again.
    if(!shown) {
      for(const sheet of pair) sheet.dispose()
      for(const picture of pictures) picture.close()
    }
  }
}
/** Starts decoding ahead of the first draw. Done when the next draw can put them on. */
export function warmSkins() {
  if(!bytes || typeof createImageBitmap==='undefined') return Promise.resolve()
  return opening ??= open({high:1024,medium:512,low:256}[activeGraphics().shader]).catch(reason=>console.warn('Surfaces could not be read',reason))
}
