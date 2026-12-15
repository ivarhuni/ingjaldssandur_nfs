import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { airstripFrame } from '../src/airstrip'
import { bridge } from '../src/descent'
import { elevation } from '../src/elevation'
import { readProfile } from '../src/profile'
import { road624 } from '../src/road-624'
import { roadSurface } from '../src/road-surface'
import { Shadows } from '../src/shadows'
import { applySkyLighting, skyDirection } from '../src/sky'
import { surfaceTexture, terrainMaterial } from '../src/terrain-material'
import { tracks } from '../src/tracks'
import { valleyLight } from '../src/valley-light'

type Field = NonNullable<ReturnType<typeof valleyLight>>

// Sample the packed map at the same texel centres as a filtered GPU read.
function ceiling(field: Field, x: number, z: number) {
  const {valleyFrame, valleyCeiling} = field.uniforms
  const {x:u,y:v,z:a,w:b} = valleyFrame.value
  const {width,height,data} = valleyCeiling.value.image
  const s = (x*u + z*v + a)*width - .5, t = (-x*v + z*u + b)*height - .5
  const i = Math.floor(s), j = Math.floor(t), k = j*width+i
  const metre = (n: number) => (256*data[n*2] + data[n*2+1])/64 - 128
  const row = (n: number) => T.MathUtils.lerp(metre(n),metre(n+1),s-i)
  return T.MathUtils.lerp(row(k),row(k+width),t-j)
}

test('both sun angles match fine independent DEM rays across the graded descent',()=>{
  for (const [sky, start, end] of [['sunset',6050,7350],['day',2200,2400]] as const) {
    const field = valleyLight(road624,sky)!
    const sun = skyDirection(road624,sky)
    const scale = 1 / Math.hypot(sun.x,sun.z)
    const reference:number[] = [], mapped:number[] = []
    for (let d: number = start; d <= end; d++) {
      const {x,y,z} = road624.at(d).position
      let high = -Infinity
      for (let r = 80; r <= 4900; r += 5) {
        const lat = road624.lat - (z + r*sun.z*scale)/111500
        const lon = road624.lon + (x + r*sun.x*scale)/45400
        high = Math.max(high,elevation(lat,lon) - r*sun.y*scale)
      }
      const shadow = ceiling(field,x,z)
      if ((high > y) !== !!(reference.length % 2)) reference.push(d)
      if ((shadow > y) !== !!(mapped.length % 2)) mapped.push(d)
      if (d === bridge) assert.ok(y - shadow > 10, 'the deck over Áin is in full sunlight')
      if (d === 6800) assert.ok(y - shadow < -8, 'the road lies behind the western wall')
    }
    assert.equal(reference.length,2)
    assert.equal(mapped.length,2)
    for (let i=0; i<2; i++) assert.ok(Math.abs(reference[i]-mapped[i]) <= 40,
      `${sky} shade transitions ${mapped} expected near ${reference}`)
    field.uniforms.valleyCeiling.value.dispose()
  }
})

test('the same ridge lies above every local course origin, with a new map per scene',()=>{
  const field = valleyLight(road624,'sunset')!
  const map = field.uniforms.valleyCeiling.value
  assert.equal(map.format,T.RGFormat)
  assert.equal(map.image.data.byteLength,512*512*2)
  assert.equal(map.generateMipmaps,false)
  assert.equal(map.magFilter,T.LinearFilter)
  assert.equal(map.minFilter,T.LinearFilter)
  for (const track of tracks) {
    const local = valleyLight(track,'sunset')!
    const texture = local.uniforms.valleyCeiling.value
    assert.notEqual(texture.source,map.source)
    assert.equal(texture.image.data,map.image.data)
    const x = (track.lon-road624.lon)*45400, z = (road624.lat-track.lat)*111500
    const height = ceiling(local,0,0)
    assert.ok(Math.abs(height-ceiling(field,x,z)) < 1e-7,track.id)
    const gap = elevation(track.lat,track.lon) - height
    if (track.id === 'brekka') assert.ok(gap > 10)
    if (track.id === 'vonarland' || track.id === 'alfadalur') assert.ok(gap < -8)
    texture.dispose()
    texture.source = new T.Source(null)
  }
  assert.equal(map.image.data.byteLength,512*512*2)
  map.dispose()
})

