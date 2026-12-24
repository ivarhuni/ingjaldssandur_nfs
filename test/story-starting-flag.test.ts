import assert from 'node:assert/strict'
import test from 'node:test'
import { Inputs } from '../src/input'
import { StoryControls } from '../src/story-controls'
import { StoryPage } from '../src/story-games'
import type { Drive } from '../src/types'

const idle:Drive={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,
  reset:false,item:false,shiftUp:false,shiftDown:false}
const tap={...idle,item:true}
const dt=1/60

function ready(motion=true,steer=0) {
  const notes:number[]=[]
  const game=new StoryPage('rally',motion,hz=>notes.push(hz))
  for(let i=0;i<3;i++)game.update(dt,{...tap,steer})
  assert.equal(game.play.score,3)
  return {game,notes}
}

test('a fresh flick in either direction starts the race once, even without animation',()=>{
  for(const motion of [true,false])for(const steer of [-1,1]) {
    const {game,notes}=ready(motion)
    game.update(dt,{...idle,steer:steer*.25})
    assert.equal(game.won,false)
    game.update(dt,{...idle,steer})
    assert.equal(game.won,true)
    for(let i=0;i<60;i++)game.update(dt,tap)
    assert.deepEqual(notes,[493.88,493.88,493.88,783.99])
  }
})

test('a stick held during the lamps must centre or reverse before it can wave',()=>{
  for(const reverse of [true,false]) {
    const {game}=ready(true,1)
    for(let i=0;i<180;i++)game.update(dt,{...idle,steer:1})
    assert.equal(game.play.score,3)
    if(!reverse)game.update(dt,idle)
    game.update(dt,{...idle,steer:reverse?-1:1})
    assert.equal(game.won,true)
  }
})

test('the flag waits for a swipe anywhere, including after a long pause at green',()=>{
  for(const [x,y] of [[640,155],[808,155],[720,245]]) {
    const {game}=ready()
    for(let i=0;i<180;i++)game.update(dt,idle)
    game.press({x:720,y:155})
    game.update(dt,idle)
    game.move({x:726,y:150})
    game.update(dt,idle)
    assert.equal(game.won,false)
    game.move({x,y})
    game.update(dt,idle)
    assert.equal(game.won,true)
  }
})

test('a swipe can continue from the third lamp, releasing that lamp alone cannot start',()=>{
  for(const swipe of [true,false]) {
    const game=new StoryPage('rally',true)
    game.update(dt,tap)
    game.update(dt,tap)
    game.press({x:481,y:88})
    game.update(dt,idle)
    if(swipe)game.move({x:620,y:128})
    else game.release()
    game.update(dt,idle)
    assert.equal(game.won,swipe)
  }
})

test('four taps, a quick touch, a press then release and a stationary hold all work',()=>{
  for(const mode of ['key','quick','release','hold']) {
    const {game}=ready()
    if(mode==='key')game.update(dt,tap)
    else {
      game.press({x:750,y:141})
      if(mode==='release')game.update(dt,idle)
      if(mode!=='hold')game.release()
      game.update(dt,idle)
      if(mode==='hold')for(let i=0;i<150;i++)game.update(dt,idle)
    }
    assert.equal(game.won,true,mode)
  }
})

test('two players can light the lamps and wave with the arrow key despite a carried pedal',()=>{
  const host=Object.assign(new EventTarget(),{
    navigator:{getGamepads:()=>[]},localStorage:{getItem:()=>null},
  }) as unknown as Window
  const input=new Inputs(host)
  const crew=new StoryControls(input,'aron',true)
  const game=new StoryPage('rally',true)
  const key=(code:string,down=true)=>host.dispatchEvent(
    Object.assign(new Event(down?'keydown':'keyup',{cancelable:true}),{code,repeat:false}))
  const frame=(page=true)=>{
    input.poll()
    input.actions(true)
    const {drive}=crew.frame(input.drive(),true,false,page)
    if(page)game.update(dt,drive)
  }
  key('KeyW')
  key('ArrowLeft')
  frame(false)
  for(let i=0;i*dt<.9;i++)frame()
  assert.equal(game.play.score,0,'a carried pedal waits a second')
  for(let i=0;i<3;i++) {
    key('KeyV');frame();key('KeyV',false);frame()
  }
  for(let i=0;i*dt<.3;i++)frame()
  assert.equal(game.play.score,3)
  key('ArrowLeft',false)
  key('ArrowRight')
  frame()
  assert.equal(game.won,true)
  crew.dispose()
})

test('the Mazda accelerates behind the flag, clears the page during the cheer and stays still with motion off',t=>{
  const original=globalThis.Path2D
  Object.assign(globalThis,{Path2D:class {}})
  t.after(()=>{
    if(original)globalThis.Path2D=original
    else Reflect.deleteProperty(globalThis,'Path2D')
  })
  function frame(game:StoryPage) {
    let car:number|undefined,flag=false
    const gradient=()=>({addColorStop(){}})
    const pen=new Proxy({
      createLinearGradient:gradient,createRadialGradient:gradient,
      translate(x:number,y:number) {
        if(y===406) {
          assert.equal(flag,false,'the flag must paint in front of the car')
          car=x
        }
        if(y===383)flag=true
      },
    },{get:(obj,key)=>Reflect.get(obj,key)??(()=>{})})
    game.play.draw(pen as unknown as CanvasRenderingContext2D,game.time,game.motion)
    assert.ok(flag)
    return car
  }
  for(const motion of [true,false]) {
    const {game}=ready(motion)
    const start=frame(game)!
    assert.ok(start<100)
    game.update(.5,idle)
    assert.equal(frame(game),start)
    game.update(dt,tap)
    assert.equal(frame(game),start)
    game.update(.4,idle)
    const first=frame(game)!
    game.update(.4,idle)
    const second=frame(game)!
    if(motion) {
      assert.ok(first>start)
      assert.ok(second-first>first-start)
      assert.ok(second<851&&second+594>851,'the car passes behind the mast')
    } else assert.deepEqual([first,second],[start,start])
    assert.equal(game.update(.4,idle),false)
    assert.equal(frame(game),motion?undefined:start)
    assert.equal(game.update(.3,idle),true)
  }
})
