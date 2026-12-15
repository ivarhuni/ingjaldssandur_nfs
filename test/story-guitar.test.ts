import assert from 'node:assert/strict'
import test from 'node:test'
import { StoryPage } from '../src/story-games'
import type { Drive } from '../src/types'

const idle:Drive={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,
  reset:false,item:false,shiftUp:false,shiftDown:false}
const tap={...idle,item:true}

function guitar(motion=true) {
  const notes:number[]=[]
  const game=new StoryPage('bonfire',motion,hz=>notes.push(hz))
  return {game,notes}
}

test('Kolla answers a strum on any returning beat without taking a turn',()=>{
  for(const hz of [10,30,60,120]) {
    const {game,notes}=guitar()
    const frames=(seconds:number)=>{
      for(let i=0;i<Math.round(seconds*hz);i++)game.update(1/hz,idle)
    }
    frames(3)
    assert.deepEqual(notes,[])
    game.update(1/hz,tap)
    frames(.4)
    assert.deepEqual(notes,[392])
    frames(.1)
    assert.deepEqual(notes,[392,587.33])
    frames(2.7-.5-1/hz)
    assert.equal(game.play.score,1)
    game.press({x:765,y:240})
    game.release()
    game.update(1/hz,idle)
    frames(2)
    assert.deepEqual(notes,[392,587.33,659.26,493.88])
    assert.equal(game.play.score,2)
  }
})

test('a free strum plays immediately, and timing the next one brings Kolla back in',()=>{
  const {game,notes}=guitar()
  game.update(.01,tap)
  // The new note takes priority over the previous bell in this frame.
  for(let i=1;i<=45;i++)game.update(.01,i===45?tap:idle)
  for(let i=1;i<=90;i++)game.update(.01,i===90?tap:idle)
  assert.deepEqual(notes,[392,493.88,587.33])
  for(let i=0;i<60;i++)game.update(.01,idle)
  assert.deepEqual(notes,[392,493.88,587.33,783.99])
  assert.equal(game.play.score,3)
})

test('the star rests for half a second and a stationary star always counts',()=>{
  for(const frames of [64,65,90,115,116]) {
    for(const motion of [true,false]) {
      const {game,notes}=guitar(motion)
      game.update(.01,tap)
      for(let i=1;i<=frames+50;i++)game.update(.01,i===frames?tap:idle)
      assert.equal(game.play.score,2)
      const reply=!motion||frames>=65&&frames<=115
      assert.deepEqual(notes,reply?[392,587.33,493.88,659.26]:[392,587.33,493.88])
    }
  }
})

test('hold plays eight notes with seven replies, rapid tapping can finish the same tune',()=>{
  for(const motion of [true,false]) {
    for(const hz of [10,30,60,120]) {
      const {game,notes}=guitar(motion)
      for(let i=0;i<8*hz;i++)game.update(1/hz,{...idle,throttle:1})
      assert.equal(game.won,true)
      assert.deepEqual(notes,[392,587.33,493.88,659.26,587.33,783.99,493.88,659.26,
        659.26,493.88,587.33,783.99,493.88,659.26,392])

      const retry=guitar(motion)
      for(let i=0;i<3*hz&&!retry.game.won;i++)retry.game.update(1/hz,tap)
      assert.equal(retry.game.won,true)
      assert.deepEqual(retry.notes,[392,493.88,587.33,493.88,659.26,587.33,493.88,392])
    }
  }
})

test('a burst of taps remembers only one early strum and a deliberate fret plays straight away',()=>{
  const {game,notes}=guitar()
  for(let i=0;i<8;i++)game.update(.01,tap)
  assert.equal(game.play.score,1)
  for(let i=0;i<22;i++)game.update(.01,idle)
  assert.equal(game.play.score,1)
  game.update(.01,idle)
  assert.equal(game.play.score,2)
  for(let i=0;i<120;i++)game.update(.01,idle)
  assert.deepEqual(notes,[392,493.88])
  game.update(.01,tap)
  game.update(.01,tap)
  game.press({x:765,y:255})
  game.release()
  game.update(.01,idle)
  assert.deepEqual(notes.slice(-2),[587.33,659.26])
  for(let i=0;i<60;i++)game.update(.01,idle)
  assert.equal(game.play.score,4,'the chosen note used the waiting strum')
})

