import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { storyBook, type StoryId } from '../src/story-book'
import { StoryPlay } from '../src/story-play'
import { StoryWorld } from '../src/story-world'

function field(id:StoryId='mow',motion=true) {
  const chapter=storyBook.find(c=>c.id===id)!
  const story=new StoryPlay(chapter,false)
  const root=new T.Group()
  const world=new StoryWorld({root,ground:()=>0,motion,light:chapter.light,winter:chapter.winter},story)
  const mesh=root.getObjectByName('Heim · mower clippings') as T.InstancedMesh
  story.phase='drive'
  story.target=1
  // Drive by the centre of the cutter, not the tractor's front wheels.
  function deck(x:number,z=4,yaw=Math.PI/2,dt=.1,speed=6,recovered=false) {
    world.update(dt,{x:x+2.85*Math.sin(yaw),z:z-2.85*Math.cos(yaw),speed,yaw,recovered})
  }
  return {story,mesh,deck}
}

test('only the moving mower has a clipping pool, and only new grass emits',()=>{
  for(const id of ['rake','bale','wrap'] as const)assert.equal(field(id).mesh,undefined)
  assert.equal(field('mow',false).mesh,undefined)
  const {mesh,deck}=field()
  assert.ok(mesh.material instanceof T.MeshLambertMaterial)
  assert.equal(mesh.material.userData.castShadow,false)
  const buffer=mesh.instanceMatrix.array
  assert.ok(!mesh.visible)
  deck(58)
  assert.equal(mesh.count,0,'initial frontier')
  deck(58.5)
  assert.ok(mesh.visible && mesh.count>0)
  const pose=new T.Matrix4()
  for(let i=0;i<mesh.count;i++) {
    mesh.getMatrixAt(i,pose)
    assert.equal(pose.elements[15],1)
    assert.ok(pose.elements[13]>0 && pose.elements[13]<.6)
    assert.ok(pose.elements[12]<=58.5,'thrown behind the deck')
  }
  const frozen=buffer.slice()
  deck(58.5,4,Math.PI/2,0)
  assert.deepEqual(buffer,frozen)
  for(let i=0;i<6;i++)deck(58.5)
  assert.ok(!mesh.visible && mesh.count===0)
  deck(58)
  deck(58.5)
  assert.equal(mesh.count,0,'already cut')
  deck(59)
  assert.ok(mesh.count>0)
  assert.equal(mesh.instanceMatrix.array,buffer)
})

test('the cutter can graze the near end diagonally before its centre reaches the first tuft',()=>{
  const {mesh,deck,story}=field()
  story.target=0
  deck(53)
  deck(53.5)
  assert.equal(mesh.count,0)
  const yaw=Math.PI/4
  deck(54.2,4,yaw)
  deck(54.9,4,yaw)
  assert.ok(mesh.count>0)
  const pose=new T.Matrix4()
  for(let i=0;i<mesh.count;i++) {
    mesh.getMatrixAt(i,pose)
    const side=(pose.elements[12]-54.9)*Math.cos(yaw)+(pose.elements[14]-4)*Math.sin(yaw)
    assert.ok(54.9+side*Math.cos(yaw)>=55)
  }
})

test('the rotated deck sprays only from the part inside the planted strip, in both directions',()=>{
  for(const sign of [1,-1]) {
    const {story,mesh,deck}=field()
    story.target=sign===1?1:6
    const origin=sign===1?58:98, row=sign===1?4:24
    const yaw=sign*Math.PI/4, x=origin+sign*.7, z=row+2.6
    deck(origin,z,yaw)
    deck(x,z,yaw)
    assert.ok(mesh.count>0)
    const pose=new T.Matrix4()
    for(let i=0;i<mesh.count;i++) {
      mesh.getMatrixAt(i,pose)
      // Lateral scatter stays within the clipped part of the cutter.
      const side=(pose.elements[12]-x)*Math.cos(yaw)+(pose.elements[14]-z)*Math.sin(yaw)
      assert.ok(Math.abs(side)<=2.2)
      assert.ok(Math.abs(z+side*Math.sin(yaw)-row)<=2.12)
    }
    deck(x,row+3.7,sign*Math.PI/6)
    deck(x+sign*.7,row+3.7,sign*Math.PI/6)
    for(let i=0;i<5;i++)deck(x+sign*(1+i*.45),row+3.7,sign*Math.PI/6)
    assert.equal(mesh.count,0,'rotated edge is clear even inside the lane tolerance')
  }
})

test('a fractional metre cuts the same number of pieces at 30 and 120 Hz',()=>{
  function sample(hz:number) {
    const {mesh,deck}=field()
    deck(58)
    for(let i=1;i<=hz/6;i++)deck(58+5*i/hz,4,Math.PI/2,1/hz,5)
    return mesh.count
  }
  const slow=sample(30)
  assert.ok(slow>0)
  assert.equal(sample(120),slow)
})

test('snaps, reversing, recovery, the chapter page and leaving the field do not spray',()=>{
  const {story,mesh,deck}=field()
  deck(58)
  deck(62)
  assert.equal(mesh.count,0,'teleport')
  deck(62.5,4,-Math.PI/2,.1,-6)
  assert.equal(mesh.count,0,'reversing onto new grass')
  deck(63,4,Math.PI/2,0)
  assert.equal(mesh.count,0,'zero time')
  deck(63.2,4,Math.PI/2,.1,0)
  assert.equal(mesh.count,0,'parked deck')
  deck(63.5)
  assert.ok(mesh.visible)
  deck(64,4,Math.PI/2,.1,6,true)
  assert.equal(mesh.count,0)
  deck(64.5)
  deck(65)
  assert.ok(mesh.visible)
  deck(65,9)
  assert.ok(mesh.visible,'cuttings finish their arc when steering off the row')
  for(let i=0;i<5;i++)deck(65,9)
  assert.equal(mesh.count,0,'no new pieces off row')
  deck(66)
  deck(66.5)
  assert.ok(mesh.visible)
  story.target=5
  deck(67)
  assert.ok(mesh.visible,'the last stroke stays visible on completing a row')
  story.step=1
  story.target=0
  assert.ok(story.replayPage())
  deck(68)
  assert.ok(!mesh.visible)
})

test('clippings clear the mower, settle after the last stroke and reset when leaving the field',()=>{
  const {story,mesh,deck}=field()
  deck(58)
  deck(58.55)
  const initial=mesh.count
  assert.ok(initial>0)
  story.target=5
  deck(59)
  deck(59.5)
  assert.equal(mesh.count,initial)
  const pose=new T.Matrix4()
  let high=0
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,pose)
    high=Math.max(high,pose.elements[13])
  }
  assert.ok(high>.6 && high<1)
  for(let i=0;i<4;i++)deck(60+i*.5)
  assert.ok(!mesh.visible)
  story.target=6
  deck(97,24,-Math.PI/2)
  deck(96.5,24,-Math.PI/2)
  assert.ok(mesh.visible)
  deck(-200)
  assert.ok(!mesh.visible)
})
