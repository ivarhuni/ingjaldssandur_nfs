import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics, tiers } from '../src/graphics'
import { cobbleMaterial } from '../src/loose-stones'
import { shale } from '../src/road-stones'
import { terrainFor } from '../src/terrain-height'
import { verge, vergeSteps } from '../src/terrain-verge'
import { tracks } from '../src/tracks'
import { looseStones } from '../src/ground/stones'
import { wornRocks } from '../src/water/boulders'

const track = tracks.find(t => t.id === 'hraun')!
test.afterEach(() => activateGraphics({ quality: 'low' }))

function rocks(quality: 'low' | 'medium') {
  activateGraphics({ quality })
  const land = terrainFor(track), out: T.Matrix4[] = []
  for (const root of verge(land, land.time, 'day')) root.traverse(mesh => {
    if (!(mesh instanceof T.InstancedMesh) || mesh.name !== 'Shingle and talus') return
    for (let i = 0; i < mesh.count; i++) { const m = new T.Matrix4(); mesh.getMatrixAt(i, m); out.push(m) }
  })
  return { land, out }
}

test('every large stone lies as its slope lies, no steeper than 24 degrees, in the place it always had', () => {
  const upright = rocks('low').out, { land, out } = rocks('medium')
  assert.ok(out.length > 300)
  assert.equal(out.length, upright.length)
  const at = new T.Vector3(), was = new T.Vector3(), scale = new T.Vector3(), size = new T.Vector3(), turn = new T.Quaternion(), up = new T.Vector3()
  let tilted = 0, along = 0
  out.forEach((m, i) => {
    m.decompose(at, turn, scale)
    upright[i].decompose(was, new T.Quaternion(), size)
    assert.ok(Math.hypot(at.x - was.x, at.z - was.z) < 1e-3 && scale.distanceTo(size) < 1e-3)
    assert.ok(Math.abs(land.height(at.x, at.z) - .14 * scale.y - at.y) < .01, 'the heel is in the soil')
    up.set(0, 1, 0).applyQuaternion(turn)
    assert.ok(up.y > Math.cos(24.05 * Math.PI / 180))
    const r = scale.x * .5, fallX = land.height(at.x - r, at.z) - land.height(at.x + r, at.z), fallZ = land.height(at.x, at.z - r) - land.height(at.x, at.z + r)
    if (up.y < .985) { tilted++; if (up.x * fallX + up.z * fallZ > 0) along++ }
  })
  assert.ok(tilted > out.length * .1, tilted + ' of ' + out.length + ' lie on a slope')
  assert.equal(along, tilted, 'they lean down the hill')
})

test('no step of the verge fits more than eight stones', () => {
  activateGraphics({ quality: 'medium' })
  const land = terrainFor(track), reads = { count: 0 }
  const counted = new Proxy(land, { get: (o, key, self) => key === 'height' ? (x: number, z: number) => { reads.count++; return o.height(x, z) } : Reflect.get(o, key, self) })
  const steps = vergeSteps(counted, land.time, 'day', undefined, true)
  let worst = 0
  for (;;) {
    reads.count = 0
    const { done } = steps.next()
    if (done) break
    worst = Math.max(worst, reads.count)
  }
  // Eight stations of plants on either side, or eight stones with their four readings each.
  assert.ok(worst < 800, worst + ' readings of the land in one step')
})

test('no stone has a black foot', () => {
  for (const quality of tiers) {
    activateGraphics({ quality })
    for (const stone of [shale(), shale(track)]) {
      const { color } = stone.attributes
      for (let i = 0; i < color.count; i++) assert.ok(Math.min(color.getX(i), color.getY(i), color.getZ(i)) > .239)
    }
  }
  const shader = { ...T.ShaderLib.basic, uniforms: {} } as unknown as T.WebGLProgramParametersWithUniforms
  cobbleMaterial(track, 'day').onBeforeCompile(shader, {} as T.WebGLRenderer)
  assert.match(shader.fragmentShader, /skyTint \* stoneLight\.x \* \(\.38 \+ \.62/)
})

test('the shaded side of a stone gets back only sunlight that reaches the place', () => {
  const boulder = new T.InstancedMesh(new T.IcosahedronGeometry(1), new T.MeshBasicMaterial(), 1)
  boulder.setMatrixAt(0, new T.Matrix4())
  wornRocks([boulder], false)
  for (const mesh of [boulder, looseStones(track)]) {
    const shader = { ...T.ShaderLib.standard, uniforms: {} } as unknown as T.WebGLProgramParametersWithUniforms
    ;(mesh.material as T.Material).onBeforeCompile(shader, {} as T.WebGLRenderer)
    assert.match(shader.fragmentShader, /vec3 sunHere = vec3\(0\.\);[^]*#include <lights_fragment_begin>[^]*BRDF_Lambert\(diffuseColor\.rgb\) \* sunHere/)
    assert.doesNotMatch(shader.fragmentShader, /BRDF_Lambert\(diffuseColor\.rgb\) \* directionalLights/)
  }
})
