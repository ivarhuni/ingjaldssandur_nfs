import assert from 'node:assert/strict'
import test from 'node:test'
import { AdditiveBlending, PerspectiveCamera, SpotLight, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { makeRain } from '../src/rain'
import { rainLight } from '../src/rain-light'
import { makeVehicle } from '../src/vehicle'
import { aimHeadlights, dip, spread } from '../src/vehicle-light'

test('one depth-tested mist draw shares live optics with rain streaks and clears hidden slots', () => {
  const rain = makeRain(), camera = new PerspectiveCamera()
  const { geometry, material } = rainLight(rain.beams)
  assert.equal(geometry.instanceCount, 4 * 2 * 12)
  assert.equal(geometry.index!.count, 6)
  assert.equal(material.blending, AdditiveBlending)
  assert.ok(material.depthTest && !material.depthWrite && material.transparent)
  for (const [name, beam] of Object.entries(rain.beams)) assert.equal(material.uniforms[name], beam)
  const { front, warm } = rain.beams
  const pack = [0,1,2,1].map(i => makeVehicle(cars[i],makeTune(cars[i])))
  rain.update(camera,pack,0,0,true,false)
  assert.deepEqual(warm.value.toArray(),pack.map(car=>car.lamps.emission.y))
  pack[1].root.visible = false
  rain.update(camera,pack.slice(0, 3),0,0,true,false)
  assert.deepEqual(front.value.map(p => p.w > 0), [true, false, true, false])
  assert.equal(warm.value.y + warm.value.w,0)
  assert.match(material.vertexShader, /lamps\.w == 0\./)
})

test('mist follows each projector on a grade through body roll and pitch for every car', () => {
  const rain = makeRain(), camera = new PerspectiveCamera()
  const pair = [new SpotLight(), new SpotLight()] as const
  for (const model of cars) {
    const car = makeVehicle(model,makeTune(model))
    car.root.rotation.set(.145,1.15,-.09)
    car.lamps.frame.rotation.set(-.08,0,.061)
    car.lamps.frame.position.set(.02,.04,-.01)
    car.root.position.set(542,34,-780)
    rain.update(camera,[car],0,0,true,false)
    aimHeadlights(pair,car)
    const { front, right, forward } = rain.beams
    const origin = front.value[0], side = right.value[0], axis = forward.value[0]
    const up = new Vector3().crossVectors(side,axis)
    for (const [i,beam] of pair.entries()) {
      const sign = 2*i-1
      const p = new Vector3(origin.x,origin.y,origin.z).addScaledVector(side,sign*origin.w)
      assert.ok(p.distanceTo(beam.position) < 1e-9)
      p.addScaledVector(axis,14).addScaledVector(up,-14*dip).addScaledVector(side,14*spread*sign)
      assert.ok(p.distanceTo(beam.target.position) < 1e-9,model.id)
    }
  }
})
