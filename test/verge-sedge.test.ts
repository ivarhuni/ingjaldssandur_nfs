import { strict as assert } from 'node:assert'
import test from 'node:test'
import * as THREE from 'three'
import { terrainFor } from '../src/terrain-height'
import { verge } from '../src/terrain-verge'
import { tracks } from '../src/tracks'
import { sedgeTexture } from '../src/verge-sedge'

test('sedge mipmaps retain both seed colours and the shaded leaf bases', () => {
  const map = sedgeTexture(), next = sedgeTexture()
  assert.notEqual(map.source,next.source)
  assert.equal(map.image.data,next.image.data)
  assert.equal(map.colorSpace,THREE.NoColorSpace)
  assert.equal(map.minFilter,THREE.LinearMipmapLinearFilter)
  assert.ok(map.generateMipmaps)
  const {width,height,data} = map.image
  for (let tile = 0; tile < 2; ++tile) {
    let leaves = 0, dark = 0, gold = 0, silver = 0
    for (let y = 0; y < height; ++y) {
      for (let x = tile*width/2; x < (tile+1)*width/2; ++x) {
        const k = 4*(y*width+x), alpha = data[k+3]
        assert.ok(Math.max(data[k],data[k+1],data[k+2]) <= alpha)
        if (alpha < 180) continue
        if (y < height*.1 && data[k] < alpha*.3) ++dark
        if (y > height*.3 && data[k] > alpha*.45) ++leaves
        if (y > height*.5 && data[k+1] > alpha*.32) ++gold
        if (y > height*.5 && data[k+2] > alpha*.32) ++silver
      }
    }
    assert.ok(dark > 200 && leaves > 100 && gold > 12 && silver > 12)
  }
})

test('shoulder fans and meadow share a single opaque atlas, leaving gravel solid', () => {
  const land = terrainFor(tracks.find(t => t.id === 'brekka')!)
  const root = new THREE.Group().add(...verge(land,land.time,'day'))
  const meadow = root.getObjectByName('Sedge and meadow grasses') as THREE.InstancedMesh
  const shoulder = root.getObjectByName('Roadside | seed heads and gravel') as THREE.Mesh
  // A horizontal bottom edge would float above the downhill side of a bank.
  const fan = meadow.geometry.attributes.position
  const roots = Array.from({length:fan.count}, (_,i)=>i).filter(i=>fan.getY(i) === 0)
  assert.equal(roots.length,1)
  assert.equal(fan.getX(roots[0]),0)
  const index = meadow.geometry.index!
  assert.equal(index.count,6)
  for (let i = 0; i < index.count; i += 3) {
    assert.ok(index.array.slice(i,i+3).includes(roots[0]))
  }
  const {uv,position,gravel} = shoulder.geometry.attributes
  assert.equal(position.count,54)
  assert.equal(position.count,gravel.count)
  assert.equal(uv.count,position.count)
  for (let i = 0; i < uv.count; i += 3) {
    // The shader needs one uniform texture selection per triangle.
    const textured = uv.getX(i) >= 0
    assert.equal(uv.getX(i+1) >= 0,textured)
    assert.equal(uv.getX(i+2) >= 0,textured)
  }
  assert.ok(meadow.material instanceof THREE.MeshBasicMaterial)
  assert.ok(shoulder.material instanceof THREE.MeshBasicMaterial)
  assert.ok(meadow.material.map && meadow.material.map === shoulder.material.map)
  for (const mat of [meadow.material,shoulder.material]) {
    assert.ok(mat.depthWrite && mat.alphaTest > 0 && !mat.transparent && !mat.alphaToCoverage)
  }
})

test('the visible fan and depth pass share the fold, cutout and clock', () => {
  const land=terrainFor(tracks.find(t=>t.id==='saebol')!)
  const root=new THREE.Group().add(...verge(land,land.time,'day'))
  const meadow=root.getObjectByName('Sedge and meadow grasses') as THREE.InstancedMesh
  const close=root.getObjectByName('Roadside | seed heads and gravel') as THREE.Mesh
  assert.ok(!Array.isArray(close.material) && close.material.userData.castShadow===false)
  const depth=meadow.customDepthMaterial
  assert.ok(depth instanceof THREE.MeshDepthMaterial && !Array.isArray(meadow.material))
  for(const mat of [meadow.material,depth]) {
    const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <map_fragment>'} as THREE.WebGLProgramParametersWithUniforms
    mat.onBeforeCompile(shader,{} as THREE.WebGLRenderer)
    assert.equal(shader.uniforms.windTime,land.time)
    assert.match(shader.vertexShader,/tuft\.xz = root\.xz \+ spread \* flare/)
    assert.match(shader.fragmentShader,/coords\.x-centre/)
  }
  let disposals=0
  depth.addEventListener('dispose',()=>disposals++)
  meadow.material.dispose()
  assert.equal(disposals,1)
})
