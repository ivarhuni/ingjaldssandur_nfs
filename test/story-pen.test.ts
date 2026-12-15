import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, InstancedMesh, Matrix4 } from 'three'
import { Inputs } from '../src/input'
import { StoryControls } from '../src/story-controls'
import { cars, makeTune } from '../src/cars'
import { road624 } from '../src/road-624'
import { RoamDrive } from '../src/roam-drive'
import { terrainFor } from '../src/terrain-height'
import { storyBook } from '../src/story-book'
import { StoryPlay } from '../src/story-play'
import { StoryWorld } from '../src/story-world'

const chapter=storyBook.find(c=>c.id==='sheep')!
const car=cars.find(c=>c.id===chapter.car)!
const land=terrainFor(road624)

function yard(hz:number,helper:boolean,saved:boolean,motion:boolean,kit:'street'|'rally'|'turbo'='street') {
  const store={getItem:()=>JSON.stringify({active:{id:'sheep',step:1,target:0,game:true}}),setItem(){}}
  const story=new StoryPlay(chapter,saved,undefined,store)
  const run=new RoamDrive(land,car,{...makeTune(car),kit})
  const root=new Group(),bells:number[]=[]
  const scene=new StoryWorld({root,light:'day',winter:false,motion,ground:(x,z)=>land.height(x,z),
    chime:hz=>bells.push(hz)},story)
  const flock=root.getObjectByName('Heim · flock') as InstancedMesh
  const m=new Matrix4(),dt=1/hz
  story.place(run)
  scene.update(0,run)
  while(story.phase==='intro')story.advance()
  const tick=(call=false,reset=false,throttle=1)=>{
    const input={throttle,brake:0,steer:0,clutch:0,handbrake:false,item:call||helper&&story.canHelp,
      shiftUp:false,shiftDown:false,boost:helper,helper,reset}
    run.update(dt,story.controls(dt,run,input))
    story.update(dt,run,input)
    if(!story.game)scene.update(dt,run)
  }
  for(let i=0;i<60*hz&&(story.step===0||story.game);i++)tick()
  assert.equal(story.goal.action,'pen')
  assert.equal(story.game,undefined)
  const gate=story.goal,last=story.route[0].at(-1)!
  const yaw=Math.atan2(gate.x-last.x,gate.z-last.z)
  const c=Math.cos(yaw),s=Math.sin(yaw)
  const spot=(i:number)=>{
    flock.getMatrixAt(i,m)
    const dx=m.elements[12]-gate.x,dz=m.elements[14]-gate.z
    const gap=Math.hypot(m.elements[12]-run.x,m.elements[14]-run.z)
    assert.ok(gap>4.449)
    return [c*dx-s*dz,s*dx+c*dz]
  }
  return {story,run,scene,tick,spot,bells,flock}
}

test('the last ewe moves up on each call and all three cross the posts before the cut',()=>{
  for(const hz of [30,60,120])for(const [boost,saved,motion] of [
    [true,false,true],[false,false,false],[true,true,false],[false,true,true]
  ]) {
    let arrival=0
    for(let calls=0;calls<=2;calls++) {
      const {tick,story,spot,bells}=yard(hz,boost,saved,motion)
      const order:number[]=[]
      let frame=0
      for(;frame<10*hz && story.phase==='drive';frame++) {
        for(let i=0;i<3;i++){
          const [x,z]=spot(i)
          if(z>=3 && !order.includes(i)) {
            assert.ok(Math.abs(x)<5)
            order.push(i)
          }
        }
        tick(calls>0&&frame===Math.round(hz*3.1)||calls>1&&frame===Math.round(hz*4.3))
      }
      assert.equal(story.phase,'outro')
      assert.deepEqual(order,[[0,2,1],[1,0,2],[2,1,0]][calls])
      assert.deepEqual(bells,[392,493.88,587.33].slice(0,calls+1))
      if(!calls)arrival=frame
      assert.equal(frame,arrival)
    }
  }
})

