import assert from 'node:assert/strict'
import test from 'node:test'
import { Soundtrack, engineSpec } from '../src/audio'
import { Impacts, strikePCM } from '../src/material-audio'
import type { Race } from '../src/race'
import type { Car, Track } from '../src/types'

test('grid preparation primes the surface, rival engines and item impacts without starting playback',()=>{
  const audio=new Soundtrack()
  const race={
    racers:[{car:{id:'cx30'}},{car:{id:'massey'}}],
    track:{id:'brekka'}, items:{enabled:true}
  } as Race
  audio.prepareRace(race) // AudioContext still locked.
  const warmed=new Set<unknown>()
  Object.assign(audio,{studio:{
    gravelLoop:()=>warmed.add('gravel'),
    engineWave:(motor:unknown)=>warmed.add(motor),
    hits:{prepare:(kind:string)=>warmed.add(kind)}
  }})
  audio.prepareRace(race)
  for(const sample of ['gravel',engineSpec('cx30'),engineSpec('massey'),'cog','hay','tyre','rail','lever'])
    assert.ok(warmed.has(sample))
  warmed.clear()
  audio.prepareRace({...race,track:{id:'airport'},items:{enabled:false}} as Race)
  assert.deepEqual(warmed,new Set([engineSpec('cx30'),engineSpec('massey')]))
})

test('field preparation primes the surface, the driven engine and a diesel knock without starting playback',()=>{
  const audio=new Soundtrack()
  const warmed=new Set<unknown>()
  Object.assign(audio,{studio:{
    gravelLoop:()=>warmed.add('gravel'),
    engineWave:(motor:unknown)=>warmed.add(motor),
    hits:{prepare:(kind:string)=>warmed.add(kind)}
  }})
  audio.prepareDrive({id:'brekka'} as Track,{id:'massey'} as Car)
  assert.deepEqual(warmed,new Set(['gravel',engineSpec('massey'),'panel']))
  warmed.clear()
  audio.prepareDrive({id:'airport'} as Track,{id:'cx30'} as Car,[{id:'massey'} as Car])
  assert.deepEqual(warmed,new Set([engineSpec('cx30'),engineSpec('massey')]))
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
