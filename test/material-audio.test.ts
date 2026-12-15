import assert from 'node:assert/strict'
import test from 'node:test'
import { Impacts, strikePCM } from '../src/material-audio'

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
