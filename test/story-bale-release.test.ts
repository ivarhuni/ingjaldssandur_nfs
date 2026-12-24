import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars,makeTune } from '../src/cars'
import { drivingSurface } from '../src/field-session'
import { road624 } from '../src/road-624'
import { RoamDrive } from '../src/roam-drive'
import { storyBook } from '../src/story-book'
import { makeStoryVehicle } from '../src/story-machinery'
import { StoryPlay } from '../src/story-play'
import { StoryWorld } from '../src/story-world'
import { terrainFor } from '../src/terrain-height'

const chapter=storyBook.find(c=>c.id==='bale')!
const car=cars.find(c=>c.id===chapter.car)!
const tune={...makeTune(car),wing:false,neon:false}
const ground=drivingSurface(road624)

function setup(motion=true,saved?:string) {
  const story=new StoryPlay(chapter,!!saved,undefined,{getItem:()=>saved??null,setItem(){}})
  const run=new RoamDrive(terrainFor(road624),car,tune)
  story.place(run)
  const root=new T.Group(),model=makeStoryVehicle(car,tune,'baler',ground)
  root.add(model.root)
  const world=new StoryWorld({root,ground,motion,light:chapter.light,winter:chapter.winter},
    story,undefined,model.baler)
  const rolls=root.getObjectByName('Heim · hay rolls') as T.InstancedMesh
  const {frame,gate,roll}=model.baler!
  const pose=new T.Matrix4()
  function field(i:number) {
    rolls.getMatrixAt(i,pose)
    assert.ok(pose.determinant()>.55)
    return new T.Vector3().setFromMatrixPosition(pose)
  }
  function draw(dt:number) {
    const {x,z,yaw,speed}=run
    const dx=Math.sin(yaw),dz=-Math.cos(yaw),a=-model.axles.front,b=model.axles.rear
    const front=ground(x+a*dx,z+a*dz),back=ground(x-b*dx,z-b*dz)
    const slope=ground(x-dz,z+dx)-ground(x+dz,z-dx)
    model.root.position.set(x,(back*a+front*b)/(a+b)+.023,z)
    model.root.rotation.set(Math.atan2(front-back,a+b),-yaw,Math.atan2(slope,2),'YXZ')
    if(run.recovered)model.resetMotion?.()
    if(story.phase!=='intro')model.setLoad(story.progress)
    model.update(dt,speed,run.steer,run.braking,run.boosting,motion)
    world.update(dt,run)
  }
  function settled(i:number) {
    const point=field(i),goal=story.route[0][i]
    assert.ok(Math.abs(point.z-goal.z)<.6,'on its own row')
    assert.ok(Math.abs(point.x-goal.x)<=10)
    assert.ok(Math.abs(point.y-ground(point.x,point.z)-.61)<.0001)
    const p=frame.worldToLocal(root.localToWorld(point.clone()))
    assert.ok(Math.abs(p.x)>2.2||p.z>3.7||p.z< -1,'clear of the baler')
    const q=model.root.worldToLocal(root.localToWorld(point.clone()))
    assert.ok(Math.abs(q.x)>2.25||Math.abs(q.z)>3.3,'clear of the Massey')
    return point
  }
  return {story,run,draw,model,root,rolls,roll,gate,frame,field,settled}
}

test('the same straw and twine follow the roll from the press to the field',()=>{
  const {model,roll,rolls}=setup(true)
  const held=roll.geometry,field=rolls.geometry
  assert.deepEqual(held.attributes.color.array,field.attributes.color.array)
  assert.deepEqual(held.index!.array,field.index!.array)
  // One field roll used to need 2,368 triangles. Keep both below that.
  assert.ok(held.index!.count<=2368*3)
  model.setLoad(.8)
  const winding=held.drawRange.count
  assert.ok(winding>0 && winding<held.index!.count)
  model.setLoad(1)
  assert.ok(held.drawRange.count>=held.index!.count)
  model.setLoad(.3)
  assert.equal(held.drawRange.count,winding)
  // The cut ends, body and cords must still fit under the wrapping film.
  const point=new T.Vector3()
  for(let i=0;i<held.attributes.position.count;i++) {
    point.fromBufferAttribute(held.attributes.position,i)
    assert.ok(Math.abs(point.x)<.71 && Math.hypot(point.y,point.z)<.62)
  }
})

