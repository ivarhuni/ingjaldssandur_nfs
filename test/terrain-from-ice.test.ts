import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { airstripFrame } from '../src/airstrip'
import { activateGraphics } from '../src/graphics'
import { road624 } from '../src/road-624'
import { erosionTexture } from '../src/rock-relief'
import { applySeason } from '../src/season'
import { skyDirection } from '../src/sky'
import { snowBasins, winterBasin } from '../src/terrain-from-ice'
import { surfaceTexture, terrainMaterial } from '../src/terrain-material'

test('erosion has long fall lines and unbiased slopes under mip filtering', t => {
  const noise = surfaceTexture()
  const tile = erosionTexture(noise.image.data as Uint8Array)
  t.after(() => { noise.dispose(); tile.dispose() })
  const {data,width,height} = tile.image
  assert.equal(data.byteLength,256*1024)
  assert.equal(tile.wrapS,T.RepeatWrapping)
  assert.equal(tile.wrapT,T.RepeatWrapping)
  assert.equal(tile.minFilter,T.LinearMipmapLinearFilter)
  assert.ok(tile.generateMipmaps)
  const sum = [0,0,0,0]
  let across = 0, down = 0
  for (let i = 0; i < width * height; i++) {
    const a = 4*i
    for (let k = 0; k < 4; k++) sum[k] += data[a+k]
    const next = (i+1)%width === 0 ? i+1-width : i+1
    across += Math.abs(data[a] - data[4*next])
    down += Math.abs(data[a] - data[4*((i+width)%(width*height))])
  }
  for (const k of [0,1,3]) assert.ok(Math.abs(sum[k]/(width*height)-127.5) < .5)
  assert.ok(across > 1.8 * down && down > 4 * width * height)
})

test('High winter uses the same survey and wind field as melting snow, without a second blanket', t => {
  t.after(() => activateGraphics({quality:'low'}))
  for (const quality of ['low','medium','high'] as const) {
    activateGraphics({quality})
    const material = terrainMaterial(surfaceTexture(),skyDirection(road624,'day'),new T.Vector2(),
      new T.Uniform(0),airstripFrame(road624),'day')
    const mesh = new T.Mesh(new T.BufferGeometry(),material)
    mesh.name = 'ÍslandsDEM | valley floor and basalt plateaus'
    t.after(() => {
      for (const {value} of Object.values(material.uniforms)) if (value instanceof T.Texture) value.dispose()
      material.dispose()
      mesh.geometry.dispose()
    })
    const shader = {fragmentShader:material.fragmentShader,vertexShader:material.vertexShader,
      uniforms:{...material.uniforms},defines:{...material.defines}} as T.WebGLProgramParametersWithUniforms
    applySeason(mesh,'day',false)
    material.onBeforeCompile(shader,{} as T.WebGLRenderer)
    assert.equal(shader.defines?.WINTER,undefined)
    applySeason(mesh,'day',true)
    material.onBeforeCompile(shader,{} as T.WebGLRenderer)
    assert.equal(shader.fragmentShader.match(/float blanket =/g)?.length,1)
    assert.match(shader.fragmentShader,/blanket \*= wetEdge/)
    if (quality === 'high') {
      assert.equal(shader.defines?.WINTER,1)
      assert.equal(shader.fragmentShader,material.fragmentShader)
      assert.ok(shader.uniforms.erosion.value instanceof T.DataTexture)
      assert.match(shader.fragmentShader,/float snowBasin[\s\S]*#ifdef WINTER[\s\S]*float cover = faceNormal\.y/)
    } else {
      assert.equal(shader.uniforms.erosion,undefined)
      assert.doesNotMatch(shader.fragmentShader,/snowBasin|sampler2D erosion/)
    }
  }
})

test('packed drifts stay in world space while loose powder moves, and the pass clears at lower elevations', () => {
  const anchored = snowBasins.match(/vec2 (?:crosswind|dune) = [^;]+/g)
  assert.equal(anchored?.length,2)
  assert.doesNotMatch(anchored!.join(' '),/time|cameraPosition/)
  assert.match(snowBasins,/vec2 plume = [^;]*time/)
  for (const field of ['dune','plume']) {
    const [before,after] = snowBasins.split('if (snowMask > 0.)')
    assert.ok(before.includes(`dFdx(${field})`) && before.includes(`dFdy(${field})`))
    assert.ok(after.includes(`textureGrad(erosion,${field},`))
  }
  assert.match(winterBasin,/pile \*= 1\. - driveWear;\s*#ifndef WINTER\s*pile \*= smoothstep\(431\.,494\.,altitude \+ 55\.\);/)
  assert.match(winterBasin,/pile \*= smoothstep\([^;]*runwayEdge\)/)
})

test('summer thaw follows the fixed Sandsheiði hollows without tinting winter or the farm circuits', () => {
  const sections = [...snowBasins.matchAll(/#if defined\(DESCENT\) && !defined\(WINTER\)([\s\S]*?)#endif/g)]
  const accumulation = sections.find(([,block]) => block.includes('load -='))?.[1]
  assert.ok(accumulation)
  assert.match(accumulation,/float pocket = [^;]*gill[^;]*shoulder[^;]*ravine/)
  assert.match(accumulation,/load -= [^;]*- [^;]*pocket;/)
  assert.doesNotMatch(accumulation,/time|cameraPosition|viewRay|range/)
  assert.ok(sections.some(([,block]) => block.includes('shelfCover') && block.includes('lichen')))
  assert.doesNotMatch(sections.map(([,block]) => block).join(' '),/texture(?:Grad|2D)\(/)
})

test('winter wind ridges are fixed to the upper pass and use the filtered terrain print', () => {
  const bank = winterBasin.match(/#ifdef DESCENT\s+[^#]*?vec2 strake = ([\s\S]*?)#endif/)?.[1]
  assert.ok(bank)
  assert.match(bank,/base;[^]*dFdx\(strake\)[^]*if \(gust > 0\.\)[^]*textureGrad\(erosion,strake,/)
  assert.match(bank,/smoothstep\([^;]*altitude\)[^;]*coverage\.y/)
  assert.doesNotMatch(bank,/cameraPosition|time|gl_FragCoord|texture2D\(/)
})

test('winter sparkles use the existing ground print and fade before the coarser crust', () => {
  const skin = winterBasin.match(/float grainSpan = ([^]*?)vec3 pack = ice/)?.[1]
  assert.ok(skin)
  assert.match(skin,/dFdx\(point\)[^]*dFdy\(point\)/)
  assert.match(skin,/turf\.b[^]*smoothstep\([^;]*grainSpan\)[^;]*sun/)
  assert.doesNotMatch(skin,/texture|time|gl_FragCoord|cameraPosition/)
  const widths = [...skin.matchAll(/smoothstep\(\.[0-9]+,(\.[0-9]+),grainSpan\)/g)]
  assert.equal(widths.length,2)
  assert.ok(Number(widths[0][1])>Number(widths[1][1]))
})

test('winter keeps the full snow load on the faces round the farm', () => {
  // The farm melt is the summer home field's thaw. Under WINTER it is off,
  // so cover grows with height near Brekka as it does across the valley.
  const block = snowBasins.match(/float melt = ([\s\S]*?)load -= melt/)?.[1]
  assert.ok(block)
  assert.match(block,/#ifdef WINTER\s*(?:\/\/[^\n]*\s*)*melt = 0\.;\s*#endif/)
  assert.match(snowBasins,/snow \*= 1\. - \.51 \* melt/)
})
