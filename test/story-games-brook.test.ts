import assert from 'node:assert/strict'
import test from 'node:test'
import type { GameInput } from '../src/story-game-kit'
import { flockGame } from '../src/story-games-flock'

const idle:GameInput={tap:false,held:false,steer:0,motion:true}
function crossing() {
  const game=flockGame('sheep'),notes:number[]=[]
  function frame(input:Partial<GameInput>={}) {
    game.note=undefined
    game.update(1/60,{...idle,...input})
    if(game.note!==undefined)notes.push(game.note)
  }
  function wait(frames:number) {for(let i=0;i<frames;i++)frame()}
  return {game,notes,frame,wait}
}

test('touching a closed flower on either bank earns a chime without skipping the stone',()=>{
  const {game,notes,frame,wait}=crossing()
  wait(60)
  frame({tap:true,pointer:{x:280,y:260}})
  wait(89)
  assert.deepEqual(notes,[2,0])
  assert.equal(game.score,0)
  frame({tap:true,pointer:{x:90,y:372}})
  wait(120)
  assert.deepEqual(notes,[2,0,2])
  assert.equal(game.score,1)
})

test('a buffered call remembers the ear lift and which sheep the child chose',()=>{
  const {game,notes,frame,wait}=crossing()
  wait(12)
  frame({tap:true,steer:-1})
  wait(15)
  frame({tap:true,steer:1})
  wait(160)
  // The third sheep and Kolla each play their flower chime then land.
  assert.deepEqual(notes,[6,0,2,0])
  assert.equal(game.score,0)
})

test('a second player can call a different sheep without changing the first jump',()=>{
  const {game,notes,frame,wait}=crossing()
  wait(60)
  frame({tap:true})
  wait(10)
  frame({tap:true,pointer:{x:575,y:260}})
  wait(160)
  assert.deepEqual(notes,[0,4,0])
  assert.equal(game.score,0)
  for(let i=0;i<360;i++)frame({held:true})
  assert.equal(game.score,3)
})

test('a hold waits for a bud to open and leaves the extra chime to a fresh call',()=>{
  const {game,notes,frame,wait}=crossing()
  wait(60)
  for(let i=0;i<10;i++)frame({held:true})
  wait(100)
  assert.deepEqual(notes,[],'releasing before the bloom does not leave a hop running')
  for(let i=0;i<600;i++)frame({held:true})
  assert.equal(game.score,3)
  assert.deepEqual(notes,[0,2,4],'each stone still makes a sound')
})

test('a double tap on one sheep earns the second bloom before its cue is even visible',()=>{
  const {game,notes,frame,wait}=crossing()
  wait(60)
  frame({tap:true})
  wait(5)
  frame({tap:true})
  wait(150)
  assert.equal(game.score,1)
  assert.deepEqual(notes,[0,2])
})
