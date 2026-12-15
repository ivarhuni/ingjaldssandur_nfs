import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BakePlay, readBake, portions, recipe } from '../src/bakery-play'
import { activity, barn } from '../src/bakery-art'

const idle={steer:0,throttle:0}
test('the Ástún visit has six pictured jobs and shares a roll with each baker',()=>{
  const play=new BakePlay(false)
  assert.match(barn(),/bk-activity/)
  assert.equal(play.tap(),false)
  play.advance()
  for(const step of recipe) {
    assert.equal(play.page.step,step)
    assert.equal(play.page.progress,0)
    assert.ok(activity(play).includes('<'))
    for(let i=0;i<portions[step];i++) {
      assert.equal(play.tick(.01,{...idle,item:true}),true)
      if(i===0)play.advance()
    }
  }
  assert.equal(play.phase,'outro')
  assert.equal(play.page.progress,3)
  assert.equal(play.tap(),false)
  assert.equal(readBake()?.progress,2)
  play.advance()
  assert.equal(play.phase,'done')
  assert.equal(readBake(),undefined)
  assert.equal(new BakePlay(true).phase,'intro')
})

test('owner steering selects each pattern, helper stamps once, resume keeps the exact rolls',()=>{
  const play=new BakePlay(false)
  play.advance()
  for(let i=0;i<10;i++) {
    play.tick(.04,{...idle,steer:i%2?1:-1,item:true})
  }
  assert.equal(play.page.step,'shape')
  for(const steer of [-1,0,1]) {
    play.tick(.03,{...idle,steer})
    play.tick(.03,{...idle,steer,item:true})
  }
  assert.deepEqual(play.page.stamps,[-1,0,1])
  const resumed=new BakePlay(true)
  assert.equal(resumed.phase,'drive')
  assert.equal(resumed.page.step,'rise')
  assert.deepEqual(resumed.page,play.page)
  resumed.tap()
  assert.equal(new BakePlay(true).page.progress,1)
  assert.equal(new BakePlay(false).phase,'intro')
  assert.equal(readBake(),undefined)
})

test('there is no timer or penalty, steering or pedal alone can finish',()=>{
  for(const input of [{...idle,steer:-1},{...idle,throttle:.24}]) {
    const play=new BakePlay(false)
    play.advance()
    for(let i=0;i<1300;i++)play.tick(.1,idle)
    assert.equal(play.page.progress,0)
    for(let i=0;i<400;i++)play.tick(.1,input)
    assert.equal(play.phase,'outro')
  }
})

function shaping() {
  const play=new BakePlay(false)
  play.advance()
  for(let i=0;i<portions.mix+portions.knead;i++)play.tap()
  assert.equal(play.page.step,'shape')
  return play
}

test('stamp charge follows steering, resets on release and stays out of the saved recipe',()=>{
  const play=shaping(), left={...idle,steer:-1}
  play.tick(.1,left)
  assert.equal(play.stamp,-1)
  assert.equal(play.holdFraction,.1*.75/.82)
  assert.equal(new BakePlay(true).holdFraction,0)
  play.tick(.1,idle)
  assert.equal(play.stamp,0)
  assert.equal(play.holdFraction,0)
  for(let i=0;i<10;i++)assert.equal(play.tick(.1,left),false)
  assert.ok(play.holdFraction>.9)
  assert.equal(play.tick(.1,left),true)
  assert.deepEqual(play.page.stamps,[-1])
  assert.equal(play.holdFraction,0)
})

test('a late swing carries the charge and an immediate tap empties it',()=>{
  const play=shaping(), pedal={...idle,throttle:1}
  for(let i=0;i<7;i++)play.tick(.1,pedal)
  play.tick(.1,{...pedal,steer:-1})
  const before=play.holdFraction
  play.tick(.01,{...idle,steer:1})
  assert.equal(play.stamp,1)
  assert.ok(play.holdFraction>before)
  assert.equal(play.tick(.02,{...idle,steer:1}),true)
  assert.deepEqual(play.page.stamps,[1])
  assert.equal(play.holdFraction,0)
  play.tick(.1,pedal)
  play.stamp=1
  play.tap()
  assert.equal(play.holdFraction,0)
  play.tick(.01,idle)
  assert.equal(play.stamp,0)
  assert.deepEqual(play.page.stamps,[1,1])
})

test('pedal alone repeats the heart on all three rolls',()=>{
  const play=shaping(), pedal={...idle,throttle:1}
  for(let roll=0;roll<3;roll++) {
    for(let i=0;i<8;i++)assert.equal(play.tick(.1,pedal),false)
    assert.ok(play.holdFraction>.97)
    assert.equal(play.tick(.02,pedal),true)
    assert.equal(play.holdFraction,0)
  }
  assert.deepEqual(play.page.stamps,[0,0,0])
  assert.equal(play.page.step,'rise')
})

test('a corrupt checkpoint never injects a job, stamp, or finished step',()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'window')
  try {
    let raw:string|null=null
    const localStorage={
      getItem:()=>raw,setItem:(_:string,value:string)=>{raw=value},removeItem:()=>{raw=null},
    }
    Object.defineProperty(globalThis,'window',{configurable:true,value:{localStorage}})
    new BakePlay(false)
    for(const broken of [
      '{',null,{step:'bake',progress:4,stamps:[0,0,0]},{step:'shape',progress:1,stamps:[8]},
      {step:'mix',progress:.1,stamps:[]},{step:'rise',progress:1,stamps:[]},
      {step:'bad',progress:0,stamps:[]},
    ]) {
      raw=JSON.stringify(broken)
      assert.equal(new BakePlay(true).phase,'intro')
      assert.equal(raw,null)
    }
    const play=new BakePlay(false)
    play.advance()
    localStorage.setItem=()=>{throw Error('Quota exceeded')}
    play.tap()
    assert.equal(new BakePlay(true).page.progress,1)
  } finally {
    if(original)Object.defineProperty(globalThis,'window',original)
    else Reflect.deleteProperty(globalThis,'window')
  }
})
