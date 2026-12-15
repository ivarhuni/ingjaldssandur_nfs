import assert from 'node:assert/strict'
import test from 'node:test'
import type { Drive } from '../src/types'
import { WildlifePlay, wildlifeCount } from '../src/wildlife-play'
import { visitors } from '../src/wildlife-models'

const idle:Drive={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,reset:false,shiftUp:false,shiftDown:false}
const follow={...idle,throttle:1}
function memory() {
  const data=new Map<string,string>()
  return {
    getItem:(key:string)=>data.get(key)??null,
    setItem:(key:string,text:string)=>{data.set(key,text)},
    removeItem:(key:string)=>{data.delete(key)},
  }
}

for(const kind of ['fishing','birds'] as const) {
  test(kind+' lets the driver follow or steer and the helper wait as long as needed',()=>{
    for(const hz of [30,60,120])for(const manual of [false,true]) {
      const play=new WildlifePlay(kind,false)
      const tick=(input:Drive)=>play.update(1/hz,input)
      tick(follow)
      assert.equal(play.phase,'intro')
      assert.equal(play.focus,0)
      play.advance()
      assert.equal(play.phase,'drive')
      for(let i=0;i<wildlifeCount;i++) {
        tick({...idle,item:true})
        assert.equal(play.count,i,'An early press never scores')
        play.advance()
        assert.equal(play.phase,'drive','Confirm cannot skip a task')
        let events=0
        for(let n=0;n<hz*8 && !play.ready;n++) {
          const delta=play.target-play.aim
          const steer=Math.abs(delta)>.06?Math.sign(delta):0
          if(tick(manual?{...idle,steer}:follow)==='ready')events++
        }
        assert.equal(events,1)
        const target=play.target
        for(let n=0;n<hz*12;n++)tick(idle)
        assert.equal(play.target,target)
        assert.equal(play.ready,true)
        assert.equal(tick({...idle,item:true}),'caught')
        assert.equal(play.count,i+1)
        for(let n=0;n<hz*2;n++)tick({...follow,item:true})
        assert.equal(play.count,i+1)
      }
      assert.equal(play.phase,'outro')
      play.advance()
      play.advance()
      assert.equal(play.phase,'done')
    }
  })
}

test('an item held before focus cannot snap a picture or reel in automatically',()=>{
  for(const kind of ['birds','fishing'] as const) {
    const play=new WildlifePlay(kind,false)
    play.advance()
    for(let i=0;i<100;i++)play.update(.1,{...follow,item:true})
    assert.equal(play.ready,true)
    assert.equal(play.count,0)
    play.update(.1,idle)
    assert.equal(play.update(.1,{...idle,item:true}),'caught')
  }
})

test('an interrupted album and a fishing trip resume separately, including a final celebration',()=>{
  const store=memory()
  for(const kind of ['birds','fishing'] as const) {
    const play=new WildlifePlay(kind,true,store)
    play.advance()
    for(let i=0;i<wildlifeCount;i++) {
      for(let n=0;n<70&&!play.ready;n++)play.update(.1,follow)
      play.update(.1,{...idle,item:true})
      const resumed=new WildlifePlay(kind,true,store)
      assert.equal(resumed.count,i+1)
      assert.equal(resumed.phase,i===wildlifeCount-1?'outro':'drive')
      for(let n=0;n<21;n++)play.update(.1,idle)
    }
  }
  assert.equal(new WildlifePlay('birds',false,store).count,0)
  const returnToRiver=new WildlifePlay('fishing',true,store)
  assert.equal(returnToRiver.phase,'outro')
  returnToRiver.advance()
  assert.equal(new WildlifePlay('fishing',true,store).phase,'intro')
})

test('missing and damaged wildlife saves cannot block a new trip',()=>{
  const denied=()=>{throw new Error('storage unavailable')}
  for(const getItem of [denied,()=>'-1',()=>'0.1',()=>'4',()=>'hello']) {
    const play=new WildlifePlay('fishing',true,{getItem,setItem:denied,removeItem:denied})
    assert.equal(play.phase,'intro')
    play.advance()
    for(let n=0;n<60;n++)play.update(.1,follow)
    assert.equal(play.update(.1,{...idle,item:true}),'caught')
  }
})

