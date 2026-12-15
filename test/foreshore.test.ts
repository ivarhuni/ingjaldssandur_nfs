import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { foreshore } from '../src/foreshore'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

const track = tracks.find(t => t.id === 'saebol')!
const land = terrainFor(track)
const parts = foreshore(land, 'day')

test('each cobble and strand of wrack touches the rendered beach', () => {
  let pieces = 0
  for (const patch of parts) {
    const mesh = patch instanceof T.LOD ? patch.children[0] : patch
    assert.ok(mesh instanceof T.Mesh)
    const p = mesh.geometry.attributes.position, index = mesh.geometry.index!.array
    // Each island is appended to the same indexed mesh, with a fresh range
    // of vertices. Inspect the full range before moving on to the next one.
    for (let t = 0; t < index.length;) {
      const first = index[t]
      let last = first
      do {
        last = Math.max(last, index[t], index[t+1], index[t+2])
        t += 3
      } while (t < index.length && index[t] <= last)
      let low = Infinity, high = -Infinity
      for (let i = first; i <= last; ++i) {
        const h = p.getY(i) - land.height(p.getX(i), p.getZ(i))
        low = Math.min(low, h)
        high = Math.max(high, h)
      }
      assert.ok(low < -.002 && high > .002, 'floating or buried shore detail')
      ++pieces
    }
  }
  assert.ok(pieces > 2000)
})

test('the small shore detail settles below grade before each opaque patch is culled', () => {
  const patches = parts.filter(p => p instanceof T.LOD)
  assert.equal(patches.length, 6)
  const finishes = new Set<T.Material>()
  for (const patch of patches) {
    const mesh = patch.children[0]
    assert.ok(mesh instanceof T.Mesh && mesh.material instanceof T.MeshBasicMaterial)
    assert.equal(mesh.material.transparent, false)
    finishes.add(mesh.material)
    // The vertex shader measures distance in world coordinates.
    patch.updateMatrixWorld()
    assert.ok(mesh.matrixWorld.equals(new T.Matrix4()))
    const shader = { ...T.ShaderLib.basic, uniforms: {} } as Parameters<T.Material['onBeforeCompile']>[0]
    mesh.material.onBeforeCompile(shader, {} as T.WebGLRenderer)
    assert.match(shader.vertexShader, /distance\(cameraPosition, position\)/)
    const fade = shader.vertexShader.match(/transformed\.y -= ([\d.]+) \* smoothstep\(([\d.]+), ([\d.]+), range\)/)
    assert.ok(fade)
    const [drop, near, far] = fade.slice(1).map(Number)
    assert.ok(near >= 100 && far - near >= 60)
    const geometry = mesh.geometry
    assert.ok(far < patch.levels[1].distance - geometry.boundingSphere!.radius)
    const p = geometry.attributes.position
    for (let i = 0; i < p.count; ++i) {
      assert.ok(p.getY(i) - drop < land.height(p.getX(i), p.getZ(i)) - .03)
    }
  }
  assert.equal(finishes.size, 1)
})
