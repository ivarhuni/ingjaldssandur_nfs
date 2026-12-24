import assert from 'node:assert/strict'
import test from 'node:test'
import { InstancedMesh, Matrix4, Vector3 } from 'three'
import { featureAnchor } from '../src/course-cards'
import { racingTracks } from '../src/tracks'
import { makeWorld, updateWorld } from '../src/world'

const track=racingTracks.find(t=>t.id==='saebol-1')!

test('the carved gulls sit on their fence, off the road, while the cars pass',()=>{
  const world=makeWorld(track,'day')
  world.updateMatrixWorld(true)
  const bodies=world.getObjectByName('Gull bodies') as InstancedMesh
  const wings=world.getObjectByName('Gull wings') as InstancedMesh
  assert.equal(bodies.count,4)
  assert.equal(wings.count,8)
  const pose=new Matrix4(),v=new Vector3()
  const seats=()=>[bodies,wings].flatMap(mesh=>Array.from({length:mesh.count},(_,i)=>{
    mesh.getMatrixAt(i,pose)
    return pose.premultiply(mesh.matrixWorld).toArray()
  }))
  const before=seats(),line=featureAnchor('saebol-1.gulls','gulls.line')
  for(let step=0;step<=60;step++)updateWorld(world,1/30,true,line-20+step*3)
  assert.ok(bodies.visible&&wings.visible)
  assert.deepEqual(seats(),before)
  const road=Array.from({length:120},(_,i)=>track.at(line+i).position)
  for(const seat of before){
    v.setFromMatrixPosition(pose.fromArray(seat))
    for(const p of road)assert.ok(Math.hypot(v.x-p.x,v.z-p.z)>11)
  }
})
