import * as T from 'three'
import { Parts, dark } from './story-machinery-parts'

// The second seat's own thing on the tractor: a bright trumpet on the cab roof,
// where the lens behind sees it. It swells once with every call. Chrome, not
// brass: yellow on this road is what breaks.

const chrome=0xd9e2e8

export function roofHorn(tractor:T.Object3D) {
  // On whatever roof this cab has, a hand in from its rear left corner.
  tractor.updateMatrixWorld(true)
  const x=-.3,z=.62,top=new T.Vector3(x,6,z).applyMatrix4(tractor.matrixWorld)
  const hit=new T.Raycaster(top,new T.Vector3(0,-1,0)).intersectObject(tractor,true).find(h=>h.object instanceof T.Mesh)
  const roof=hit?6-hit.distance:2.6
  const parts=new Parts(),pivot=new T.Group()
  parts.bar(dark,.03,[0,-.02,-.12],[0,.11,-.12])
  parts.bar(dark,.03,[0,-.02,.2],[0,.11,.2])
  parts.bar(chrome,.028,[0,.13,.27],[0,.13,-.16],16)
  // It opens to the front.
  parts.add(chrome,new T.LatheGeometry([[.028,0],[.034,.1],[.05,.2],[.085,.28],[.15,.33],[.155,.34],[.14,.335],[.07,.26],[.02,.16]]
    .map(([r,y])=>new T.Vector2(r,y)),24).rotateX(-Math.PI/2).translate(0,.13,-.14))
  parts.oval(dark,[.062,.062,.075],[0,.13,.3])
  pivot.name='Ljósin · horn'
  parts.finish(pivot,'Ljósin · horn',new T.MeshStandardMaterial({vertexColors:true,roughness:.36,metalness:.45,emissive:0x20262c,side:T.DoubleSide}))
  pivot.position.set(x,roof,z)
  tractor.add(pivot)
  let call=9
  return (dt:number,blown:boolean)=>{
    if(blown)call=0
    if(call>.8)return
    call+=dt
    const swell=call>.8?0:Math.sin(Math.PI*Math.min(1,call/.7))
    pivot.scale.set(1+.45*swell,1+.45*swell,1+.75*swell)
  }
}