test('the assisted press winds one bale, tips the first two out behind it and cuts to the third on the page',()=>{
  for(const hz of [30,60,120])for(const player of ['solo','half','pair','boost'])for(const motion of [true,false]){
    const {story,run,draw,rolls,roll,gate,frame,field,settled}=setup(motion)
    const helper=player==='pair'||player==='boost'
    const label=hz+' Hz, '+player+', motion '+motion
    const input={throttle:player==='half'?.5:1,steer:0,brake:0,clutch:0,boost:player==='boost',handbrake:false,
      shiftUp:false,shiftDown:false,reset:false,helper,item:false}
    const dt=1/hz
    while(story.phase==='intro')story.advance()
    let previous:T.Vector3|undefined
    const landed:T.Vector3[]=[],moving=[0,0,0]
    const axis=new T.Vector3(0,1,0),offset=new T.Vector3(),pose=new T.Matrix4()
    const orientation=new T.Quaternion(),previousOrientation=new T.Quaternion()
    for(let n=0;n<hz*60&&story.phase==='drive';n++){
      input.item=helper&&story.canHelp
      run.update(dt,story.controls(dt,run,input))
      story.update(dt,run,input)
      if(story.game&&!roll.visible)continue
      draw(dt)
      const count=story.step?3:story.target
      if(story.phase!=='drive')break
      assert.equal(rolls.count+Number(roll.visible),count+Number(story.progress>0),label)
      if(roll.visible)assert.equal(roll.geometry.drawRange.count<roll.geometry.index!.count,story.progress>0,label)
      if(story.progress>0){
        assert.ok(roll.visible)
        assert.equal(roll.scale.z,Math.sqrt(story.progress))
        previous=roll.getWorldPosition(new T.Vector3())
      }
      if(!motion){
        assert.equal(gate.rotation.x,0)
        assert.equal(roll.rotation.x,0)
      }
      for(const [i,point] of landed.entries()){
        assert.ok(point.equals(field(i)),'stationary on the stubble')
        // A roll that just clears at the cut can still be swept up when
        // the drawbar swings around on the way to the next marker.
        frame.worldToLocal(offset.copy(point))
        assert.ok(Math.abs(offset.x)>2.15||offset.z< -.6||offset.z>3.48,label+' trailer clearance')
        offset.set(point.x-run.x,0,point.z-run.z).applyAxisAngle(axis,run.yaw)
        assert.ok(Math.abs(offset.x)>2||Math.abs(offset.z)>2.98,label+' tractor clearance')
      }
      if(count<=landed.length)continue
      const i=count-1,p=roll.visible?roll.getWorldPosition(new T.Vector3()):field(i)
      if(previous&&motion&&!story.game)assert.ok(p.distanceTo(previous)<1,label+' jump '+p.distanceTo(previous))
      previous=p
      if(roll.visible)continue
      rolls.getMatrixAt(i,pose)
      orientation.setFromRotationMatrix(pose.extractRotation(pose))
      if(moving[i])assert.ok(orientation.angleTo(previousOrientation)<1.25,'keep the same end facing out')
      previousOrientation.copy(orientation)
      if(gate.rotation.x>0){
        moving[i]++
        const at=frame.worldToLocal(p.clone())
        assert.ok(at.z>2.16 && Math.abs(at.x)<2,'behind the chamber')
        if(at.y<1.48)assert.ok(at.z>3.55,'clear the sill before descending')
        const version=rolls.instanceMatrix.version,angle=gate.rotation.x
        draw(0)
        assert.equal(rolls.instanceMatrix.version,version)
        assert.equal(gate.rotation.x,angle)
      } else {
        landed.push(settled(i))
        if(i<2&&motion)assert.ok(Math.abs(p.x-story.route[0][i].x)<4,label+' where the back opened '+p.x)
      }
    }
    assert.equal(story.phase,'outro')
    assert.equal(landed.length,3,label)
    assert.equal(rolls.count,3)
    assert.ok(!roll.visible)
    assert.deepEqual(moving.map(n=>n>0),[motion,motion,false],label)
    for(const [i,goal] of story.route[0].entries())assert.equal(field(i).x,goal.x,'outro pins')
  }
})

