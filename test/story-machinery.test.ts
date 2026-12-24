import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { storyBook, type StoryId } from '../src/story-book'
import { makeStoryVehicle, storyTool } from '../src/story-machinery'
import { StoryPlay } from '../src/story-play'
import { StoryWorld } from '../src/story-world'

function build(id:StoryId,ground?:(x:number,z:number)=>number) {
  const chapter=storyBook.find(c=>c.id===id)!
  const car=cars.find(c=>c.id===chapter.car)!
  return makeStoryVehicle(car,makeTune(car),storyTool(id),ground)
}
type Model=ReturnType<typeof build>
const part=(m:Model,name:string)=>m.root.getObjectByName(name)!
const all=(m:Model,name:string)=>m.root.getObjectsByProperty('name',name)

test('the mower and rake cover the meadow stripe, with opposing rake rotation and no drift while paused',()=>{
  const deck=build('mow'),rake=build('rake')
  for(const [model,width,z] of [[deck,4.4,2.85],[rake,4.2,3.18]] as const) {
    model.root.updateMatrixWorld(true)
    const b=new T.Box3().setFromObject(part(model,'Farm implement'),true)
    assert.ok(Math.abs(b.max.x-b.min.x-width)<.08)
    assert.ok(b.min.z<z && b.max.z>z)
    assert.ok(part(model,'Sprung chassis'))
  }
  const [left,right]=all(rake,'Spring tines')
  rake.update(.15,7,.2,false,false)
  assert.ok(left.rotation.y<0 && right.rotation.y===-left.rotation.y)
  const angle=left.rotation.y
  rake.update(0,0,0,false,false)
  assert.equal(left.rotation.y,angle)
  rake.update(.1,7,.2,false,false,false)
  assert.equal(Math.abs(left.rotation.y),0)
  rake.update(.1,7,.2,false,false)
  rake.resetMotion!()
  assert.equal(Math.abs(right.rotation.y),0)
})

test('bales grow during collection and film coverage follows the moving spool from left to right',()=>{
  const press=build('bale'),wrap=build('wrap')
  const bale=part(press,'Wound hay')
  assert.equal(bale.visible,false)
  press.setLoad(.6)
  assert.ok(bale.visible && bale.scale.z===.6)
  press.setLoad(0)
  assert.equal(bale.visible,false)
  const sheet=(part(wrap,'Bale film') as T.Mesh).geometry
  const spool=part(wrap,'Film spool')
  const roll=part(wrap,'Wrapping table')
  assert.equal(sheet.drawRange.count,0)
  for(const progress of [.25,.5,.75,1]) {
    wrap.setLoad(progress)
    const {position}=sheet.attributes
    let end=-Infinity
    for(let i=0;i<sheet.drawRange.count;i++)end=Math.max(end,position.getX(sheet.index!.getX(i)))
    assert.ok(Math.abs(end-spool.position.x)<.001)
    assert.equal(part(wrap,'Film seal').visible,progress>.52)
    assert.equal(sheet.drawRange.count,sheet.index!.count*progress)
  }
  wrap.update(.03,0,0,false,false,false)
  wrap.setLoad(.67)
  assert.equal(roll.rotation.x,0)
  assert.ok(sheet.drawRange.count>0)
})

test('each pick-up or delivery changes the visible load by exactly one',()=>{
  for(const [id,name,total] of [['feed','Winter hay',3],['rubbish','Tied sack',5],['bonfire','Clean timber',2]] as const) {
    const rig=build(id)
    const units=all(rig,name)
    assert.equal(units.length,total)
    for(let n=0;n<=total;n++) {
      rig.setLoad(n)
      assert.equal(units.filter(m=>m.visible).length,n)
    }
    rig.resetMotion!()
    assert.equal(units.filter(m=>m.visible).length,total)
    rig.setLoad(0)
    assert.ok(units.every(m=>!m.visible))
  }
})

test('restoring sacks or recovering the trailer never repeats the drop',()=>{
  const chapter=storyBook.find(c=>c.id==='rubbish')!
  for(const n of [1,2,3,4,5]) {
    const saved=JSON.stringify({active:{id:'rubbish',step:n===5?1:0,target:n%5,game:n===5}})
    const story=new StoryPlay(chapter,true,undefined,{getItem:()=>saved,setItem(){}})
    const rig=build('rubbish'),sacks=all(rig,'Tied sack')
    const haul=rig.haul!
    haul(story,-1,true)
    assert.equal(sacks.filter(s=>s.visible).length,n)
    assert.ok(sacks.every(s=>s.position.y===0))
    story.spark=1
    haul(story,-1,true)
    assert.ok(sacks.every(s=>s.position.y===0),'a celebration alone is not a pickup')
    haul(story,n-1,true)
    assert.equal(sacks[n-1].position.y,n===5?0:.43)
    haul(story,-1,false)
    haul(story,-1,true)
    assert.ok(sacks.every(s=>s.position.y===0),'remains settled after recovery')
  }
})

test('the skip takes precisely the matching sack just after each half-slot boundary',()=>{
  const chapter=storyBook.find(c=>c.id==='rubbish')!
  const story=new StoryPlay(chapter,false)
  const rig=build('rubbish'),sacks=all(rig,'Tied sack')
  const root=new T.Group()
  const world=new StoryWorld({root,ground:()=>0,light:chapter.light,winter:false},story)
  const bags=root.getObjectsByProperty('name','Heim · tied bag')
  story.phase='drive'
  story.step=1
  for(const slot of [0,1,2,3,4])for(const delta of [-1e-7,0,1e-7]){
    story.progress=(slot+.5)/5+delta
    rig.haul!(story,-1,true)
    world.update(0,{x:0,z:0,yaw:0,speed:0})
    assert.equal(story.cargo,5)
    for(let i=0;i<5;i++){
      const transferred=i<slot || i===slot && delta>0
      assert.equal(sacks[i].visible,!transferred)
      assert.equal(bags[i].visible,transferred)
    }
  }
})

