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

test('a continuous meadow sweep finds daisies on the outward and return strips',()=>{
  for(const motion of [true,false]){
    const game=hayGame('mow')
    for(const row of [0,1,2]){
      // Wait for the tractor to turn, then sweep along the next strip.
      for(let i=0;i<30;i++)frame(game,{motion})
      const swipe=(distance:number)=>frame(game,{motion,held:true,tap:distance===0,
        pointer:{x:row===1?795-distance:165+distance,y:200+91*row}})
      assert.equal(swipe(0),undefined)
      assert.deepEqual([115,310,490].map(swipe),[2,4,6])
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
    assert.deepEqual(notes,[2,4,6])
    assert.equal(game.score,1)
  }
})

test('raking a tuft inward from either side earns a butterfly. Holding or pushing outward still works',()=>{
  for(const dir of [1,-1])for(const motion of [true,false]){
    const pick=(delta:number)=>{
      const game=hayGame('rake'),x=dir===1?124:832
      frame(game,{tap:true,held:true,pointer:{x,y:218},motion})
      return frame(game,{held:true,pointer:{x:x+delta*dir,y:250},motion})
    }
    assert.equal(pick(80),6)
    assert.equal(pick(-80),undefined)
    assert.equal(pick(0),undefined)
  }
})

test('one fresh stick push follows the ring, earns a perch and stops at the next tuft',()=>{
  for(const hz of [30,60,120])for(const motion of [true,false]){
    const game=hayGame('rake')
    const push=()=>frame(game,{steer:1,motion},hz)
    for(let i=0;i<hz;i++)assert.equal(push(),undefined)
    frame(game)
    assert.equal(push(),1)
    const notes:number[]=[]
    for(let i=0;i<hz*2;i++){
      const n=push()
      if(n!==undefined)notes.push(n)
    }
    assert.deepEqual(notes,[6])
    assert.equal(game.score,0)
    frame(game)
    assert.equal(frame(game,{steer:-1,motion},hz),4)
  }
})

test('button taps can earn each butterfly without steering, a single held button stays assisted',()=>{
  for(const taps of [true,false]){
    const game=hayGame('rake')
    let rewards=0
    for(let i=0;i<660&&game.score<3;i++){
      if(frame(game,{held:!taps,tap:taps?i%36===0:i===0})===6)rewards++
    }
    // The last right-hand tuft also sounds note 6 on rows one and three.
    assert.equal(rewards,taps?5:2)
    assert.equal(game.score,3)
  }
})
