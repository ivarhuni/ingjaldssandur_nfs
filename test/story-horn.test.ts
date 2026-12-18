import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, InstancedMesh, type InstancedBufferAttribute } from 'three'
import { cars, makeTune } from '../src/cars'
import { road624 } from '../src/road-624'
import { RoamDrive } from '../src/roam-drive'
import { storyBook } from '../src/story-book'
import { earshot, heard, hornAnswer, hornVoice, type HornVoice } from '../src/story-horn'
import { StoryPlay } from '../src/story-play'
import { StoryWorld } from '../src/story-world'
import { terrainFor } from '../src/terrain-height'
import type { Drive } from '../src/types'

const land=terrainFor(road624)
const pedal:Drive={throttle:1,steer:0,brake:0,handbrake:false,reset:false,
  clutch:0,boost:false,shiftUp:false,shiftDown:false}

test('a sheep inside earshot looks up within 0.3 s and one outside never does',()=>{
  const honk={x:10,z:-4,at:3}
  for(const distance of [0,5,earshot*.5,earshot-.01]) {
    const x=honk.x+distance,z=honk.z
    assert.equal(heard(honk,x,z,honk.at-.01),0,'not before the honk')
    let first=-1
    for(let t=0;t<=4;t+=1/120)if(first<0 && heard(honk,x,z,honk.at+t)>0)first=t
    assert.ok(first>=0 && first<=.3,distance+' m reacted after '+first)
    assert.ok(heard(honk,x,z,honk.at+1)>.9,'clearly heads up')
    assert.equal(heard(honk,x,z,honk.at+6),0,'and back to grazing')
  }
  for(let t=0;t<=6;t+=1/60)assert.equal(heard(honk,honk.x+earshot+.01,honk.z,honk.at+t),0)
  assert.equal(heard(undefined,0,0,1),0)
})

test('every story vehicle has a horn and a spoken line is answered on the radio',()=>{
  const voices=new Set<HornVoice>()
  for(const {car} of storyBook)voices.add(hornVoice(car))
  assert.deepEqual([...voices].sort(),['bike','car','rover','tractor'])
  assert.equal(hornVoice('cx30',true),'aircraft')
  assert.equal(hornAnswer('intro','tractor'),'radio')
  assert.equal(hornAnswer('outro','car'),'radio')
  for(const phase of ['drive',undefined,'done','play'])assert.equal(hornAnswer(phase,'rover'),'rover')
  // A call carried on the move is still a call.
  for(const phase of ['drive',undefined])assert.equal(hornAnswer(phase,'bike',true),'radio')
})

test('a Kvitta near the flock lifts heads in earshot and asks for one bleat per honk',()=>{
  const chapter=storyBook.find(c=>c.id==='sheep')!
  const car=cars.find(c=>c.id===chapter.car)!
  const story=new StoryPlay(chapter,false,undefined,{getItem:()=>null,setItem(){}})
  const run=new RoamDrive(land,car,makeTune(car))
  const root=new Group(),sounds:HornVoice[]=[]
  const scene=new StoryWorld({root,light:'day',winter:false,motion:true,ground:(x,z)=>land.height(x,z),
    horn:voice=>sounds.push(voice)},story)
  const flock=root.getObjectByName('Heim · flock') as InstancedMesh
  const stride=flock.geometry.getAttribute('stride') as InstancedBufferAttribute
  story.place(run)
  while(story.phase==='intro')story.advance()
  const tick=(input:Drive,dt=1/60)=>{
    run.update(dt,story.controls(dt,run,input))
    story.update(dt,run,input)
    scene.update(dt,run)
  }
  for(let i=0;i<900 && story.distance>25;i++)tick(pedal)
  assert.equal(story.target,0)
  const before=Array.from({length:flock.count},(_,i)=>stride.getZ(i))
  assert.ok(before.every(z=>z===0))
  tick({...pedal,throttle:0,kvitta:true} as Drive)
  assert.deepEqual(story.honk,{x:run.x,z:run.z,at:story.clock})
  for(let i=0;i<18;i++)tick({...pedal,throttle:0})
  const lifted=Array.from({length:flock.count},(_,i)=>stride.getZ(i))
  const near=lifted.map((_,i)=>{
    const e=flock.instanceMatrix.array
    return Math.hypot(e[i*16+12]-story.honk!.x,e[i*16+14]-story.honk!.z)<earshot
  })
  assert.ok(near.some(Boolean),'some of the flock is in earshot of the yard')
  for(const [i,z] of lifted.entries())assert.equal(z>0,near[i],'sheep '+i)
  assert.deepEqual(sounds,['bleat'])
  for(let i=0;i<60;i++)tick({...pedal,throttle:0})
  assert.deepEqual(sounds,['bleat'],'one bleat per honk')
  // Far from every sheep a honk is answered by nobody.
  story.honk={x:run.x+500,z:run.z,at:story.clock}
  for(let i=0;i<30;i++)tick({...pedal,throttle:0})
  assert.deepEqual(sounds,['bleat'])
})
