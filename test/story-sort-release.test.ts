import assert from 'node:assert/strict'
import test from 'node:test'
import {idle} from '../src/story-controls'
import {StoryPage} from '../src/story-games'
import type {Drive} from '../src/types'

function beach(hz=60,motion=true) {
  const notes:number[]=[]
  const page=new StoryPage('rubbish',motion,hz=>notes.push(hz))
  const step=(input:Partial<Drive>={})=>page.update(1/hz,{...idle(),...input})
  function settle() {
    const before=page.play.score
    let ticks=0
    while(page.play.score===before&&ticks<2*hz){step();ticks++}
    assert.equal(page.play.score,before+1)
    return ticks
  }
  // Tap the bottle into the middle bag. The next item belongs on the right.
  page.press({x:480,y:103})
  page.release()
  settle()
  assert.deepEqual(notes,[783.99,440])
  notes.length=0
  const grab=()=>{page.press({x:480,y:103});step()}
  return {page,step,settle,grab,notes}
}

test('the box lands in the released bag, including a final boundary crossing between frames',()=>{
  for(const hz of [10,30,60,120])for(const motion of [true,false]){
    for(const [from,x] of [[602,752],[615,617],[617,615]]){
      const times=[]
      for(const tick of [true,false]){
        const {page,step,settle,grab,notes}=beach(hz,motion)
        grab()
        page.move({x:from,y:205})
        step()
        page.move({x,y:210})
        if(tick)step()
        page.release({x,y:210})
        times.push(settle())
        assert.deepEqual(notes,x>=616?[783.99,493.88]:[493.88])
      }
      assert.equal(times[0],times[1])
    }
  }
})

test('a lift alone can give the final position and only that item uses it',()=>{
  const {page,step,settle,grab,notes}=beach()
  grab()
  page.release({x:752,y:210})
  settle()
  assert.deepEqual(notes,[783.99,493.88])
  notes.length=0
  for(let i=0;i<120;i++)step()
  assert.equal(page.play.score,2)
  step({steer:-1,item:true})
  settle()
  assert.deepEqual(notes,[783.99,523.25])
})

test('cancellation ignores unsampled movement and late releases cannot redirect the toss',()=>{
  const {page,settle,grab,notes}=beach()
  grab()
  page.move({x:752,y:210})
  page.release({x:752,y:210},true)
  page.release({x:752,y:210})
  settle()
  assert.deepEqual(notes,[493.88])
})

test('a quick tap picks its own bag and cannot override a release waiting for the next tick',()=>{
  for(const dragging of [true,false]){
    const {page,settle,grab,notes}=beach()
    if(dragging){
      grab()
      page.release({x:752,y:210})
    }
    page.press({x:dragging?480:752,y:300})
    page.release({x:480,y:300})
    settle()
    assert.deepEqual(notes,[783.99,493.88])
  }
})

test('a partner can drop an item first or hold the pedal through a pointer release',()=>{
  for(const partnerFirst of [true,false]){
    const {page,step,settle,grab,notes}=beach()
    grab()
    if(partnerFirst)step({item:true})
    page.release({x:752,y:210})
    step({throttle:1})
    settle()
    assert.deepEqual(notes,partnerFirst?[493.88]:[783.99,493.88])
  }
})
