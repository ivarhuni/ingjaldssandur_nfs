import assert from 'node:assert/strict'
import test from 'node:test'
import type { GameInput, StoryGame } from '../src/story-game-kit'
import { flockGame } from '../src/story-games-flock'

const idle:GameInput={tap:false,held:false,steer:0,motion:true}
const dt=1/60
function tap(game:StoryGame,x?:number,y=200,steer=0){
  for(let i=0;i<150;i++)game.update(dt,i?idle:{...idle,tap:true,steer,pointer:x===undefined?undefined:{x,y}})
}

test('the stone is a resting place and each sheep remembers its own hop',()=>{
  const game=flockGame('sheep')
  tap(game,775)
  tap(game,undefined,200,1) // Move right from the last sheep back to Kolla.
  assert.equal(game.score,0)
  tap(game)
  assert.equal(game.score,1)
  tap(game,775)
  assert.equal(game.score,2)
  tap(game,775)
  tap(game,775)
  assert.equal(game.score,3,'an already happy sheep gives the next one a turn')
})

test('the red mitten can share the hay in any order, three bites per sheep',()=>{
  const game=flockGame('feed')
  for(const x of [480,775,185,480,185,775])tap(game,x)
  assert.equal(game.score,0)
  for(const [index,x] of [185,775,480].entries()){
    tap(game,x)
    assert.equal(game.score,index+1)
  }
})

// A hop and a bite chime. A jump over the snow has one sound, its landing, and that is the point.
function firstAnswer(game:StoryGame,wait:number,pointer?:GameInput['pointer']){
  for(let frame=0;frame<wait;frame++)game.update(dt,idle)
  for(let frame=0;frame<150;frame++){
    game.update(dt,{...idle,tap:frame===0,pointer:frame===0?pointer:undefined})
    if(game.note!==undefined||game.score)return frame
  }
  assert.fail('the first hop, bite or jump should be answered within two and a half seconds')
}

test('timing the ear lift, reaching the muzzle and aiming high each bring the response forward',()=>{
  assert.ok(firstAnswer(flockGame('sheep'),0)<firstAnswer(flockGame('sheep'),60))
  for(const id of ['feed','snowmobile'] as const){
    const x=id==='feed'?185:680
    assert.ok(firstAnswer(flockGame(id),0,{x,y:188})<firstAnswer(flockGame(id),0,{x,y:440}))
  }
})

test('a midair bonus tap never launches the next jump',()=>{
  const game=flockGame('snowmobile')
  tap(game)
  assert.equal(game.score,1)
  for(let i=0;i<300;i++)game.update(dt,{...idle,tap:i===0||i===48,steer:-1,motion:false})
  assert.equal(game.score,2)
})
