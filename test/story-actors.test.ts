import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Group, Vector3 } from 'three'
import { makeStoryActors } from '../src/story-actors'

const facing=(actor:Group)=>actor.getObjectByName('Head')!.getWorldDirection(new Vector3())
const fingertip=(actor:Group)=>actor.getObjectsByProperty('name','Index')[1].localToWorld(new Vector3(0,-8,0))

test('only the director can show and place the family, with both pairs of boots planted',()=>{
  const {root,aron,joi,pose}=makeStoryActors()
  assert.equal(root.visible,false)
  assert.equal(joi.position.x,-.48)
  assert.equal(aron.position.x,.48)
  joi.position.y=.042
  aron.position.y=-.073
  for(const t of [0,1.67,4.57,4.87,5.8]) {
    pose(t,true,true)
    root.updateMatrixWorld(true)
    for(const [actor,y] of [[aron,-.073],[joi,.042]] as const) {
      const {min,max}=new Box3().setFromObject(actor,true)
      assert.equal(min.y,y)
      if(t===1.67) assert.ok(Math.abs(max.y-y-(actor===joi?1.75:1.06))<.02)
    }
    assert.equal(root.visible,false)
  }
  root.visible=true
  pose(2,false,false)
  assert.equal(root.visible,true)
})

test('the two-shot moves from eye contact to the subject, then a wave and a nod',()=>{
  const {aron,joi,pose}=makeStoryActors()
  assert.ok(facing(aron).x<-.5 && facing(aron).y>.35)
  assert.ok(facing(joi).x>.5 && facing(joi).y<-.3)
  pose(1.1,true,true)
  assert.ok(aron.getObjectByName('Iris')!.rotation.y>0)
  assert.ok(facing(aron).x<0 && fingertip(aron).y<.5)
  pose(1.72,true,true)
  assert.ok(facing(aron).x>.6 && facing(joi).x>.6)
  assert.ok(fingertip(aron).x>.95 && fingertip(aron).y>.64)
  pose(4.57,false,true)
  assert.ok(fingertip(aron).y<.7)
  pose(4.57,true,true)
  assert.ok(fingertip(aron).y>.9)
  pose(4.86,true,true)
  assert.ok(facing(joi).y<-.65)
  pose(5.8,true,true)
  assert.ok(facing(joi).y>-.6 && facing(aron).x<-.6)
})

test('pausing, seeking, and holding the final shot leave the pose deterministic',()=>{
  const {root,pose}=makeStoryActors()
  function snapshot(t:number,motion=true) {
    pose(t,true,motion)
    root.updateMatrixWorld(true)
    const elements:number[]=[]
    root.traverse(node=>elements.push(...node.matrixWorld.elements))
    return elements
  }
  const mid=snapshot(4.76)
  assert.deepEqual(snapshot(5.8),snapshot(6.4))
  snapshot(0)
  assert.deepEqual(mid,snapshot(4.76))
  assert.deepEqual(snapshot(.15,false),snapshot(.91,false))
  assert.deepEqual(snapshot(1.1,false),snapshot(4.1,false))
  assert.deepEqual(snapshot(4.2,false),snapshot(6.4,false))
  assert.notDeepEqual(snapshot(.15,false),snapshot(1.1,false))
})

test('contact shadows follow hills even when a cinematic mark is rotated',()=>{
  const {root,joi,aron,ground}=makeStoryActors()
  root.position.set(42,11,3)
  root.rotation.y=-1.3
  ground((x,z)=>.12*x-.09*z)
  const normal=new Vector3(-.12,1,.09).normalize()
  for(const actor of [joi,aron]) {
    const contact=actor.getObjectByName('Contact')!
    const up=contact.localToWorld(new Vector3(0,1,0)).sub(contact.getWorldPosition(new Vector3())).normalize()
    assert.ok(up.distanceTo(normal)<1e-8)
    assert.ok(actor.rotation.equals(new Group().rotation))
  }
})
