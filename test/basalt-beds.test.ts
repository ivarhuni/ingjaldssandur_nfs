import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { airstripFrame } from '../src/airstrip'
import { activateGraphics } from '../src/graphics'
import { basaltBeds, bedColumn } from '../src/rock-relief'
import { escarpment } from '../src/alpine-relief'
import { road624 } from '../src/road-624'
import { skyDirection } from '../src/sky'
import { surfaceTexture, terrainMaterial } from '../src/terrain-material'

test('both basalt columns have irregular faces with a recess below each crest', t => {
  const map = basaltBeds()
  t.after(() => map.dispose())
  const { width, height } = map.image
  assert.equal(width,1)
  assert.equal(height,2048)
  assert.equal(map.image.data.byteLength,8192)
  assert.equal(map.wrapT,T.ClampToEdgeWrapping)
  assert.equal(map.minFilter,T.LinearMipmapLinearFilter)
  assert.equal(map.generateMipmaps,true)
  // The cliff column fills the lower half of the tile, the lower faces'
  // bed column the upper half. Check each on its own.
  for (const half of [0,1]) {
  const data = map.image.data.subarray(4096 * half,4096 * (half + 1))
  // Find the exposed spans independently of the profile generator. A
  // narrow sky lip must follow a wider face, never precede its foot.
  const starts: number[] = []
  for (let i = 0; i < 1024; i++) {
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
  }
})

// W9 fix round: the irregular bed column belongs to the lower faces. The
// escarpment's upper cliffs keep the column they were tuned on, whose
// spacing suits their 1 m per row section; with the W9 column there they
// lost a third to a half of their band contrast in the Brekka stills.
test('the escarpment keeps its own cliff column and the lower faces read the irregular beds', t => {
  const map = basaltBeds()
  t.after(() => map.dispose())
  const data = map.image.data as Uint8Array
  let hash = 0x811c9dc5
  for (const b of data.subarray(0,4096)) hash = Math.imul(hash ^ b,0x01000193) >>> 0
  // FNV-1a of the cliff column as it was before W9 (0930efa, fa9bfac).
  assert.equal(hash.toString(16),'3a17f31a')
  assert.deepEqual(data.subarray(4096),bedColumn())
  // The cliff samples the lower half, clamped clear of the seam.
  assert.match(escarpment,/textureGrad\(basaltBeds,vec2\(\.5,\.5 \* min\(section,1\. - \.5 \/ columnHeight\)\),\.905\*sectionX,\.905\*sectionY\)/)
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
  // The escarpment's section and the lower faces' ledge rows (W9).
  assert.equal(high.fragmentShader.match(/textureGrad\(basaltBeds,/g)?.length,2)
  // The lower faces read the upper half of the tile, clamped clear of the seam.
  assert.match(high.fragmentShader,/textureGrad\(basaltBeds,vec2\(\.5,\.5 \+ \.5 \* max\(bedRow,\.5 \/ columnHeight\)\),vec2\(0\.,\.5 \* dFdx\(bedRow\)\),vec2\(0\.,\.5 \* dFdy\(bedRow\)\)\)/)
  assert.match(high.fragmentShader,/dFdx\(section\)[\s\S]*dFdy\(section\)[\s\S]*if \(walls > 0\.\)/)
})
