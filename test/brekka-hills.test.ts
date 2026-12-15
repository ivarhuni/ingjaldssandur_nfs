import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { airstripFrame } from '../src/airstrip'
import { brekkaRelief } from '../src/brekka-hills'
import { elevation } from '../src/elevation'
import { applySeason } from '../src/season'
import { skyDirection } from '../src/sky'
import { surfaceTexture, terrainMaterial } from '../src/terrain-material'
import { tracks } from '../src/tracks'

const farm = tracks.find(t=>t.id==='brekka')!
const height = (x:number,z:number) => elevation(farm.lat-z/111500,farm.lon+x/45400)
const clip = (v:number) => Math.max(0,Math.min(1,v))

test('the lower shelves, upper face, and opposite slope read back the local DEM grades', () => {
  const map = brekkaRelief()
  const {width,height:rows,data} = map.image
  assert.equal(width,512)
  assert.equal(rows,384)
  assert.equal(data.byteLength,768*1024)
  assert.equal(map.minFilter,T.LinearFilter)
  assert.equal(map.magFilter,T.LinearFilter)
  assert.equal(map.generateMipmaps,false)
  // Sample across the valley, independently of the render mesh or road
  // grading. Compare both the short rise and its excess over the flank.
  const grade = (x:number,z:number,r:number) =>
    Math.hypot(height(x+r,z)-height(x-r,z),height(x,z+r)-height(x,z-r))/(2*r)
  for (const [x,z] of [[580,0],[670,0],[750,-550],[1220,-140],[910,-1400],[-1600,900],[-1400,-320]]) {
    const offset = 4*((x+2560)/10 + width*(z+2140)/10)
    const face = grade(x,z,10)
    const lip = face - grade(x,z,50)
    assert.ok(Math.abs(data[offset]/255 - clip(face/1.5))<.002)
    assert.ok(Math.abs(data[offset+1]/255 - clip(.5 + lip*1.8))<.002)
  }
  // A fan above the field fades downhill and stops before the house.
  const fan = (x:number) => data[4*(256+x/10+width*214)+3]
  assert.ok(fan(550)>fan(430))
  assert.ok(fan(430)>fan(0))
  assert.equal(fan(0),0)
  map.dispose()
})

test('the same slope data and exposure survive light and season changes without touching geometry', () => {
  const reference = brekkaRelief()
  for (const light of ['day','sunset','rain','aurora'] as const) {
    const material = terrainMaterial(surfaceTexture(),skyDirection(farm,light),
      new T.Vector2(249.7,602.1),new T.Uniform(0),airstripFrame(farm),light)
    const map = material.uniforms.brekkaRelief.value as T.DataTexture
    assert.notEqual(map.source,reference.source)
    assert.equal(map.image.data,reference.image.data)
    assert.match(material.fragmentShader,/textureLod\(brekkaRelief,hillUV,0\.\)/)
    const terrain = new T.Mesh(new T.BufferGeometry(),material)
    terrain.name='ÍslandsDEM | valley floor and basalt plateaus'
    const shader = {fragmentShader:material.fragmentShader,vertexShader:material.vertexShader,
      uniforms:{...material.uniforms}} as T.WebGLProgramParametersWithUniforms
    applySeason(terrain,light,true)
    material.onBeforeCompile(shader,{} as T.WebGLRenderer)
    assert.equal(shader.vertexShader,material.vertexShader)
    assert.match(shader.fragmentShader,/exposedLedge = hills \* wall;[\s\S]*blanket \*= 1\. - .87 \* exposedLedge;/)
    assert.equal(shader.uniforms.brekkaRelief.value,map)
    for (const {value} of Object.values(material.uniforms)) if (value instanceof T.Texture) value.dispose()
    terrain.geometry.dispose()
    material.dispose()
  }
  reference.dispose()
})