test('each timber bundle leaves the trailer exactly when it appears on the stand',()=>{
  const chapter=storyBook.find(c=>c.id==='bonfire')!
  const rig=build('bonfire'),bundles=all(rig,'Clean timber')
  const root=new T.Group(),run={x:0,z:0,yaw:0,speed:0}
  const story=new StoryPlay(chapter,false)
  const world=new StoryWorld({root,ground:()=>0,light:chapter.light,winter:true},story)
  const stand=root.getObjectsByProperty('name','Heim · clean timber')
  story.phase='drive'
  story.step=1
  for(const motion of [true,false]) {
    for(const p of [0,.25,.250001,.75,.750001,.9,0]) {
      story.progress=p
      rig.setLoad(story.cargo)
      rig.haul?.(story,-1,motion)
      world.update(0,run)
      assert.equal(story.cargo,2)
      assert.deepEqual(stand.map(o=>o.visible),[p>.25,p>.75])
      assert.deepEqual(bundles.map(o=>o.visible),[p<=.25,p<=.75])
    }
  }
})

test('the trailer turns at its coupling and follows the grade under its own axle',()=>{
  const elevation=(_x:number,z:number)=>Math.max(0,z-2.11)*.09
  const rig=build('feed',elevation)
  const wheel=part(rig,'Trailer wheels'),arm=part(rig,'Drawbar')
  rig.root.position.y=.023
  rig.update(.2,6,.75,false,false)
  assert.ok(arm.rotation.y>0 && arm.rotation.x<0)
  assert.ok(wheel.rotation.x<0)
  const axle=wheel.getWorldPosition(new T.Vector3())
  assert.ok(Math.abs(axle.y-.395-.023-elevation(axle.x,axle.z))<.01)
  const before=wheel.rotation.x
  const turn=arm.rotation.y
  rig.update(0,9,-.8,false,false)
  assert.equal(wheel.rotation.x,before)
  rig.update(.25,0,0,true,false)
  assert.equal(arm.rotation.y,turn,'the trailer stays at its parking angle')
  rig.resetMotion!()
  assert.ok(!arm.rotation.y && !wheel.rotation.x)
})

test('the snowmobile carries two helmeted riders, steers on two skis and sheds powder only in motion',()=>{
  const sled=build('snowmobile')
  assert.equal(sled.axles.rearTyre?.x,0)
  const skis=all(sled,'Loop ski'),track=part(sled,'Snow track cleats') as T.InstancedMesh
  const helmets=all(sled,'Snow helmet')
  assert.equal(skis.length,2)
  assert.equal(helmets.length,2)
  assert.ok(helmets[0].getWorldPosition(new T.Vector3()).z<helmets[1].getWorldPosition(new T.Vector3()).z)
  const start=track.instanceMatrix.array.slice()
  const plume=part(sled,'Powder wake')
  assert.equal(plume.visible,false)
  sled.update(.15,14,.85,true,false)
  assert.ok(plume.visible && sled.lamps.brake)
  assert.ok(helmets.every(h=>h.rotation.y<0))
  for(const ski of skis) {
    assert.ok(ski.rotation.y<0)
    assert.ok(Math.abs(new T.Box3().setFromObject(ski,true).min.y)<.004)
  }
  const moved=track.instanceMatrix.array.slice()
  assert.notDeepEqual(start,moved)
  sled.update(0,14,0,false,false)
  assert.deepEqual(track.instanceMatrix.array,moved)
  sled.update(.05,14,1,false,false,false)
  assert.ok(!plume.visible && !sled.lamps.frame.rotation.z)
  sled.resetMotion!()
  assert.deepEqual(track.instanceMatrix.array,start)
  assert.ok(!sled.lamps.brake && !plume.visible)
  assert.ok(helmets.every(h=>!h.rotation.y))
})

test('the two ski grooves and broad track stay on the snow and clear on a reset or teleport',()=>{
  const sled=build('snowmobile',(x,z)=>.2*x+.04*z)
  const mark=part(sled,'Ski tracks') as T.Mesh
  sled.update(0,0,0,false,false)
  sled.root.position.z=-.55
  sled.update(.05,11,0,false,false)
  assert.ok(mark.visible)
  assert.equal(mark.geometry.drawRange.count,18)
  const vertex=new T.Vector3(),{position}=mark.geometry.attributes
  for(let i=0;i<12;i++) {
    vertex.fromBufferAttribute(position,i)
    assert.ok(Math.abs(vertex.y-(.2*vertex.x+.04*vertex.z+.026))<1e-5)
  }
  sled.root.position.z=-.63
  sled.update(.02,4,0,false,false)
  sled.root.updateMatrixWorld(true)
  assert.ok(Math.abs(mark.matrixWorld.elements[14])<1e-6)
  sled.root.position.z=-20
  sled.update(.02,4,0,false,false)
  assert.ok(!mark.visible)
  sled.root.position.z=-20.5
  sled.update(.05,10,0,false,false)
  assert.ok(mark.visible)
  sled.resetMotion!()
  assert.ok(!mark.visible)
  sled.root.position.z=-21
  sled.update(.05,10,0,false,false,false)
  assert.ok(!mark.visible)
})
