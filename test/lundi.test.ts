import test from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, Raycaster, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { makeVehicle } from '../src/vehicle'

const car = cars.find(c=>c.id==='lundi')!
const tune = makeTune(car)

test('Lundi steers both projectors, pauses mid-blink and parks for a clean restart',()=>{
  const model = makeVehicle(car,tune)
  const eyes = model.root.getObjectByName('Lundi eyelids')!
  const gaze = model.root.getObjectByName('Lundi gaze')!
  const wing = model.root.getObjectByName('Lundi air brake')!
  assert.equal(gaze.parent,eyes)
  const pose = ()=>[eyes.scale.y,gaze.position.x,wing.rotation.x]
  assert.deepEqual(pose(),[1,0,0])
  model.update(2.61,19,1,true,false)
  assert.ok(eyes.scale.y>0 && eyes.scale.y<.08)
  assert.ok(gaze.position.x>.03 && wing.rotation.x<-.5)
  const held = pose()
  model.update(0,19,-1,false,true)
  assert.deepEqual(pose(),held)
  model.update(.32,25,-1,false,true)
  assert.equal(eyes.scale.y,1)
  assert.ok(gaze.position.x<-.03 && wing.rotation.x>.063)
  model.resetMotion!()
  assert.deepEqual(pose(),[1,0,0])
  assert.equal(model.lamps.emission.x,0)
  assert.equal(makeVehicle(car,{...tune,wing:false}).root.getObjectByName('Lundi air brake'),undefined)
})

test('the coupe leaves a clear sight line to each personalized plate and both brake clusters',()=>{
  for (const kit of ['street','turbo','rally'] as const) {
    const {lamps} = makeVehicle(car,{...tune,kit})
    const opaque:Mesh[] = []
    lamps.frame.traverse(node=>{
      if (node instanceof Mesh && !node.material.transparent) opaque.push(node)
    })
    lamps.frame.updateMatrixWorld(true)
    const hit = (x:number,y:number,e:number) =>
      new Raycaster(new Vector3(x,y,3*e),new Vector3(0,0,-e)).intersectObjects(opaque,false)[0]
    const [x,y,z] = lamps.rear
    for (const s of [-1,1]) {
      const red = hit(s*x,y,1)
      assert.equal(red.object.name,'Stop lamps')
      assert.ok(Math.abs(red.point.z-z)<.018)
      for (const dy of [-.058,.058]) {
        assert.equal(hit(s*.278,.439+dy,1).object.name,'Lettering')
        assert.equal(hit(s*.278,lamps.exhaust[1]+.032+dy,-1).object.name,'Lettering')
      }
    }
    for (const pipe of kit==='turbo'?[.508,.654]:[.598]) {
      assert.equal(hit(pipe,lamps.exhaust[1],1).object.name,'Recesses')
    }
  }
})
