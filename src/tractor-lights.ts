import * as T from 'three'
import { drain, type Steps } from './steps'

// The left half holds the fluted round lens, the right the horizontal
// LED bar. Use the same mould for the brake lamps and amber indicators.
function* makeLenses():Steps<Uint8Array<ArrayBuffer>> {
  const data=new Uint8Array(256*128*4)
  const band=(x:number,r:number)=>Math.exp(-((x/r)**2))
  for(let j=0;j<128;j++) for(let i=0;i<256;i++) {
    if(i===0 && j%16===0) yield
    const x=((i%128)-63.5)/60, y=(j-63.5)/60
    const round=i<128
    const r=Math.hypot(x,y)
    const d=round ? r : Math.max(Math.abs(x),Math.abs(y))
    const flute=round ? Math.cos(24*Math.atan2(y,x)) : Math.cos(x*41)
    const filament=round ? band(r-.67,.116)+.77*band(r,.36) : band(y-.04,.343)
    const rim=band(d-.915,.047)
    const glint=band(y-.57,.086)*band(x+.32,.51)
    const luma=.65+.09*flute+.52*filament+.2*rim+.43*glint
    const value=Math.min(1,luma)*(1-.57*T.MathUtils.smoothstep(d,.9,1.01))
    const offset=(256*j+i)*4
    data[offset]=255*value
    data[offset+1]=255*value*(.68+.32*Math.min(1,glint+filament))
    data[offset+2]=255*value*(.42+.58*Math.min(1,glint+filament))
    data[offset+3]=255
  }
  return data
}
let pixels:Uint8Array<ArrayBuffer> | undefined
export function* lensSteps():Steps<void> { pixels ??= yield* makeLenses() }

export function tailLenses() {
  pixels ??= drain(makeLenses())
  const map=new T.DataTexture(pixels,256,128)
  map.colorSpace=T.SRGBColorSpace
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

// Project through the bezel, including the rounded edges. The built-in
// box UVs would repeat the filament on every narrow bevel.
export function lensUV(mesh:T.BufferGeometry,w:number,h:number,round=false) {
  const p=mesh.getAttribute('position'),uv=mesh.getAttribute('uv')
  for(let i=0;i<p.count;i++) {
    uv.setXY(i,(round ? .25 : .75)+.46875*p.getX(i)/w,.5+.9375*p.getY(i)/h)
  }
  return mesh
}

// A light guide carries the bright filament along its length, including
// the upright returns. Keep the dark rubber edge on the separate housing.
export function guideUV(mesh:T.BufferGeometry,w:number,h:number) {
  const p=mesh.getAttribute('position'),uv=mesh.getAttribute('uv')
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i)/w, y=p.getY(i)/h
    uv.setXY(i,.75+.423*(w>=h ? x : y),.52+.44*(w>=h ? y : x))
  }
  return mesh
}

// One continuous horseshoe set into each stepped Superstock pod. The
// two legs bend around a common heel, leaving the black pocket open.
export function horseshoe() {
  const outline=new T.Shape()
  outline.moveTo(-.087,.088)
  for (const [x,y] of [[-.087,-.072],[-.053,-.11],[.053,-.11],[.087,-.072],
    [.087,.088],[.029,.088],[.029,-.039],[.021,-.05],[-.021,-.05],
    [-.029,-.039],[-.029,.088]]) outline.lineTo(x,y)
  outline.closePath()
  const lens=new T.ExtrudeGeometry(outline,{depth:.042,bevelEnabled:false})
  return guideUV(lens,.174,.22)
}

// The Fjall roof beacon carries one rotating amber reflector. It lights
// the observer only when it sweeps past, from any camera angle.
export function makeBeacon(body:T.Group, halo:T.Texture, roof:number) {
  const pivot=new T.Group()
  pivot.name='Fjall beacon'
  pivot.position.set(-.472,roof+.222,1.247)
  body.add(pivot)
  const lens=new T.CylinderGeometry(.078,.091,.112,32,4,true)
  const p=lens.getAttribute('position')
  const colors=[],color=new T.Color()
  const tint=new T.Color(0xff6510),white=new T.Color(0xffef8d)
  for(let i=0;i<p.count;i++){
    const y=Math.abs(p.getY(i)/.056)
    const f=Math.max(0,p.getZ(i)/.084)
    color.lerpColors(tint,white,Math.min(1,f**16*(1-y)))
    color.multiplyScalar(1-.66*y**4)
    colors.push(color.r,color.g,color.b)
  }
  lens.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  pivot.add(new T.Mesh(lens,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})))
  const haze=new T.MeshBasicMaterial({color:0xff9a26,transparent:true,depthWrite:false,
    toneMapped:false,map:halo,opacity:.88,blending:T.AdditiveBlending})
  pivot.add(new T.Mesh(new T.PlaneGeometry(.65,.47).translate(0,0,.09),haze))
  return (dt:number,motion:boolean) => {
    if (!motion) pivot.rotation.y=0
    else if (dt>0) pivot.rotation.y=(pivot.rotation.y+dt*2*Math.PI*.74)%(2*Math.PI)
  }
}
