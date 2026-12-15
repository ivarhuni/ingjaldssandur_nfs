import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { storyBook } from '../src/story-book'
import { StoryPlay } from '../src/story-play'
import { feedRack } from '../src/story-racks'
import { farmWork } from '../src/story-world-festival'

function setup(motion=true,saved?:string) {
  const chapter=storyBook.find(c=>c.id==='feed')!
  const story=new StoryPlay(chapter,!!saved,undefined,{getItem:()=>saved??null,setItem(){}})
  const root=new T.Group()
  const ground=(x:number,z:number)=>.044*x-.057*z
  const work=farmWork({root,ground,motion,light:chapter.light,winter:true},story)
  const hay=root.getObjectByName('Heim · winter feed') as T.InstancedMesh
  const stack=root.getObjectByName('Heim · winter stores') as T.InstancedMesh
  const run={x:0,z:0,yaw:0,speed:0,recovered:false}
  let time=0
  function draw(dt:number) {
    if(motion)time+=dt
    work(run,dt,time)
  }
  draw(0)
  return {story,root,ground,hay,stack,run,draw}
}

test('all 36 golden handfuls sit on the boards in rack space in one opaque draw',()=>{
  const {story,root,ground,hay,stack,draw}=setup()
  assert.equal(root.getObjectsByProperty('name',hay.name).length,1)
  assert.ok(hay.material instanceof T.MeshLambertMaterial && !hay.material.transparent)
  assert.ok(hay.material.map?.generateMipmaps && hay.geometry.hasAttribute('uv'))
  assert.equal(hay.instanceMatrix.count,36)
  assert.equal(stack.count,3)
  assert.equal(hay.count,0)
  const geometry=hay.geometry,vertices=geometry.getAttribute('position')
  assert.ok(geometry.hasAttribute('color') && geometry.hasAttribute('normal'))
  const matrix=new T.Matrix4(),point=new T.Vector3()
  story.phase='drive'
  story.step=1
  for(const [i,goal] of story.route[1].entries()) {
    const {x,z,yaw}=feedRack(goal,i)
    const rack=new T.Matrix4().makeRotationY(yaw).setPosition(x,ground(x,z)+.35,z).invert()
    story.target=i
    for(let j=0;j<12;j++) {
      story.progress=(j+.55)/12
      draw(.01)
      assert.equal(stack.count,0)
      assert.equal(hay.count,i*12+j+1)
      hay.getMatrixAt(i*12+j,matrix)
      let low=Infinity,high=0
      for(let k=0;k<vertices.count;k++) {
        point.fromBufferAttribute(vertices,k).applyMatrix4(matrix)
        assert.ok(hay.boundingSphere!.containsPoint(point))
        point.applyMatrix4(rack)
        low=Math.min(low,point.y)
        high=Math.max(high,point.y)
        assert.ok(Math.abs(point.x)<2.2 && Math.abs(point.z)<.61)
      }
      assert.ok(Math.abs(low)<1e-5 && high>.3 && high<.65)
      if(i===0 && (j===5||j===6))assert.ok(high<.4,'clear of Kolla’s face')
    }
  }
  assert.equal(hay.geometry,geometry)
})

test('only the newly delivered rack settles, including the last one, and pausing freezes it',()=>{
  function drive(hz:number) {
    const {story,hay,draw}=setup()
    story.phase='drive'
    story.step=1
    draw(0)
    const rest=hay.instanceMatrix.array.slice(),frames=[]
    for(let i=0;i<3;i++) {
      if(i===2)story.phase='outro'
      else story.target++
      for(let j=0;j<hz/10;j++)draw(1/hz)
      const peak=hay.instanceMatrix.array.slice()
      frames.push(peak)
      for(let n=0;n<36;n++) {
        const y=16*n+5
        if(Math.floor(n/12)===i)assert.ok(peak[y]>rest[y])
        else assert.equal(peak[y],rest[y])
        assert.equal(peak[y+8],rest[y+8],'base stays on the floor')
      }
      draw(0)
      assert.deepEqual(hay.instanceMatrix.array,peak)
      draw(.5)
      assert.deepEqual(hay.instanceMatrix.array,rest)
      const version=hay.instanceMatrix.version
      draw(.1)
      assert.equal(hay.instanceMatrix.version,version)
    }
    return frames
  }
  const reference=drive(30)
  for(const hz of [60,120])assert.deepEqual(drive(hz),reference)
})

test('no late toss on a checkpoint, page replay, skip, recovery or reduced motion',()=>{
  const checkpoint=JSON.stringify({active:{id:'feed',step:1,target:1}})
  for(const reason of ['checkpoint','page','skip','recovery','still']) {
    const {story,hay,draw,run}=setup(reason!=='still',reason==='checkpoint'?checkpoint:undefined)
    const rest=hay.instanceMatrix.array.slice()
    if(reason!=='checkpoint') {
      story.phase='drive'
      story.step=1
      draw(.01)
      if(reason==='page') {
        assert.ok(story.replayPage())
        draw(.01)
        story.game=undefined
      }
      story.target=1
      draw(reason==='skip'?0:.08)
      if(reason==='recovery') {
        assert.notDeepEqual(hay.instanceMatrix.array,rest)
        run.recovered=true
        draw(.01)
        run.recovered=false
      }
    }
    draw(.08)
    assert.equal(hay.count,12)
    assert.deepEqual(hay.instanceMatrix.array,rest,reason)
  }
})

test('a fresh winter shares hay geometry but keeps its own lighting and deliveries',()=>{
  const first=setup()
  first.story.phase='drive'
  first.story.step=1
  first.story.target=2
  first.draw(.01)
  const next=setup()
  assert.equal(first.hay.count,24)
  assert.equal(next.hay.count,0)
  assert.notEqual(first.hay.instanceMatrix,next.hay.instanceMatrix)
  assert.equal(first.hay.geometry,next.hay.geometry)
  assert.notEqual(first.hay.material,next.hay.material)
})
