import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { Group, Mesh, type Object3D, PerspectiveCamera, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { Inputs } from '../src/input'
import { MissionCut } from '../src/mission-cut'
import { houseGap, ridge } from '../src/mission-ground'
import { road624 } from '../src/road-624'
import { RoamDrive } from '../src/roam-drive'
import { storyBook } from '../src/story-book'
import { StoryControls } from '../src/story-controls'
import { StoryCinema } from '../src/story-cinema'
import { makeStoryVehicle, storyTool } from '../src/story-machinery'
import { StoryPlay } from '../src/story-play'
import { terrainFor } from '../src/terrain-height'

// Only the book needs a canvas. Its painted pages are checked in the
// running renderer, together with the dialogue panel.
function paintless(t:TestContext) {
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
}

test('the flight down to a page never goes through a house, nor loses whoever stands there out of the picture',t=>{
  const ground=drivingSurface(road624), land=terrainFor(road624), gap=houseGap(road624)
  const pages=storyBook.map(chapter=>{
    const car=cars.find(c=>c.id===chapter.car)!
    return {chapter,car,model:makeStoryVehicle(car,makeTune(car),storyTool(chapter.id),ground)}
  })
  paintless(t)
  for(const {chapter,car,model} of pages) {
    const story=new StoryPlay(chapter,false), run=new RoamDrive(land,car,makeTune(car)), eye=new Vector3(), aim=new Vector3()
    story.place(run)
    let fov=45
    const ctx:FieldContext={root:new Group(),ground,track:road624,light:chapter.light,winter:chapter.winter,car,hud:{} as HTMLElement,tune:makeTune,
      end() {},draw(e,a,f) {eye.copy(e);aim.copy(a);fov=f}}
    new StoryCinema(ctx,story,model).draw(1/60,0)
    for(const held of [false,true]) {
      const cut=new MissionCut(ground,{keep:()=>false,wipes:['page'],gap}), name=chapter.id+(held?' with W held':'')
      cut.arrive()
      const last=new Vector3(), look=new Vector3(), there=new Vector3()
      let step=0, off=0
      for(let i=0;cut.arriving&&i<900;i++) {
        cut.frame(1/60,held)
        const view=cut.view(eye,aim,fov,1/60)
        cut.shown(view)
        const p=view.eye
        assert.ok(gap(p.x,p.z)>.5||p.y>ground(p.x,p.z)+ridge-.1,name+' flies through a house '+(i/60).toFixed(1)+' s after it begins')
        // Whoever stands there stays in the picture, all the way down.
        off=Math.max(off,look.subVectors(view.aim,p).angleTo(there.subVectors(aim,p))*180/Math.PI/view.fov)
        if(i)step=Math.max(step,last.distanceTo(p))
        last.copy(p)
      }
      assert.ok(last.distanceTo(eye)<.1&&step<3,name+' lands where the page begins, '+step.toFixed(2))
      assert.ok(off<.3,name+' loses them out of the picture: '+off.toFixed(2)+' of its height from the middle')
    }
  }
})

test('all twenty parked films follow the gesture, hold their last frame, and hand control back safely',t=>{
  const ground=drivingSurface(road624), land=terrainFor(road624)
  const chapters=storyBook.map(chapter=>{
    const car=cars.find(c=>c.id===chapter.car)!
    const model=makeStoryVehicle(car,makeTune(car),storyTool(chapter.id),ground)
    return {chapter,car,model}
  })
  paintless(t)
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
        const grip=flag.localToWorld(new Vector3(0,.73,0))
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
      // At Hraun Gauja's flag comes first, and then the two of them to the end.
      const alone=()=>assert.ok(family.every(p=>!p.visible),label)
      ;(snow?alone:checkEyes)()
      movie.draw(1.88,0)
      ;(snow?alone:checkEyes)()
      assert.notDeepEqual(frame,start,label)
      const gesture=frame
      movie.draw(0,0)
      assert.deepEqual(frame,gesture,'paused '+label)
      if(snow)checkFlag(true,0)
      movie.draw(.23,0)
      // The rally's last page waits for its own line (next test). Its
      // first closing line cuts from the gesture straight to the reaction.
      const lastPage=chapter.id==='rally' && phase==='outro'
      if(lastPage)checkEyes()
      else if(chapter.id==='feed' && phase==='outro')checkEyes()
      else alone()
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
      // Beside the speaker's plate in the left corner, from top to toe.
      if(rally)for(const [i,tall] of [1.86,1.2].entries())for(const y of [0,tall]) {
        const at=family[i].getWorldPosition(new Vector3()).add(new Vector3(0,y,0)).project(camera)
        assert.ok(at.x>-.3 && at.x<.9 && Math.abs(at.y)<.9,label+' whole: '+at.toArray())
      }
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

test('the last page opens on its own line, whatever the voice, a skip, a pause or a held pedal does',t=>{
  const chapter=storyBook.find(c=>c.id==='rally')!
  const car=cars.find(c=>c.id===chapter.car)!
  const ground=drivingSurface(road624), land=terrainFor(road624)
  const models=Array.from({length:5},()=>makeStoryVehicle(car,makeTune(car),storyTool(chapter.id),ground))
  paintless(t)
  const camera=new PerspectiveCamera(45,16/9,.05,3500)
  let frame:number[]=[]
  // Played as a solo keyboard and pad player: the pedal never lets go.
  const host=Object.assign(new EventTarget(),{
    navigator:{getGamepads:()=>[{id:'DualSense Wireless Controller',index:0,connected:true,mapping:'standard',
      axes:[0,0,0,0],buttons:Array.from({length:18},(_,i)=>({pressed:i===7,value:Number(i===7)}))}]},
    localStorage:{getItem:()=>null},
  }) as unknown as Window
  const input=new Inputs(host)
  const key=(code:string)=>host.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{code,repeat:false}))

  // Slow or missing audio only changes when the second line begins. With
  // the voice off a caption waits for a press. A skip arrives at once.
  const firstLine=[['skipped before the shot',-1],['skipped',.3],['on time',4.25],
    ['slow decode',9],['voice off or no file',16]] as const
  for(const [i,[label,seconds]] of firstLine.entries()) {
    const model=models[i]
    const root=new Group(), story=new StoryPlay(chapter,false)
    const run=new RoamDrive(land,car,makeTune(car))
    story.place(run)
    const ctx:FieldContext={
      root,ground,track:road624,light:chapter.light,winter:chapter.winter,car,
      hud:{} as HTMLElement,tune:makeTune,end:()=>assert.fail('camera cannot finish the chapter'),
      draw(eye,aim,fov){
        frame=[...eye.toArray(),...aim.toArray(),fov]
        camera.position.copy(eye)
        camera.lookAt(aim)
        camera.fov=fov
        camera.updateProjectionMatrix()
        camera.updateMatrixWorld()
      },
    }
    const movie=new StoryCinema(ctx,story,model)
    const book=root.getObjectByName('Heim · driving log')!
    const [first,last]=['First page','Last page'].map(name=>book.getObjectByName(name)!)
    const family=['Jói','Aron Máni'].map(name=>root.getObjectByName('Heim · parked family')!.getObjectByName(name)!)
    story.phase='outro'
    story.lineIndex=0
    story.step=story.route.length-1
    story.target=story.goals.length-1
    run.x=story.goal.x
    run.z=story.goal.z
    run.speed=run.steer=0
    model.root.position.set(run.x,ground(run.x,run.z),run.z)
    model.root.rotation.y=-run.yaw
    const shown=(page:Object3D)=>{
      for(let o:Object3D|null=page;o;o=o.parent)if(!o.visible)return false
      return true
    }
    function lineOne(at:string) {
      assert.ok(!shown(last),label+': line one never shows the pair, '+at)
      assert.ok(family.every(shown),label+': the family stays in view, '+at)
    }
    // Both drawn faces fill the frame, clear of the dialogue panel.
    function onThePage(at:string) {
      assert.equal(story.cue.index,1,label+' '+at)
      assert.ok(shown(last) && !first.visible,label+': the pair is drawn on the open page, '+at)
      assert.ok(family.every(p=>!shown(p)),label+': the insert holds, '+at)
      last.updateWorldMatrix(true,false)
      for(const [x,y] of [[683,149],[840,219]]) {
        const u=(x/1024-.5)*.87
        const face=last.localToWorld(new Vector3(u,(.5-y/560)*.478,.022*Math.sin(Math.abs(u)*Math.PI/.435)))
        assert.ok(face.distanceTo(camera.position)<2.5,label+': close enough to read, '+at)
        const p=face.project(camera)
        assert.ok(Math.abs(p.x)<.75 && p.y>-.46 && p.y<.9 && p.z<1,label+': face in frame, '+at)
      }
    }
    if(seconds<0)story.advance()
    else {
      assert.ok(movie.draw(0,0))
      for(let time=0,tick=0;time<seconds;tick++) {
        // A pause mid-line holds the frame and cannot open the page.
        const dt=tick%40===39?0:1/60
        movie.draw(dt,0)
        time+=dt
        lineOne(time.toFixed(2)+' s')
      }
      story.advance()
    }
    assert.ok(movie.draw(1/60,0))
    onThePage('on entry')
    const opened=frame
    for(let i=0;i<5;i++)movie.draw(0,0)
    assert.deepEqual(frame,opened,label+': paused on entry')
    onThePage('paused')
    // Hold the pedal on the keyboard and the pad through the rest of the
    // line and long after it. Only a fresh press turns the page away.
    key('KeyW');key('ArrowUp')
    const crew=new StoryControls(input,'aron',false)
    for(let i=0;i<60*20;i++) {
      input.poll()
      const drive=crew.frame(input.drive(),false,false,false).drive
      assert.equal(drive.throttle,1,label)
      const controls=story.controls(1/60,run,drive)
      run.update(1/60,controls)
      story.update(1/60,run,drive)
      assert.equal(story.phase,'outro',label+': a held pedal cannot dismiss the last page')
      assert.ok(movie.draw(1/60,run.speed))
    }
    onThePage('after a held pedal')
    assert.notDeepEqual(frame,opened,label+': the camera settles onto the page')
    const settled=frame
    movie.draw(30,0)
    assert.deepEqual(frame,settled,label+': it holds its last frame')
    story.advance()
    assert.equal(story.phase,'done')
    assert.equal(movie.draw(1/60,0),false)
  }
})