test('a stop before or during the exit, a slow restart and a sideways miss all keep the same roll',()=>{
  for(const reason of ['park','midway','miss','reset']) {
    const {story,run,draw,rolls,gate,roll,frame,field}=setup()
    const dt=1/60
    story.phase='drive'
    run.recovered=false
    run.yaw=Math.PI/2
    run.x=88
    run.z=reason==='miss'?6.6:4
    const input={throttle:0,steer:0,brake:0,clutch:0,boost:false,handbrake:false,
      shiftUp:false,shiftDown:false,reset:false,item:false}
    // A stationary tractor can finish the one-second pickup. Wait well
    // past the celebration before driving again.
    for(let i=0;i<240;i++){
      story.controls(dt,run,input)
      story.update(dt,run,input)
      draw(dt)
      assert.ok(roll.visible&&rolls.count===0&&gate.rotation.x===0,reason)
    }
    assert.equal(story.target,1)
    if(reason==='reset'){
      story.place(run)
      draw(dt)
      assert.equal(roll.visible,false)
      assert.equal(rolls.count,1)
      continue
    }
    let previous=roll.getWorldPosition(new T.Vector3()),stopped=false
    run.speed=reason==='park'?.55:5
    for(let i=0;i<900;i++){
      run.x+=run.speed*dt
      draw(dt)
      assert.equal(rolls.count+Number(roll.visible),1)
      const point=roll.visible?roll.getWorldPosition(new T.Vector3()):field(0)
      assert.ok(previous.distanceTo(point)<.5,reason+' jumped '+previous.distanceTo(point))
      previous=point
      if(roll.visible)continue
      const local=frame.worldToLocal(point.clone())
      if(reason==='midway'&&local.z>3.15){run.speed=0;stopped=true}
      if(!gate.rotation.x) {
        assert.ok(local.z>3.7 && local.z<4.7 && Math.abs(local.x)<.1,reason+' landed behind the press')
        assert.ok(Math.abs(point.y-ground(point.x,point.z)-.61)<.0001)
        break
      }
    }
    assert.equal(stopped,reason==='midway')
    assert.ok(!roll.visible&&gate.rotation.x===0,reason)
    run.x+=run.speed*.1
    draw(.1)
    assert.ok(field(0).equals(previous))
  }
})

test('reverse, recovery or the next pickup cannot leave a roll in the gate',()=>{
  for(const reason of ['reverse','reset','pickup']) {
    const {story,run,draw,rolls,gate,roll,root,settled,field}=setup()
    root.position.set(12,1,-21)
    root.rotation.y=.65
    story.phase='drive'
    run.recovered=false
    run.yaw=Math.PI/2
    run.x=90
    run.z=4
    run.speed=9
    story.progress=.78
    draw(.02)
    assert.ok(roll.visible&&rolls.count===0)
    story.target=1
    story.progress=0
    story.spark=1
    draw(.02)
    run.x=92
    draw(.2)
    assert.ok(!roll.visible&&gate.rotation.x>1)
    if(reason==='reset')story.place(run)
    if(reason==='reverse')run.speed=-3
    if(reason==='pickup')story.progress=.01
    draw(.02)
    assert.equal(gate.rotation.x,0,reason)
    assert.equal(rolls.count,1,reason)
    assert.equal(roll.visible,reason==='pickup')
    const landing=settled(0)
    run.speed=7
    run.recovered=false
    draw(.1)
    assert.ok(landing.equals(field(0)))
  }
})

test('cinema can show the winding demonstration, and a resumed chapter never replays an exit',()=>{
  const demo=setup()
  demo.model.setLoad(.52)
  demo.draw(0)
  assert.ok(demo.roll.visible&&demo.roll.scale.z===.52)
  assert.equal(demo.rolls.count,0)
  while(demo.story.phase==='intro')demo.story.advance()
  demo.draw(0)
  assert.equal(demo.roll.visible,false)
  for(const target of [1,2]) {
    const saved=JSON.stringify({active:{id:'bale',step:0,target}})
    const {run,draw,roll,gate,rolls,field,settled}=setup(true,saved)
    draw(0)
    assert.equal(rolls.count,target)
    assert.ok(!roll.visible)
    const parked=settled(target-1)
    run.recovered=false
    run.speed=8
    draw(.1)
    assert.equal(gate.rotation.x,0)
    assert.ok(parked.equals(field(target-1)))
  }
})
