import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { cars } from '../src/cars'
import { EngineDriver } from '../src/engine-driver'
import { RivalPack, type PackSource } from '../src/engine-pack'
import { engineVoices } from '../src/engine-specs'
import { tracks } from '../src/tracks'
import { packRpm } from '../src/show/pack-revs'
import type { Race } from '../src/race'
import type { Car, Racer } from '../src/types'

type Event = [how:'set'|'line'|'cancel', value:number, at:number]
class Param {
  events:Event[]=[]
  setValueAtTime(v:number,t:number) { this.events.push(['set',v,t]); return this }
  linearRampToValueAtTime(v:number,t:number) { this.events.push(['line',v,t]); return this }
  setTargetAtTime(v:number,t:number) { this.events.push(['line',v,t]); return this }
  cancelScheduledValues(t:number) { this.events.push(['cancel',0,t]); return this }
  get last() { return this.events.filter(e=>e[0]!=='cancel').at(-1)?.[1] }
}
class Node {
  gain=new Param(); pan=new Param(); frequency=new Param(); delayTime=new Param(); playbackRate=new Param()
  started=0; stopped:number[]=[]
  parameters=new Map<string,Param>()
  onprocessorerror:(()=>void)|null=null
  constructor(_?:unknown, name?:unknown) {
    made.push(this)
    if (name==='sandur-engine-pack') for (let i=0;i<3;i++) for (const f of ['car','rpm','pedal','gap','side','hidden']) this.parameters.set(f+i,new Param())
    this.parameters.set('on',new Param())
  }
  connect(to:Node) { return to }
  disconnect() {}
  start() { this.started++ }
  stop(at:number) { this.stopped.push(at) }
}
let made:Node[]=[]

function rig(t:TestContext, rivals:number, worklet=true) {
  made=[]
  for (const name of ['AudioWorkletNode','AudioBufferSourceNode','StereoPannerNode','BiquadFilterNode','DelayNode','GainNode']) {
    const saved=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value:class extends Node {
      constructor(ctx:unknown,options?:unknown) { super(ctx,options); this.parameters.set('kind',Object.assign(new Param(),{name})) }
    },configurable:true})
    t.after(()=>{ if (saved) Object.defineProperty(globalThis,name,saved); else Reflect.deleteProperty(globalThis,name) })
  }
  const ctx={createBuffer:(channels:number,length:number)=>{
    const data=Array.from({length:channels},()=>new Float32Array(length))
    return {getChannelData:(c:number)=>data[c]}
  }}
  const studio={ctx,bus:()=>new Node(),combustion:Promise.resolve(worklet)} as unknown as ConstructorParameters<typeof RivalPack>[0]
  const pack=new RivalPack(studio,new Node() as unknown as AudioNode,rivals)
  const node=()=>made.find(n=>n.parameters.has('car0'))!
  const at=(field:string,slot:number)=>node().parameters.get(field+slot)!
  // Voices by the machine they play.
  const playing=()=>[0,1,2].map(i=>at('car',i).last ?? -1).map(v=>v<0?'':engineVoices[v%32])
  return {pack,node,at,playing}
}
const car=(id:Car['id'])=>cars.find(c=>c.id===id)!
const racer=(id:Car['id'],distance:number,lateral=2,speed=30,more:Partial<Racer>={}):Racer=>
  ({car:car(id),distance,lateral,speed,yaw:0,steer:0,brake:false,boost:false,finished:null,...more})
const race=(racers:Racer[],countdown=0)=>({track:tracks[0],player:racers[0],racers,countdown,time:countdown?0:9}) as unknown as Race
const run=(pack:RivalPack,r:Race,from:number,seconds:number,each?:(t:number)=>void)=>{
  for (let i=0;i<seconds*60;i++) { const t=from+i/60; each?.(t); pack.update(r,t) }
}

test('the nearest three have voices, and a voice stays with its car until another is clearly nearer', async t => {
  const {pack,at,playing}=rig(t,7)
  await null
  const ids=['volvo','lancer','legacy01','corolla','rover','lundi','toggi'] as const
  const field=[racer('cx30',500), ...ids.map((id,i)=>racer(id,520+20*i))]
  const r=race(field)
  run(pack,r,1,.2)
  assert.deepEqual(playing().sort(),['lancer','legacy01','volvo'])
  const before=playing()
  // The sixth comes 6 m nearer than the third: not enough.
  field[6].distance=554
  run(pack,r,1.2,.2)
  assert.deepEqual(playing(),before)
  field[6].distance=530
  run(pack,r,1.4,.2)
  assert.ok(playing().includes('lundi') && !playing().includes('legacy01'))
  assert.equal(playing().filter((v,i)=>v!==before[i]).length,1,'the other two kept their voices')
  // A changed voice is told everything at once, with no ramp from the old car.
  const slot=playing().indexOf('lundi'), change=at('car',slot).events.at(-1)![2]
  for (const f of ['rpm','pedal','gap','side']) assert.ok(at(f,slot).events.some(e=>e[0]==='set' && e[2]===change),f)
  field.forEach((c,i)=>{ if (i) c.distance=900 })
  run(pack,r,1.6,.2)
  assert.deepEqual(playing(),['','',''])
  pack.stop(3)
})

