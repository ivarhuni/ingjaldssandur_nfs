import assert from 'node:assert/strict'
import test from 'node:test'
import { StoryPage } from '../src/story-games'
import type { Drive } from '../src/types'

const idle:Drive={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,
  reset:false,item:false,shiftUp:false,shiftDown:false}
type Point = (seconds:number)=>{x:number,y:number}
const wheel=(angle:number,r=96)=>({x:421+r*Math.cos(angle),y:217+r*Math.sin(angle)})
const pickup=(angle:number)=>({x:568+60*Math.cos(angle),y:368+60*Math.sin(angle)})

function play(id:'bale'|'wrap',hz:number,motion:boolean,steer=0,point?:Point) {
  const notes:number[]=[]
  const page=new StoryPage(id,motion,n=>notes.push(n))
  page.update(1/hz,idle)
  if(point)page.press(point(0))
  for(let i=0;i<hz*15&&!page.won;i++) {
    if(point)page.move(point(i/hz))
    page.update(1/hz,{...idle,steer,throttle:point?0:1,item:!point&&i===0})
  }
  assert.equal(page.play.score,3)
  return {notes,time:page.time}
}

test('the baler winds faster in either direction by hand or with a stick',()=>{
  for(const hz of [10,60,120])for(const motion of [true,false]){
    const run=(steer=0,point?:Point)=>play('bale',hz,motion,steer,point).time
    const hold=run()
    for(const dir of [-1,1]) {
      assert.ok(run(dir)<hold)
      assert.ok(run(0,t=>wheel(t*dir*Math.PI*2))<hold)
      assert.ok(run(0,t=>pickup(t*dir*Math.PI*2))<run(0,()=>pickup(0)))
    }
    assert.equal(run(0,t=>Math.floor(6*t)%2?pickup(Math.PI):wheel(0)),hold,'changing wheels is not a turn')
    assert.equal(run(0,t=>wheel(t*Math.PI*2,10)),hold,'the hub ignores tiny circles')
    assert.equal(run(0,t=>wheel(Math.PI+.00001*Math.sin(t*60))),hold,'angle wrap is not a turn')
  }
})

test('pulling the film ahead speeds the wrapper without losing a single seal or chime',()=>{
  for(const hz of [10,60,120])for(const motion of [true,false]) {
    const hold=play('wrap',hz,motion)
    const swipe=play('wrap',hz,motion,0,t=>({x:Math.min(465,186+500*t),y:59}))
    const stick=play('wrap',hz,motion,1)
    for(const result of [swipe,stick]) {
      assert.ok(result.time<hold.time)
      assert.deepEqual(result.notes,hold.notes)
      assert.equal(result.notes.length,12,'nine turns and three landings')
    }
  }
})

test('holding Kolla, waiting on the spool and pulling backwards all play at normal speed',()=>{
  for(const hz of [10,20,60,120]) {
    const run=(point?:Point,steer=0)=>play('wrap',hz,true,steer,point)
    const hold=run()
    assert.deepEqual(run(()=>({x:878,y:224})),hold,'Kolla')
    assert.deepEqual(run(()=>({x:186,y:59})),hold,'stationary grip')
    assert.deepEqual(run(()=>({x:465,y:59})),hold,'far end of rail')
    assert.deepEqual(run(t=>({x:186+Math.min(279,t*240),y:310})),hold,'below the rail')
    assert.deepEqual(run(t=>({x:186-Math.min(155,t*240),y:59})),hold,'backward')
    assert.deepEqual(run(undefined,-1),hold,'left stick')
    assert.deepEqual(run(undefined,.2),hold,'stick drift')
    const pull=run(t=>({x:186+Math.min(279,t*240),y:59}))
    assert.ok(pull.time<hold.time)
    assert.deepEqual(pull.notes,hold.notes)
  }
})

test('letting go of the spool and touching it elsewhere does not count as a drag',()=>{
  function turns(regrab:number) {
    const page=new StoryPage('wrap',true)
    page.press({x:186,y:59})
    page.update(.05,idle)
    page.release()
    page.update(.05,idle)
    page.press({x:regrab,y:59})
    for(let i=0;!page.won&&i<300;i++)page.update(.05,idle)
    assert.ok(page.won)
    return page.time
  }
  assert.equal(turns(465),turns(186))
})

test('one brief tug finishes only one wrapper turn and returning to the page starts fresh',()=>{
  for(let retry=0;retry<2;retry++){
    const notes:number[]=[]
    const page=new StoryPage('wrap',true,n=>notes.push(n))
    page.press({x:186,y:59})
    page.update(.05,idle)
    page.move({x:465,y:59})
    page.update(.05,idle)
    page.release()
    for(let i=0;i<60;i++)page.update(.1,idle)
    assert.equal(page.play.score,0)
    assert.equal(notes.length,1)
  }
})

function frames(page:StoryPage,count:number,input:Partial<Drive>) {
  for(let i=0;i<count;i++)page.update(.05,{...idle,...input})
}

test('a stick held on arrival stays inert until released and pushed again',()=>{
  for(const id of ['bale','wrap'] as const)for(const dir of [-1,1]) {
    const notes:number[]=[]
    const page=new StoryPage(id,true,n=>notes.push(n))
    frames(page,90,{steer:dir})
    frames(page,90,{steer:-dir})
    assert.deepEqual(notes,[])
    assert.equal(page.play.score,0)
    frames(page,1,{steer:.1})
    frames(page,40,{steer:.4})
    assert.deepEqual(notes,[],'drift after releasing')
    frames(page,180,{steer:id==='bale'?dir:1})
    if(id==='bale')assert.ok(page.won)
    else assert.equal(notes.length,1,'one push cannot feed a second course')
  }
})

test('nine right pushes wrap three parcels, even with the stick held between turns',()=>{
  const notes:number[]=[]
  const page=new StoryPage('wrap',false,n=>notes.push(n))
  frames(page,1,idle)
  frames(page,40,{steer:-1})
  assert.deepEqual(notes,[])
  for(let turn=1;turn<=9;turn++){
    frames(page,1,idle)
    frames(page,38,{steer:1})
    assert.equal(page.play.score,Math.floor(turn/3))
    assert.equal(notes.length,turn+page.play.score)
  }
  assert.ok(page.won)
})

test('a second player steering during a hold or button press does not queue extra turns',()=>{
  for(const simultaneous of [true,false]){
    const notes:number[]=[]
    const page=new StoryPage('wrap',true,n=>notes.push(n))
    frames(page,1,idle)
    frames(page,1,{item:true,throttle:1,steer:simultaneous?1:0})
    frames(page,1,{throttle:1,steer:1})
    frames(page,80,{steer:1})
    assert.equal(notes.length,1)
  }
})
