import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { cobbleGeometry, cobbleMaterial } from '../src/loose-stones'
import { road624 } from '../src/road-624'
import { skyDirection } from '../src/sky'
import { terrainFor } from '../src/terrain-height'
import { surfaceTexture } from '../src/terrain-material'
import { verge } from '../src/terrain-verge'

test('Each shingle face has the normal of its chipped corners', () => {
  const geometry = cobbleGeometry()
  const { position, normal } = geometry.attributes
  assert.equal(position.count, 20 * 3)
  const point = (i: number) => new THREE.Vector3().fromBufferAttribute(position, i)
  const n = new THREE.Vector3()
  for (let i = 0; i < position.count; i += 3) {
    const a = point(i)
    const facet = point(i + 1).sub(a).cross(point(i + 2).sub(a)).normalize()
    assert.ok(facet.dot(a) > 0)
    for (let k = i; k < i + 3; k++) {
      assert.ok(n.fromBufferAttribute(normal, k).distanceTo(facet) < 1e-6)
    }
  }
})

test('Loose stones use the world light and a single sample of the shared ground tile', () => {
  const grain = surfaceTexture()
  const skies = new Set<number>(), keys = new Set<number>()
  for (const light of ['day', 'sunset', 'rain', 'aurora'] as const) {
    const material = cobbleMaterial(road624, light, grain)
    assert.equal(material.map, grain)
    assert.ok(material.depthWrite && !material.transparent && material.side === THREE.FrontSide)
    const shader = { ...THREE.ShaderLib.basic, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
    assert.deepEqual(shader.uniforms.sun.value, skyDirection(road624, light))
    skies.add(shader.uniforms.skyTint.value.getHex())
    keys.add(shader.uniforms.keyTint.value.getHex())
    assert.equal(shader.fragmentShader.match(/texture2D\(\s*map\s*,/g)?.length, 1)
    material.dispose()
  }
  assert.equal(skies.size, 4)
  assert.equal(keys.size, 4)
  grain.dispose()
})

test('Each of the seeded Road 624 stones has a buried edge and an exposed face', () => {
  const land = terrainFor(road624)
  const grain = surfaceTexture()
  const root = new THREE.Group().add(...verge(land, land.time, 'day', grain))
  const pose = new THREE.Matrix4(), point = new THREE.Vector3()
  let count = 0
  root.traverse(mesh => {
    if (!(mesh instanceof THREE.InstancedMesh) || mesh.name !== 'Shingle and talus') return
    assert.ok(mesh.material instanceof THREE.MeshBasicMaterial && mesh.material.map === grain)
    const { position } = mesh.geometry.attributes
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, pose)
      let foot = Infinity, crown = -Infinity
      for (let j = 0; j < position.count; j++) {
        point.fromBufferAttribute(position, j).applyMatrix4(pose)
        const y = point.y - land.height(point.x, point.z)
        foot = Math.min(foot, y)
        crown = Math.max(crown, y)
      }
      assert.ok(foot < 0 && crown > 0)
      count++
    }
  })
  assert.equal(count, 3800)
})
