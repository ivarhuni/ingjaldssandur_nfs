import { InstancedMesh, Matrix4, Vector3, type Object3D } from 'three'
import { lightFinish } from './grid-reflections'
import type { Track } from './types'

// The race down road 624 ends 450 m before Sæból under an arch with flags. Nobody
// races in this mission, so the arch, its flags and its red light are away while it lasts. The
// valley is kept from mission to mission: the answer puts everything back.
const flags=[-27,-13,12,26]
export function clearFinish(root:Object3D,track:Track) {
  let scene=root
  while(scene.parent)scene=scene.parent
  const away:Object3D[]=[],posts:{mesh:InstancedMesh,index:number,matrix:Matrix4}[]=[]
  const base=track.width/2+1.81,spots=flags.flatMap(d=>{
    const {position:{x,z},right}=track.at(track.length+d)
    return [-1,1].map(side=>({x:x+right.x*base*side,z:z+right.z*base*side}))
  })
  const at=new Vector3(),none=new Matrix4().makeScale(0,0,0)
  scene.traverse(o=>{
    if((o.name==='Finish arch'||o.name==='Road 624 · finish')&&o.visible){o.visible=false;away.push(o);return}
    if(!(o instanceof InstancedMesh)||!['steel','lenses','banner'].includes(o.name))return
    for(let i=0;i<o.count;i++) {
      const matrix=new Matrix4()
      o.getMatrixAt(i,matrix)
      at.setFromMatrixPosition(matrix)
      // A flag's cloth hangs beside its post.
      if(spots.some(p=>Math.hypot(p.x-at.x,p.z-at.z)<.6))posts.push({mesh:o,index:i,matrix})
    }
  })
  for(const {mesh,index} of posts){mesh.setMatrixAt(index,none);mesh.instanceMatrix.needsUpdate=true}
  lightFinish(track,false)
  return ()=>{
    lightFinish(track,true)
    for(const o of away)o.visible=true
    for(const {mesh,index,matrix} of posts){mesh.setMatrixAt(index,matrix);mesh.instanceMatrix.needsUpdate=true}
  }
}
