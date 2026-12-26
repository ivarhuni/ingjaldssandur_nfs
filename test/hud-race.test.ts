import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { isIcelandic, setLanguage } from '../src/i18n'
import { itemKinds } from '../src/item-core'
import { drawnIcon, powerIcon } from '../src/hud-item-art'
import { itemShot } from '../src/item-shots'
import { ladderFrom, runningOrder } from '../src/hud-ladder'
import { circleRound } from '../src/hud-map'
import { fieldOf, ordinal, slamFrames } from '../src/hud-place'
import { roadSense, signAfter, type Sign } from '../src/hud-way'
import { goKey, goSign } from '../src/kit-sign'
import { miniDocument } from './mini-dom'

type Player=Parameters<ReturnType<typeof roadSense>>[0]['player']
const driver=(change:Partial<Player>={})=>({yaw:0,distance:100,speed:30,finished:null,...change}) as Player

test('the running order puts finished drivers first, then the road covered, and keeps the grid on a tie',()=>{
  const at=(distance:number,finished:number|null=null)=>({distance,finished})
  assert.deepEqual(runningOrder([at(50),at(90),at(50),at(70)]),[1,3,0,2])
  assert.deepEqual(runningOrder([at(999),at(900,61.2),at(901,60.4),at(1200)]),[2,1,3,0])
  const kept=[9,9,9,9,9]
  assert.equal(runningOrder([at(1),at(2)],kept),kept,'the caller keeps one list')
  assert.deepEqual(kept,[1,0])
})

test('the ladder keeps the driver in the middle except at either end of the field',()=>{
  assert.deepEqual([0,1,2,6,10,11].map(own=>ladderFrom(own,12)),[0,0,1,5,9,9])
  assert.equal(ladderFrom(0,1),0)
  assert.equal(ladderFrom(1,2),0)
})

test('a place is read as each language writes it',t=>{
  const icelandic=isIcelandic()
  t.after(()=>setLanguage(icelandic ? 'is' : 'en'))
  setLanguage('is')
  assert.deepEqual([1,2,12].map(ordinal),['.','.','.'])
  setLanguage('en')
  assert.deepEqual([1,2,3,4,11,12,13,21].map(ordinal),['st','nd','rd','th','th','th','th','st'])
})

test('one car alone, a duel by turns and a field are three different boards',()=>{
  const field=(count:number,turn?:1|2)=>fieldOf({turn,racers:Array(count).fill(0)} as never)
  assert.deepEqual([field(1),field(12),field(1,2)],['solo','race','turn'])
})

test('every slam ends at rest where the figure stands',()=>{
  for(const [gained,lead] of [[true,true],[true,false],[false,false]]) {
    const [frames,time]=slamFrames(gained,lead)
    assert.equal(frames.at(-1)!.transform,'none')
    assert.equal(frames.at(-1)!.opacity,1)
    assert.ok(time<=1400)
  }
})

test('the map glass holds every point of the course',()=>{
  const points=Array.from({length:40},(_,i)=>[Math.cos(i)*30+i,Math.sin(i*1.3)*80] as const)
  const {x,y,r}=circleRound(points)
  for(const [px,py] of points)assert.ok(Math.hypot(px-x,py-y)<=r*1.001)
  const widest=Math.max(...points.flatMap(a=>points.map(b=>Math.hypot(a[0]-b[0],a[1]-b[1]))))
  assert.ok(r<widest*.62,'and no more than it needs')
})

test('the turn sign comes for a driver facing back or rolling back, and leaves at once',()=>{
  const sense=roadSense()
  let time=2, sign:Sign|undefined
  const drive=(seconds:number,player:(time:number)=>Player)=>{
    for(let i=0;i<seconds*60;i++)sign=sense({player:player(time+=1/60),time,countdown:0})
    return sign
  }
  assert.equal(drive(2,t=>driver({distance:30*t})),undefined)
  assert.equal(drive(signAfter.turn-.2,()=>driver({yaw:Math.PI})),undefined,'a spin is not a wrong turn')
  assert.equal(drive(.4,()=>driver({yaw:Math.PI})),'turn')
  assert.equal(drive(.05,t=>driver({distance:30*t})),undefined)
  assert.equal(drive(1.2,t=>driver({distance:900-9*t})),'turn')
  assert.equal(drive(1.2,()=>driver({yaw:Math.PI,finished:80})),undefined,'never after the flag')
})

test('the go sign waits for a car that has really stopped, and not on the grid',()=>{
  const sense=roadSense(), still=driver({speed:0})
  let sign:Sign|undefined
  for(let i=0;i<400;i++)sign=sense({player:still,time:0,countdown:3-i/200})
  assert.equal(sign,undefined)
  for(let time=1;time<1+signAfter.gas+.3;time+=1/60)sign=sense({player:still,time,countdown:0})
  assert.equal(sign,'gas')
  assert.equal(sense({player:driver({speed:4}),time:6,countdown:0}),undefined)
})

test('whoever stands on the grid for six seconds sees the small hand on his key, and it goes with his press',t=>{
  const body=miniDocument(t),caps:string[]=[]
  body.innerHTML=goSign
  const key=body.querySelector('.glass-key')!, ask=goKey(body as unknown as HTMLElement,(_,name)=>{caps.push(name)})
  const race={throttle:0,countdown:3,time:0,player:{speed:0,finished:null as number|null}}
  const run=(seconds:number)=>{for(let i=0;i<Math.round(seconds*20);i++){if(race.countdown>0)race.countdown=Math.max(0,race.countdown-.05);else race.time+=.05;ask(race as never,()=>'W')}}
  ask(race as never,()=>'W')
  assert.ok(!key.hidden&&key.dataset.hand===undefined)
  run(5.9)
  assert.ok(!key.hidden&&key.dataset.hand===undefined,'not before')
  run(.2)
  assert.ok(!key.hidden&&key.dataset.hand==='','six seconds, the countdown among them')
  race.throttle=1
  ask(race as never,()=>'W')
  assert.ok(key.hidden&&key.dataset.hand===undefined)
  // Both of the race's glasses ask the same one.
  for(const name of ['hud.ts','split-hud.ts'])assert.match(readFileSync(new URL('../src/'+name,import.meta.url),'utf8'),/goKey\((this\.)?root,\s?setButton\)/)
})

test('every item has a photograph, and the mark on the crates and arena stays drawn',()=>{
  for(const kind of itemKinds) {
    const shot=itemShot(kind)!
    assert.ok(existsSync(fileURLToPath(shot)),kind)
    assert.ok(powerIcon(kind).includes('<image'),kind)
    assert.ok(!drawnIcon(kind).includes('<image'),kind)
  }
  assert.equal(itemShot('cog'),undefined)
})
