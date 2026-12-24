import assert from 'node:assert/strict'
import test from 'node:test'
import { Soundtrack } from '../src/audio'
import { Impacts, strikePCM } from '../src/material-audio'
import type { Race } from '../src/race'
import type { Car, Track } from '../src/types'
import { racingTracks, tracks } from '../src/tracks'

// A context that only counts the buffers baked into it.
const baker=()=>{
  const baked:number[]=[]
  return {baked,ctx:{createBuffer(channels:number,length:number,rate:number){
    baked.push(length/rate)
    const data=Array.from({length:channels},()=>new Float32Array(length))
    return {getChannelData:(c:number)=>data[c]}
  }}}
}
const settled=()=>new Promise(resolve=>setImmediate(resolve))

test('grid preparation primes the surface and item impacts without starting playback',async()=>{
  const audio=new Soundtrack()
  const race={
    racers:[{car:{id:'cx30'}},{car:{id:'massey'}}],
    track:racingTracks.find(t=>t.id==='brekka'), items:{enabled:true}
  } as Race
  audio.prepareRace(race) // AudioContext still locked.
  const warmed=new Set<unknown>(), {ctx,baked}=baker()
  Object.assign(audio,{studio:{
    gravelLoop:()=>warmed.add('gravel'),
    ctx,combustion:Promise.resolve(true),
    hits:{prepare:(kind:string)=>warmed.add(kind)},
    items:{finish:()=>warmed.add('item strips')},
    drive:{finish:()=>warmed.add('machine strips')},
    toys:{finish:(names:string[])=>{if(names.length)warmed.add('toys of the heath')}},
    valley:{finish:()=>warmed.add('road strips')}
  }})
  audio.prepareRace(race)
  for(const sample of ['gravel','cog','hay','tyre','rail','lever','item strips','machine strips','toys of the heath','road strips'])
    assert.ok(warmed.has(sample),sample)
  await settled()
  assert.equal(baked.length,0,'the audio thread makes the engines of a small field')
  warmed.clear()
  audio.prepareRace({...race,track:tracks.find(t=>t.id==='airport'),items:{enabled:false}} as Race)
  assert.deepEqual(warmed,new Set(['machine strips','road strips']))
  const full=Array.from({length:8},(_,i)=>({car:{id:i%2?'cx30':'massey'}}))
  audio.prepareRace({...race,racers:full} as Race)
  audio.prepareRace({...race,racers:full} as Race)
  await settled()
  assert.deepEqual(baked,[],'the cars further off than the three nearest are not heard')
})

test('without an audio thread every engine of the grid is baked while the race loads',async()=>{
  const audio=new Soundtrack(), {ctx,baked}=baker()
  Object.assign(audio,{studio:{ctx,combustion:Promise.resolve(false),gravelLoop(){},hits:{prepare(){}},drive:{finish(){}},toys:{finish(){}},valley:{finish(){}}}})
  const race={racers:['cx30','volvo','volvo','lundi'].map(id=>({car:{id}})),track:tracks.find(t=>t.id==='airport'),items:{enabled:false}} as unknown as Race
  audio.prepareRace(race)
  await settled()
  // Five layers for the player, one loop for each kind of rival.
  assert.equal(baked.length,7)
  audio.prepareRace(race)
  await settled()
  assert.equal(baked.length,7)
})

test('field preparation primes the surface and a diesel knock without starting playback',()=>{
  const audio=new Soundtrack()
  const warmed=new Set<unknown>()
  Object.assign(audio,{studio:{
    gravelLoop:()=>warmed.add('gravel'),
    combustion:Promise.resolve(true),
    hits:{prepare:(kind:string)=>warmed.add(kind)},
    items:{finish:()=>warmed.add('item strips')},
    drive:{finish:()=>warmed.add('machine strips')}
  }})
  audio.prepareDrive({id:'brekka'} as Track,{id:'massey'} as Car)
  assert.deepEqual(warmed,new Set(['gravel','panel','machine strips']))
  warmed.clear()
  audio.prepareDrive({id:'airport'} as Track,{id:'cx30'} as Car,[{id:'massey'} as Car])
  assert.deepEqual(warmed,new Set(['machine strips']))
})

test('preparing the first diesel boost caches one unchanged panel sound without playback',()=>{
  let allocations=0
  const ctx={
    createBuffer(channels:number,length:number,rate:number) {
      allocations++
      assert.deepEqual([channels,length,rate],[1,10680,24000])
      const data=new Float32Array(length)
      return {getChannelData:()=>data}
    }
  } as unknown as BaseAudioContext
  const impacts=new Impacts(ctx)
  const panel=impacts.prepare('panel')
  assert.deepEqual(panel.getChannelData(0),strikePCM('panel'))
  assert.equal(impacts.prepare('panel'),panel)
  assert.equal(allocations,1)
})

test('four takes of a blow differ, and none is played twice in a row',t=>{
  for(const kind of ['timber','rail','hay','tyre'] as const) {
    const takes=[0,1,2,3].map(k=>strikePCM(kind,k))
    assert.deepEqual(strikePCM(kind,2),takes[2],'a take is the same every time it is drawn')
    for(const pcm of takes) assert.ok(pcm.every(v=>Math.abs(v)<=1))
    for(let a=0;a<4;a++) for(let b=0;b<a;b++) {
      let ab=0,aa=0,bb=0
      takes[a].forEach((v,i)=>{ ab+=v*takes[b][i]; aa+=v*v; bb+=takes[b][i]**2 })
      assert.ok(Math.abs(ab)/Math.sqrt(aa*bb)<.9,kind+' takes '+a+' and '+b+' are alike')
    }
  }
  const played:unknown[]=[]
  class Node {
    constructor(_ctx:unknown,o?:{buffer?:unknown}) { if(o?.buffer) played.push(o.buffer) }
    connect(n:unknown) { return n }
    start() {}
  }
  for(const name of ['AudioBufferSourceNode','GainNode']) {
    const saved=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value:Node,configurable:true})
    t.after(()=>saved ? Object.defineProperty(globalThis,name,saved) : Reflect.deleteProperty(globalThis,name))
  }
  const impacts=new Impacts({createBuffer:(_c:number,length:number)=>{
    const data=new Float32Array(length)
    return {getChannelData:()=>data}
  }} as unknown as BaseAudioContext)
  for(let i=0;i<40;i++) impacts.play({} as AudioNode,i,'rail',1)
  assert.equal(new Set(played).size,4)
  assert.ok(played.every((b,i)=>!i || b!==played[i-1]))
})
