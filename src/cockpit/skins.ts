import * as T from 'three'
import { drain, type Steps } from '../steps'

// What the parts of a cabin are covered with, seen from half a metre away:
// hide, moulded plastic, cloth, brushed metal. One small tile of each, made
// here once and shared by every interior. Red and green hold the slope, blue
// how deep a point lies and alpha what its wear or its thread does to the gloss.

/** Its place in the stack. The order is known to the shader (material.ts). */
export const skins=['plain','hide','moulded','woven','knit','brushed','enamel','velour'] as const
export type Skin=typeof skins[number]
/** One tile in metres. */
export const tiles:readonly number[]=[.42,.092,.046,.030,.036,.110,.200,.052]

const size=512
type Field=Float32Array
const wrap=(i:number,n:number)=>((i%n)+n)%n

function dice(seed:number) { return ()=>(seed=(seed*16807)%2147483647)/2147483647 }

/** Soft hills that repeat after a tile: cells of them across x and y. */
function* hills(nx:number, ny:number, seed:number):Steps<Field> {
  const r=dice(seed), grid=Float32Array.from({length:nx*ny},r), out=new Float32Array(size*size)
  for (let y=0;y<size;y++) {
    if (y%64===63) yield
    const v=y/size*ny, j=Math.floor(v), fy=v-j, sy=fy*fy*(3-2*fy), a=j%ny*nx, b=(j+1)%ny*nx
    for (let x=0;x<size;x++) {
      const u=x/size*nx, i=Math.floor(u), fx=u-i, sx=fx*fx*(3-2*fx), p=i%nx, q=(i+1)%nx
      out[y*size+x]=(grid[a+p]*(1-sx)+grid[a+q]*sx)*(1-sy)+(grid[b+p]*(1-sx)+grid[b+q]*sx)*sy
    }
  }
  return out
}
/** Cells of skin: how far a point is from the crease between two of them, 0..1, and the lift of its own cell. */
function* cells(n:number, seed:number, crease:number, bend=0):Steps<[Field,Field]> {
  const r=dice(seed), at=Float32Array.from({length:n*n*3},r), wall=new Float32Array(size*size), lift=new Float32Array(size*size)
  const wx=bend ? yield* hills(n/2|0,n/2|0,seed+5) : undefined, wy=bend ? yield* hills(n/2|0,n/2|0,seed+9) : undefined
  for (let y=0;y<size;y++) {
    if (y%16===15) yield
    for (let x=0;x<size;x++) {
    const o=y*size+x, u=x/size*n+(wx ? (wx[o]-.5)*bend : 0), v=y/size*n+(wy ? (wy[o]-.5)*bend : 0), cx=Math.floor(u), cy=Math.floor(v)
    let one=9, two=9, own=0
    for (let j=-1;j<=1;j++) for (let i=-1;i<=1;i++) {
      const k=3*(wrap(cy+j,n)*n+wrap(cx+i,n)), dx=cx+i+.12+.76*at[k]-u, dy=cy+j+.12+.76*at[k+1]-v, d=dx*dx+dy*dy
      if (d<one) { two=one; one=d; own=at[k+2] } else if (d<two) two=d
    }
    const t=Math.min(1,(Math.sqrt(two)-Math.sqrt(one))/crease)
    wall[o]=t*(2-t)
    lift[o]=own
    }
  }
  return [wall,lift]
}

