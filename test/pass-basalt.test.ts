import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { passRocks } from '../src/descent-scenery'
import { activateGraphics, tiers } from '../src/graphics'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'
import { surfaceTexture } from '../src/surface-noise'

test('Sandsheiði changes the snow line on the same basalt and contact batches', t => {
  t.after(() => activateGraphics({quality:'low'}))
  const land = terrainFor(road624), tile = surfaceTexture()
  for (const quality of tiers) {
    activateGraphics({quality})
    const high = quality === 'high'
    const dry = passRocks(land,tile), snow = passRocks(land,tile,true)
    assert.ok(dry.length)
    assert.equal(dry.length,snow.length)
    let exposed = 0
    for (const [i,block] of dry.entries()) {
      const a = block.levels[0].object.children, b = snow[i].levels[0].object.children
      assert.equal(a.length,b.length)
      assert.ok(a.length <= 2)
      assert.ok(a[0] instanceof T.InstancedMesh && b[0] instanceof T.InstancedMesh)
      // The summer-only scree comes after the permanent set. Every
      // boulder visible above the winter drifts keeps the exact same pose.
      const permanent = b[0].instanceMatrix.array
      assert.deepEqual(a[0].instanceMatrix.array.subarray(0,permanent.length),permanent)
      assert.ok(a[0].count >= b[0].count)
      const colours = b[0].instanceColor!.array
      assert.deepEqual(a[0].instanceColor!.array.subarray(0,colours.length),colours)
      const pose = new T.Matrix4(), point = new T.Vector3()
      for (let j=b[0].count; j<a[0].count; ++j) {
        a[0].getMatrixAt(j,pose)
        point.setFromMatrixPosition(pose)
        assert.ok(point.y > 380 && pose.getMaxScaleOnAxis() < 1.5)
      }
      exposed += a[0].count - b[0].count
      assert.equal(a[0].geometry.attributes.position.count/3,high ? 49 : 35)
    }
    if (high) assert.ok(exposed >= 80 && exposed <= 160)
    else assert.equal(exposed,0)
    for (const [pieces,winter] of [[dry,0],[snow,1]] as const) {
      const mesh = pieces[0].levels[0].object.children[0] as T.InstancedMesh<T.BufferGeometry,T.MeshLambertMaterial>
      const shader = {...T.ShaderLib.lambert,uniforms:{}} as T.WebGLProgramParametersWithUniforms
      mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer)
      assert.equal(shader.uniforms.strata.value,tile)
      assert.equal(shader.uniforms.winterCover?.value,high ? winter : undefined)
      assert.equal(shader.defines?.STEPPED_LEDGE,high ? 1 : undefined)
      if (!high) continue
      assert.equal(shader.fragmentShader.match(/texture2D\(strata,/g)?.length,5)
      const normals = mesh.geometry.attributes.normal
      const n = new T.Vector3(), corner = new T.Vector3()
      let softened = 0
      for (let v=0;v<normals.count;v++) {
        n.fromBufferAttribute(normals,v)
        assert.ok(Math.abs(n.length()-1)<1e-5)
        if (v%3===0) corner.copy(n)
        else if (corner.dot(n)<.995) softened++
      }
      assert.ok(softened>normals.count/4)
    }
  }
})
