import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { MissionKit } from '../src/mission-kit'
import { idleSeconds } from '../src/mission-hands'
import { kitHouse, type HouseOptions } from '../src/mission-house'
import { filmFocus, focusNext, takeFocus } from '../src/focus'
import type { FieldContext } from '../src/field'
import type { StoryInput } from '../src/story-controls'

const hands=(more:Partial<StoryInput>={}):StoryInput=>({steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,item:false,shiftUp:false,shiftDown:false,reset:false,go:false,kvitta:false,...more})
/** A mission that counts what it is given, below the flight down out of the sky. */
const flight=(house:{throws?:boolean,idles?:boolean}={},phase='intro')=>{
  const sent:number[]=[], ctx={ground:()=>0,draw:(_e:Vector3,_a:Vector3,_f:number,dt:number)=>sent.push(dt),say(){}} as unknown as FieldContext
  const kit=new MissionKit(ctx,{id:'t',title:'',...house})
  kit.cuts.arrive()
  kit.begins(phase)
  let clock=0,frames=0
  const seen:StoryInput[]=[]
  const step=(input:StoryInput)=>{
    clock+=kit.frame(1/60,input);frames++
    const got=kit.pedals(input)
    seen.push(got)
    kit.draw(new Vector3(0,3,9),new Vector3(0,1,0),50,1/60)
    return got
  }
  const run=(secs:number,input:StoryInput)=>{let got=input;for(let i=0;i<secs*60;i++)got=step(input);return got}
  return {kit,run,step,seen,sent,get clock() {return clock}}
}

test('a mission that goes on where it was left has no flight down out of the sky',()=>{
  const back=flight({},'drive')
  assert.equal(back.kit.arriving,false);assert.equal(back.kit.playing,true)
  assert.equal(flight().kit.arriving,true)
})
test('below that flight the mission stands: no time, no key, and it is drawn all the same',()=>{
  const f=flight()
  f.run(2,hands({item:true,kvitta:true,go:true,reset:true,boost:true,steer:1}))
  assert.equal(f.kit.arriving,true)
  assert.ok(f.clock<.02,'it lived '+f.clock+' s')
  assert.ok(f.seen.every(i=>!i.item&&!i.go&&!i.kvitta&&!i.reset&&!i.boost&&!i.throttle&&!i.steer))
  assert.equal(f.sent.length,120);assert.ok(f.sent.every(dt=>dt===1/60),'the sky goes on')
  f.run(4,hands())
  assert.equal(f.kit.arriving,false)
  assert.ok(f.clock>.5)
})
test('the flight sees all of the place sharp, and the view of the mission has its own lens again',()=>{
  const f=flight(), near=filmFocus(new Vector3(0,3,9),new Vector3(0,1,0),37)
  f.step(hands());focusNext(near);f.step(hands())
  assert.equal(takeFocus(),undefined)
  f.run(8,hands());focusNext(near);f.step(hands())
  assert.equal(f.kit.arriving,false);assert.equal(takeFocus(),near)
})
test('what left the flight counts only after it was let go once, but a held pedal drives on',()=>{
  const f=flight()
  f.run(1,hands())
  const held=hands({throttle:1,boost:true})
  let first:StoryInput|undefined
  for(let i=0;i<300&&!first;i++) {const got=f.step(held);if(!f.kit.arriving)first=got}
  assert.ok(first&&f.clock<.1,'the short way down is flight too')
  assert.equal(first.throttle,1);assert.equal(first.go,true);assert.equal(first.boost,false)
  assert.equal(f.step(held).go,false,'one start, not one a frame');assert.equal(f.step(held).boost,false)
  f.step(hands())
  assert.equal(f.step(held).boost,true)
  const kubb=flight({throws:true})
  kubb.run(1,hands())
  assert.equal(kubb.run(4,held).throttle,0,'the baton stays in the hand');assert.equal(kubb.kit.arriving,false)
  kubb.step(hands())
  assert.equal(kubb.step(held).throttle,1)
})
test('whoever presses nothing for twenty seconds is driven, until he touches a key',()=>{
  const f=flight({idles:true},'drive')
  assert.equal(f.run(idleSeconds-1,hands()).throttle,0)
  f.run(2,hands())
  assert.equal(f.seen.filter(i=>i.go).length,1,'the pedal goes down once');assert.equal(f.seen.at(-1)!.throttle,1)
  assert.equal(f.step(hands({steer:-1})).throttle,0,'his own hand counts')
  assert.equal(f.run(5,hands()).throttle,0)
  const race=flight({},'drive')
  assert.equal(race.run(60,hands()).throttle,0,'not in the visits, which know their own help')
})
test('the pages of the story book are driven too for whoever presses nothing, the drive between the visits is not',()=>{
  const house=(more:Partial<HouseOptions>)=>kitHouse({id:'year',travelling:false,ride:false,winter:false,title:'',pair:false,filmed:false,
    stage:{} as HouseOptions['stage'],audio:{} as HouseOptions['audio'],won(){},finished(){},...more})
  for(const page of ['sheep','feed','rubbish','bonfire','snowmobile','rally'] as const)assert.equal(house({page}).idles,true,page)
  assert.equal(house({travelling:true}).idles,false)
  assert.equal(house({id:'quad'}).idles,false)
})
