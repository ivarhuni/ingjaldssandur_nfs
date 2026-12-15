import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { makeSky, applySkyLighting, skyDirection } from '../src/sky'
import { tracks } from '../src/tracks'
import { road624 } from '../src/road-624'

test('the rain break, terrain lighting and car shadows agree on every grid', () => {
  const reference = skyDirection(road624,'rain')
  assert.ok(reference.y > 0 && reference.y < .25)
  assert.ok(Math.abs(reference.length()-1) < 1e-10)
  for (const track of [...tracks, road624]) {
    const scene = new T.Scene()
    applySkyLighting(scene,track,'rain')
    const lights = scene.children.filter(o=>o instanceof T.DirectionalLight)
    assert.equal(lights.length,2)
    assert.ok(lights[0].position.equals(reference))
    assert.ok(skyDirection(track,'rain').equals(reference))
    assert.ok(lights[1].position.dot(reference)<0)
    assert.ok(scene.children.some(o=>o instanceof T.HemisphereLight))
  }
})

test('rain uses one moving cloud map and matches the distant fog through an orbit and pause', () => {
  const sky = makeSky(road624,'rain')
  assert.equal(sky.root.children.length,1)
  const mesh = sky.root.children[0] as T.Mesh<T.BoxGeometry,T.ShaderMaterial>
  const { lightDirection, tile, time, horizon } = mesh.material.uniforms
  assert.ok(lightDirection.value.equals(skyDirection(road624,'rain')))
  assert.ok(horizon.value.equals(new T.Color(sky.fog).convertLinearToSRGB()))
  assert.ok(Math.exp(-((sky.density*6490)**2))*255 < .5)
  assert.equal(tile.value.format,T.RGBAFormat)
  assert.equal(mesh.material.depthWrite,false)
  const map = tile.value as T.DataTexture
  const camera = new T.PerspectiveCamera()
  const clock = time.value
  for (let i=0;i<120;i++) {
    camera.position.set(i*20,300-i,i*-25)
    sky.update(1/120,camera)
    assert.ok(sky.root.position.equals(camera.position))
  }
  assert.ok(Math.abs(time.value - clock - 1) < 1e-9)
  const paused = time.value
  sky.update(0,camera)
  assert.equal(time.value,paused)
  assert.equal(tile.value,map)
  let disposed = false
  map.addEventListener('dispose',()=>disposed=true)
  mesh.material.dispose()
  mesh.geometry.dispose()
  assert.ok(disposed)
})
