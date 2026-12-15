import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { storyBook } from '../src/story-book'
import { StoryPlay, storyGateAxis } from '../src/story-play'
import { farmWork } from '../src/story-world-festival'

const ground=(x:number,z:number)=>x*.079-z*.061
const name='Heim · snow gate flags'
function build(id:'snowmobile'|'rally',motion=true,passed?:number) {
  const chapter=storyBook.find(c=>c.id===id)!
  const saved=JSON.stringify({active:{id,step:passed===5?1:0,target:passed===5?0:passed}})
  const story=new StoryPlay(chapter,passed!==undefined,undefined,{getItem:()=>saved,setItem(){}})
  const root=new T.Group()
  const update=farmWork({root,light:chapter.light,winter:chapter.winter,ground,motion},story)
  const draw=(time:number)=>update({x:0,z:0,yaw:0,speed:0},0,time)
  return {story,draw,root}
}
function setup(motion=true,passed?:number) {
  const scene=build('snowmobile',motion,passed)
  const flags=scene.root.getObjectByName(name)
  assert.ok(flags instanceof T.InstancedMesh)
  const shader={...T.ShaderLib.lambert,uniforms:{}} as Parameters<T.Material['onBeforeCompile']>[0]
  flags.material.onBeforeCompile(shader,{} as T.WebGLRenderer)
  const state=shader.uniforms.snowGates.value as T.Vector4
  return {...scene,flags,shader,state}
}

test('one sheet per side, seated on its own post and opening away from the snow gate',()=>{
  const {story,flags,shader}=setup()
  assert.equal(flags.count,10)
  assert.equal(flags.material.side,T.DoubleSide)
  assert.equal(shader.uniforms.snowCream.value.getHex(),0xfff8dd)
  assert.equal(shader.uniforms.snowInk.value.getHex(),0x0e223c)
  const panel=flags.geometry.getAttribute('panel')
  for(let i=0;i<10;i++) {
    const gate=Math.floor(i/2), goal=story.route[0][gate], side=i%2?1:-1
    assert.deepEqual([panel.getX(i),panel.getY(i)],[gate,side])
    const axis=storyGateAxis(goal), scale=side*goal.radius/Math.hypot(axis.x,axis.z)
    const x=goal.x+axis.z*scale, z=goal.z-axis.x*scale
    const pose=new T.Matrix4()
    flags.getMatrixAt(i,pose)
    assert.ok(Math.abs(pose.elements[13]-ground(x,z)-2.46)<.0001)
    for(const dx of [0,.9]) {
      const p=new T.Vector3(dx,0,0).applyMatrix4(pose)
      assert.ok(Math.abs(Math.hypot(p.x-goal.x,p.z-goal.z)-(goal.radius+.067+dx))<.0001)
    }
  }
  assert.equal(build('rally').root.getObjectByName(name),undefined)
})

test('each checkpoint restores both checks and selects only the next gate, including the trip home',()=>{
  const {story,draw,flags,state}=setup()
  assert.deepEqual(state.toArray(),[0,-2,0,0])
  story.phase='drive'
  for(let passed=0;passed<=5;passed++) {
    story.step=passed===5?1:0
    story.target=passed===5?0:passed
    draw(3)
    const restored=setup(true,passed)
    restored.draw(3)
    assert.deepEqual(state.toArray(),[passed,passed===5?-2:passed,3,0])
    assert.deepEqual(restored.state.toArray(),state.toArray())
    assert.equal(flags.count,passed===5?11:10)
    assert.equal(restored.flags.count,flags.count)
  }
  story.phase='outro'
  draw(4)
  assert.equal(flags.count,10,'the film shows the hand-held flag')
  assert.deepEqual(state.toArray(),[5,-2,4,0])
  story.phase='intro'
  story.step=story.target=0
  draw(0)
  assert.deepEqual(state.toArray(),[0,-2,0,0])
  assert.equal(flags.count,10)
})

test('a crossing transfers the gust over 300 ms of play without resetting the wind clock',()=>{
  const {story,draw,state}=setup(true,1)
  for(const [spark,portion] of [[1,1],[.875,.5],[.875,.5],[.75,0],[0,0]]) {
    story.spark=spark
    const now=22+(1-spark)*1.2
    draw(now)
    assert.deepEqual(state.toArray(),[1,1,now,portion])
  }
})

test('reduced motion holds all folds still and keeps the home flag in place of the film',()=>{
  const {story,draw,flags,state}=setup(false,4)
  story.spark=1
  draw(12)
  assert.deepEqual(state.toArray(),[4,4,0,0])
  story.step=1
  story.target=0
  story.phase='outro'
  draw(16)
  assert.deepEqual(state.toArray(),[5,-2,0,0])
  assert.equal(flags.count,11)
  const pose=new T.Matrix4(), home=story.route[1][0]
  flags.getMatrixAt(10,pose)
  assert.ok(Math.hypot(pose.elements[12]-home.x,pose.elements[14]-home.z)>home.radius)
})

test('the active pair salutes on its own clock without changing the gust, checks or instance poses',()=>{
  const {story,draw,flags,shader,state}=setup(true,2)
  const turn=shader.uniforms.snowAnswer.value as T.Vector3
  const poses=flags.instanceMatrix.array.slice()
  story.spark=.875
  draw(4)
  const wind=state.toArray()
  assert.deepEqual(turn.toArray(),[1,0,-2])
  story.waveGate=story.target
  story.wave=.5
  draw(4)
  assert.ok(Math.abs(Math.atan2(turn.y,turn.x)-.75)<1e-6)
  assert.ok(Math.abs(Math.hypot(turn.x,turn.y)-1)<1e-6)
  assert.deepEqual(state.toArray(),wind)
  const raised=turn.clone()
  draw(5)
  assert.deepEqual(turn,raised,'only the ride can advance the gesture')
  assert.deepEqual(flags.instanceMatrix.array,poses)
  assert.equal(flags.count,10)
  story.target=3
  draw(5)
  assert.equal(state.y,3)
  assert.equal(turn.z,2)
  assert.deepEqual(turn,raised,'the outgoing panel finishes without moving the next one')
  story.wave=0
  draw(5)
  assert.deepEqual(turn.toArray(),[1,0,-2])
})

test('only the last snow pair can finish its wave while the home flag opens',()=>{
  for(const motion of [false,true]) {
    const {story,draw,flags,shader}=setup(motion,4)
    const turn=shader.uniforms.snowAnswer.value as T.Vector3
    story.waveGate=story.target
    story.wave=.5
    draw(3)
    assert.equal(turn.y>0,motion)
    story.step=1
    story.target=0
    draw(4)
    assert.equal(turn.z,motion?4:-2)
    assert.equal(turn.y>0,motion)
    assert.equal(flags.count,11)
    story.phase='outro'
    draw(5)
    assert.deepEqual(turn.toArray(),[1,0,-2])
    assert.equal(flags.count,motion?10:11)
  }
})
