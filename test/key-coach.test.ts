import assert from 'node:assert/strict'
import test from 'node:test'
import { forgetKeys, forgotten, keyCoach, lessons } from '../src/key-coach'

type Seen=Parameters<ReturnType<typeof keyCoach>>[0]
const coached=(seat:0|1)=>{const ask=keyCoach(seat);return (state:object)=>ask(state as Seen)}
const race=(player:object={rolling:0,rack:[]},events:object[]=[])=>({time:1,items:{playerIndex:0,player,events}}) as unknown as {time:number,items:{player:{rack:object[],rolling:number},events:object[]}}

test('the caps beside a prize go after three prizes spent by that seat',()=>{
  forgetKeys()
  const one=coached(0), two=coached(1), mine=race(), theirs=race()
  assert.ok(one(mine) && two(theirs))
  for(let i=1;i<=lessons;i++) {
    assert.ok(one(mine),'still teaching at '+i)
    mine.items.events.push({id:i*2,kind:'hit',racer:0},{id:i*2+1,kind:'use',racer:0},{id:i*2+2,kind:'use',racer:5})
    one(mine)
    one(mine)
  }
  assert.ok(!one(mine))
  assert.ok(two(theirs),'the other driver is still learning')
  assert.ok(!coached(0)(race()),'and the next race remembers')
})

test('a prize left lying brings its cap back until it is used',()=>{
  forgetKeys()
  const coach=coached(0), state=race()
  coach(state)
  for(let i=1;i<=lessons;i++)state.items.events.push({id:i,kind:'use',racer:0})
  assert.ok(!coach(state))
  state.items.player.rack=[{}]
  assert.ok(!coach(state))
  state.time+=forgotten+.1
  assert.ok(coach(state))
  state.items.player.rack=[]
  assert.ok(!coach(state))
  state.items.player={rack:[{}],rolling:1}
  state.time+=forgotten+1
  assert.ok(!coach(state),'a reel that still turns is not a forgotten prize')
})
