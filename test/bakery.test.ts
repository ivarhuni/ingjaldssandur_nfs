import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BakePlay, readBake, readKeepsake, recipe, fills, stampIds, FEAST, type BakeInput } from '../src/bakery-play'
import { BakeVoice, bakeryLines, bakeryVoiceId, cueIndex } from '../src/bakery-voice'
import { activity, barn } from '../src/bakery-art'
import { StoryVoice } from '../src/story-voice'

const idle:BakeInput={steer:0,throttle:0}
const quick=(_index:number)=>.5
const dt=1/60

function run(play:BakePlay,seconds:number,input:BakeInput|((t:number)=>BakeInput)=idle) {
  for(let t=0;t<seconds;t+=dt)play.tick(dt,typeof input==='function'?input(t):input)
}
function until(play:BakePlay,done:()=>boolean,input:BakeInput|((t:number)=>BakeInput)=idle,limit=600) {
  let t=0
  for(;t<limit&&!done();t+=dt)play.tick(dt,typeof input==='function'?input(t):input)
  assert.ok(done(),'timed out after '+limit+' s at '+play.page.step+' '+play.mode+' '+play.page.beats)
  return t
}
function inside(durations:(index:number)=>number=quick) {
  const play=new BakePlay(false,durations)
  until(play,()=>play.phase==='drive')
  return play
}
function live(play:BakePlay,step:string,input:BakeInput=idle) {
  until(play,()=>play.page.step===step&&play.mode==='live',input)
}
const tap=(every:number,input:BakeInput)=>(t:number)=>(t%every)<dt?input:idle
const pedalTaps=(t:number)=>({steer:0,throttle:(t%.6)<.2?1:0})
const itemTaps=tap(.7,{...idle,item:true})

function withStorage(fn:(raw:{value:string|null,keys:Map<string,string>})=>void) {
  const original=Object.getOwnPropertyDescriptor(globalThis,'window')
  const keys=new Map<string,string>()
  const box={value:null as string|null,keys}
  const localStorage={
    getItem:(k:string)=>keys.get(k)??null,
    setItem:(k:string,v:string)=>{keys.set(k,v)},
    removeItem:(k:string)=>{keys.delete(k)},
  }
  Object.defineProperty(globalThis,'window',{configurable:true,value:{localStorage}})
  try {fn(box)} finally {
    if(original)Object.defineProperty(globalThis,'window',original)
    else Reflect.deleteProperty(globalThis,'window')
  }
}

test('T1 seven stations, each filled by its hero verb two half beats at a time',()=>{
  assert.deepEqual([...recipe],['pour','mix','knead','shape','rise','bake','share'])
  assert.deepEqual(fills,{pour:6,mix:16,knead:16,shape:12,rise:16,bake:10,share:6})
  assert.match(barn(),/bk-room/)
  const play=inside()
  live(play,'pour')
  assert.ok(activity(play).includes('<'))
  run(play,1.25,{...idle,throttle:1})
  assert.equal(play.page.beats,2)
  until(play,()=>play.page.beats===6,{...idle,throttle:1})
  live(play,'mix')
  for(let sweep=0;sweep<8;sweep++) {
    const before:number=play.page.beats
    run(play,.55,{...idle,steer:sweep%2?1:-1})
    assert.equal(play.page.beats,before+2,'sweep '+sweep)
  }
  live(play,'knead')
  for(let slap=0;slap<8;slap++) {
    play.tick(dt,{...idle,item:true})
    assert.equal(play.page.beats,2*slap+2)
    run(play,.6)
  }
  live(play,'shape')
  for(let bun=0;bun<6;bun++) {
    play.tick(dt,{...idle,item:true})
    assert.equal(play.page.beats,2*bun+2)
    run(play,.92)
  }
  assert.equal(play.page.stamps.length,6)
  live(play,'rise')
  run(play,1.05,{...idle,throttle:1})
  assert.equal(play.page.beats,2)
  until(play,()=>play.page.beats===16,{...idle,throttle:1})
  live(play,'bake')
  for(let notch=1;notch<=5;notch++) {
    play.tick(dt,{...idle,throttle:1})
    assert.equal(play.notches,notch)
    run(play,1.02)
  }
  until(play,()=>play.mode==='bell')
  play.tick(dt,{...idle,item:true})
  assert.equal(play.mode,'burst')
  live(play,'share')
  for(let bun=1;bun<=3;bun++) {
    play.tick(dt,{...idle,item:true})
    assert.equal(play.handed,bun)
    run(play,2.55)
  }
  assert.equal(play.phase,'outro')
})

