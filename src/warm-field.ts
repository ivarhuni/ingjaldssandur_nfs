import * as T from 'three'

// On some Metal drivers linking alone leaves the pipeline uncached until
// the first draw. Issue one clipped draw while the world is loading. In
// particular, the first ring impact and the first dust cloud have zero
// instances at rest. Restore the exact initial state before gameplay.
export function warmField(renderer:T.WebGLRenderer,scene:T.Scene,view:T.Camera,field:T.Group) {
  const hidden:T.Object3D[]=[]
  const culled:T.Object3D[]=[]
  const empty:T.InstancedMesh[]=[]
  const particles:T.InstancedBufferGeometry[]=[]
  const box=renderer.getScissor(new T.Vector4())
  const testing=renderer.getScissorTest()
  try {
    scene.traverse(o=>{
      if(o.frustumCulled && (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Line)){
        culled.push(o)
        o.frustumCulled=false
      }
    })
    field.traverse(o=>{
      if(!o.visible && !(o instanceof T.Light)) {
        hidden.push(o)
        o.visible=true
      }
      if(o instanceof T.InstancedMesh && !o.count && o.instanceMatrix.count>0) {
        empty.push(o)
        o.count=1
      }
      if(o instanceof T.Mesh && o.geometry instanceof T.InstancedBufferGeometry && o.geometry.instanceCount===0) {
        particles.push(o.geometry)
        o.geometry.instanceCount=1
      }
    })
    renderer.setScissorTest(true)
    renderer.setScissor(0,0,1,1)
    renderer.render(scene,view)
  } finally {
    renderer.setScissor(box)
    renderer.setScissorTest(testing)
    for(const o of hidden) o.visible=false
    for(const o of culled) o.frustumCulled=true
    for(const o of empty) o.count=0
    for(const g of particles) g.instanceCount=0
  }
}
