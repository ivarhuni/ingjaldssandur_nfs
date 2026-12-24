import assert from 'node:assert/strict'
import test from 'node:test'
import { roomTo, skip, storyFloor } from '../src/story-floor'
import { storyRoute } from '../src/story-play'

test('wherever in the ring he stops at Sæból, the skip is neither before the lens nor among the dancers',()=>{
  const goal=storyRoute('rubbish')[1][0]
  for(let a=0;a<24;a++)for(const far of [0,4,8.9])for(let k=0;k<8;k++) {
    const car={x:goal.x+far*Math.cos(a*Math.PI/12),z:goal.z+far*Math.sin(a*Math.PI/12),yaw:k*Math.PI/4}
    const floor=storyFloor('rubbish',car,goal)
    assert.ok(floor,'no floor from '+JSON.stringify(car))
    assert.ok(roomTo(floor,{x:goal.x,z:goal.z+skip.ahead},skip.round)>0)
    // The car stands behind them, and close enough to be in the picture.
    const ahead=(car.x-floor.x)*Math.sin(floor.yaw)-(car.z-floor.z)*Math.cos(floor.yaw)
    assert.ok(ahead<-5&&ahead>-9.1)
  }
})
test('where he stops by himself the sea lies behind them',()=>{
  const goal=storyRoute('rubbish')[1][0], floor=storyFloor('rubbish',{x:-881.75,z:-2573.96,yaw:4.408},goal)!
  // The lens looks back at them, north to the sea.
  assert.ok(Math.cos(floor.yaw)<-.9)
})
test('at the bonfire they dance behind the rope, clear of the car and its trailer, wherever he stops',()=>{
  const goal=storyRoute('bonfire').at(-1)![0], fire={x:goal.x-17,z:goal.z-12}, far=Math.hypot(17,12)
  for(let a=0;a<24;a++)for(const out of [0,3.5,7])for(let k=0;k<16;k++) {
    const yaw=k*Math.PI/8, car={x:goal.x+out*Math.cos(a*Math.PI/12),z:goal.z+out*Math.sin(a*Math.PI/12),yaw}
    const floor=storyFloor('bonfire',car,goal)!
    assert.ok(floor.near,'no flight behind the bunting')
    assert.ok(roomTo(floor,car,2.4)>0&&roomTo(floor,{x:car.x-4.2*Math.sin(yaw),z:car.z+4.2*Math.cos(yaw)},2.4)>0,'the car stands among them at '+JSON.stringify(car))
    // The rope is 4.5 m past the middle of the ring, towards the fire, and the fire is behind them.
    assert.ok(((floor.x-goal.x)*(fire.x-goal.x)+(floor.z-goal.z)*(fire.z-goal.z))/far<2.9)
    assert.ok((fire.x-floor.x)*Math.sin(floor.yaw)-(fire.z-floor.z)*Math.cos(floor.yaw)<-20)
  }
})
test('the rally dances past its arch and the other pages leave it to the celebration',()=>{
  const goal=storyRoute('rally')[1][0], floor=storyFloor('rally',{x:0,z:0,yaw:0},goal)!
  assert.deepEqual([floor.x,floor.z,floor.yaw],[0,-14,0])
  for(const id of ['feed','snowmobile','sheep'] as const)assert.equal(storyFloor(id,{x:0,z:0,yaw:0},goal),undefined)
})
