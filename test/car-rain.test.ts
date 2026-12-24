import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { rainRun } from '../src/car-rain'
import { cars, makeTune } from '../src/cars'
import { trailingEdge } from '../src/edge-drops'
import { activateGraphics } from '../src/graphics'
import { lacquer } from '../src/lacquer'
import { applyRainFinish } from '../src/rain-paint'
import { fitRoadDust } from '../src/road-dust'
import { tracks } from '../src/tracks'
import { makeVehicle } from '../src/vehicle'

test.afterEach(() => activateGraphics({ quality: 'low' }))
const compile = (material: T.Material) => {
  const shader = { ...T.ShaderLib.physical, uniforms: {} } as Parameters<T.Material['onBeforeCompile']>[0]
  material.onBeforeCompile(shader,{} as T.WebGLRenderer)
  return shader
}
const dressed = (shader: 'high' | 'low', own = true, wet = true) => {
  activateGraphics({ quality: 'low', graphics: { shader, particles: 'high' } })
  const spec = cars.find(c => c.id === 'cx30')!, car = makeVehicle(spec,makeTune(spec))
  if (wet) applyRainFinish(car.root)
  const dust = fitRoadDust(car,tracks[0],wet,!wet,wet ? 'rain' : 'day',{ own })
  return { car, dust, paint: compile((car.root.getObjectByName('Bodywork') as T.Mesh<T.BufferGeometry,T.Material>).material) }
}

test('water runs on High by the clock and the metres of its own car, and lies still on Low', () => {
  const one = dressed('high'), two = dressed('high'), low = dressed('low')
  assert.match(one.paint.fragmentShader,/rainRuns\(at/)
  assert.equal(one.paint.uniforms.beadMap,undefined)
  assert.doesNotMatch(low.paint.fragmentShader,/rainRuns/)
  assert.ok(low.paint.uniforms.beadMap)
  assert.equal(one.paint.uniforms.rainRun.value,rainRun(one.car.root).value)
  assert.notEqual(one.paint.uniforms.rainRun.value,two.paint.uniforms.rainRun.value)
  one.dust.follow({ distance: 321, speed: 40 },0,12)
  assert.deepEqual(one.paint.uniforms.rainRun.value.toArray(),[12,321])
  // The dirt declares itself before the water asks for it.
  const source = one.paint.fragmentShader
  assert.ok(source.indexOf('#define GRIME_LAYER') < source.indexOf('#ifdef GRIME_LAYER'))
})

test('drops and snow leave the wing of a car somebody here drives, and of no other', () => {
  const name = (root: T.Object3D) => root.getObjectByName('Water in the wind') ?? root.getObjectByName('Snow in the wind')
  assert.ok(name(dressed('high').car.root))
  assert.equal(name(dressed('high',false).car.root),undefined)
  assert.equal(name(dressed('low').car.root),undefined)
  const { car, dust } = dressed('high',true,false), snow = name(car.root)!
  dust.follow({ distance: 200, speed: 45 },0,8)
  assert.ok(snow.visible && dust.air.z > .3)
  dust.follow({ distance: 200, speed: 0 },0,8)
  assert.ok(!snow.visible)
  dust.follow({ distance: 900, speed: 45 },0,20)
  assert.ok(!snow.visible && dust.air.z === 0)
})

test('the trailing edge is the last of what stands high, all the way across', () => {
  const wing = new T.BoxGeometry(1.4,.04,.3,8).translate(0,1.5,1.7), boot = new T.BoxGeometry(1.6,.8,.6).translate(0,.5,2)
  const edge = trailingEdge([wing,boot].map(geometry => ({ geometry, frame: new T.Matrix4() })),.7,1.52)!
  assert.equal(edge.length,9)
  for (const p of edge) assert.ok(Math.abs(p.z - 1.85) < 1e-6 && p.y > 1.4)
  assert.equal(trailingEdge([],.7,1.5),undefined)
})

test('an older car wears solid enamel, a pale one pearl, each with a program of its own', () => {
  const coat = (hex: number, solid = false) => { const m = new T.MeshPhysicalMaterial(); lacquer(m,new T.Color(hex),solid); return m }
  const red = coat(0xac0922), white = coat(0xf2f2ee), enamel = coat(0xac0922,true)
  assert.ok(red.metalness > .8 && white.metalness < .4 && enamel.metalness === 0)
  assert.notEqual(red.customProgramCacheKey(),enamel.customProgramCacheKey())
  assert.match(compile(enamel).fragmentShader,/#define LACQUER_SOLID/)
})
