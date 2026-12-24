import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { activateGraphics, type Tier } from '../src/graphics'
import { applyRainFinish } from '../src/rain-paint'
import { lens, lensUV, roadLamps } from '../src/road-lamps'
import { makeVehicle } from '../src/vehicle'

test.afterEach(() => activateGraphics({ quality: 'low' }))

function vehicle(id: string, shader: Tier, neon = false) {
  activateGraphics({quality: 'low', graphics: {shader}})
  const car = cars.find(c => c.id === id)!
  const model = makeVehicle(car, {...makeTune(car), neon})
  const [pool, ...extra] = model.root.getObjectsByProperty('name', 'Tyre shadows and sill light')
  assert.ok(!extra.length && pool instanceof T.Mesh && pool.geometry instanceof T.PlaneGeometry)
  const map = pool.material.map
  assert.ok(map instanceof T.DataTexture)
  const {width, height} = pool.geometry.parameters
  const image = map.image
  function pixel(x: number, z: number) {
    const column = Math.floor((x / width + .5) * image.width)
    const row = Math.floor((.5 - z / height) * image.height)
    const i = 4 * (row * image.width + column)
    return {alpha: image.data[i+3], light: Math.max(image.data[i], image.data[i+1], image.data[i+2])}
  }
  function material(name: string) {
    const obj = model.lamps.frame.getObjectByName(name)
    assert.ok(obj instanceof T.Mesh && obj.material instanceof T.MeshStandardMaterial)
    return obj.material
  }
  return {car, model, material, map, pixel, width, height}
}

test('High places a soft skirt and opaque tread on the existing pool, with no clipped edges and no colour on the ground', () => {
  const low = vehicle('cx30', 'low'), medium = vehicle('cx30', 'medium')
  assert.deepEqual(medium.map.image.data, low.map.image.data)
  assert.equal(low.map.generateMipmaps, false)
  assert.ok(vehicle('cx30', 'high').pixel(1.13, 0).alpha > medium.pixel(1.13, 0).alpha + 30)
  for (const id of ['cx30', 'massey-super']) {
    const {model, map, pixel, width, height} = vehicle(id, 'high', true)
    const {rearTyre, rear: z} = model.axles
    assert.ok(rearTyre)
    const {x} = rearTyre
    assert.equal(map.minFilter, T.LinearMipmapLinearFilter)
    assert.equal(map.generateMipmaps, true)
    assert.ok(pixel(x, z).alpha >= 250)
    assert.deepEqual(pixel(-x, z), pixel(x, z))
    // The owner's word, 24 December 2026: no smear. The strips under the sills paint nothing on the ground.
    assert.ok(map.image.data.every((v, i) => i % 4 === 3 || !v))
    assert.equal(pixel(width / 2 - .01, z).alpha, 0)
    assert.equal(pixel(0, -height / 2 + .01).alpha, 0)
  }
})

test('High keeps tyre contact under the tread and returns to bare road just past the bumpers', () => {
  for (const id of ['cx30', 'volvo', 'massey-super']) {
    const {model, pixel, height} = vehicle(id, 'high')
    const {rearTyre: tyre, rear} = model.axles
    assert.ok(tyre)
    const outer = tyre.x + tyre.width / 2
    assert.ok(pixel(outer, rear).alpha > 210)
    assert.ok(pixel(outer + .2, rear).alpha < 115)
    const bumper = height / 1.4 / 2
    for (const end of [-1, 1]) {
      assert.ok(pixel(0, end * (bumper - .1)).alpha > 140)
      assert.ok(pixel(0, end * (bumper + .3)).alpha < 40)
    }
  }
})

test('High reflects workshop strips in paint and glass without changing factory colours or losing the rain and retro treatments', () => {
  for (const [id, paint, glass] of [
    ['cx30', 'Bodywork', 'Privacy glass'], ['massey-super', 'Coach enamel', 'Polarized glass'],
    ['massey', 'Coach enamel', ''],
  ]) {
    const high = vehicle(id, 'high'), medium = vehicle(id, 'medium')
    assert.equal(high.material(paint).color.getHexString(), high.car.paint.slice(1))
    applyRainFinish(high.model.root)
    applyRainFinish(medium.model.root)
    for (const name of [paint, glass].filter(Boolean)) {
      const mat = high.material(name), stock = medium.material(name)
      assert.doesNotMatch(stock.customProgramCacheKey(), /workshop-tubes/)
      const shader = {...T.ShaderLib.standard, uniforms: {}} as Parameters<T.Material['onBeforeCompile']>[0]
      mat.onBeforeCompile(shader, {} as T.WebGLRenderer)
      assert.match(shader.fragmentShader, /#if NUM_POINT_LIGHTS > 0/)
      assert.match(shader.fragmentShader, /distanceToWall/)
      assert.match(shader.fragmentShader, /rainTint/)
      assert.equal(shader.fragmentShader.split('#include <opaque_fragment>').length, 2)
      if (id === 'massey') {
        assert.match(shader.fragmentShader, /weathering/)
        assert.equal(mat.roughness, stock.roughness)
      } else {
        assert.ok(mat.roughness < stock.roughness)
        assert.ok(mat.envMapIntensity > stock.envMapIntensity)
      }
    }
  }
})

test('only the four cabin panes use the window finish on the shared CX-30 glass batch', () => {
  activateGraphics({quality:'high'})
  const car=cars.find(c=>c.id==='cx30')!
  const model=makeVehicle(car,makeTune(car))
  const panes=model.lamps.frame.getObjectsByProperty('name','Privacy glass')
  assert.equal(panes.length,1)
  const glass=panes[0]
  assert.ok(glass instanceof T.Mesh)
  const {uv,position}=glass.geometry.attributes
  let corners=0,trim=0
  for(let i=0;i<uv.count;i++) {
    const u=uv.getX(i),v=uv.getY(i)
    if(u===0 && v===0) { trim++; continue }
    assert.ok(u>=1 && u<=2 && v>=0 && v<=1)
    assert.ok(position.getY(i)>.93,'lens or trim mapped as cabin glass')
    if(u===1 && v===0) corners++
  }
  assert.equal(corners,4)
  assert.ok(trim>0)
})

test('High optics keep a bright core, a recessed bowl and a distinct brake response', () => {
  activateGraphics({quality:'high'})
  const {tail,stop,update}=roadLamps(false,new T.SpriteMaterial())
  assert.equal(tail.map,stop.map)
  const {data,width,height}=tail.map!.image
  const level=(tile:number,x:number,y:number)=>{
    const [u,v]=lensUV(tile,x,y)
    return data[4*(Math.floor(v*height)*width+Math.floor(u*width))]
  }
  assert.ok(level(lens.ribbon,.5,.5)>level(lens.ribbon,.5,.82)+75)
  assert.ok(level(lens.round,.86,.5)>level(lens.round,.76,.5)+45)
  const idle=stop.color.clone()
  update(0,true,false)
  assert.ok(stop.color.r>idle.r*4)
  update(0,false,false)
  assert.deepEqual(stop.color,idle)
})
