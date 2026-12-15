import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { road624 } from '../src/road-624'
import { RoamDrive } from '../src/roam-drive'
import { storyBook } from '../src/story-book'
import { StoryCinema } from '../src/story-cinema'
import { makeStoryVehicle, storyTool } from '../src/story-machinery'
import { StoryPlay } from '../src/story-play'
import { terrainFor } from '../src/terrain-height'

test('all twenty parked films follow the gesture, hold their last frame, and hand control back safely',t=>{
  const ground=drivingSurface(road624), land=terrainFor(road624)
  const chapters=storyBook.map(chapter=>{
    const car=cars.find(c=>c.id===chapter.car)!
    const model=makeStoryVehicle(car,makeTune(car),storyTool(chapter.id),ground)
    return {chapter,car,model}
  })
  // Only the book needs a canvas. Its two painted pages are checked in
  // the running renderer, together with the dialogue panel.
  const original=Object.getOwnPropertyDescriptor(globalThis,'document')
  const paint=new Proxy({createLinearGradient:()=>({addColorStop(){}})},
    {get:(obj,key)=>Reflect.get(obj,key)??(()=>{})})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    createElement:()=>({getContext:()=>paint}),
  }})
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'document',original)
    else Reflect.deleteProperty(globalThis,'document')
  })
  for(const {chapter,car,model} of chapters) {
    const root=new Group(), story=new StoryPlay(chapter,false)
    const run=new RoamDrive(land,car,makeTune(car))
    story.place(run)
    const camera=new PerspectiveCamera(45,16/9,.05,3500)
    let frame:number[]=[]
    const ctx:FieldContext={
      root,ground,track:road624,light:chapter.light,winter:chapter.winter,car,
      hud:{} as HTMLElement,tune:makeTune,end:()=>assert.fail('camera cannot finish the chapter'),
      draw(eye,aim,fov,_,vehicle){
        assert.equal(vehicle,model)
        frame=[...eye.toArray(),...aim.toArray(),fov]
        assert.ok(frame.every(Number.isFinite))
        assert.ok(eye.y-ground(eye.x,eye.z)>.35)
        camera.position.copy(eye)
        camera.lookAt(aim)
        camera.fov=fov
        camera.updateProjectionMatrix()
        camera.updateMatrixWorld()
      },
    }
    const movie=new StoryCinema(ctx,story,model)
    const pair=root.getObjectByName('Heim · parked family')!
    const people=['Jói','Aron Máni']
    const family=people.map(name=>pair.getObjectByName(name)!)
    const riders=chapter.id==='snowmobile'?people.map(name=>model.root.getObjectByName(name)!):[]
    assert.ok(!pair.visible)
    for(const phase of ['intro','outro'] as const) {
      story.phase=phase
      story.lineIndex=0
      if(phase==='outro') {
        story.step=story.route.length-1
        story.target=story.goals.length-1
        run.x=story.goal.x
        run.z=story.goal.z
      }
      model.root.position.set(run.x,ground(run.x,run.z),run.z)
      model.root.rotation.y=-run.yaw
      const label=chapter.id+' '+phase
      assert.ok(movie.draw(0,0))
      assert.ok(pair.visible && riders.every(r=>!r.visible),label)
      const flag=pair.getObjectByName('Heim · starting flag')
      const snow=chapter.id==='snowmobile' && phase==='outro'
      const rally=chapter.id==='rally' && phase==='intro'
      assert.equal(!!flag?.visible,snow||rally,label)
      function checkFlag(holding:boolean,lean:number) {
        if(!flag?.visible)return
        const base=flag.getWorldPosition(new Vector3())
        assert.ok(Math.abs(base.y-ground(base.x,base.z))<1e-6,label+' planted')
        assert.ok(Math.abs(flag.rotation.z-lean)<1e-6,label+' tilt')
        const grip=flag.localToWorld(new Vector3(0,.635,0))
        const hand=family[1].getObjectsByProperty('name','Hand')[1]
        const distance=hand.localToWorld(new Vector3(0,-4.5,6.8)).distanceTo(grip)
        assert.ok(holding?distance<.001:distance>.08,label+' grip')
        if(holding && family[1].visible)assert.ok(grip.project(camera).y>-.36,label+' hand above dialogue')
      }
      checkFlag(rally,rally?Math.PI/18:0)
      const start=frame
      function checkEyes() {
        for(const [i,actor] of family.entries()) {
          assert.ok(actor.visible,label)
          const feet=actor.getWorldPosition(new Vector3())
          assert.ok(Math.abs(feet.y-ground(feet.x,feet.z))<.02,label)
          const clearance=phase==='intro'?0:story.goal.radius
          assert.ok(Math.hypot(feet.x-run.x,feet.z-run.z)>clearance+2.5,label)
          const face=feet.add(new Vector3(0,i?.93:1.61,0)).project(camera)
          assert.ok(Math.abs(face.x)<.75 && face.y>-.46 && face.y<.9,label)
        }
      }
      checkEyes()
      movie.draw(1.88,0)
      checkEyes()
      assert.notDeepEqual(frame,start,label)
      const gesture=frame
      movie.draw(0,0)
      assert.deepEqual(frame,gesture,'paused '+label)
      if(snow)checkFlag(true,0)
      movie.draw(.23,0)
      assert.ok(family.every(p=>!p.visible),label)
      const detail=frame
      movie.draw(1.2,0)
      assert.notDeepEqual(frame,detail,label)
      checkFlag(snow,0)
      const toolInUse=()=>{
        const part=(name:string)=>model.root.getObjectByName(name)!
        switch(chapter.id) {
          case 'rake':return Math.abs(part('Spring tines').rotation.y)>.01
          case 'bale':return part('Wound hay').visible
          case 'wrap':return (part('Bale film') as Mesh).geometry.drawRange.count>0
        }
      }
      if(phase==='intro'&&toolInUse()!==undefined) {
        assert.ok(toolInUse(),label)
        assert.equal(story.progress,0)
        assert.equal(story.cargo,0)
      }
      movie.draw(.9,0)
      checkEyes()
      movie.draw(1.6,0)
      checkEyes()
      checkFlag(snow,snow?Math.PI/18:0)
      const end=frame
      movie.draw(12,0)
      assert.deepEqual(frame,end,label)
      assert.equal(story.phase,phase)
      assert.equal(story.lineIndex,0)
      assert.equal(movie.draw(.01,.04),false)
      assert.ok(!pair.visible && riders.every(r=>r.visible))
      movie.draw(0,0)
      checkFlag(rally,rally?Math.PI/18:0)
      movie.draw(2.5,0)
      while(story.phase===phase)story.advance()
      assert.equal(movie.draw(.016,0),false)
      assert.ok(!pair.visible && riders.every(r=>r.visible))
      if(phase==='intro')assert.ok(!toolInUse(),label+' preview cleared')
    }
  }
})
