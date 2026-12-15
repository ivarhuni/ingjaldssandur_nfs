import * as T from 'three'
import type { Tune } from './types'
import { BodyMesh, mix, type P } from './body-mesh'
import { vehicleDetail } from './vehicle-detail'
import { roadRim } from './road-rims'

const tau=2*Math.PI
export const bikeRadius=.318
export const frontZ=-.735, rearZ=.735
export const wheelWidth=(front:boolean)=>front?.136:.206

// A round carcass rides on the shoulder when the machine banks. Normalized
// coordinates retain the gravel shader's axial/distance conventions.
function tyre(track:number, tune:Tune) {
  const g=new BodyMesh()
  const material=new T.MeshStandardMaterial({
    name:'Tire',color:0x262833,roughness:.77,side:T.DoubleSide
  })
  material.customProgramCacheKey=()=>'rolling-tire-bike'
  const n=vehicleDetail(48,64,88), rows=vehicleDetail(12,16,20)
  const surface=(u:number,v:number):P=>{
    const a=tau*u
    const b=(v-.5)*Math.PI
    const r=1-(1-Math.cos(b))*.23
    return [Math.sin(b),r*Math.cos(a),r*Math.sin(a)]
  }
  // The two channels of a wet tyre, or crossed ridges on a gravel casing.
  g.grid(material,n,rows,surface,(u,v)=>[v,32*u])
  for(const s of [-1,1]){
    g.grid(material,n,2,(u,v)=>{
      const a=tau*u
      const r=.77-.092*v
      return [s*(1-.26*v*v),r*Math.cos(a),r*Math.sin(a)]
    },()=>[0,0])
  }
  const w=64,h=32,data=new Uint8Array(w*h*4)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const shoulder=Math.abs(2*(x+.5)/w-1)
    const bend=(y/h+shoulder*.71)%1
    const wet=shoulder<.82 && (Math.abs(shoulder-.2)<.03 || (bend<.094 && shoulder>.25))
    const dirt=bend<.16 || Math.abs(shoulder-.25)<.06 || Math.abs(shoulder-.6)<.065
    const groove=tune.tyres==='gravel'?dirt:tune.tyres==='standard' && wet
    const shade=groove && x!==0?49:229-18*shoulder
    data.set([shade,shade,shade,255],4*(y*w+x))
  }
  const tread=new T.DataTexture(data,w,h)
  tread.wrapT=T.RepeatWrapping
  tread.generateMipmaps=true
  tread.minFilter=T.LinearMipmapLinearFilter
  tread.magFilter=T.LinearFilter
  tread.needsUpdate=true
  material.map=tread
  const group=new T.Group()
  g.finish(group)
  const tyre=group.children[0]
  tyre.scale.set(track/2,bikeRadius,bikeRadius)
  return tyre
}

const polar=(x:number,r:number,a:number):P=>[x,r*Math.cos(a),r*Math.sin(a)]

export function bikeWheel(front:boolean, tune:Tune) {
  const wheel=new T.Group()
  wheel.name=front?'Front wheel':'Rear wheel'
  const width=wheelWidth(front)
  wheel.add(tyre(width,tune))
  const g=new BodyMesh(),rim=roadRim('motorbike',tune.rim,tune.finish)!
  const silver=new T.MeshStandardMaterial({name:'Turned rotors',color:0xd2d9da,metalness:.76,
    roughness:.35,side:T.DoubleSide})
  const alloy=new T.MeshStandardMaterial({name:'Wheel and hub',color:rim.face,metalness:.76,
    roughness:.26,side:T.DoubleSide})
  const stripe=new T.MeshStandardMaterial({name:'Rim stripe',color:tune.paint,roughness:.38,
    metalness:.26,side:T.DoubleSide})
  const sides=vehicleDetail(32,40,52)
  const lip=width*.375
  const cylinder=(mat:T.Material,r:number,x:number,z:number)=>{
    g.grid(mat,sides,1,(u,v)=>polar(mix(x,z,v),r,tau*u))
  }
  cylinder(alloy,.219,-lip,lip)
  cylinder(alloy,.204,-lip,lip)
  cylinder(silver,.033,-.075,.075)
  for(const s of [-1,1]){
    const ring=(mat:T.Material,x:number,r:number,w:number)=>{
      g.grid(mat,sides,1,(u,v)=>polar(s*x,r+v*w,tau*u))
    }
    ring(alloy,lip,.204,.021)
    ring(stripe,lip+.0008,.21,.007)
    ring(silver,lip+.001,.221,.0028)
    ring(alloy,.033,.026,.027)
    ring(silver,.075,0,.033)
    // Full floating front discs, single smaller rear disc and chain sprocket.
    const radius=front?.157:s<0?.119:.108
    const x=front?.069:.085
    const rotor=front||s<0
    const mat=rotor?silver:alloy
    ring(mat,x,radius-.022,.022)
    cylinder(mat,radius,s*x,s*(x-.006))
    for(let i=0;i<8;i++){
      const a=i*tau/8
      g.beam(mat,polar(s*x,.032,a),polar(s*x,radius-.021,a+.24),.016,.008,1.32)
      g.oval(alloy,polar(s*(x+.001),radius-.014,a),.003,.005,.005,5)
    }
  }
  // A motorcycle casting has one web between both lips rather than two
  // mirrored car wheel faces. Keep the workshop's spoke count and sweep.
  for(let i=0;i<rim.count;i++){
    const a=i*tau/rim.count, b=a+rim.profile.w
    const fork=rim.style==='fork'||rim.style==='mesh'||rim.style==='clover'
    const split=rim.style==='pair'
    const thick=rim.style==='blade'||rim.style==='turbine'
    const w=thick?.041:split||rim.style==='mesh'?.012:.021
    if(fork){
      const joint=polar(0,.129,a+rim.profile.w*.35)
      g.beam(alloy,polar(0,.035,a),joint,w,.039,.8)
      for(const sign of [-1,1])g.beam(alloy,joint,polar(0,.213,b+sign*.14),w*.74,.029,.81)
    }else if(split){
      for(const sign of [-1,1])g.beam(alloy,polar(0,.038,a+sign*.22),polar(0,.214,b+sign*.083),w,.034)
    }else{
      g.beam(alloy,polar(0,.038,a),polar(0,.215,b),w,.045,thick?1.54:.85)
    }
  }
  g.finish(wheel)
  return wheel
}
