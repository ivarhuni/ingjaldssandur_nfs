import * as T from 'three'
import { elevation } from './elevation'
import { waveSpectrum, waveSteps } from './coastal-waves'
import { drain, type Steps } from './steps'
import type { Track } from './types'

// ÍslandsDEM v1.0, as in docs/elevation.md. A panorama sampled from the
// sea would mirror a headland all the way up Áin. Measure the apparent
// skyline along the valley instead, every 75 metres on three parallel lines.
// R = sine of ridge elevation, G = distance from the water in 20 m steps.
const width=128, rows=81, planes=3
const lat=66.0346, lon=-23.6845
function* skyline():Steps<Uint8Array<ArrayBuffer>> {
  const data=new Uint8Array(width*rows*planes*2)
  for(let i=0;i<width;i++) {
    if(i%4===0) yield
    const angle=(i/width-.5)*Math.PI*2
    const east=Math.sin(angle)/45400, south=Math.cos(angle)/111500
    for(let k=0;k<planes;k++) for(let j=0;j<rows;j++) {
      const x=lon+(k-1)*395/45400, y=lat-(j-40)*75/111500
      const level=elevation(y,x)
      let slope=0, range=5100
      for(let d=165;d<5100;d=d*1.19+39) {
        const height=elevation(y-d*south,x+d*east)-level
        if(height>d*slope) { slope=height/d; range=d }
      }
      const offset=2*(i+width*(j+k*rows))
      data[offset]=Math.round(255*slope/Math.sqrt(1+slope*slope))
      data[offset+1]=Math.round(range/20)
    }
  }
  return data
}

// Periodic rounded shingle with an independent lens mask along the
// boundaries. Mip filtering keeps even a grazing view free of sparkles.
// Refract the pebbles in world space but advect the light on top of them.
function* shingle():Steps<Uint8Array<ArrayBuffer>> {
  const size=256, cells=16
  const pixels=new Uint8Array(size*size*4)
  let seed=87
  const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  const sites=Float32Array.from({length:cells*cells*4},random)
  for(let j=0;j<size;j++) for(let i=0;i<size;i++) {
    if(i===0 && j%16===0) yield
    const x=(i+.5)*cells/size, y=(j+.5)*cells/size
    const col=Math.floor(x), row=Math.floor(y)
    let near=8, second=8, stone=0, normal=0
    for(let v=row-1;v<=row+1;v++) for(let u=col-1;u<=col+1;u++) {
      const n=4*((u&15)+(v&15)*cells)
      const dx=x-u-.1-.8*sites[n], dy=y-v-.1-.8*sites[n+1]
      const d=dx*dx+dy*dy
      if(d<near) { second=near; near=d; stone=n; normal=dx-dy*.42 }
      else second=Math.min(second,d)
    }
    const edge=Math.sqrt(second)-Math.sqrt(near), p=4*(i+j*size)
    const body=T.MathUtils.smoothstep(edge,.01,.26)
    pixels[p]=255*T.MathUtils.clamp(.08+body*(.44+normal*.62+sites[stone+2]*.43-near*.66),0,1)
    pixels[p+1]=255*sites[stone+3]
    pixels[p+2]=255*(1-T.MathUtils.smoothstep(edge,0,.19))
    pixels[p+3]=255*T.MathUtils.smoothstep(edge,0,.48)
  }
  return pixels
}

let ridges:Uint8Array<ArrayBuffer>|undefined, gravel:Uint8Array<ArrayBuffer>|undefined
/** The three prints ahead of the water, a little at a time. */
export function* tidalSteps(bay:boolean):Steps<void> {
  gravel??=yield* shingle()
  if(bay) ridges??=yield* skyline()
  yield* waveSteps()
}
export function tidalMaps(track:Track,high:boolean,bay:boolean) {
  // Cache the survey bytes, never the disposable scene textures.
  const floor=high?new T.DataTexture(gravel??=drain(shingle()),256,256):null
  if(floor) {
    floor.name='Áin · shingle and caustic lens'
    floor.wrapS=floor.wrapT=T.RepeatWrapping
    floor.magFilter=T.LinearFilter
    floor.minFilter=T.LinearMipmapLinearFilter
    floor.generateMipmaps=true
    floor.needsUpdate=true
  }
  const profile=high&&bay?new T.Data3DTexture(ridges??=drain(skyline()),width,rows,planes):null
  if(profile) {
    profile.name='Áin · valley skyline'
    profile.format=T.RGFormat
    profile.wrapS=T.RepeatWrapping
    profile.magFilter=profile.minFilter=T.LinearFilter
    profile.needsUpdate=true
  }
  return {
    tidalWaves:{value:high?waveSpectrum():null},
    tidalFloor:{value:floor}, riverProfile:{value:profile},
    riverOrigin:{value:profile?new T.Vector2((track.lon-lon)*45400,(lat-track.lat)*111500):null},
  }
}
