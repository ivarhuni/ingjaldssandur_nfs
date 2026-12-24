import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, SpotLight, Sprite, Vector3 } from 'three'
import { cars, isTractor, makeTune } from '../src/cars'
import { activateGraphics, type Tier } from '../src/graphics'
import { RoadLights } from '../src/road-reflections'
import { makeVehicle } from '../src/vehicle'
import { aimHeadlights, lampKind, lampLight } from '../src/vehicle-light'

test('two dipped beams start at the real lenses even with the player hidden in bumper view', () => {
  const pair = [new SpotLight(), new SpotLight()] as const
  for (const model of cars) {
    const car = makeVehicle(model,makeTune(model))
    const { front, frame } = car.lamps
    car.root.visible = false
    car.root.position.set(47,5,223)
    car.root.rotation.set(.21,1.72,-.09)
    frame.rotation.set(.013,-.01,-.073)
    frame.position.set(.032,-.05,.02)
    aimHeadlights(pair,car)
    for (const [i,beam] of pair.entries()) {
      const side = 2*i-1
      const p = new Vector3(side*front[0],front[1],front[2])
      assert.ok(p.distanceTo(frame.worldToLocal(beam.position.clone())) < 1e-9)
      const aim = frame.worldToLocal(beam.target.position.clone()).sub(p)
      assert.ok(aim.z < -13 && aim.y < -.5 && aim.y > -1 && aim.x*side > 0)
      assert.equal(beam.color.getHex(),lampLight[lampKind(model.id)])
    }
  }
})

test('every lamp and nozzle drives the road while hot, through lift, pause and retry', () => {
  const road = new RoadLights()
  const slot = road.emission[0]
  for (const model of cars) {
    const car = makeVehicle(model,makeTune(model))
    const { emission } = car.lamps
    const tractor = isTractor(model), warm = +(model.id === 'volvo')
    const jets = car.root.getObjectByName('Boost exhaust')!
    const cold = [0,warm,0,0]
    assert.deepEqual(emission.toArray(),cold)
    car.update(0,0,0,false,true)
    assert.ok(jets.visible && emission.z > 0)
    car.update(0,0,0,false,false)
    assert.deepEqual(emission.toArray(),cold)
    car.update(.24,34,0,true,true)
    road.update([car])
    assert.ok(slot.x > .99 && slot.z > .99 && slot.w === 0)
    car.update(.05,34,0,false,false)
    road.update([car])
    assert.equal(slot,road.emission[0])
    assert.equal(slot.y,warm)
    assert.deepEqual(slot,emission)
    assert.ok(!car.lamps.brake && !car.lamps.boosting && slot.x > 0 && slot.x < .5)
    assert.ok(jets.visible && road.jet[0].w > 0 && slot.w > .6 && slot.z < .01)
    if (tractor) {
      let opacity: number | undefined
      car.root.traverse(obj=>{
        if (obj instanceof Mesh && obj.material.name === 'Brake glow') opacity = obj.material.opacity
      })
      assert.equal(opacity,.385+1.215*slot.x)
    } else {
      const glow = car.root.getObjectByName('Taillight glow')
      assert.ok(glow instanceof Sprite)
      assert.equal(glow.material.opacity,(warm ? .225 : .162)+1.13*slot.x)
    }
    const held = slot.clone()
    car.update(0,34,0,false,false)
    assert.deepEqual(emission,held)
    car.root.visible = false
    road.update([car])
    assert.deepEqual(slot.toArray(),[0,0,0,0])
    assert.deepEqual(emission,held)
    car.root.visible = true
    car.resetMotion!()
    road.update([car])
    assert.deepEqual(slot.toArray(),cold)
    assert.ok(!road.jet[0].w && !jets.visible)
    car.update(.1,34,0,true,true,false)
    car.update(.05,34,0,false,false,false)
    assert.ok(emission.x === 0 && emission.w === 0)
  }
})

test('brake and exhaust energy on the road agree at 60 and 120 Hz', () => {
  for (const model of [cars[0],cars[1],cars.find(c=>c.id==='massey-max')!]) {
    function response(hz:number) {
      const car = makeVehicle(model,makeTune(model))
      const road = new RoadLights()
      const result:number[] = []
      for (let i=0;i<42;i++) {
        for (let j=0;j<hz/60;j++) car.update(1/hz,42,.07,i<18,i<18)
        road.update([car])
        result.push(...road.emission[0].toArray())
      }
      assert.equal(road.jet[0].w,0)
      return result
    }
    const reference = response(120)
    response(60).forEach((v,i)=>assert.ok(Math.abs(v-reference[i]) < 1e-10))
  }
})

test('High keeps the rear halo near the lens with the same live brake energy and front beams', t=>{
  t.after(()=>activateGraphics({quality:'low'}))
  const cx=cars.find(c=>c.id==='cx30')!
  function sample(shader:Tier) {
    activateGraphics({quality:'low',graphics:{shader}})
    const car=makeVehicle(cx,makeTune(cx))
    const front=car.root.getObjectByName('Headlight glow')
    const rear=car.root.getObjectByName('Taillight glow')
    assert.ok(front instanceof Sprite && rear instanceof Sprite)
    assert.equal(front.material.map,rear.material.map)
    car.update(.1,20,0,true,false)
    return {beam:[front.scale.toArray(),front.material.color.toArray()],
      charge:[car.lamps.emission.x,rear.material.opacity],
      area:rear.scale.x*rear.scale.y,red:rear.material.color.r}
  }
  const medium=sample('medium'),high=sample('high')
  assert.deepEqual(sample('low'),medium)
  assert.deepEqual(high.beam,medium.beam)
  assert.deepEqual(high.charge,medium.charge)
  assert.ok(high.area<medium.area*.7 && high.area>medium.area*.4)
  assert.ok(high.red<medium.red && high.red>medium.red*.5)
})
