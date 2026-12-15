import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { airstripFrame } from '../src/airstrip'
import { activateGraphics } from '../src/graphics'
import { basaltBeds } from '../src/rock-relief'
import { road624 } from '../src/road-624'
import { skyDirection } from '../src/sky'
import { surfaceTexture, terrainMaterial } from '../src/terrain-material'

test('the basalt column has irregular faces with a recess below each crest', t => {
  const map = basaltBeds()
  t.after(() => map.dispose())
  const { data, width, height } = map.image
  assert.equal(width,1)
  assert.equal(height,1024)
  assert.equal(data.byteLength,4096)
  assert.equal(map.wrapT,T.ClampToEdgeWrapping)
  assert.equal(map.minFilter,T.LinearMipmapLinearFilter)
  assert.equal(map.generateMipmaps,true)
  // Find the exposed spans independently of the profile generator. A
  // narrow sky lip must follow a wider face, never precede its foot.
  const starts: number[] = []
  for (let i = 0; i < height; i++) {
    if (data[4*i] && (!i || !data[4*i-4])) starts.push(i)
  }
  assert.ok(starts.length > 25)
  const gaps = new Set<number>()
  for (let i = 1; i < starts.length; i++) {
    const start = starts[i-1], end = starts[i]
    gaps.add(end - start)
    assert.ok(data[4*start+2] > 0)
    let lip = 0, thickness = 0
    for (let j = start; j < end; j++) {
      if (data[4*j]) thickness++
      if (data[4*j+1]) lip = j
    }
    assert.ok(thickness >= 4 && thickness < end - start)
    assert.ok(lip >= start + thickness - 2)
  }
  assert.ok(gaps.size > 10)
})

test('only High samples the column and each stage owns its texture', t => {
  t.after(() => activateGraphics({quality:'low'}))
  function ground(quality: 'low' | 'medium' | 'high') {
    activateGraphics({quality})
    const mat = terrainMaterial(surfaceTexture(),skyDirection(road624,'day'),new T.Vector2(),
      new T.Uniform(0),airstripFrame(road624),'day')
    t.after(() => {
      for (const {value} of Object.values(mat.uniforms)) if (value instanceof T.Texture) value.dispose()
      mat.dispose()
    })
    return mat
  }
  const high = ground('high')
  for (const standard of [ground('low'),ground('medium')]) {
    assert.equal(standard.uniforms.basaltBeds,undefined)
    assert.doesNotMatch(standard.fragmentShader,/basaltBeds|sectionX/)
    assert.equal(standard.vertexShader,high.vertexShader)
  }
  const a = high.uniforms.basaltBeds.value
  const b = ground('high').uniforms.basaltBeds.value
  assert.ok(a instanceof T.DataTexture && b instanceof T.DataTexture)
  assert.notEqual(a.source,b.source)
  assert.equal(a.image.data,b.image.data)
  assert.equal(high.fragmentShader.match(/textureGrad\(basaltBeds,/g)?.length,1)
  assert.match(high.fragmentShader,/dFdx\(section\)[\s\S]*dFdy\(section\)[\s\S]*if \(walls > 0\.\)/)
})
