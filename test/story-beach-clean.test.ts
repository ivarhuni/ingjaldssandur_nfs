import assert from 'node:assert/strict'
import test from 'node:test'
import type { GameInput } from '../src/story-game-kit'
import { festivalGame } from '../src/story-games-festival'

function beach(hz:number,motion:boolean) {
  const game=festivalGame('rubbish')
  const notes:number[]=[]
  function frame(input:Partial<GameInput>={}) {
    const before=game.score
    game.update(1/hz,{held:false,tap:false,steer:0,motion,...input})
    // The page sounds each new point once; the game itself adds no note.
    assert.equal(game.note,undefined)
    if(game.score!==before)notes.push(game.score)
  }
  function wait(seconds:number,input:Partial<GameInput>={}) {
    for(let i=0;i<Math.ceil(hz*seconds);i++)frame(input)
  }
  const carry=(x:number,y=210,tap=false)=>frame({tap,held:true,pointer:{x,y}})
  return {game,notes,frame,wait,carry}
}

test('each find follows the finger until release and a match earns one star chime',()=>{
  for(const hz of [10,30,60,120])for(const motion of [true,false]){
    const {game,notes,wait,carry}=beach(hz,motion)
    for(const [n,x] of [480,752,208,752,480,208].entries()){
      carry(x,103,true)
      // Cross to a different bag for longer than a throw, then return.
      const other=x===208?752:208
      for(let i=0;i<2*hz;i++)carry(other,115+50*i/hz)
      carry(x)
      assert.equal(game.score,n)
      assert.equal(notes.length,n)
      wait(1.15)
      assert.equal(game.score,n+1)
      assert.equal(notes.length,n+1)
    }
    assert.deepEqual(notes,[1,2,3,4,5,6])
    wait(2,{held:true,tap:true})
    assert.equal(notes.length,6)
  }
})

test('steer to carry, press to drop, with no unintended toss from steering alone',()=>{
  for(const motion of [true,false]){
    const {game,frame,notes,wait}=beach(30,motion)
    for(const [n,steer] of [0,1,-1,1,0,-1].entries()) {
      wait(2,{steer:-1})
      wait(.2,{steer})
      assert.equal(game.score,n)
      frame({steer,tap:true})
      wait(1.2)
      assert.equal(game.score,n+1)
    }
    assert.equal(notes.length,6)
  }
})

test('the other player can drop a held find, an unpaired toss still lands, and a resting finger finishes',()=>{
  for(const hz of [10,60,120])for(const motion of [true,false]){
    const {game,wait,carry,notes}=beach(hz,motion)
    carry(480,103,true)
    carry(208)
    // The other player's button is a new tap while the first finger stays down.
    carry(208,210,true)
    wait(1.2,{held:true,pointer:{x:208,y:210}})
    assert.equal(game.score,0)
    wait(.45)
    assert.equal(game.score,1)
    assert.equal(notes.length,1)
    const pointer={x:752,y:105}
    carry(pointer.x,pointer.y,true)
    wait(8,{held:true,pointer})
    assert.equal(game.score,game.total)
    assert.equal(notes.length,game.total)
  }
})