test('T2 the chosen stamp stays chosen: steer left, let go, press, and steering never stamps',()=>{
  const play=inside()
  until(play,()=>play.page.step==='shape'&&play.mode==='live',itemTaps)
  run(play,1)
  assert.equal(stampIds[play.stamp],'car')
  play.tick(dt,{...idle,steer:-1})
  run(play,.3,{...idle,steer:-1})
  assert.equal(stampIds[play.stamp],'heart')
  run(play,.5)
  assert.equal(stampIds[play.stamp],'heart')
  play.tick(dt,{...idle,item:true})
  assert.deepEqual(play.page.stamps,['heart'])
  // Held steering steps every half second and wraps; it never stamps.
  run(play,.7,{...idle,steer:1})
  assert.equal(stampIds[play.stamp],'tractor')
  run(play,4,t=>({...idle,steer:Math.sin(t*9)}))
  assert.deepEqual(play.page.stamps,['heart'])
  run(play,1)
  play.pick(2)
  play.tick(dt,idle)
  assert.deepEqual(play.page.stamps,['heart','sheep'])
})

test('T3 a held pedal stamps no sooner than 2 s and waits for two hints at the bell and the plates',()=>{
  const play=inside()
  until(play,()=>play.page.step==='shape'&&play.mode==='lead',itemTaps)
  const held={...idle,throttle:1}
  until(play,()=>play.mode==='live',held)
  run(play,1.95,held)
  assert.equal(play.page.stamps.length,0)
  run(play,.1,held)
  assert.equal(play.page.stamps.length,1)
  until(play,()=>play.mode==='bell',held)
  const bell=cueIndex('bell')
  let rang=0
  for(let t=0;play.mode==='bell';t+=dt) {
    play.tick(dt,held)
    if(play.mode!=='bell')rang=t
    assert.ok(t<30)
  }
  assert.equal(play.bellSaid,2)
  assert.ok(rang>6+.5,'the second bell line played to its end first, rang at '+rang.toFixed(2))
  assert.ok(play.voice.index!==bell)
  live(play,'share',held)
  let hints=0
  for(let t=0;play.handed===0;t+=dt) {
    play.tick(dt,held)
    if(play.events.some(e=>e.kind==='hint'))hints++
    assert.ok(t<30)
  }
  assert.ok(hints>=2,'handed after '+hints+' hints')
})

test('T4 fresh pedal presses, item presses or a held pedal each finish; steering alone only chooses stamps',()=>{
  for(const input of [pedalTaps,itemTaps,{...idle,throttle:1}]) {
    const play=inside()
    until(play,()=>play.phase==='done',input,900)
    assert.equal(play.page.stamps.length,6)
  }
  const play=inside()
  const swing=(t:number)=>({...idle,steer:Math.floor(t/.7)%2?1:-1})
  until(play,()=>play.page.step==='shape'&&play.mode==='live',swing)
  run(play,15,swing)
  assert.equal(play.page.stamps.length,0)
  assert.ok(play.events.length>=0)
  until(play,()=>play.phase==='done',swing,900)
})

test('T5 with no input nothing moves for 16 s, then one half beat every 6 s; the bell and plates wait',()=>{
  const play=inside()
  live(play,'pour')
  run(play,15.9)
  assert.equal(play.page.beats,0)
  run(play,.2)
  assert.equal(play.page.beats,1)
  run(play,5.85)
  assert.equal(play.page.beats,1)
  run(play,.2)
  assert.equal(play.page.beats,2)
  let last=0
  until(play,()=>{
    const progress=recipe.indexOf(play.page.step)*100+play.page.beats
    assert.ok(progress>=last)
    last=progress
    return play.mode==='bell'
  },idle,900)
  run(play,60)
  assert.equal(play.mode,'bell')
  play.tick(dt,{...idle,item:true})
  live(play,'share')
  run(play,60)
  assert.equal(play.handed,0)
  play.tick(dt,{...idle,item:true})
  assert.equal(play.handed,1)
})

test('T6 a station filled early closes only after its instruction',()=>{
  const go=cueIndex('pour-go')
  const play=inside(index=>index===go?5:.5)
  live(play,'pour')
  for(let i=0;i<6;i++)run(play,.1,tap(1,{...idle,item:true}))
  run(play,2.2)
  assert.equal(play.page.beats,6)
  assert.equal(play.mode,'live')
  until(play,()=>play.mode==='show')
  assert.ok(play.voice.heard.has(go))
})

test('T7 the director: one line at a time, instructions first, -1 between lines',()=>{
  const voice=new BakeVoice(()=>1)
  const go=cueIndex('mix-go'),yes=cueIndex('pour-yes'),hint=cueIndex('hint-steer'),name=cueIndex('stamp-car')
  assert.ok(voice.say(yes,'payoff'))
  assert.ok(voice.say(go,'instruction'))
  assert.equal(voice.index,yes)
  for(let t=0;t<1.4;t+=.1)voice.update(.1)
  assert.equal(voice.index,go,'an instruction waits at most 1.5 s for a payoff')
  assert.equal(voice.say(hint,'hint'),false)
  assert.equal(voice.say(name,'name'),false)
  assert.equal(voice.index,go)
  for(let t=0;t<1.2;t+=.1)voice.update(.1)
  assert.equal(voice.index,-1)
  assert.ok(voice.heard.has(go))
  assert.ok(voice.say(hint,'hint'))
  assert.ok(voice.say(name,'name'),'a name replaces a hint')
  assert.ok(voice.say(go,'instruction'))
  assert.equal(voice.index,go,'an instruction cuts a name')
  // In play: instruction on entry, hints at 4 s and 10 s, payoff on closing,
  // and a suggestion at most once a station.
  const play=inside(()=>1)
  live(play,'mix')
  const heard:number[]=[]
  let last=-1
  const listen=(input:BakeInput|((t:number)=>BakeInput))=>(t:number)=>{
    if(play.voice.index!==last&&play.voice.index>=0)heard.push(play.voice.index)
    last=play.voice.index
    return typeof input==='function'?input(t):input
  }
  run(play,11,listen(idle))
  assert.deepEqual(heard.filter(i=>i===hint).length,2)
  heard.length=0
  const slow=(t:number)=>({...idle,steer:Math.floor(t/1.1)%2?1:-1})
  until(play,()=>play.mode==='show',listen(slow))
  run(play,.2,listen(idle))
  assert.equal(heard.filter(i=>i===cueIndex('mix-more')).length,1)
  assert.equal(heard.at(-1),cueIndex('mix-yes'))
})

