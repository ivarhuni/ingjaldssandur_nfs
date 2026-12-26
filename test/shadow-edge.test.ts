import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics } from '../src/graphics'
import { readProfile } from '../src/profile'
import { RoadLights } from '../src/road-reflections'
import { road624 } from '../src/road-624'
import { applySeason } from '../src/season'
import { roadSurface } from '../src/road-surface'
import { featherRoadShadow } from '../src/shadow-edge'
import { Shadows } from '../src/shadows'
import { tracks } from '../src/tracks'

const renderer = { shadowMap: {} } as T.WebGLRenderer
function compile(material: T.Material) {
  const shader = { ...T.ShaderLib.standard, uniforms: {} } as T.WebGLProgramParametersWithUniforms
  material.onBeforeCompile(shader, renderer)
  return shader
}

test('only the road ribbon fades at the moving shadow boundary, without changing casts or passes', () => {
  const scene = new T.Scene()
  const road = roadSurface(tracks.find(t => t.id === 'airport')!, new T.Uniform(3), 'aurora')
  const prop = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial())
  const original = prop.material.onBeforeCompile
  const key = road.material.customProgramCacheKey()
  scene.add(new T.DirectionalLight(), road, prop)
  const settings = readProfile(null)
  const shadows = new Shadows(renderer, scene, settings)
  assert.equal(scene.children.filter(node => node instanceof T.Mesh).length, 2)
  assert.ok(road.receiveShadow && !road.castShadow)
  assert.ok(prop.receiveShadow && prop.castShadow)
  assert.equal(prop.material.onBeforeCompile, original)
  assert.notEqual(road.material.customProgramCacheKey(), key)
  const patched = compile(road.material).fragmentShader
  assert.match(patched, /directionalLightShadow\.shadowIntensity \* \(1\. - smoothstep/)
  assert.match(patched, /vDirectionalShadowCoord\[ i \]\.x/)
  assert.match(patched, /vDirectionalShadowCoord\[ i \]\.y/)
  // The headlamps are not Three's any more (lamp-light.ts).
  assert.doesNotMatch(patched, /spotLightShadow\.shadowIntensity,/)
  settings.quality = 'performance'
  shadows.configure()
  assert.equal(renderer.shadowMap.enabled, false)
  settings.quality = 'high'
  shadows.configure()
  assert.equal(compile(road.material).fragmentShader, patched)
})

test('wet and dry surface hooks survive, with distinct keys and one fade per material', () => {
  const keys = new Set<string>()
  const lights = new RoadLights()
  const signal = new T.Uniform(3), rain = new T.Uniform(0)
  for (const weather of [undefined, rain]) {
    const { material } = roadSurface(tracks[0], signal, 'rain', lights, weather)
    const dry = compile(material)
    featherRoadShadow(material)
    const key = material.customProgramCacheKey()
    featherRoadShadow(material)
    assert.equal(material.customProgramCacheKey(), key)
    keys.add(key)
    const shader = compile(material)
    assert.equal(shader.vertexShader, dry.vertexShader)
    assert.equal(shader.uniforms.rainTime, weather)
    assert.equal(shader.uniforms.signalCount, signal)
    assert.equal(shader.uniforms.carFront.value, lights.front)
    assert.equal(shader.fragmentShader.match(/directionalLightShadow\.shadowIntensity \*/g)?.length, 1)
  }
  assert.equal(keys.size, 2)
})

test('an opaque timber map cannot persist in the shared depth pass across tour stops', () => {
  const scene=new T.Scene()
  const mapped=new T.MeshLambertMaterial({map:new T.Texture()})
  const fence=new T.Mesh(new T.BoxGeometry(),mapped)
  const untextured=new T.Mesh(new T.BoxGeometry(),new T.MeshLambertMaterial())
  const animated=fence.clone()
  const ownDepth=animated.customDepthMaterial=new T.MeshDepthMaterial()
  scene.add(new T.DirectionalLight(),fence,animated,untextured)
  new Shadows(renderer,scene,readProfile(null))
  assert.ok(fence.castShadow && fence.customDepthMaterial instanceof T.MeshDepthMaterial)
  assert.equal(fence.customDepthMaterial.depthPacking,T.RGBADepthPacking)
  assert.equal(animated.customDepthMaterial,ownDepth)
  assert.equal(untextured.customDepthMaterial,undefined)
  let released=0
  fence.customDepthMaterial.addEventListener('dispose',()=>released++)
  mapped.dispose()
  assert.equal(released,1)
})

