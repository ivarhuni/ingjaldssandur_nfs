import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { airstripFrame } from '../src/airstrip'
import { cloudProjection } from '../src/cloud-deck'
import { activateGraphics } from '../src/graphics'
import { readProfile } from '../src/profile'
import { roadSurface } from '../src/road-surface'
import { Shadows } from '../src/shadows'
import { applySkyLighting, makeSky, skyDirection } from '../src/sky'
import { surfaceTexture, terrainMaterial } from '../src/terrain-material'
import { tracks } from '../src/tracks'
import { valleyLight } from '../src/valley-light'

const track = tracks.find(t => t.id === 'brekka')!
const renderer = { shadowMap: {} } as T.WebGLRenderer
const camera = new T.PerspectiveCamera()

function sky(t: test.TestContext, light: 'day'|'sunset'|'aurora'|'rain', winter = false) {
  const sky = makeSky(track, light, winter)
  const mesh = sky.root.children[0] as T.Mesh<T.BoxGeometry, T.ShaderMaterial>
  t.after(() => {
    mesh.geometry.dispose()
    mesh.material.dispose()
    activateGraphics({ quality: 'low' })
  })
  return { ...sky, uniforms: mesh.material.uniforms }
}

test('only detailed sunlit skies share their moving bank with the ground', t => {
  for (const shader of ['low','medium','high'] as const) {
    activateGraphics({ quality: 'high', graphics: { shader } })
    for (const light of ['day','sunset','aurora','rain'] as const) {
      const { clouds, uniforms } = sky(t, light, true)
      assert.equal(!!clouds, shader === 'high' && (light === 'day' || light === 'sunset'))
      if (!clouds) continue
      assert.equal(clouds.tile, uniforms.tile.value)
      assert.equal(clouds.time, uniforms.time)
      assert.equal(clouds.coverBias, uniforms.coverBias)
      assert.equal(clouds.coverBias.value, (uniforms.cover.value - .47) * .21 + .011)
      assert.equal(clouds.sunset, light === 'sunset')
    }
  }
})

test('a shaft of light hits the same bank coordinate anywhere along the key ray', t => {
  activateGraphics({ quality: 'high' })
  for (const light of ['day','sunset'] as const) {
    const { clouds } = sky(t, light)
    const sun = skyDirection(track,light)
    const start = track.at(0).position
    const { cloudAzimuth, cloudHeight } = cloudProjection(clouds!, sun, start)
    const project = (point: T.Vector3) => {
      const p = new T.Vector4(point.x,point.y,point.z,1)
      return new T.Vector2(p.dot(cloudAzimuth.value),p.dot(cloudHeight.value))
    }
    const centre = new T.Vector2(Math.atan2(sun.x,-sun.z) / (2*Math.PI),sun.y)
    assert.ok(project(start).distanceTo(centre) < 1e-12)
    const road = track.at(710).position
    assert.ok(project(road).distanceTo(centre) > .01)
    assert.ok(project(road).distanceTo(project(road.clone().addScaledVector(sun,1500))) < 1e-12)
  }
})

test('the camera and retry cannot move a frozen cloud, and the sunset keeps its own age', t => {
  activateGraphics({quality:'high'})
  const { clouds, uniforms, update, rewindSun } = sky(t,'sunset')
  const time = clouds!.time
  const initial = time.value
  update(.05,camera,true)
  camera.position.set(637,91,204)
  update(.05,camera,false)
  assert.equal(time.value,initial+.05)
  assert.equal(uniforms.sunAge.value,.1)
  rewindSun()
  assert.equal(time.value,initial+.05)
  assert.equal(uniforms.sunAge.value,0)
  update(.05,camera,true)
  assert.equal(time.value,initial+.05+.05)
})

test('one cloud tile lights the terrain, gravel and paint without replacing earlier hooks', t => {
  activateGraphics({quality:'high'})
  const { clouds } = sky(t,'day')
  const scene = new T.Scene()
  applySkyLighting(scene,track,'day')
  const shadows = new Shadows(renderer,scene,readProfile(null),'day',track,clouds)
  const road = roadSurface(track,new T.Uniform(3),'day')
  const ground = terrainMaterial(surfaceTexture(),skyDirection(track,'day'),
    new T.Vector2(),new T.Uniform(0),airstripFrame(track),'day')
  const paint = new T.MeshPhysicalMaterial()
  const finish: T.Material['onBeforeCompile'] = shader => { shader.defines = { FINISH: 1 } }
  paint.onBeforeCompile = finish
  const mesh = new T.Mesh(new T.BufferGeometry(),ground)
  scene.add(road,mesh,new T.Mesh(mesh.geometry,paint))
  shadows.prepare(scene)
  shadows.prepare(scene)
  assert.equal(ground.defines.CLOUD_LIGHT,1)
  assert.equal(ground.uniforms.cloudTile.value,clouds!.tile)
  assert.equal(ground.uniforms.cloudTime,clouds!.time)
  assert.equal(ground.uniforms.coverBias,clouds!.coverBias)
  assert.ok(Number.isFinite(ground.uniforms.coverBias.value))
  for (const material of [paint,road.material]) {
    const shader = { ...T.ShaderLib.standard, uniforms:{} } as T.WebGLProgramParametersWithUniforms
    material.onBeforeCompile(shader,renderer)
    assert.equal(shader.defines?.CLOUD_LIGHT,1)
    assert.equal(shader.uniforms.cloudTile,ground.uniforms.cloudTile)
    assert.equal(shader.uniforms.cloudTime,ground.uniforms.cloudTime)
    assert.equal(shader.uniforms.coverBias,ground.uniforms.coverBias)
    assert.equal(shader.fragmentShader.match(/float cloudSun\(/g)?.length,1)
    if (material === paint) assert.equal(shader.defines?.FINISH,1)
    else assert.match(shader.fragmentShader,/directionalLightShadow\.shadowIntensity \* \(1\. - smoothstep/)
  }
  const noCloud = valleyLight(track,'day')!
  const plain = new T.MeshPhysicalMaterial()
  plain.onBeforeCompile = finish
  noCloud.fit(plain)
  assert.notEqual(plain.customProgramCacheKey(),paint.customProgramCacheKey())
  noCloud.uniforms.valleyCeiling.value.dispose()
  for (const { value } of Object.values(ground.uniforms))
    if (value instanceof T.Texture && value !== clouds!.tile) value.dispose()
  road.material.map!.dispose()
  for (const asset of [road.material, road.geometry, mesh.geometry, ground, paint, plain]) asset.dispose()
})