test('T8 checkpoint v2 keeps the station, half beats and exact stamps; old or broken saves are removed',()=>{
  withStorage(({keys})=>{
    const play=inside()
    until(play,()=>play.page.step==='shape'&&play.mode==='live',itemTaps)
    run(play,.4,{...idle,steer:1})
    play.tick(dt,{...idle,item:true})
    run(play,1)
    play.tick(dt,{...idle,item:true})
    const saved=readBake()!
    assert.equal(saved.step,'shape')
    assert.equal(saved.beats,4)
    assert.deepEqual(saved.stamps,['tractor','tractor'])
    const back=new BakePlay(true,quick)
    assert.equal(back.phase,'drive')
    assert.deepEqual(back.page,play.page)
    assert.equal(back.voice.index,cueIndex('shape-go'),'resuming replays the instruction')
    for(const broken of [
      '{',null,{v:1,step:'mix',beats:0,stamps:[]},{v:2,step:'bake',beats:11,stamps:Array(6).fill('car')},
      {v:2,step:'shape',beats:2,stamps:['flower']},{v:2,step:'mix',beats:.5,stamps:[]},
      {v:2,step:'rise',beats:1,stamps:[]},{v:2,step:'bad',beats:0,stamps:[]},
      {v:2,step:'share',beats:6,stamps:Array(6).fill('car')},{v:2,step:'shape',beats:3,stamps:['car']},
    ]) {
      keys.set('sandur.bakery.v2',JSON.stringify(broken))
      keys.set('sandur.bakery.v1','{"step":"mix","progress":1,"stamps":[]}')
      assert.equal(new BakePlay(true,quick).phase,'intro')
      assert.equal(keys.has('sandur.bakery.v2'),false)
      assert.equal(keys.has('sandur.bakery.v1'),false)
    }
  })
})

test('T9 the shared router plays the cue table and index -1 clears the voice',()=>{
  const reads:string[]=[]
  let stops=0
  const ctx={currentTime:0,createBufferSource:()=>({connect(){},start(){},stop(){stops++},disconnect(){},onended:null})}
  const voice=new StoryVoice(ctx as unknown as AudioContext,{} as AudioNode,()=>{},
    (_,id)=>{reads.push(id);return new Promise<AudioBuffer>(()=>{})})
  voice.enable(true)
  for(const [i,line] of bakeryLines.entries()) {
    assert.equal(bakeryVoiceId(i),line.id)
    voice.activity('bakery','drive',i,false)
    assert.equal(reads.at(-1),line.id)
    voice.activity('bakery','outro',i,false)
    assert.equal(reads.at(-1),line.id)
  }
  const count=reads.length
  voice.activity('bakery','drive',-1,false)
  voice.activity('bakery','drive',bakeryLines.length-1,false)
  assert.equal(reads.length,count+1,'after -1 the same line plays again')
  assert.equal(bakeryVoiceId(-1),undefined)
  assert.equal(stops,0)
})

test('T10 the arrival ends by itself; the feast lasts 12 s and confirm cannot shorten it',()=>{
  withStorage(({keys})=>{
    const play=new BakePlay(false,index=>index===0?5.17:.5)
    run(play,2.4)
    play.advance()
    assert.equal(play.skipped,false)
    run(play,.2)
    play.advance()
    assert.equal(play.skipped,true)
    assert.equal(play.mode,'arrive')
    run(play,2.4)
    assert.equal(play.mode,'arrive')
    run(play,.3)
    assert.equal(play.mode,'indoors')
    until(play,()=>play.handed===3,itemTaps,400)
    assert.equal(play.phase,'outro')
    for(let t=0;t<FEAST-.1;t+=dt) {
      play.advance()
      play.tick(dt,{...idle,item:true})
      assert.notEqual(play.phase,'done')
    }
    run(play,.2)
    assert.equal(play.phase,'done')
    assert.equal(readBake(),undefined)
    assert.equal(readKeepsake()?.length,6)
    assert.equal(keys.has('sandur.bakery.v2'),false)
  })
})