test('a lap apart is beside you on a circuit, and a finished car is silent', async t => {
  const {pack,at,playing}=rig(t,2)
  await null
  const lap=tracks[0].length, field=[racer('cx30',100),racer('volvo',100+lap+9),racer('lancer',104,2,30,{finished:80})]
  run(pack,race(field),1,.1)
  assert.deepEqual(playing().filter(Boolean),['volvo'])
  assert.ok(Math.abs(at('gap',playing().indexOf('volvo')).last!-9)<1e-6)
})

test('revs climb through six gears with a cut at each change, and braking closes the throttle', async t => {
  const {pack,at}=rig(t,1)
  await null
  const me=racer('cx30',0,0), other=racer('cx30',10), r=race([me,other]), top=other.car.topSpeed/3.6
  let cuts=0, was=0, most=0
  run(pack,r,0,12,time=>{
    other.speed=top*Math.min(1,time/11)
    const pedal=at('pedal',0).last ?? 0
    if (pedal<0 && was>=0) cuts++
    was=pedal
    most=Math.max(most,at('rpm',0).last ?? 0)
  })
  assert.equal(cuts,5)
  assert.ok(most>6400 && most<=7200,String(most))
  // In the last gear it rests just under the limiter, which would stutter.
  assert.ok(at('rpm',0).last!<7130)
  other.brake=true
  run(pack,r,12,.1)
  assert.equal(at('pedal',0).last,0)
  other.brake=false; other.boost=true
  run(pack,r,12.1,.1)
  assert.equal(at('pedal',0).last,2)
  // Another player's engine speed comes over the network.
  other.rpm=3100; other.boost=false
  run(pack,r,12.2,1)
  assert.ok(Math.abs(at('rpm',0).last!-3100)<1)
})

test('every engine on the grid answers the lamps when its exhaust does, and all are up at the green', async t => {
  const {pack,at,playing}=rig(t,5)
  await null
  const field=[racer('cx30',-50,0,0), ...(['volvo','lancer','rover','lundi','toggi'] as const).map((id,i)=>racer(id,-10-8*i,2,0))]
  const r=race(field,3), first=new Map<string,number>(), last=new Map<string,number>()
  run(pack,r,0,2.98,time=>{
    r.countdown=Math.max(1e-6,3-time)
    playing().forEach((v,i)=>{
      if (!v) return
      const rpm=at('rpm',i).last ?? 0
      // A thirtieth of a second behind the exhaust at most: the pack is told that often.
      const seen=[0,.02,.04,.07].map(late=>packRpm(Math.min(3,r.countdown+late),0,field.findIndex(q=>q.car.id===v)))
      if (time>.1) assert.ok(rpm>Math.min(...seen)-1600 && rpm<Math.max(...seen)+1100,v+' '+time+' '+rpm+' '+seen)
      if (rpm>2200 && !first.has(v)) first.set(v,time)
      last.set(v,rpm)
    })
  })
  assert.equal(first.size,3)
  const starts=[...first.values()]
  assert.ok(Math.max(...starts)<.6,'the first lamp has an answer from everybody')
  assert.equal(new Set([1,2,3,4,5].map(k=>packRpm(2.7,0,k))).size,5,'nobody is quite together')
  for (const [v,rpm] of last) assert.ok(rpm>5200,v+' '+rpm)
})

test('a full race writes fewer than 900 events a second for the pack, whatever the frame rate', async t => {
  const {pack,node}=rig(t,11)
  await null
  const field=[racer('cx30',300), ...cars.slice(0,11).map((c,i)=>racer(c.id,290+4*i))], r=race(field)
  const count=()=>made.reduce((n,m)=>n+[m.gain,m.pan,m.playbackRate,...m.parameters.values()].reduce((k,p)=>k+(p.events?.length ?? 0),0),0)
  for (let i=0;i<120;i++) pack.update(r,1+i/120)
  const before=count()
  for (let i=0;i<240;i++) { field.forEach((c,k)=>{ c.distance+=.25+.001*k }); pack.update(r,2+i/120) }
  const rate=(count()-before)/2
  assert.ok(rate>300 && rate<900,String(rate))
  assert.ok(node())
})

test('close behind a car the wake opens, beside it or far back it does not', async t => {
  const {pack}=rig(t,1)
  await null
  const me=racer('cx30',100,0), other=racer('volvo',112,.4), r=race([me,other])
  run(pack,r,0,2)
  assert.ok(pack.wake>.9)
  other.lateral=3
  run(pack,r,2,2)
  assert.ok(pack.wake<.05)
  other.lateral=0; other.distance=140
  run(pack,r,4,2)
  assert.ok(pack.wake<.05)
})

