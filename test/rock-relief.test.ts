import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { airstripFrame } from '../src/airstrip'
import { escarpment } from '../src/alpine-relief'
import { activateGraphics, type Tier } from '../src/graphics'
import { rockShading, rockTexture } from '../src/rock-relief'
import { road624 } from '../src/road-624'
import { skyDirection } from '../src/sky'
import { surfaceTexture, terrainMaterial } from '../src/terrain-material'

test('basalt facets are balanced across light directions and the coarse mip stays neutral', () => {
  const tile = rockTexture()
  const {width,height,data} = tile.image
  assert.equal(data.byteLength,1024*1024)
  assert.equal(tile.minFilter,T.LinearMipmapLinearFilter)
  assert.ok(tile.generateMipmaps)
  assert.equal(tile.wrapS,T.RepeatWrapping)
  assert.equal(tile.wrapT,T.RepeatWrapping)
  const count = width*height
  const sum = [0,0,0,0]
  let west = 0, east = 0, gap = 0, crest = 0
  for (let i=0; i<data.length; i+=4) {
    for (let c=0; c<4; c++) sum[c] += data[i+c]
    if (data[i]<64) west++
    if (data[i]>191) east++
    if (data[i+3]<64) gap++
    if (data[i+3]>191) crest++
  }
  const neutral = [.5,.5,.583,.5]
  sum.forEach((v,i) => assert.ok(Math.abs(v/(255*count) - neutral[i]) < .004))
  assert.ok(Math.min(west,east,gap,crest) > count*.03)
  tile.dispose()
})

test('only High loads rock relief and each scene can release its own map', t => {
  t.after(() => activateGraphics({quality:'low'}))
  function ground(shader: Tier) {
    activateGraphics({quality:'low',graphics:{shader}})
    const terrain = terrainMaterial(surfaceTexture(),skyDirection(road624,'sunset'),new T.Vector2(),
      new T.Uniform(0),airstripFrame(road624),'sunset')
    t.after(() => {
      for (const {value} of Object.values(terrain.uniforms)) if (value instanceof T.Texture) value.dispose()
      terrain.dispose()
    })
    return terrain
  }
  const low = ground('low'), medium = ground('medium'), high = ground('high')
  assert.equal(low.uniforms.brokenRock,undefined)
  assert.equal(medium.uniforms.brokenRock,undefined)
  assert.equal(low.fragmentShader,medium.fragmentShader)
  assert.doesNotMatch(low.fragmentShader,/brokenRock/)
  assert.equal(high.vertexShader,low.vertexShader)
  assert.match(high.fragmentShader,/textureGrad\(brokenRock/)
  const first = high.uniforms.brokenRock.value
  const next = ground('high').uniforms.brokenRock.value
  assert.ok(first instanceof T.DataTexture && next instanceof T.DataTexture)
  assert.notEqual(first.source,next.source)
  assert.equal(first.image.data,next.image.data)
  first.source = new T.Source(null)
  assert.ok(next.image.data.byteLength)
})

test('summer cliff projections turn the erosion gradient and keep a top view on gentler rock', () => {
  const guard = '#if (defined(DAY) || defined(SUNSET)) && !defined(WINTER) && !defined(DESCENT)'
  const dry = (shader:string) => shader.split(guard).slice(1).map(block => block.split('#')[0]).join('\n')
  const ridge = dry(escarpment), wall = dry(rockShading)
  // U runs up the rock. Its signed slope must move to the vertical channel.
  assert.match(ridge,/ribs = vec2\(level[^;]*base\.y/)
  assert.match(ridge,/eroded\.rg = eroded\.gr/)
  assert.equal(escarpment.match(/textureGrad\(erosion,/g)?.length,1)
  assert.ok(Number(ridge.match(/ribFilter = ([\d.]+)/)?.[1]) >= 1)
  const size = wall.match(/bedSize = vec3\(([\d.]+),([\d.]+),([\d.]+)\)/)
  assert.ok(size)
  const [,east,rise,south] = size.map(Number)
  assert.ok(rise > 0 && Math.min(east,south) > 2 * rise)
  // Even a top-only projection must remain safe to normalise at maximum steepness.
  const attenuation = Number(wall.match(/axis\.y \*= 1\. - ([\d.]+) \* steepWall/)?.[1])
  assert.ok(attenuation > 0 && attenuation < 1)
})

test('the dry cliff breaks the column before sampling and shares one rock print across talus and walls', () => {
  const [survey,wall] = escarpment.split('if (walls > 0.)')
  assert.match(survey,/scar\.x \+=[^;]*deflection[^;]*land\.a[^;]*;[\s\S]*dFdx\(scar\)/)
  assert.match(survey,/horizon \+= scarpMask \* terrace;[\s\S]*dFdx\(section\)/)
  assert.match(wall,/bedRun = [^;]*land\.a[^;]*broad[^;]*mottle/)
  assert.match(wall,/breach = [^;]*cleft\.b[^;]*eroded\.b[^;]*joint\.r/)
  assert.match(wall,/layerRock\.rgb \*= [^;]*bedRun[^;]*breach[\s\S]*bedProfile = layerRock\.rgb/)
  assert.equal(wall.match(/textureGrad\(basaltBeds,/g)?.length,1)
  assert.match(rockShading,/beds \+= [^;]*driftField[\s\S]*dFdx\(beds\)/)
  assert.match(rockShading,/screeCover = fanToe \* shardFoot/)
  assert.equal(rockShading.match(/rockLight\(/g)?.length,3)
})
