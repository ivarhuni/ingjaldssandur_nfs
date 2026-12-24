import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { makeSky, skyDirection } from '../src/sky'
import { skyTile } from '../src/sky-clouds'
import { tracks } from '../src/tracks'

test('cloud maps repeat at the wind boundary and reproduce a course seed', () => {
  const first = skyTile(624, true), retry = skyTile(624, true), other = skyTile(1930, true)
  const data = first.image.data
  assert.deepEqual(data, retry.image.data)
  assert.notDeepEqual(data, other.image.data)
  assert.equal(first.wrapS, T.RepeatWrapping)
  assert.equal(first.wrapT, T.RepeatWrapping)
  assert.ok(first.generateMipmaps)
  // Adjacent texels across the wrap must have the same smooth transition as
  // ordinary neighbours. Exclude channel 0, the intentionally unfiltered noise.
  for (const channel of [1, 2, 3]) {
    let seam = 0, interior = 0
    const at = (x: number, y: number) => data[(y * 256 + x) * 4 + channel]
    for (let i = 0; i < 256; ++i) {
      seam += Math.abs(at(255,i) - at(0,i)) + Math.abs(at(i,255) - at(i,0))
      interior += Math.abs(at(111,i) - at(112,i)) + Math.abs(at(i,111) - at(i,112))
    }
    assert.ok(interior > 0 && seam < 2 * interior)
  }
  for (const tile of [first, retry, other]) tile.dispose()
})

test('each sky follows the camera, keeps a matching fog colour and releases its single tile', () => {
  const track = tracks.find(t => t.id === 'brekka')!
  for (const light of ['day', 'sunset', 'aurora'] as const) {
    const sky = makeSky(track, light)
    const camera = new T.PerspectiveCamera()
    camera.position.set(1800, 524, 3547)
    // The northern lights are a part of the sky: nothing is drawn beside it.
    assert.equal(sky.root.children.length, 1)
    const mesh = sky.root.children[0] as T.Mesh<T.BoxGeometry, T.ShaderMaterial>
    const { horizon, lightDirection, time, tile } = mesh.material.uniforms
    assert.ok(lightDirection.value.equals(skyDirection(track, light)))
    assert.ok(horizon.value.equals(new T.Color(sky.fog).convertLinearToSRGB()))
    assert.equal(tile.value.format, light === 'aurora' ? T.RedFormat : T.RGBAFormat)
    const start = time.value
    sky.update(.25, camera)
    assert.equal(time.value, start + .25)
    assert.ok(sky.root.position.equals(camera.position))
    sky.update(0, camera)
    assert.equal(time.value, start + .25)
    let released = false
    tile.value.addEventListener('dispose', () => { released = true })
    mesh.material.dispose()
    mesh.geometry.dispose()
    assert.ok(released)
  }
})