const renderer = {shadowMap:{}} as T.WebGLRenderer
function compile(material: T.Material) {
  const base = material instanceof T.MeshLambertMaterial ? T.ShaderLib.lambert :
    material instanceof T.MeshPhysicalMaterial ? T.ShaderLib.physical : T.ShaderLib.standard
  const shader = {...base, uniforms:{}} as T.WebGLProgramParametersWithUniforms
  material.onBeforeCompile(shader,renderer)
  return shader
}

test('terrain, graded road, farm and paint share the key without touching lamps or warm programs',()=>{
  const track = road624, light = 'sunset'
  const profile = readProfile(null)
  const scene = new T.Scene()
  applySkyLighting(scene,track,light)
  const shadows = new Shadows(renderer,scene,profile,light,track)
  const road = roadSurface(track,new T.Uniform(3),light)
  const terrain = terrainMaterial(surfaceTexture(),skyDirection(track,light),
    new T.Vector2(),new T.Uniform(0),airstripFrame(track),light)
  const ground = new T.Mesh(new T.BufferGeometry(),terrain)
  shadows.prepare(road)
  shadows.prepare(ground)
  const early = road.material.customProgramCacheKey()
  const hook = road.material.onBeforeCompile
  const paint = new T.MeshPhysicalMaterial()
  const previous = new T.Uniform(.42)
  paint.onBeforeCompile = shader => { shader.uniforms.previous = previous }
  const farm = new T.MeshLambertMaterial()
  const glow = new T.MeshBasicMaterial()
  const transparent = new T.MeshStandardMaterial({transparent:true})
  scene.add(road,ground,...[paint,farm,glow,transparent].map(m=>new T.Mesh(new T.BufferGeometry(),m)))
  const count = scene.children.length
  shadows.prepare(scene)
  profile.quality = 'performance'
  shadows.configure()
  shadows.prepare(scene)
  assert.equal(scene.children.length,count)
  assert.equal(road.material.customProgramCacheKey(),early)
  assert.equal(road.material.onBeforeCompile,hook)
  assert.match(early,/-road-shadow-edge-valley-sun$/)
  assert.match(compile(road.material).fragmentShader,/directionalLightShadow\.shadowIntensity \* \(1\. - smoothstep/)
  assert.equal(compile(paint).uniforms.previous,previous)
  assert.equal(terrain.defines.VALLEY_LIGHT,1)
  assert.match(terrain.fragmentShader,/valleySun\(point\)/)
  assert.ok(terrain.uniforms.valleyCeiling.value instanceof T.DataTexture)
  for (const material of [farm,paint,road.material]) {
    const {uniforms,fragmentShader} = compile(material)
    assert.equal(uniforms.valleyCeiling,terrain.uniforms.valleyCeiling)
    assert.equal(uniforms.valleyFrame,terrain.uniforms.valleyFrame)
    assert.equal(fragmentShader.match(/textureLod\(valleyCeiling, uv, 0\.\)/g)?.length,1)
    assert.match(fragmentShader,/getDirectionalLightInfo\( directionalLight, directLight \);\s*#if UNROLLED_LOOP_INDEX == 0\s*directLight.color \*= valleySun\([^;]+;\s*#endif/)
    assert.equal(fragmentShader.match(/directLight.color \*= valleySun/g)?.length,1)
    assert.equal(fragmentShader.match(/#include <opaque_fragment>/g)?.length,1)
  }
  for (const unlit of [glow,transparent]) assert.equal(unlit.onBeforeCompile,T.Material.prototype.onBeforeCompile)
  for (const {value} of Object.values(terrain.uniforms)) if (value instanceof T.Texture) value.dispose()
  terrain.dispose()
  road.material.map!.dispose()
})

test('Rain and Aurora keep their own keys and have no sun map or shader hook',()=>{
  for (const light of ['rain','aurora'] as const) {
    assert.equal(valleyLight(road624,light),undefined)
    const scene = new T.Scene()
    applySkyLighting(scene,road624,light)
    const paint = new T.MeshPhysicalMaterial()
    const before = paint.onBeforeCompile
    scene.add(new T.Mesh(new T.BufferGeometry(),paint))
    new Shadows(renderer,scene,readProfile(null),light,road624)
    assert.equal(paint.onBeforeCompile,before)
    assert.equal(compile(paint).uniforms.valleyCeiling,undefined)
  }
})