test('the shadow draw discards colour-only maps and protects alpha coverage and custom hooks',()=>{
  const scene=new T.Scene()
  const map=new T.Texture()
  const caster=()=>new T.Mesh(new T.BoxGeometry(),new T.MeshLambertMaterial({map}))
  const solid=caster(),alpha=caster(),coverage=caster(),animated=caster()
  alpha.material.alphaTest=.4
  coverage.material.alphaToCoverage=true
  const hook=animated.onBeforeShadow=()=>{}
  scene.add(solid,alpha,coverage,animated)
  Shadows.prepare(scene)
  assert.equal(animated.onBeforeShadow,hook)
  assert.equal(alpha.customDepthMaterial,undefined)
  assert.equal(coverage.onBeforeShadow,T.Object3D.prototype.onBeforeShadow)
  const depth=solid.customDepthMaterial
  assert.ok(depth instanceof T.MeshDepthMaterial)
  // Mirror the renderer copying the map and alpha test on each draw.
  for(const threshold of [0,.5,0]) {
    depth.map=map
    depth.alphaTest=threshold
    solid.onBeforeShadow(renderer,scene,new T.Camera(),new T.Camera(),solid.geometry,depth,new T.Group())
    assert.equal(depth.map,threshold ? map : null)
    assert.equal(solid.material.map,map)
  }
})

test('only High filters sun shadows at the road, and no spotlight casts any', () => {
  const keys = new Set<string>()
  try {
    for (const quality of ['low', 'medium', 'high'] as const) {
      activateGraphics({quality})
      const {material, geometry} = roadSurface(tracks[0], new T.Uniform(1), 'day', new RoadLights())
      featherRoadShadow(material)
      const key = material.customProgramCacheKey()
      // A pause menu preview may switch detail before the first draw.
      activateGraphics({quality:'low'})
      const {fragmentShader} = compile(material)
      keys.add(key)
      assert.equal(material.customProgramCacheKey(), key)
      assert.doesNotMatch(fragmentShader, /getShadow\( spotShadowMap/)
      assert.equal(fragmentShader.includes('roadSun( directionalShadowMap'), quality === 'high')
      assert.equal(fragmentShader.includes('getShadow( directionalShadowMap'), quality !== 'high')
      assert.equal(fragmentShader.includes('texelFetch(mapDepth'), quality === 'high')
      assert.equal(fragmentShader.match(/directionalLightShadow\.shadowIntensity \*/g)?.length, 1)
      geometry.dispose()
      material.map?.dispose()
      material.dispose()
    }
    assert.equal(keys.size, 3)
  } finally {
    activateGraphics({quality:'low'})
  }
})

test('High winter 624 carries the existing sun filter onto the ploughed shoulder in either hook order', t => {
  t.after(() => activateGraphics({quality:'low'}))
  activateGraphics({quality:'high'})
  for (const seasonFirst of [true,false]) {
    const road = roadSurface(road624,new T.Uniform(0),'sunset')
    if (seasonFirst) applySeason(road,'sunset',true)
    featherRoadShadow(road.material)
    if (!seasonFirst) applySeason(road,'sunset',true)
    const {fragmentShader,defines} = compile(road.material)
    assert.equal(defines?.WINTER,1)
    assert.match(fragmentShader,/#define DESCENT/)
    assert.match(fragmentShader,/float ploughShade = 0\.;[^]*ploughShade = shade;/)
    // The snow on the shoulder is lit like the land beside it, so the shadow reaches it with the light.
    assert.match(fragmentShader,/openKey = reflectedLight.directDiffuse[^]*key = openKey[^]*reflectedLight.directDiffuse = mix\(reflectedLight.directDiffuse,key \+ lamps,snowEdge\)/)
    assert.equal(fragmentShader.match(/texelFetch\(mapDepth/g)?.length,1)
    assert.equal(fragmentShader.match(/roadSun\( directionalShadowMap/g)?.length,1)
    road.geometry.dispose()
    road.material.map?.dispose()
    road.material.dispose()
  }
})
