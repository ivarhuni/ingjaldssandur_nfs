import * as T from 'three'
import type { Car } from './types'
import { paintPlate } from './plates'
import { paintBrand } from './brand-badge'
import { vehicleCanvas } from './vehicle-detail'
import { Parts } from './story-machinery-parts'

// One atlas shared by the coloured plate, the nose and the tail. Unlike
// paint-only parts this has to be re-baked when a player changes their name.
export function trailMarkings(parent:T.Group,car:Car,front:number,rear:number,plateY:number,sled=false) {
  if(typeof document==='undefined'||typeof HTMLCanvasElement==='undefined')return
  const {canvas,ctx:c}=vehicleCanvas(512,256)
  if(!c)return
  paintPlate(c,car.id,0,128,512,128)
  paintBrand(c,car,172,6,168,110)
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  const mat=new T.MeshBasicMaterial({map:tex,alphaTest:.35,toneMapped:false})
  const g=new Parts()
  const panel=(z:number,y:number,w:number,h:number,plate=false)=>{
    const face=new T.PlaneGeometry(w,h)
    const uv=face.getAttribute('uv')
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i),v=uv.getY(i)
      uv.setXY(i,plate?u:(172+168*u)/512,plate?v*.5:(140+110*v)/256)
    }
    g.add(0xffffff,face.rotateY(z<0?Math.PI:0).translate(0,y,z))
  }
  panel(rear,plateY,.439,.159,true)
  panel(front,sled?.694:.821,sled?.16:.223,sled?.105:.146)
  panel(rear-.016,plateY+(sled?.134:.161),.148,.097)
  g.finish(parent,'Eldur and number plate',mat)
}
