import assert from 'node:assert/strict'
import test from 'node:test'
import { Group } from 'three'
import { road624 } from '../src/road-624'
import { steam, steaming, WetSteam } from '../src/wet-steam'

test('the road steams for twenty seconds, only near the car, and only while it is told to',()=>{
  assert.deepEqual([steaming(-1),steaming(0),steaming(8),steaming(steam.long)],[0,0,1,0])
  const root=new Group(),wet=new WetSteam(root,road624,()=>3),{x,z}=road624.at(6000).position
  wet.update(1/60,0,x,z)
  assert.equal(wet.mesh.visible,false)
  for(let i=0;i<20*60;i++)wet.update(1/60,steaming(i/60),x,z)
  assert.equal(wet.mesh.visible,true)
  const {array}=wet.mesh.geometry.getAttribute('birth')
  let near=0
  for(let i=0;i<steam.most;i++)if(array[i*4+3]>-1e3) {near++;assert.ok(Math.hypot(array[i*4]-x,array[i*4+2]-z)<62&&array[i*4+1]===3)}
  assert.ok(near>60)
  for(let i=0;i<5*60;i++)wet.update(1/60,0,x,z)
  assert.equal(wet.mesh.visible,false)
})