test('a call can wait one turn, and replay or recovery forgets the waiting press',()=>{
  for(const action of ['run','replay','reset']){
    const {story,tick,bells,flock}=yard(60,false,true,true)
    for(let i=0;i<60;i++)tick()
    assert.deepEqual(bells,[392])
    for(let i=0;i<6;i++)tick(true)
    assert.ok(story.penCall)
    if(action==='reset')tick(false,true)
    if(action==='replay'){
      assert.ok(story.replayPage())
      assert.equal(story.penCall,false)
      for(let i=0;i<600&&story.game;i++)tick()
      assert.equal(story.game,undefined)
    }
    for(let i=0;i<60;i++)tick()
    assert.deepEqual(bells,action==='run'?[392,493.88]:action==='reset'?[392,392]:[392])
    assert.equal(story.penCall,false)
    assert.equal(flock.geometry.getAttribute('stride').getW(2),2)
  }
})

test('the same pad bumper calls once per press from either seat',()=>{
  for(const coop of [false,true]){
    const pad={id:'DualSense Wireless Controller',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
      buttons:Array.from({length:18},()=>({pressed:false,value:0}))}
    const host=Object.assign(new EventTarget(),{
      navigator:{getGamepads:()=>[pad]},localStorage:{getItem:()=>null}
    }) as unknown as Window
    const input=new Inputs(host)
    input.poll()
    const controls=new StoryControls(input,'aron',coop)
    const {tick,bells,story}=yard(60,coop,false,true)
    for(let i=0;i<480&&story.phase==='drive';i++) {
      pad.buttons[4].value=i>=186&&i<219||i>=258&&i<299?1:0
      input.poll()
      input.actions(true)
      const {drive}=controls.frame(input.drive(),true)
      tick(drive.item)
    }
    assert.deepEqual(bells,[392,493.88,587.33])
    controls.dispose()
  }
})

test('the first chime invites a call, the queued tap lights immediately and two taps retire it',()=>{
  for(const coop of [false,true])for(const motion of [false,true]) {
    const {story,tick,bells}=yard(60,coop,false,motion)
    for(let i=0;i<300&&!bells.length;i++) {
      assert.equal(story.penHint,undefined)
      tick()
    }
    assert.equal(story.canHelp,false)
    assert.deepEqual(bells,[392])
    assert.equal(story.penHint,'demo')
    tick(true)
    assert.equal(story.penHint,'tap')
    assert.deepEqual(bells,[392])
    for(let i=0;i<20;i++)tick(true)
    assert.equal(story.penHint,'call','a full queue cannot flash repeatedly')
    for(let i=0;i<50&&bells.length<2;i++)tick()
    assert.deepEqual(bells,[392,493.88])
    tick(true)
    assert.equal(story.penHint,undefined)
    for(let i=0;i<80;i++) {
      tick()
      assert.equal(story.penHint,undefined)
    }
    assert.deepEqual(bells,[392,493.88,587.33])
  }
})

test('pause, replay and recovery clear pending feedback without adding help or replaying a demonstration',()=>{
  for(const action of ['pause','replay','reset']) {
    const {story,tick,bells}=yard(60,false,true,false)
    for(let i=0;i<150&&!bells.length;i++)tick()
    tick(true)
    assert.equal(story.penHint,'tap')
    if(action==='pause')story.cancelPenCall()
    if(action==='replay') {
      assert.ok(story.replayPage())
      assert.equal(story.penHint,undefined)
      for(let i=0;i<700&&story.game;i++)tick()
      assert.equal(story.game,undefined)
    }
    if(action==='reset') {
      tick(false,true)
      assert.equal(story.penHint,undefined)
      for(let i=0;i<150&&bells.length===1;i++)tick()
      assert.equal(story.penHint,'demo')
    }
    for(let i=0;i<60;i++)tick()
    assert.equal(story.penHint,'call')
    assert.equal(story.canHelp,false)
    assert.deepEqual(bells,action==='reset'?[392,392]:[392])
  }
})

test('the 21 m lock ends the invitation and late presses still perk an ear before the cut',()=>{
  const {story,tick,bells,flock}=yard(60,false,true,true)
  for(let i=0;i<500&&story.distance>21;i++){
    if(bells.length)assert.ok(story.penHint)
    tick()
  }
  assert.ok(story.distance<=21&&story.distance>20)
  assert.equal(story.penHint,undefined)
  tick(true)
  assert.ok(flock.geometry.getAttribute('stride').getZ(1)>.9)
  for(let i=0;i<140&&story.phase==='drive';i++){
    tick()
    assert.equal(story.penHint,undefined)
  }
  assert.equal(story.phase,'outro')
  assert.deepEqual(bells,[392])
})