test('only small in-game prints survive interruption, and only until a retry or finish',()=>{
  const store=memory()
  const key='sandur.wildlife.v1.birds'
  const photo='data:image/jpeg;base64,YWJj'
  store.setItem(key,'1')
  const play=new WildlifePlay('birds',true,store)
  assert.equal(play.print(1,photo),undefined,'An unearned print')
  assert.equal(play.print(0,'data:text/plain;base64,YWJj'),undefined)
  assert.equal(play.print(0,photo+'x'.repeat(96001)),undefined)
  assert.equal(play.print(0,photo),photo)
  assert.equal(new WildlifePlay('birds',true,store).print(0),photo)
  new WildlifePlay('birds',false,store)
  assert.equal(store.getItem(key+'.0'),null)
  store.setItem(key,'3')
  const complete=new WildlifePlay('birds',true,store)
  complete.print(2,photo)
  complete.advance()
  assert.equal(store.getItem(key+'.2'),null)
})

test('the first shutter edge always wins, including when the steering changes on that tick',()=>{
  for(const hz of [30,60,120])for(const motion of [false,true]) {
    const play=new WildlifePlay('birds',false,memory())
    play.motion=motion
    play.advance()
    for(let n=0;n<hz*5&&!play.ready;n++)play.update(1/hz,follow)
    assert.ok(play.ready)
    assert.equal(play.update(1/hz,{...idle,steer:1,item:true}),'caught')
    assert.equal(play.look,0)
    assert.equal(play.count,1)
  }
})

test('only fresh steering after focus poses birds, with no steering or shutter hold leaking through',()=>{
  const store=memory()
  const play=new WildlifePlay('birds',false,store)
  play.motion=false
  play.advance()
  const left={...idle,steer:-1},right={...idle,steer:1}
  for(let i=0;i<300&&play.focus<.95;i++)play.update(1/60,follow)
  assert.equal(play.update(.05,left),'ready')
  play.update(.1,left)
  assert.equal(play.look,0)
  play.update(.1,idle)
  play.update(.1,{...idle,steer:.4})
  assert.equal(play.look,0)
  play.update(.1,right,()=>true)
  play.update(.1,right)
  assert.equal(play.look,0)
  play.update(.1,idle)
  play.update(.1,left)
  assert.equal(play.look,-1)
  for(let i=0;i<600;i++)play.update(.1,idle)
  assert.equal(play.look,-1)
  play.update(.1,right)
  assert.equal(play.look,1)
  assert.equal(play.update(.01,{...left,item:true}),'caught')
  assert.equal(play.look,1)
  assert.equal(new WildlifePlay('birds',true,store).look,0)
  for(let i=0;i<20;i++)play.update(.1,idle)
  assert.equal(play.index,1)
  assert.equal(play.look,0)
})

test('fishing never asks for a photo pose or reads the held shutter',()=>{
  const play=new WildlifePlay('fishing',false,memory())
  play.advance()
  const unexpected=()=>{throw Error('unexpected shutter read')}
  for(let i=0;i<300&&!play.ready;i++)play.update(1/60,follow,unexpected)
  assert.ok(play.ready)
  play.update(.1,{...idle,steer:-1},unexpected)
  assert.equal(play.look,0)
  assert.equal(play.update(.01,{...idle,item:true},unexpected),'caught')
})

test('the left-facing gull mirrors the pose, and untouched birds keep their idle head angles',()=>{
  for(const [i,bird] of visitors(true).entries()) {
    const head=bird.root.getObjectByName('Head')!.rotation
    const body=bird.root.getObjectByName('Plumage')!.rotation
    const facing=i===1?-1:1
    bird.pose(1,0,0)
    assert.equal(head.z,.075*Math.sin(3.7))
    assert.equal(head.y,-.2+.23*Math.sin(1.7))
    bird.pose(1,0,0,facing)
    assert.equal(head.y,.12*facing)
    assert.equal(head.z,.16)
    const start=body.z
    bird.pose(2,0,0,-facing,.5)
    assert.notEqual(body.z,start)
    assert.equal(head.z,0)
    bird.pose(2,0,0,-facing)
    assert.equal(head.y,-.76*facing)
    assert.equal(head.z,-.16)
  }
})