/** Height and gloss of one layer, both 0..1. depth is how steep its slopes read. */
function* layer(skin:Skin):Steps<{h:Field, g:Field, depth:number}> {
  const n=size*size, h=new Float32Array(n), g=new Float32Array(n).fill(.5)
  if (skin==='plain') {
    // Hands have been here: wiped smears, a few hairlines, dust along nothing in particular.
    const a=yield* hills(5,7,11), b=yield* hills(23,9,12), c=yield* hills(90,90,13), r=dice(77)
    for (let i=0;i<n;i++) { h[i]=.5; g[i]=Math.min(1,Math.max(0,.18+.62*a[i]*b[i]+.24*c[i]*c[i])) }
    for (let k=0;k<120;k++) {
      let x=r()*size, y=r()*size, way=r()*6.28
      const long=30+r()*150, turn=(r()-.5)*.02, deep=.10+.22*r()
      for (let s=0;s<long;s++) { const o=wrap(Math.round(y),size)*size+wrap(Math.round(x),size); h[o]-=deep; g[o]=Math.min(1,g[o]+.25); x+=Math.cos(way); y+=Math.sin(way); way+=turn }
    }
    return {h,g,depth:.5}
  }
  if (skin==='hide') {
    const [big,lift]=yield* cells(46,21,.42,.9), [small]=yield* cells(118,22,.5), slow=yield* hills(6,6,23)
    for (let i=0;i<n;i++) { h[i]=big[i]*(.70+.30*lift[i])*(.80+.20*small[i])*(.86+.28*slow[i]); g[i]=.30+.42*slow[i]+.25*(1-big[i]) }
    return {h,g,depth:5.4}
  }
  if (skin==='moulded') {
    const [big,lift]=yield* cells(40,31,.55,.7), fine=yield* hills(256,256,32)
    for (let i=0;i<n;i++) { h[i]=Math.min(1,big[i]*(.55+.45*lift[i]))+.10*fine[i]; g[i]=.35+.3*lift[i] }
    return {h,g,depth:6.0}
  }
  if (skin==='woven' || skin==='velour') {
    // Two over, two under. Each thread is a little different from the next.
    const threads=skin==='woven' ? 44 : 32, r=dice(41), warm=Array.from({length:threads},r), cold=Array.from({length:threads},r), fuzz=yield* hills(256,128,42)
    for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
      const o=y*size+x, u=x/size*threads, v=y/size*threads, i=Math.floor(u), j=Math.floor(v), over=wrap(i+j,4)<2
      const a=Math.sin(Math.PI*(u-i)), b=Math.sin(Math.PI*(v-j)), k=over ? a : b, along=wrap(over ? j+i : i+j,2)+(over ? v-j : u-i), hump=Math.sin(Math.PI*Math.min(1,along/2))
      if (skin==='velour') { h[o]=.35+.4*fuzz[o]+.25*a*a; g[o]=warm[i]*.5+.5*fuzz[o] }
      else { h[o]=.15+.70*Math.sqrt(k)*(.55+.45*hump)+.15*fuzz[o]; g[o]=(over ? warm[i] : cold[j])*.75+.25*fuzz[o] }
    }
    return {h,g,depth:skin==='woven' ? 7 : 3.2}
  }
  if (skin==='knit') {
    const a=yield* hills(170,170,51), b=yield* hills(80,64,52)
    for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
      const o=y*size+x, row=y/size*52, i=Math.floor(row), c=(x/size*52+.5*(i%2)), d=Math.hypot(c-Math.floor(c)-.5,row-i-.5)
      h[o]=.55*Math.min(1,d*2.6)+.30*a[o]+.15*b[o]; g[o]=.3+.5*b[o]
    }
    return {h,g,depth:3}
  }
  if (skin==='brushed') {
    // Long strokes along the first axis.
    const a=yield* hills(5,512,61), b=yield* hills(11,256,62), c=yield* hills(3,90,63)
    for (let i=0;i<n;i++) { h[i]=.55*a[i]+.30*b[i]+.15*c[i]; g[i]=.2+.6*b[i]*.6+.35*c[i] }
    return {h,g,depth:1.1}
  }
  // Paint from a gun lies in soft waves, and thirty summers have rubbed it.
  const a=yield* hills(64,64,71), b=yield* hills(27,27,72), [chip,own]=yield* cells(23,73,.5,1.2), wide=yield* hills(7,7,74)
  for (let i=0;i<n;i++) { h[i]=.62*a[i]+.38*b[i]; g[i]=Math.min(1,.18+.5*wide[i]*b[i]+(own[i]>.93 ? .5*chip[i] : 0)) }
  return {h,g,depth:.8}
}

let stack:T.DataArrayTexture|undefined
export const skinStack=()=>stack ?? drain(skinSteps())
/** The same in slices, for a menu that is on the screen. */
export function* skinSteps():Steps<T.DataArrayTexture> {
  if (stack) return stack
  const data=new Uint8Array(size*size*4*skins.length)
  for (const [z,skin] of skins.entries()) {
    const {h,g,depth}=yield* layer(skin), base=z*size*size*4
    yield
    for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
      const o=y*size+x, dx=(h[y*size+(x+1)%size]-h[y*size+(x+size-1)%size])*depth*.5, dy=(h[(y+1)%size*size+x]-h[(y+size-1)%size*size+x])*depth*.5, k=1/Math.sqrt(1+dx*dx+dy*dy), p=base+4*o
      data[p]=127.5-127.5*dx*k; data[p+1]=127.5-127.5*dy*k
      data[p+2]=255*Math.min(1,Math.max(0,h[o])); data[p+3]=255*Math.min(1,Math.max(0,g[o]))
    }
    yield
  }
  // Somebody who could not wait may have made it whole meanwhile.
  if (stack) return stack
  stack=new T.DataArrayTexture(data,size,size,skins.length)
  stack.name='What a cabin is covered with'
  stack.format=T.RGBAFormat
  stack.wrapS=stack.wrapT=T.RepeatWrapping
  stack.magFilter=T.LinearFilter
  stack.minFilter=T.LinearMipmapLinearFilter
  stack.generateMipmaps=true
  stack.anisotropy=8
  stack.needsUpdate=true
  return stack
}
