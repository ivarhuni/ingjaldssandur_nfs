import * as T from 'three'
import { featureAnchor } from './course-cards'
import { makeTrackFrame } from './tracks'
import { Craft, gold, ink, snow, wood, type Festival, type Point } from './race-festival-kit'

// Carved gulls that sit on the seaward fence, their wings folded. The
// perches are staggered in depth and height.
const line=featureAnchor('saebol-1.gulls','gulls.line')
const perches=[
  // Station, height above the road
  [line+26,2.86],[line+36,4.08],[line+49,2.56],[line+68,4.19],
] as const

export function fenceGulls(fair:Festival) {
  const root=fair.place('Sæból 1 · gulls',perches[0][0],-14)
  root.rotation.y=0
  const p=new Craft(),frame=makeTrackFrame()
  function point(s:number,height:number,offset=-14) {
    const {position,right}=fair.track.at(s,frame)
    position.addScaledVector(right,offset).sub(root.position)
    position.y+=height
    return position
  }

  let previous:Point|undefined
  for(const [s,h] of perches){
    const {x,y,z}=point(s,h)
    p.bar(wood,.19,[x,y-5,z],[x,y-.77,z],8,.15)
    p.bar(ink,.24,[x,y-1,z],[x,y-.89,z],8)
    p.bar(0xc08856,.37,[x,y-.89,z],[x,y-.75,z],10)
    const peg:Point=[x,y-1.71,z]
    if(previous)p.bar(wood,.055,previous,peg,5)
    previous=peg
  }
  fair.mount(root,p,'Weathered perches')

  function batch(name:string,count:number) {
    const source=fair.mount(root,p,name)
    root.remove(source)
    const mesh=new T.InstancedMesh(source.geometry,source.material,count)
    mesh.name=name
    root.add(mesh)
    return mesh
  }
  // The head looks along local -Z. A saffron bill, dark wingtips and
  // contrasting tail keep their shape against the snow.
  p.shine(snow,.43)
  p.puff(snow,[0,0,0],[.46,.46,.86],0,10)
  p.puff(snow,[0,.45,-.54],[.42,.45,.44])
  p.bar(gold,.16,[0,.41,-.84],[0,.33,-1.41],8,.04)
  p.shine()
  for(const side of [-1,1]){
    p.puff(ink,[side*.31,.52,-.79],[.092,.098,.09],0,6)
    p.bar(gold,.051,[side*.17,-.25,0],[side*.17,-.7,0],5)
    p.puff(gold,[side*.17,-.7,-.09],[.13,.062,.23],0,6)
  }
  p.facet(snow,[0,0,.35],[-.45,.23,1.27],[.45,.23,1.27])
  const bodies=batch('Gull bodies',perches.length)
  p.shine(snow,.49)
  // Fold the leading edge so a wing still reads against the hill when
  // the driver sees it nearly edge-on. Share the bend with the dark tips.
  p.facet(snow,[0,0,-.18],[1.18,.085,-.48],[.81,0,.44])
  p.facet(0xd7e6f3,[0,0,-.18],[.81,0,.44],[0,0,.25])
  p.facet(snow,[1.18,.085,-.48],[1.56,0,-.17],[.81,0,.44])
  p.shine()
  p.facet(ink,[1.18,.085,-.48],[2.16,0,.36],[1.37,0,0])
  p.facet(ink,[1.37,0,-.1],[1.95,0,.55],[.81,0,.44])
  const wings=batch('Gull wings',perches.length*2)
  const pose=new T.Object3D(),wing=new T.Object3D()
  for(let i=0;i<perches.length;i++){
    const [s,h]=perches[i]
    pose.position.copy(point(s,h))
    pose.rotation.y=Math.atan2(-frame.right.z,frame.right.x)-1.28
    pose.updateMatrix()
    bodies.setMatrixAt(i,pose.matrix)
    for(let j=0;j<2;j++){
      const side=j?1:-1
      wing.position.set(side*.34,.1,0)
      wing.rotation.set(1.44,-side*1.52,j?0:Math.PI,'YXZ')
      wing.scale.setScalar(.54)
      wing.updateMatrix()
      wings.setMatrixAt(2*i+j,wing.matrix.premultiply(pose.matrix))
    }
  }
  bodies.computeBoundingSphere()
  wings.computeBoundingSphere()
}
