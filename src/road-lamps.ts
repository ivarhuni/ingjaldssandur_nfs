import { vehicleDetail } from './vehicle-detail'
import * as T from 'three'
import type { UV } from './body-mesh'
import { drain, type Steps } from './steps'

// Each tile describes a lens mould, independent of the light source inside.
// Unmapped tubes and the smallest elements sample the plain white corner.
export const lens={
  ribbon:1, fluted:2, clear:3, round:4, halogen:5, diodes:6, prism:7,
}
export function lensUV(tile:number,u:number,v:number):UV {
  return [((tile%4)+.035+.93*u)/4,(Math.floor(tile/4)+.035+.93*v)/2]
}
let pixels:Uint8Array<ArrayBuffer>|undefined
function* lampData(size:number):Steps<Uint8Array<ArrayBuffer>> {
  const data=new Uint8Array(size*size*8*4)
  const wave=(v:number)=>Math.cos(2*Math.PI*v)
  const peak=(x:number,w:number)=>Math.exp(-((x/w)**2))
  for(let y=0;y<2*size;y++)for(let x=0;x<4*size;x++){
    if(x===0 && y%8===0) yield
    const tile=4*Math.floor(y/size)+Math.floor(x/size)
    const u=((x%size+.5)/size-.5)/.465
    const v=((y%size+.5)/size-.5)/.465
    const r=Math.hypot(u,v)
    const edge=1-.43*T.MathUtils.smoothstep(Math.max(Math.abs(u),Math.abs(v)),.79,1.02)
    const line=.12*peak(v-.67,.085)
    const ribs=.09*wave(u*8)+.065*wave(v*4.5)+.036*wave(u*15)
    const core=peak(u,.63)*peak(v,.71)
    let l=1,g=1,b=1
    if(tile===lens.ribbon) {
      // A bright light pipe behind darker flanks. The same mould also
      // appears in the white projectors, so keep the profile neutral.
      const pipe=size>128 ? .49+.71*peak(v,.44) : .7+.38*peak(v,.47)
      l=edge*(pipe+.042*wave(u*14)+line)
    } else if(tile===lens.fluted || tile===lens.clear || tile===lens.prism) {
      l=edge*(.67+.34*core+ribs+line+.044*wave(6*u+3*v))
      if(tile===lens.clear)l*=.77
      if(tile===lens.prism)l*=.83
    } else if(tile===lens.round) {
      const fins=.07*wave(12*Math.atan2(v,u)/Math.PI)
      if(size>128) {
        // Raised rim, mirrored bowl and the small reflection in its cap.
        const cap=peak(u+.16,.35)*peak(v-.23,.127)
        l=.32+.48*peak(r,.39)+.48*peak(r-.71,.083)+.34*peak(r-.9,.042)
          +.66*cap+fins*peak(r-.52,.3)
      } else l=.52+.43*peak(r,.58)+.4*peak(r-.69,.105)+.13*wave(4*r)+fins
      g=.78+.22*peak(r,.63)
    } else if(tile===lens.halogen) {
      l=edge*(.60+.49*core+.065*wave(u*10)+.083*wave(v*3)+line+.12*peak(r-.61,.08))
      b=.74
      g=.925
    } else if(tile===lens.diodes) {
      const led=peak(v,.65)*(.68-.32*wave(u*6))
      l=edge*(.49+.67*led+line)
    }
    // A second row of small prism facets catches the light at close range.
    // Mip levels blend these ridges back into the broad flutes at distance.
    if(size>96 && tile!==0) {
      const ribs = tile===lens.round ? r*28 : u*19+v*12
      l*=1+.045*wave(ribs)
      if(size>128) l*=1+.032*wave(v*29-u*16)
    }
    const index=(y*size*4+x)*4
    const light=255*T.MathUtils.clamp(l,0,1)
    data[index]=light
    data[index+1]=light*g
    data[index+2]=light*b
    data[index+3]=255
  }
  return data
}

const lampSize=()=>vehicleDetail(96,128,160)
/** The lens moulds ahead of the first road car, some rows at a time. */
export function* lampSteps():Steps<void> {
  const size=lampSize()
  if(pixels?.length!==size*size*8*4) pixels=yield* lampData(size)
}
// The colour references also drive the one-draw distant cars. Re-expose
// them in place on a change of sky, leaving the brake's thermal state alone.
const exposure = new WeakMap<T.Material, (dusk:number)=>void>()
export function setRunningLight(material:T.Material, dusk:number) {
  exposure.get(material)?.(dusk)
}

/** power lifts the red lamps above the white of the picture, for the thin light guides of a modelled body. */
export function roadLamps(classic:boolean,glow:T.SpriteMaterial,power=1) {
  const size=lampSize()
  if(pixels?.length!==size*size*8*4) pixels=drain(lampData(size))
  const map=new T.DataTexture(pixels,size*4,size*2)
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.colorSpace=T.SRGBColorSpace
  map.needsUpdate=true
  const lit=(name:string,color:number)=>new T.MeshBasicMaterial({
    name,color,map,side:T.DoubleSide,toneMapped:false,userData:{castShadow:false}
  })
  const tail=lit('Running lamps',classic ? 0x5a0711 : size>128 ? 0xff5027 : 0xff3019)
  const stop=lit('Stop lamps',classic ? 0xe51514 : size>128 ? 0x682632 : 0x232d38)
  const amber=lit('Turn signals',0xff9119)
  const headlight=lit('Projectors',classic ? 0xfffcd1 : 0xe2faff)
  tail.color.multiplyScalar(power)
  const running=tail.color.clone(),off=stop.color.clone()
  const rim=new T.Color(classic ? 0xff764b : size>128 ? 0xff997e : 0xff6456)
  const hot=new T.Color(classic ? 0xff8458 : 0xff7257)
  rim.multiplyScalar(power)
  hot.multiplyScalar(power)
  let charge=0, dusk=0
  function update(dt:number,brake:boolean,motion:boolean) {
    // Exact exponential integration keeps the first 50 ms identical at
    // 60 and 120 Hz. A paused redraw preserves the partially heated lamp.
    const rate=classic ? (brake?41:16) : (brake?110:26)
    if(!motion)charge=Number(brake)
    else if(dt>0)charge+=(Number(brake)-charge)*-Math.expm1(-dt*rate)
    stop.color.lerpColors(off,hot,charge)
    tail.color.lerpColors(running,rim,charge)
    if(dusk) {
      // Red light guide, hot filament and reflected light inside the bowl
      // stay separate. The stop signal always has the warmest centre.
      tail.color.r *= 1 + dusk * (classic ? 8.4 : 2.05) / power
      tail.color.g += dusk * (.055 + .124*charge)
      tail.color.b += dusk * (.013 + .026*charge)
      stop.color.r += dusk * ((classic ? .17 : .29) + charge * 1.04)
      stop.color.g += dusk * charge * .19
    }
    // Keep the line visible in snow without filling in the optical centre.
    // The running halo surrenders its headroom to the brake filament.
    glow.opacity=(classic ? .225 : .162)+charge*1.13+dusk*(.34-.2*charge)
    return charge
  }
  exposure.set(tail, amount=>{
    dusk=amount
    glow.color.setRGB(.69 + 1.28*dusk, .007 + .019*dusk, .016 + .009*dusk)
    update(0,false,true)
  })
  update(0,false,false)
  return {tail,stop,headlight,amber,update}
}
