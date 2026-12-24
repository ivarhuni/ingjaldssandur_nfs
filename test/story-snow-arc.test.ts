import assert from 'node:assert/strict'
import test from 'node:test'
import { StoryPage } from '../src/story-games'
import type { Drive } from '../src/types'

const idle:Drive={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,
  reset:false,item:false,shiftUp:false,shiftDown:false}
const rates=[10,30,60,120]
const gold=659.26

function ride(hz:number,motion:boolean,kind:'hold'|'tap'|'lean'|'swipe'|'away'|'still'|'carried'){
  const notes:number[]=[]
  const page=new StoryPage('snowmobile',motion,hz=>notes.push(hz))
  const tick=(withInput:Partial<Drive>)=>page.update(1/hz,{...idle,...withInput})
  for(let n=0;n<hz;n++)tick({steer:1})
  assert.deepEqual(notes,[])
  const touch=kind==='swipe'||kind==='away'||kind==='still'
  for(let jump=0;jump<5;jump++){
    if(touch)page.press({x:kind==='away'?80:780,y:230})
    for(let i=0;i<3*hz&&page.play.score===jump;i++){
      const now=i/hz>=.4
      if(touch&&now&&kind!=='still')page.move({x:kind==='away'?50:330,y:157})
      tick({throttle:touch?0:1,
        item:kind==='tap'&&now&&i/hz<.4+1/hz,
        steer:kind==='carried'?1:kind==='lean'&&now?(jump%2?1:-1):0})
    }
    page.release()
    assert.equal(page.play.score,jump+1)
  }
  assert.ok(page.won)
  const last=notes.length
  for(let n=0;n<hz;n++)assert.equal(tick({throttle:1,item:true}),false)
  assert.equal(notes.length,last)
  return notes
}

test('each snow jump can light the sky once by button, fresh lean or a swipe crossing the flake',()=>{
  for(const hz of rates)for(const motion of [false,true]){
    const hold=ride(hz,motion,'hold')
    for(const play of ['tap','lean','swipe'] as const){
      const notes=ride(hz,motion,play)
      assert.deepEqual(notes.filter(n=>n!==gold),hold.filter(n=>n!==gold))
      assert.equal(notes.length,hold.length+5,play+' '+hz+' motion '+motion)
    }
  }
})

test('carried steering, a resting finger and unrelated swipes preserve every assisted flake',()=>{
  for(const hz of rates)for(const motion of [false,true]){
    const hold=ride(hz,motion,'hold')
    // One and the same soft note a jump, at its landing.
    assert.deepEqual(hold,Array(5).fill(587.33))
    for(const play of ['carried','still','away'] as const)assert.deepEqual(ride(hz,motion,play),hold)
  }
})

test('midair bonus taps after the crest score once and never launch the next jump',()=>{
  for(const hz of rates)for(const motion of [false,true]){
    const notes:number[]=[]
    const page=new StoryPage('snowmobile',motion,n=>notes.push(n))
    const tick=(item=false)=>page.update(1/hz,{...idle,item})
    tick(true)
    // Past the crest, and before the star is out of reach at .72 of the jump.
    for(let i=0;i<.5*hz;i++)tick()
    assert.deepEqual(notes,[])
    tick(true)
    assert.deepEqual(notes,[gold])
    for(let i=0;i<4*hz;i++)tick(i<.14*hz)
    assert.deepEqual(notes,[gold,587.33])
    assert.equal(page.play.score,1)
    tick(true)
    for(let i=0;i<2*hz;i++)tick()
    assert.equal(page.play.score,2)
  }
})
