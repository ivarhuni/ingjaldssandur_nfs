import * as T from 'three'
import { drain, type Steps } from './steps'

const size=256
let print:Uint8Array<ArrayBuffer> | undefined

// A repeating patch of bent and cut grass at roughly a centimetre per
// pixel. Each stem darkens the ground below its root, curves over and
// catches light on one edge. Keep the dry tips in their own channel.
function* blades(): Steps<Uint8Array<ArrayBuffer>> {
  let state=0x6242026
  const random=()=> (state=Math.imul(state,1664525)+1013904223>>>0)/4294967296
  const data=new Uint8Array(size*size*2)
  for(let i=0;i<data.length;i+=2)data[i]=79+random()*49
  const index=(x:number,y:number)=>(((y&255)<<8)+(x&255))*2
  for(let i=0;i<1230;i++) {
    if(i%100===0) yield
    const u=random()*size, v=random()*size
    const sweep=3.54+1.67*(random()-.5)+.55*Math.sin(u*.049+v*.098)
    const dry=random()**3
    const height=4+7*random()
    for(let j=0;j<5;j++) {
      const angle=sweep+(random()-.5)*(j===4?5.8:2)
      const len=height*(.53+random()*.87), curl=(random()-.5)*1.17
      const x=Math.cos(angle),y=Math.sin(angle)
      const a=u+4*random(),b=v+4*random(),fibre=64+126*random()
      for(let k=0;k<=len;k++) {
        const q=k/len,r=k*q*curl
        const px=Math.floor(a+x*k-y*r),py=Math.floor(b+y*k+x*r)
        const shadow=index(px+1,py+1)
        data[shadow]=data[shadow]*(.62+q*.24)
        const at=index(px,py)
        data[at]=Math.min(255,51+q*fibre+(j===4?23:0))
        data[at+1]=q*dry*255
      }
    }
  }
  return data
}

export function* turfSteps(): Steps<void> { print??=yield* blades() }
export function turfTexture() {
  const map=new T.DataTexture(print??=drain(blades()),size,size,T.RGFormat)
  map.name='Ingjaldssandur · bent stems'
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.anisotropy=2
  map.needsUpdate=true
  return map
}

export const turfGLSL=/* glsl */`
  uniform sampler2D stems;
  vec3 turfLight(vec2 base, float range, float area, float gust, vec4 turf, vec4 rubble) {
    // Bend over the same wind front as the taller roadside clumps. Warp
    // the larger sample only. Keep derivatives smooth over the leaf tips.
    vec2 dx=dFdx(base), dy=dFdy(base);
    float near = area*(1.-smoothstep(14.,52.,range));
    if(near<.001) return vec3(1.);
    mat2 lay=mat2(.946,.323,-.323,.946);
    vec2 warp=.41*rubble.gr+.12*turf.rg;
    vec2 flow=vec2(-.067,-.028)*(gust-.31);
    vec2 bent=textureGrad(stems,(base+warp+flow)/3.48,dx/3.48,dy/3.48).rg;
    vec2 tips=textureGrad(stems,lay*(base+flow*.51)/1.81,lay*dx/1.81,lay*dy/1.81).rg;
    float crosslight=.69*(bent.r-.387)+.58*(tips.r-.387);
    float straw=bent.g+.59*tips.g-.089;
    return 1.+near*(crosslight+vec3(.34,.15,-.12)*straw);
  }
`
