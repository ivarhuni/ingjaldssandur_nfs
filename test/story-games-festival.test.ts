import assert from 'node:assert/strict'
import test from 'node:test'
import type { GameInput } from '../src/story-game-kit'
import { festivalGame } from '../src/story-games-festival'

const idle:GameInput={held:false,tap:false,steer:0,motion:true}

test('matching the picture takes the short toss, any other bag gives a second bounce',()=>{
  for(const hz of [30,60,120]) {
    const toss=(x:number)=>{
      const page=festivalGame('rubbish')
      page.update(1/hz,{...idle,tap:true,pointer:{x,y:350}})
      let frames=1
      while(page.score===0&&frames<2*hz) {
        page.update(1/hz,idle)
        frames++
      }
      assert.equal(page.score,1)
      for(let i=0;i<3*hz;i++)page.update(1/hz,idle)
      assert.equal(page.score,1,'another toss needs another press')
      return frames
    }
    const bottle=toss(480)
    assert.ok(toss(208)>bottle)
    assert.ok(toss(752)>bottle)
  }
})

test('Aron can compose a melody by touching any fret or choosing one with the stick',()=>{
  const guitar=festivalGame('bonfire')
  const notes=[429,541,653,765].map(x=>{
    guitar.update(1/60,{...idle,tap:true,pointer:{x,y:260}})
    return guitar.note
  })
  assert.deepEqual(notes,[0,2,4,5])
  const keyboard=festivalGame('bonfire')
  keyboard.update(1/60,{...idle,steer:-1})
  assert.equal(keyboard.score,0)
  keyboard.update(1/60,{...idle,tap:true})
  assert.equal(keyboard.note,notes.at(-1))
})

test('each start light waits for Aron and the fourth press waves the flag',()=>{
  const start=festivalGame('rally')
  for(let lamp=0;lamp<3;lamp++) {
    start.update(1/60,{...idle,tap:true})
    for(let i=0;i<360;i++)start.update(1/60,idle)
    assert.equal(start.score,lamp+1)
    assert.ok(start.score<start.total)
  }
  start.update(1/60,{...idle,tap:true})
  assert.equal(start.score,start.total)
})