test('holding the first fret follows every highlighted note',()=>{
  for(const hz of [10,30,60,120]) {
    const {game,notes}=guitar()
    const melody:number[]=[]
    game.press({x:429,y:255})
    for(let i=0;i<8*hz;i++) {
      const before=game.play.score
      game.update(1/hz,idle)
      if(before!==game.play.score)melody.push(notes.at(-1)!)
    }
    assert.deepEqual(melody,[392,493.88,587.33,493.88,659.26,587.33,493.88,392])
  }
})

test('a slide chooses the next note once, and a fresh tap can repeat a fret',()=>{
  const {game,notes}=guitar()
  game.press({x:429,y:255})
  game.update(.1,idle)
  game.move({x:765,y:255})
  for(let i=0;i<8;i++)game.update(.1,idle)
  assert.equal(game.play.score,1)
  game.update(.1,idle)
  assert.equal(notes.at(-1),659.26)
  game.move({x:766,y:255})
  for(let i=0;i<9;i++)game.update(.1,idle)
  assert.equal(notes.at(-1),587.33)
  game.release()
  for(let i=0;i<2;i++) {
    game.press({x:765,y:255})
    game.release()
    game.update(.1,idle)
    assert.equal(notes.at(-1),659.26)
  }
})

test('a partner can steer and strum over a held touch and reverse without centring',()=>{
  const {game,notes}=guitar()
  game.press({x:429,y:255})
  game.update(.01,idle)
  game.update(.01,{...idle,steer:1})
  game.update(.01,{...tap,steer:1})
  game.update(.01,{...tap,steer:-1})
  assert.deepEqual(notes,[392,587.33,493.88])
})

test('a partner can pick the next automatic strum while a finger rests on a fret',()=>{
  const {game,notes}=guitar()
  game.press({x:429,y:255})
  game.update(.1,idle)
  game.update(.1,{...idle,steer:1})
  for(let i=0;i<8;i++)game.update(.1,idle)
  assert.equal(game.play.score,2)
  assert.equal(notes.at(-1),587.33)
})

test('the guiding star stays gold in flight and every strum earns a gold sky note',t=>{
  const original=globalThis.Path2D
  Object.assign(globalThis,{Path2D:class {}})
  t.after(()=>{
    if(original)globalThis.Path2D=original
    else Reflect.deleteProperty(globalThis,'Path2D')
  })

  // Record full-size gold stars and the landing ring, ignoring little glints.
  function picture(game:StoryPage) {
    const stars:number[]=[]
    let xs:number[]=[],point=0,top=0,ring=0,pulse=false
    const gradient=()=>({addColorStop(){}})
    const c=new Proxy({
      fillStyle:'',strokeStyle:'',globalAlpha:1,
      createLinearGradient:gradient,createRadialGradient:gradient,
      beginPath(){xs=[];ring=0},
      lineTo(x:number,y:number){if(!xs.length)point=y;xs.push(x)},
      ellipse(_x:number,_y:number,rx:number){ring=rx},
      fill(path?:Path2D){
        if(path||xs.length!==10||this.fillStyle!=='#ffcd4c')return
        const width=Math.max(...xs)-Math.min(...xs)
        if(width>35)stars.push(Math.round(width))
        if(width>35&&width<50)top=point
      },
      stroke(){if(ring>35&&this.strokeStyle==='#ffcd4c')pulse=true},
    },{get:(obj,key)=>Reflect.get(obj,key)??(()=>{})})
    game.play.draw(c as unknown as CanvasRenderingContext2D,game.time,game.motion)
    return {stars,pulse,top}
  }

  const {game}=guitar()
  game.update(.01,tap)
  for(let i=0;i<45;i++)game.update(.01,idle)
  const high=picture(game)
  for(let i=0;i<20;i++)game.update(.01,idle)
  const landed=picture(game)
  for(let i=0;i<25;i++)game.update(.01,idle)
  const low=picture(game)
  for(let i=0;i<25;i++)game.update(.01,idle)
  const resting=picture(game)
  assert.equal(high.stars.length,2)
  assert.deepEqual(high.stars,low.stars)
  assert.equal(high.pulse,false)
  assert.equal(low.pulse,true)
  assert.ok(high.top<low.top)
  assert.equal(landed.top,low.top)
  assert.equal(resting.top,low.top)
  for(let i=0;i<7;i++)game.update(.32,tap)
  assert.equal(picture(game).stars.length,8)
})
