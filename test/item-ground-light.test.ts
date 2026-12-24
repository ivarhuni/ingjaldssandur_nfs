import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { closing, GroundLight, saved } from '../src/item-ground-light'

test('a save runs out over the gravel as one ring and is gone in half a second',()=>{
  let before=saved(0)
  assert.ok(before.wide<1.6 && before.strength===1,'it starts under the car at full strength')
  for(let age=.05;age<=.55;age+=.05){
    const now=saved(age)
    assert.ok(now.wide>before.wide && now.strength<before.strength)
    before=now
  }
  assert.equal(saved(.55).strength,0)
  assert.equal(saved(3).strength,0)
  assert.ok(saved(.55).wide<5,'never wider than the road')
})

test('a hunting ring closes as the rocket does',()=>{
  assert.ok(closing(90).wide>2 && closing(0).wide===1)
  assert.ok(closing(5).pace>closing(80).pace)
})

test('the pool of rings holds what it has room for and starts each view empty',()=>{
  const light=new GroundLight('Rings',2), at=new T.Matrix4()
  assert.equal(light.mesh.visible,false)
  light.add(at,0xffffff,.2,0)
  assert.equal(light.mesh.count,0,'no light, no ring')
  light.add(at,0x94ffaf,-1,.5,2)
  light.add(at,0xff3010,3.25,1)
  light.add(at,0xff3010,0,1)
  assert.equal(light.mesh.count,2)
  const dial=light.mesh.geometry.getAttribute('dial')
  // Below zero is a whole ring; a hunting ring keeps how far it has turned.
  assert.deepEqual([dial.getX(0),dial.getY(0),dial.getX(1)],[-1,.5,.25])
  light.reset()
  assert.ok(!light.mesh.visible && !light.mesh.count)
})