test('updateAt places cars of any mode around the way the ear looks', async t => {
  const {pack,at,playing}=rig(t,3)
  await null
  const source=(id:Car['id'],x:number,z:number):PackSource=>({car:car(id),x,z,speed:12})
  const list=[source('volvo',0,-20),source('rover',8,0),{...source('lundi',0,5),gone:true}]
  const where=(id:Car['id'])=>{ const i=playing().indexOf(id); return [at('gap',i).last!,at('side',i).last!].map(v=>Math.round(v)) }
  pack.updateAt(list,{x:0,z:0,heading:0},1)
  assert.deepEqual(where('volvo'),[20,0])
  assert.deepEqual(where('rover'),[0,8])
  assert.ok(!playing().includes('lundi'))
  // Turned to the right, the Volvo is on the left.
  for (let i=1;i<10;i++) pack.updateAt(list,{x:0,z:0,heading:Math.PI/2},1+i/30)
  assert.deepEqual(where('volvo').map(v=>v+0),[0,-20])
  assert.deepEqual(where('rover').map(v=>v+0),[8,0])
})

test('without an audio thread three loops take over, and all of them stop', async t => {
  const {pack}=rig(t,7,false)
  await null
  const field=[racer('cx30',500), ...(['volvo','lancer','legacy01'] as const).map((id,i)=>racer(id,510+9*i))]
  run(pack,race(field),1,.3)
  const loops=made.filter(n=>n.started)
  assert.equal(loops.length,3,'three cars, and no hum for the rest of the field')
  pack.stop(2)
  assert.ok(loops.every(n=>n.stopped.length===1))
})

function driven(more:Partial<Race>={}) {
  const player=racer('lancer',0,0,40) as unknown as Race['player']
  const state={reaction:null as unknown,react:0}
  return {rpm:5000,throttle:1,gear:3,countdown:0,time:5,player,items:{player:state},...more} as unknown as Race
}
test('the driver: load returns harder after a shift, a blip when braking down, and no stutter at top speed', () => {
  const r=driven(), d=new EngineDriver(r), dt=1/60
  d.update(r,dt,0,false)
  assert.deepEqual([d.rpm,d.pedal,d.cut,d.boost,d.stall],[5000,1,0,0,0])
  Object.assign(r,{gear:4})
  for (let i=0;i<6;i++) d.update(r,dt,1,false)
  assert.equal(d.cut,1)
  let surge=0
  for (let i=0;i<20;i++) { d.update(r,dt,0,false); if (d.pedal>1.1) surge+=dt }
  assert.ok(surge>.05 && surge<.1,String(surge))
  Object.assign(r,{gear:3,throttle:0})
  d.update(r,dt,1,false)
  assert.deepEqual([d.pedal,d.cut],[.6,0])
  for (let i=0;i<8;i++) d.update(r,dt,0,false)
  assert.equal(d.pedal,0)
  Object.assign(r,{gear:6,throttle:1,rpm:7200})
  for (let i=0;i<30;i++) d.update(r,dt,0,true)
  assert.deepEqual([d.rpm,d.boost],[7120,1])
})

test('the driver: a hit takes the load away, the engine stumbles and then catches', () => {
  const r=driven(), d=new EngineDriver(r), state=r.items.player as unknown as {reaction:unknown,react:number}
  state.reaction={kind:'spin',pose:'spin',soft:false}
  const heard:[number,number,number][]=[]
  for (let i=0;i<60;i++) { state.react=i/60; if (i>54) state.reaction=null; d.update(r,1/60,0,false); heard.push([d.pedal,d.stall,d.rpm]) }
  assert.deepEqual(heard[5].slice(0,2),[0,1])
  assert.ok(heard[5][2]<4000)
  assert.ok(heard[30][0]===1 && heard[30][1]>.2 && heard[30][1]<.8)
  assert.deepEqual(heard[58],[1,0,5000])
})

test('the driver: the starter turns, the engine flares and idles before the lights', () => {
  const r=driven({countdown:3,time:0,rpm:900,throttle:0}), d=new EngineDriver(r)
  const at=(since:number)=>{ Object.assign(r,{countdown:3-since}); d.update(r,1/60,0,false); return d.rpm }
  assert.ok(at(.1)<400 && d.cut===1)
  assert.ok(at(.45)>2500)
  assert.equal(d.cut,0)
  assert.equal(at(.7),900)
  Object.assign(r,{countdown:0,time:.1})
  assert.equal(at(3),900)
})

test('a local network seat smooths received revs over 90 ms without writing to the race', () => {
  const r=driven({rpm:1800}), d=new EngineDriver(r)
  Object.assign(r.player,{rpm:1800})
  d.update(r,1/60,0,false)
  Object.assign(r,{rpm:4500})
  Object.assign(r.player,{rpm:4500})
  for (let i=0; i<9; i++) d.update(r,.01,0,false)
  assert.ok(Math.abs(d.rpm-(4500-2700/Math.E))<.001)
  assert.equal(r.rpm,4500)
})
