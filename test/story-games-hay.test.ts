import assert from 'node:assert/strict'
import test from 'node:test'
import type { GameInput, StoryGame } from '../src/story-game-kit'
import { flockGame } from '../src/story-games-flock'
import { hayGame } from '../src/story-games-hay'

const idle:GameInput={held:false,tap:false,steer:0,motion:true}
function frame(game:StoryGame,input:Partial<GameInput>={}) {
  game.note=undefined
  game.update(1/60,{...idle,...input})
  return game.note
}

test('a held pedal plays each drawn page of the farm to its end without one sound of its own',()=>{
  for(const id of ['sheep','mow','rake','bale','wrap'] as const){
    const game=id==='sheep'?flockGame(id):hayGame(id)
    for(let i=0;i<60*40&&game.score<game.total;i++)assert.equal(frame(game,{held:true}),undefined,id)
    assert.equal(game.score,game.total,id)
  }
})

test('a tap takes the ringed tuft unless pointing at a different wisp',()=>{
  // The wisp that has left its place in the drawing is the one he took.
  const wisps=[[124,218],[840,318],[129,325],[832,211]]
  const start=(input:Partial<GameInput>)=>{
    const game=hayGame('rake')
    assert.equal(frame(game,{tap:true,...input}),2)
    for(let i=0;i<9;i++)frame(game)
    const drawn=new Set<string>()
    const pen=new Proxy({translate(x:number,y:number){drawn.add(x+','+y)}},
      {get:(obj,key)=>Reflect.get(obj,key)??(()=>({addColorStop(){}}))})
    game.draw(pen as unknown as CanvasRenderingContext2D,.2,true)
    return wisps.findIndex(at=>!drawn.has(at.join()))
  }
  assert.equal(start({steer:-1}),0)
  assert.equal(start({pointer:{x:840,y:318}}),1)
  assert.equal(start({steer:1}),0)
  assert.equal(start({pointer:{x:124,y:218},steer:1}),0)
  assert.equal(start({pointer:{x:832,y:211},steer:-1}),3)
})

test('a tap on the flowers or baler beat speeds up the first row or roll',()=>{
  for(const id of ['mow','bale'] as const){
    const first=(pressAt?:number)=>{
      const game=hayGame(id)
      for(let i=0;i<240;i++){
        frame(game,{held:true,tap:i===pressAt})
        if(game.score===1)return i
      }
      throw new Error('No first point in '+id)
    }
    assert.ok(first(id==='mow'?24:34)<first(),id)
  }
})

test('each isolated wrapper press feeds one course and only the third sends the parcel',()=>{
  const game=hayGame('wrap')
  const notes:number[]=[]
  for(let press=1;press<=9;press++){
    for(let i=0;i<120;i++) {
      const note=frame(game,{tap:i===0})
      if(note!==undefined)notes.push(note)
    }
    assert.equal(notes.length,press)
    assert.equal(game.score,Math.floor(press/3))
  }
  assert.ok(notes.every(n=>n===2),'always the same sound')
})

test('counting ahead while the first bale is spinning still gives nine turns',()=>{
  const game=hayGame('wrap')
  let notes=0
  for(let i=0;i<720;i++) {
    if(frame(game,{tap:i<90&&i%10===0})!==undefined)notes++
  }
  assert.equal(notes,9)
  assert.equal(game.score,3)
})
