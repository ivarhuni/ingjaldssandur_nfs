import spots from './data/car-plates.json'
import { paintPlateFace, type PlateStyle } from './plates'
import type { Car } from './types'

// Every machine on the workshop floor, photographed in the workshop's light
// and cut out (scripts/menu-renders.mjs cars). Three pictures of each: in its
// own colours, in black and in white. Whatever paint the driver has chosen is
// mixed between the last two and the driver's own plate goes on the bumper, so
// the car on a card is the car in the garage.
export interface Dress { paint?:string, plate?:string, style?:PlateStyle }
type Model=Pick<Car,'id'|'paint'>
const shot=(name:string)=>new URL(`./art/cars/${name}.webp`,import.meta.url).href

// The plate on each photograph, and its corners in the picture: the top edge, then the bottom one.
// Tractors and the motorcycle show none from this side. The renderer measures them.
const plates:Record<string,readonly (string|number)[]|undefined>=spots
let workshop=(_id:string):string|undefined=>undefined
/** Where the driver's own paint is looked up. A picture that names its paint does not ask. */
export function paintedBy(look:(id:string)=>string|undefined) {workshop=look}

/** What this driver has changed since the photograph was taken, as a key. Nothing: ''. */
export function dressKey(car:Model,{paint=workshop(car.id),plate,style='classic'}:Dress) {
  const colour=paint && !car.id.startsWith('massey') && paint.toLowerCase()!==car.paint.toLowerCase() ? paint.toLowerCase() : ''
  const own=plates[car.id]
  const face=plate && own && (plate!==own[0] || style!=='classic') ? style+'|'+plate : ''
  return colour||face ? [car.id,colour,face].join('|') : ''
}

const mixed=new Map<string,string|undefined>()
/** An address that is always good. The driver's own colours follow into every picture on the page once they are mixed. */
export function carShot(car:Model,dress:Dress={}) {
  const key=dressKey(car,dress)
  if(!key) return shot(car.id)
  if(!mixed.has(key)) void mix(car,dress,key)
  return mixed.get(key) ?? shot(car.id)
}
export function carPicture(car:Model,dress:Dress={},cls='') {
  const src=carShot(car,dress), key=dressKey(car,dress).replace(/[^\p{L}\p{N}|#-]/gu,'_')
  return `<img class="car-shot${cls&&' '+cls}" src="${src}" data-mix="${key}" alt="" decoding="async" draggable="false">`
}

// Light adds up in linear values, a picture is stored in display values.
const linear=(v:number)=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4
const display=(v:number)=>v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055
export function mixPaint(dark:Uint8ClampedArray,light:Uint8ClampedArray,paint:string) {
  const up=Float32Array.from({length:256},(_,i)=>linear(i/255)), down=Uint8Array.from({length:4097},(_,i)=>Math.round(255*display(i/4096)))
  for(let k=0;k<3;k++) {
    const share=up[parseInt(paint.slice(1+k*2,3+k*2),16)]
    for(let i=k;i<dark.length;i+=4) {
      const a=up[dark[i]], b=up[light[i]]
      dark[i]=down[Math.round(4096*Math.min(1,Math.max(0,a+(b-a)*share)))]
    }
  }
  return dark
}
const picture=async(name:string)=>{
  const image=new Image()
  image.src=shot(name)
  await image.decode()
  return image
}
function sheet(image:HTMLImageElement) {
  const canvas=document.createElement('canvas')
  canvas.width=image.naturalWidth
  canvas.height=image.naturalHeight
  const pen=canvas.getContext('2d',{willReadFrequently:true})!
  pen.imageSmoothingQuality='high'
  pen.drawImage(image,0,0)
  return {canvas,pen}
}
async function mix(car:Model,dress:Dress,key:string) {
  mixed.set(key,undefined)
  if(typeof Image==='undefined') return
  try {
    const [,colour,style,]=key.split('|')
    const [base,light]=await Promise.all(colour ? [picture(car.id+'-black'),picture(car.id+'-white')] : [picture(car.id)])
    const {canvas,pen}=sheet(base)
    if(light) {
      const own=pen.getImageData(0,0,canvas.width,canvas.height)
      mixPaint(own.data,sheet(light).pen.getImageData(0,0,canvas.width,canvas.height).data,colour)
      pen.putImageData(own,0,0)
    }
    const spot=plates[car.id]
    if(spot && dress.plate) {
      await document.fonts?.load('800 100px "Barlow Condensed"',dress.plate).catch(()=>{})
      const face=document.createElement('canvas')
      paintPlateFace(face,dress.plate,(style as PlateStyle)||'classic')
      const [,ax,ay,bx,by,cx,cy,dx,dy]=spot as unknown as readonly number[], strips=8
      // Narrow strips follow the perspective, the light of the workshop dims the enamel a little.
      pen.filter='brightness(.94)'
      for(let i=0;i<strips;i++) {
        const u=i/strips, x=ax+(bx-ax)*u, y=ay+(by-ay)*u, low=cy+(dy-cy)*(u+.5/strips), high=ay+(by-ay)*(u+.5/strips)
        pen.setTransform((bx-ax)/512,(by-ay)/512,(cx-ax+(dx-bx))/256,(low-high)/128,x,y)
        const w=512/strips, over=i<strips-1?2:0
        pen.drawImage(face,i*w,0,w+over,128,0,0,w+over,128)
      }
      pen.setTransform(1,0,0,1,0,0)
      pen.filter='none'
    }
    const blob=await new Promise<Blob|null>(done=>canvas.toBlob(done,'image/webp',.92))
    if(!blob) return
    const src=URL.createObjectURL(blob)
    mixed.set(key,src)
    const name=key.replace(/[^\p{L}\p{N}|#-]/gu,'_')
    for(const image of document.querySelectorAll<HTMLImageElement>('img[data-mix]')) if(image.dataset.mix===name) image.src=src
  } catch { /* the car stands there in its own colours */ }
}
