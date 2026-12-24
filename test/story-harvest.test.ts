import assert from 'node:assert/strict'
import test from 'node:test'
import type { GameInput, StoryGame } from '../src/story-game-kit'
import { hayGame } from '../src/story-games-hay'

const idle:GameInput={held:false,tap:false,steer:0,motion:true}
function frame(game:StoryGame,input:Partial<GameInput>={},hz=60) {
  game.note=undefined
  game.update(1/hz,{...idle,...input})
  return game.note
}

test('a continuous meadow sweep mows the outward and return strips without a sound of its own',()=>{
  for(const motion of [true,false]){
    const game=hayGame('mow')
    for(const row of [0,1,2]){
      // Wait for the tractor to turn, then sweep along the next strip.
      for(let i=0;i<30;i++)frame(game,{motion})
      const swipe=(distance:number)=>frame(game,{motion,held:true,tap:distance===0,
        pointer:{x:row===1?795-distance:165+distance,y:200+91*row}})
      assert.equal(swipe(0),undefined)
      assert.deepEqual([115,310,490].map(swipe),[undefined,undefined,undefined])
      for(let i=0;i<180&&game.score===row;i++)frame(game,{motion,held:true})
      assert.equal(game.score,row+1)
    }
  }
})

test('teleporting a touch or swiping a different strip cannot collect skipped flowers',()=>{
  const game=hayGame('mow')
  const point=(x:number,y:number,tap=false)=>frame(game,{held:true,pointer:{x,y},tap})
  point(165,200,true)
  frame(game)
  assert.equal(point(795,200,true),undefined)
  assert.equal(point(165,380),undefined)
  assert.equal(point(795,380),undefined)
  assert.equal(point(795,200),undefined)
})

test('after release either player can steer through a strip while the other holds',()=>{
  for(const hz of [10,60,120])for(const pointer of [undefined,{x:165,y:200}]){
    const game=hayGame('mow')
    for(let i=0;i<hz*3;i++)assert.equal(frame(game,{steer:1},hz),undefined)
    assert.equal(game.score,0)
    frame(game,idle,hz)
    const notes:number[]=[]
    for(let i=0;i<hz*3&&game.score===0;i++){
      const n=frame(game,{steer:1,held:true,pointer},hz)
      if(n!==undefined)notes.push(n)
    }
    assert.deepEqual(notes,[],'steering makes no sound')
    assert.equal(game.score,1)
  }
})

test('one fresh stick push takes one tuft, sounds once and stops at the next',()=>{
  for(const hz of [30,60,120])for(const motion of [true,false]){
    const game=hayGame('rake')
    const push=()=>frame(game,{steer:1,motion},hz)
    for(let i=0;i<hz;i++)assert.equal(push(),undefined)
    frame(game)
    assert.equal(push(),2)
    const notes:number[]=[]
    for(let i=0;i<hz*2;i++){
      const n=push()
      if(n!==undefined)notes.push(n)
    }
    assert.deepEqual(notes,[])
    assert.equal(game.score,0)
    frame(game)
    assert.equal(frame(game,{steer:-1,motion},hz),2)
  }
})
