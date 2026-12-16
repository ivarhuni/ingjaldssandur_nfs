import assert from 'node:assert/strict'
import test from 'node:test'
import { festivalGame } from '../src/story-games-festival'
import type { Pen } from '../src/story-game-kit'

test('moving wings and strings leave room for all the festival silhouettes on replay',t=>{
  const original=globalThis.Path2D
  let builds=0
  Object.assign(globalThis,{Path2D:class {constructor(){builds++}}})
  t.after(()=>{
    if(original)globalThis.Path2D=original
    else Reflect.deleteProperty(globalThis,'Path2D')
  })
  const gradient=()=>({addColorStop(){}})
  const pen=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,globalAlpha:1},
    {get:(target,key)=>Reflect.get(target,key)??(()=>{})}) as unknown as Pen
  function play(motion:boolean) {
    builds=0
    for(const id of ['rubbish','bonfire','rally'] as const) {
      const game=festivalGame(id)
      for(let i=0;i<100;i++) {
        game.update(.1,{held:true,tap:false,steer:0,motion})
        game.draw(pen,(i+1)/10,motion)
      }
      assert.equal(game.score,game.total)
    }
    return builds
  }
  // The moving gulls alone supply hundreds of distinct wing positions.
  assert.ok(play(true)>100)
  play(false)
  assert.equal(play(false),0)
  assert.ok(play(true)>100)
  assert.equal(play(false),0)
})
