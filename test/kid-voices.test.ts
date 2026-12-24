import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import { isKidCue, kidSounds, kids, playKid, warmKid, type KidCue } from '../src/kid-voices'

const dir=new URL('../src/kid-voices/',import.meta.url)

test('every child laughs, giggles, squeals and shouts, briefly',()=>{
  const names=kids.flatMap(k=>kidSounds.map(s=>`kid-${k}-${s}.mp3`)).sort()
  assert.deepEqual(readdirSync(dir).filter(f=>f.endsWith('.mp3')).sort(),names)
  for(const name of names) {
    const bytes=readFileSync(new URL(name,dir)), seconds=(bytes.length/240-1)*.024
    assert.equal(bytes.length%240,0,name)
    assert.equal(bytes.readUInt16BE(0),0xfff3,name)
    assert(seconds>.25&&seconds<2.8,name+' '+seconds)
  }
  assert(isKidCue('kid-disa-laugh')&&!isKidCue('cheer'))
})

test('a child is loaded once, plays from then on, and grows quiet with distance',async t=>{
  type Node={gain:{value:number},pan:{value:number}}
  const node=()=>{const n={gain:{value:0,setTargetAtTime(){}},pan:{value:0,setTargetAtTime(){}},playbackRate:{value:1},buffer:undefined as unknown,onended:undefined as undefined|(()=>void),
    connect:(to:unknown)=>to,disconnect(){},start(){started.push(n)},stop(){}};made.push(n);return n}
  const made:Node[]=[], started:unknown[]=[]
  let asked=0
  const was=globalThis.fetch
  globalThis.fetch=(async()=>{asked++;return {ok:true,arrayBuffer:async()=>new ArrayBuffer(8)}}) as unknown as typeof fetch
  t.after(()=>{globalThis.fetch=was})
  const ctx={currentTime:0,decodeAudioData:async()=>({duration:1}),createBufferSource:node,createGain:node,createStereoPanner:node} as unknown as AudioContext
  const name:KidCue='kid-ragnar-giggle'
  assert.equal(playKid(ctx,{} as AudioNode,name),undefined)
  warmKid(ctx,name,'a.mp3');warmKid(ctx,name,'a.mp3')
  await new Promise(r=>setTimeout(r,5))
  assert.equal(asked,1)
  assert(playKid(ctx,{} as AudioNode,name,{distance:0}))
  const near=made[1].gain.value
  assert(playKid(ctx,{} as AudioNode,name,{distance:14,pan:3}))
  assert.equal(started.length,2)
  assert(Math.abs(made[4].gain.value-near/2)<1e-9)
  assert.equal(made[5].pan.value,.85)
})
