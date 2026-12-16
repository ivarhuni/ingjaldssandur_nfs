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

test('a third quick call reaches the next ewe and keeps the earned flower and chime',()=>{
  for(const hz of [30,60,120]){
    const game=flockGame('sheep')
    const notes:number[]=[]
    for(let tick=0;tick<5*hz;tick++){
      // All three taps land while the flower is closed. A fourth on a
      // different sheep cannot replace either of the two waiting calls.
      const extra=tick===hz+Math.round(hz*.3)
      const tap=extra || [hz,1.1*hz,1.2*hz].some(at=>tick===Math.round(at))
      game.note=undefined
      game.update(1/hz,{...idle,tap,pointer:extra?{x:775,y:200}:undefined})
      if(game.note!==undefined)notes.push(game.note)
    }
    assert.equal(game.score,1)
    assert.deepEqual(notes,[0,2,4,2],hz+' Hz')
    // The middle ewe is already on her stone and now needs only one call.
    for(let i=0;i<hz*2;i++)game.update(1/hz,{...idle,tap:!i,pointer:{x:480,y:200}})
    assert.equal(game.score,2)
  }
})

test('a helper tapping a closed bud twice is judged on the visible side both times',()=>{
  const {frame,wait,notes}=crossing()
  wait(60)
  frame({tap:true})
  for(let i=0;i<2;i++){
    wait(3)
    frame({tap:true,pointer:{x:575,y:260}})
  }
  wait(180)
  assert.deepEqual(notes,[0,4,0,4])
})

test('a helper can reserve both jumps for a neighbour during one held jump',()=>{
  for(const motion of [true,false]){
    const game=flockGame('sheep')
    const notes:number[]=[]
    for(let i=0;i<180;i++){
      game.note=undefined
      game.update(1/60,{...idle,motion,held:i<12,tap:i===4||i===8,
        pointer:i===4||i===8?{x:775,y:220}:undefined})
      if(game.note!==undefined)notes.push(game.note)
    }
    assert.deepEqual(notes,[0,6,0,6])
    assert.equal(game.score,1)
    for(let i=0;i<440;i++)game.update(1/60,{...idle,motion,held:true})
    assert.equal(game.score,3)
  }
})

test('the amber rings show who answers each helper tap before the first jump lands',t=>{
  const original=globalThis.Path2D
  Object.assign(globalThis,{Path2D:class {}})
  t.after(()=>{
    if(original)globalThis.Path2D=original
    else Reflect.deleteProperty(globalThis,'Path2D')
  })
  for(const motion of [true,false]){
    const {game,frame}=crossing()
    const rings=()=>{
      const slots:number[][]=[]
      let spot:number[]=[]
      const gradient=()=>({addColorStop(){}})
      const pen=new Proxy({
        createLinearGradient:gradient,createRadialGradient:gradient,fillStyle:'',
        ellipse(x:number,y:number){spot=[x,y]},
        fill(){if(this.fillStyle==='#ffca48a6')slots.push(spot)},
      },{get:(obj,key)=>Reflect.get(obj,key)??(()=>{})})
      game.draw(pen as unknown as CanvasRenderingContext2D,.2,motion)
      return slots
    }
    frame({motion,held:true})
    assert.deepEqual(rings(),[])
    frame({motion,tap:true})
    assert.deepEqual(rings(),[[185,412]])
    frame({motion,tap:true})
    assert.deepEqual(rings(),[[185,412],[480,300]])
    frame({motion,tap:true,steer:-1})
    assert.deepEqual(rings(),[[185,412],[480,300]],'a full queue cannot promise another landing')
    for(let i=0;i<180;i++)frame({motion})
    assert.deepEqual(rings(),[])
  }
})
