import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { onAirfieldRoad } from '../src/airfield-fields'
import { bridge } from '../src/descent'
import { activateGraphics } from '../src/graphics'
import { road624 } from '../src/road-624'
import { saebolVergeMask } from '../src/saebol-lanes'
import { applySeason } from '../src/season'
import { terrainFor } from '../src/terrain-height'
import { verge } from '../src/terrain-verge'
import { tracks } from '../src/tracks'
import { wildVerge } from '../src/wild-verge'

test.afterEach(()=>activateGraphics({quality:'low'}))

test('only High model detail adds flowering plants, with the shared wind clock and winter cover',()=>{
  const land=terrainFor(tracks[0])
  for(const quality of ['low','medium','high'] as const) {
    activateGraphics({quality})
    const plants=verge(land,land.time,'day').find(object=>object.name==='Wild verge')
    if(quality!=='high') {
      assert.equal(plants,undefined)
      continue
    }
    assert.ok(plants)
    const mesh=plants.getObjectByName('Wild verge · leaves and flowers')
    assert.ok(mesh instanceof T.Mesh && mesh.material instanceof T.MeshBasicMaterial)
    const shader=()=> {
      const source={...T.ShaderLib.basic,uniforms:{}} as T.WebGLProgramParametersWithUniforms
      mesh.material.onBeforeCompile(source,{} as T.WebGLRenderer)
      return source
    }
    const normal=shader()
    assert.equal(normal.uniforms.wind,land.time)
    assert.equal(normal.defines?.WINTER,undefined)
    applySeason(plants,'day',true)
    const winter=shader()
    assert.equal(winter.defines?.WINTER,1)
    // Under the snow the leaves and flowers are gone: what stands out of it is the dead grass of verge-sedge.ts (snow-skin.ts).
    assert.doesNotMatch(winter.vertexShader,/root.w<0.\?0.:.62/)
    assert.match(winter.vertexShader,/\bfade=0\.;/)
  }
})

for(const track of [road624,...tracks.filter(t=>['brekka','airport','hals','saebol-1'].includes(t.id))]){
  test(track.name+' flowers and folded leaves clear the gravel and remain bounded at chase distance',()=>{
    activateGraphics({quality:'high'})
    const land=terrainFor(track)
    const plants=wildVerge(land,land.time,'day')
    const lane=saebolVergeMask(track)
    const deck=road624.at(bridge).position
    let flowering=0,grass=0,bytes=0
    plants.updateMatrixWorld()
    plants.traverse(node=>{
      if(!(node instanceof T.Mesh)||node.name!=='Wild verge · leaves and flowers')return
      const shape=node.geometry
      assert.ok(shape instanceof T.InstancedBufferGeometry)
      const {root,axis,position,patchTint}=shape.attributes
      assert.equal(shape.instanceCount,root.count)
      assert.equal(root.count,patchTint.count)
      bytes+=root.array.byteLength+axis.array.byteLength+patchTint.array.byteLength
      // Bound every vertex at the strongest rain gust. Leaves with the
      // same height can share the furthest horizontal excursion.
      const samples=new Map<number,number>()
      for(let j=0;j<position.count;j++) {
        const y=position.getY(j)
        samples.set(y,Math.max(samples.get(y)||0,Math.hypot(position.getX(j),position.getZ(j))))
      }
      for(let i=0;i<root.count;i++){
        const x=root.getX(i),y=root.getY(i),z=root.getZ(i),height=root.getW(i)
        if(height<0) {
          assert.ok(y<140)
          ++flowering
        } else ++grass
        assert.ok(Math.abs(y-land.height(x,z))<.001)
        assert.ok(y<326 && !land.inYard(x,z) && !land.wet(x,z))
        assert.ok(!onAirfieldRoad(land.runway,x,z) && !lane?.(x,z))
        if(track===road624)assert.ok(Math.hypot(x-deck.x,z-deck.z)>61)
        const width=Math.hypot(axis.getX(i),axis.getY(i))
        let reach=0
        for(const [v,r] of samples)reach=Math.max(reach,width*r+.28*Math.abs(height)*Math.max(0,v)**2)
        assert.ok(land.roadEdge(x,z)-reach>1.6)
        assert.ok(land.stripOffset(x,z)-reach>2)
      }
    })
    assert.ok(grass>1500 && flowering>160 && flowering<grass*.36)
    assert.ok(bytes<5_500_000)
    const camera=new T.PerspectiveCamera(64,16/9,.11,6500)
    const frustum=new T.Frustum(),vp=new T.Matrix4()
    const renderer={} as T.WebGLRenderer,scene=new T.Scene(),group=new T.Group()
    let maximum=0,trimmed=0
    for(let d=0;d<track.length;d+=20){
      const {position,forward}=track.at(d)
      camera.position.copy(position).addScaledVector(forward,-6.65)
      camera.position.y+=2.68
      camera.lookAt(track.at(d+12).position)
      camera.updateMatrixWorld()
      frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
      let calls=0,faces=0
      plants.traverseVisible(node=>{
        if(node instanceof T.LOD)node.update(camera)
        if(!(node instanceof T.Mesh)||!frustum.intersectsObject(node))return
        const shape=node.geometry
        const all=shape.instanceCount
        node.onBeforeRender(renderer,scene,camera,shape,node.material,group)
        if(shape.instanceCount)calls++
        faces+=shape.instanceCount*shape.index.count/3
        trimmed+=all-shape.instanceCount
        node.onAfterRender(renderer,scene,camera,shape,node.material,group)
        assert.equal(shape.instanceCount,all)
      })
      assert.ok(calls<=16 && faces<78_000)
      maximum=Math.max(maximum,faces)
    }
    assert.ok(maximum>5000 && trimmed>0)
  })
}
