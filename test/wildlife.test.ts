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

/** Plays on until the next one is ready, and returns the seconds it took. */
function until(play:WildlifePlay,input:Drive,done=()=>play.ready,dt=.05) {
  let seconds=0
  while(!done()) {play.update(dt,input);seconds+=dt;assert.ok(seconds<120)}
  return seconds
}

for(const kind of ['fishing','birds'] as const) {
  test(kind+' lets the driver follow or steer; a press takes it at once, and never too early',()=>{
    for(const hz of [30,60,120])for(const manual of [false,true]) {
      const play=new WildlifePlay(kind,false,memory())
      const tick=(input:Drive)=>play.update(1/hz,input)
      tick(follow)
      assert.equal(play.phase,'intro')
      assert.equal(play.focus,0)
      play.advance()
      assert.equal(play.phase,'drive')
      for(let i=0;i<wildlifeCount;i++) {
        until(play,idle,()=>!play.leaving && play.index===i && play.time>0,1/hz)
        tick({...idle,item:true})
        assert.equal(play.count,i,'An early press never scores')
        play.advance()
        assert.equal(play.phase,'drive','Confirm cannot skip a task')
        let events=0
        for(let n=0;n<hz*30 && !play.ready;n++) {
          const delta=play.target-play.aim
          const steer=Math.abs(delta)>.06?Math.sign(delta):0
          if(tick(manual?{...idle,steer}:follow)==='ready')events++
        }
        assert.equal(events,1)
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

  test(kind+' ends with W held alone, and with no key at all',()=>{
    for(const input of [follow,idle]) {
      const play=new WildlifePlay(kind,false,memory())
      play.advance()
      const seconds=until(play,input,()=>play.phase==='outro')
      if(input===follow && kind==='birds')assert.ok(seconds>45 && seconds<62,seconds.toFixed(0)+' s')
      assert.equal(play.count,wildlifeCount)
    }
  })
}

test('a second after it stood still the picture is taken by itself, also with the shutter held from before',()=>{
  for(const kind of ['birds','fishing'] as const)for(const item of [false,true]) {
    const play=new WildlifePlay(kind,false,memory())
    play.advance()
    until(play,{...follow,item})
    assert.equal(play.count,0)
    const target=play.target
    for(let i=0;i<19;i++)assert.equal(play.update(.05,{...idle,item}),undefined)
    assert.equal(play.target,target)
    let caught=false
    for(let i=0;i<3;i++)caught||=play.update(.05,{...idle,item})==='caught'
    assert.ok(caught)
  }
})

test('a bird walks six seconds before anything is asked, and the next one comes in from outside the picture',()=>{
  const play=new WildlifePlay('birds',false,memory())
  play.advance()
  for(let i=0;i<3;i++) {
    const places=new Set<string>()
    let last=play.target
    for(let t=0;t<5.9;t+=.05) {
      play.update(.05,follow)
      assert.equal(play.focus,0)
      assert.ok(Math.abs(play.target-last)<.05,'it never jumps')
      last=play.target
      places.add(play.target.toFixed(1))
    }
    assert.ok(places.size>=4)
    if(i===2)break
    until(play,follow,()=>play.leaving)
    let out=0
    while(play.index===i) {out=Math.abs(play.target);play.update(.05,follow)}
    assert.ok(out>2.4)
    assert.ok(Math.abs(play.target)>2.4)
  }
})

test('an interrupted album and a fishing trip resume separately, including a final celebration',()=>{
  const store=memory()
  for(const kind of ['birds','fishing'] as const) {
    const play=new WildlifePlay(kind,true,store)
    play.advance()
    for(let i=0;i<wildlifeCount;i++) {
      until(play,follow)
      play.update(.1,{...idle,item:true})
      const resumed=new WildlifePlay(kind,true,store)
      assert.equal(resumed.count,i+1)
      assert.equal(resumed.phase,i===wildlifeCount-1?'outro':'drive')
      until(play,idle,()=>play.phase==='outro'||play.index===i+1)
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
    let caught=false
    for(let n=0;n<80&&!caught;n++)caught=play.update(.1,follow)==='caught'
    assert.ok(caught)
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
    for(let n=0;n<hz*20&&!play.ready;n++)play.update(1/hz,follow)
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
  for(let i=0;i<1200&&play.focus<.995;i++)play.update(1/60,follow)
  assert.equal(play.update(.05,left),'ready')
  play.update(.1,left)
  assert.equal(play.look,0)
  play.update(.05,idle)
  play.update(.05,{...idle,steer:.4})
  assert.equal(play.look,0)
  play.update(.05,right,()=>true)
  play.update(.05,right)
  assert.equal(play.look,0)
  play.update(.05,idle)
  play.update(.05,left)
  assert.equal(play.look,-1)
  for(let i=0;i<5;i++)play.update(.05,idle)
  assert.equal(play.look,-1)
  play.update(.05,right)
  assert.equal(play.look,1)
  assert.equal(play.update(.01,{...left,item:true}),'caught')
  assert.equal(play.look,1)
  assert.equal(new WildlifePlay('birds',true,store).look,0)
  until(play,idle,()=>play.index===1)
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
