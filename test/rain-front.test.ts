import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics } from '../src/graphics'
import { rainFront, showerLight } from '../src/rain-front'
import { road624 } from '../src/road-624'
import { makeSky, skyDirection } from '../src/sky'
import { terrainFor } from '../src/terrain-height'
import { landAir, landHaze } from '../src/ground/land-air'
import { stormFog, surfaceTexture, terrainMaterial } from '../src/terrain-material'
import { waterMaterial } from '../src/water-material'

test('the same shower crosses the bay, Áin and the mountains with a continuous wind field', t => {
  t.after(() => activateGraphics({quality:'low'}))
  const land = terrainFor(road624)
  const key = skyDirection(road624,'rain')
  const origin = new T.Vector2()
  const tile = surfaceTexture(), cube = new T.CubeTexture()
  const textures = new Set<T.Texture>([tile,cube])
  t.after(() => { for(const texture of textures) texture.dispose() })
  for (const shader of ['low','medium','high'] as const) {
    activateGraphics({quality:'high',graphics:{shader}})
    const sky = makeSky(road624,'rain')
    const dome = sky.root.children[0] as T.Mesh<T.BoxGeometry,T.ShaderMaterial>
    assert.equal(!!dome.material.defines.HIGH_WEATHER,shader==='high')
    assert.equal(!!dome.material.defines.GRAND,shader==='high')
    assert.equal(dome.material.defines.SQUALL,1)
    assert.ok(dome.material.uniforms.lightDirection.value.equals(key))
    const {noiseMap,showerAge} = dome.material.uniforms
    if(shader==='high') {
      // One tile on the GPU, independent materials and lifetimes.
      assert.equal(noiseMap.value.source,tile.source)
      assert.notEqual(noiseMap.value,tile)
      assert.ok(dome.material.fragmentShader.includes(rainFront))
      const camera = new T.PerspectiveCamera()
      sky.update(0,camera)
      assert.equal(showerAge.value,0)
      sky.update(3,camera)
      assert.equal(showerAge.value,.1)
      sky.update(0,camera)
      sky.rewindSun()
      assert.equal(showerAge.value,.1)
      const release = {disposed:false}
      noiseMap.value.addEventListener('dispose',()=>{release.disposed=true})
      dome.material.dispose()
      assert.ok(release.disposed)
    } else {
      assert.equal(noiseMap,undefined)
      assert.equal(showerAge,undefined)
      dome.material.dispose()
    }
    dome.geometry.dispose()

    const clock = new T.Uniform(22)
    const terrain = terrainMaterial(tile,key,origin,clock,land.runway,'rain')
    const water = waterMaterial(tile,key,clock,'rain',land,cube)
    for (const material of [terrain,water]) {
      const source = material.fragmentShader
      assert.equal(material.defines.RAIN,1)
      assert.equal(material.uniforms.noiseMap.value,tile)
      assert.equal(material.uniforms.moon.value,key)
      assert.equal(source.includes(rainFront),shader==='high')
      assert.equal(source.includes(showerLight),shader==='high')
      if(shader==='high') assert.ok(source.indexOf(showerLight) > source.indexOf('#include <fog_fragment>'))
      assert.equal(material.uniforms.time,clock)
      for(const {value} of Object.values(material.uniforms)) if(value instanceof T.Texture) textures.add(value)
      material.dispose()
    }
  }
  assert.doesNotMatch(rainFront,/uniform |sampler/)
  assert.match(rainFront,/#if defined\(RAIN\)/)
  assert.match(showerLight,/#ifdef RAIN/)
})

test('the cloud on the tops is taken off by the same sum that the land lays it on with',()=>{
  const haze=landHaze('')
  for(const sum of ['float lid = ','float scarf = ','float blown = ','fogColor * mix(vec3(.50,.54,.58), vec3(1.02,1.03,1.05), clamp(1.6 * blown - .3 + .3 * scarf, 0., 1.)), clamp(.9 * lid + .5 * scarf, 0., .95))'])
    assert.ok(haze.includes(sum),sum+' is no longer in src/ground/land-air.ts: change sunOnLand in src/rain-front.ts with it')
  assert.ok(stormFog.includes('sunAgain(gl_FragColor.rgb,point,slope,moon,time)'))
  assert.match(landAir,/#define moon /)
  assert.ok(landAir.indexOf('#define moon ')<landAir.indexOf('#ifdef moon'))
})
