import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics, tiers } from '../src/graphics'
import { gravelSunlight } from '../src/road-aggregate'
import { placeStones, shale } from '../src/road-stones'
import { roadSurface } from '../src/road-surface'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

const pass = tracks.find(t => t.id === 'hals')!
const strip = tracks.find(t => t.id === 'airport')!
test.afterEach(() => activateGraphics({ quality:'low' }))

test('the High gravel cap faces up and clears the inside of the bends at Háls', () => {
  for (const model of tiers) {
    activateGraphics({quality:'low',graphics:{model}})
    for (const track of [pass,strip]) {
      const stone = shale(track)
      const faces = stone.getIndex()!
      assert.equal(faces.count, (model === 'high' && track === pass ? 8 : 5) * 3)
      const vertex = (i:number) => new T.Vector3().fromBufferAttribute(stone.attributes.position,faces.getX(i))
      for (let i = 0; i < faces.count; i += 3) {
        const a = vertex(i)
        assert.ok(vertex(i+1).sub(a).cross(vertex(i+2).sub(a)).y > 0)
      }
      stone.dispose()
    }
  }
  activateGraphics({quality:'high'})
  const stone = shale(pass)
  const {position} = stone.attributes
  const ground = terrainFor(pass)
  const vertex = new T.Vector3(), size = new T.Vector3()
  let count = 0, high = 0
  placeStones(pass,{place(p,q,scale) {
    size.fromArray(scale)
    count++
    let crown = 0
    for (let i = 0; i < position.count; i++) {
      vertex.fromBufferAttribute(position,i).multiply(size)
      crown = Math.max(crown,vertex.y)
      vertex.applyQuaternion(q).add(p)
      assert.ok(ground.distance(vertex.x,vertex.z) > pass.width / 2 + .45)
    }
    assert.ok(crown < .14)
    if (crown > .05) high++
  }})
  assert.ok(high > count * .2 && high < count * .4)
  stone.dispose()
})

test('dry gravel sunlight has a distinct program per sky without extra texture reads', () => {
  for (const shader of tiers) for (const track of [pass,strip]) {
    const keys = new Set<string>()
    const samples = new Set<number>()
    const detailed = shader === 'high' && track === pass
    for (const sky of ['day','sunset','aurora','rain'] as const) {
      activateGraphics({quality:'low',graphics:{shader}})
      const rain = sky === 'rain' ? new T.Uniform(0) : undefined
      const {geometry,material} = roadSurface(track,new T.Uniform(0),sky,undefined,rain)
      activateGraphics({quality:'low'})
      const program = {...T.ShaderLib.standard, uniforms:{}} as T.WebGLProgramParametersWithUniforms
      material.onBeforeCompile(program,{} as T.WebGLRenderer)
      const fragment = program.fragmentShader
      for (const light of ['day','sunset'] as const) {
        assert.equal(fragment.includes(gravelSunlight[light]),detailed && sky === light)
      }
      keys.add(material.customProgramCacheKey())
      samples.add(fragment.match(/\btexture\w*\(/g)!.length)
      material.map!.dispose()
      geometry.dispose()
      material.dispose()
    }
    // Rain has its own water, and the night has no sun to shade the stones by.
    assert.equal(keys.size,detailed ? 4 : 3)
    assert.equal(samples.size,1)
  }
})
