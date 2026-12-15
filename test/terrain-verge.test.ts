import assert from 'node:assert/strict'
import test from 'node:test'
import { DataTexture, Uniform, Vector2 } from 'three'
import { airstripFrame } from '../src/airstrip'
import { road624 } from '../src/road-624'
import { gravelTexture } from '../src/road-gravel'
import { skyDirection } from '../src/sky'
import { surfaceTexture, terrainMaterial } from '../src/terrain-material'
import { tracks } from '../src/tracks'

test('the outer verge reuses the road print with independent samplers and one filtered lookup',()=>{
  const road = gravelTexture()
  const chips = new Set<DataTexture>()
  for (const light of ['day','rain','sunset','aurora'] as const) {
    const track = light==='day' || light==='rain' ? road624 : tracks[0]
    const runway = airstripFrame(track)
    const frame = track===road624 ? {...runway, continuation:{along:0,lateral:0}} : runway
    const clock = new Uniform(0)
    const ground = terrainMaterial(surfaceTexture(),skyDirection(track,light),new Vector2(),clock,frame,light)
    const map = ground.uniforms.flakes.value
    assert.ok(map instanceof DataTexture)
    assert.equal(map.image.data,road.image.data)
    assert.notEqual(map.source,road.source)
    assert.ok(!chips.has(map))
    chips.add(map)
    assert.equal(ground.uniforms.time,clock)
    assert.equal(ground.fragmentShader.match(/textureGrad\(flakes,/g)?.length,1)
    assert.match(ground.fragmentShader,/stoneUV = point\.xz \* \.21;/)
    for (const {value} of Object.values(ground.uniforms)) if (value instanceof DataTexture) value.dispose()
    ground.dispose()
  }
  road.dispose()
})
