// The six-wheeler's four legs are short, and on each of them there is something to
// meet: ewes in the way, two horses, Gummi himself, his dog. No animal
// runs along with whoever drives or calls to them (src/AGENTS.md), and nobody is
// touched.
import assert from 'node:assert/strict'
import {readdirSync,readFileSync} from 'node:fs'
import test from 'node:test'
import {Group,Mesh,Vector3} from 'three'
import {cars,makeTune} from '../src/cars'
import {keepPack} from '../src/creatures/pack'
import type {FieldContext} from '../src/field'
import {drivingSurface} from '../src/field-session'
import {road624} from '../src/road-624'
import {TrailDrive,trailRoutes} from '../src/trailride-drive'
import {met as meets,trailMet,Way} from '../src/trailride-met'
import {dispose} from '../src/scene-assets'

const folder=new URL('../public/animals/',import.meta.url)
for(const name of readdirSync(folder))if(name.endsWith('.beast')) {
  const b=readFileSync(new URL(name,folder))
  keepPack(name.slice(0,-6) as Parameters<typeof keepPack>[0],b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength) as ArrayBuffer)
}
const bike=cars.find(c=>c.id==='motorbike')!,ground=drivingSurface(road624)
const gas={throttle:1,brake:0,steer:0,boost:false,clutch:0,shiftDown:false,shiftUp:false,handbrake:false,reset:false,item:false}
const begin=(target=0)=>{
  const play=new TrailDrive('six',bike,makeTune(bike),true,{getItem:()=>JSON.stringify({target,score:target,best:0}),setItem(){}})
  const root=new Group(),met=trailMet({root,ground,light:'day',track:road624} as unknown as FieldContext,play)
  if(play.phase==='intro')play.advance()
  return {play,met,root,eye:new Vector3()}
}
const dt=1/30

test('every leg is a drive of less than half a minute, and something is met on it',()=>{
  const {play,met,eye}=begin(),legs:number[]=[],still=[...met.horses,met.dog!],stood=still.map(b=>[b.x,b.z])
  let since=0,leaps=0,hits=0,ewes=0,heads=0,early=0,wagged=0
  for(let i=0;i<200*30&&play.phase==='drive';i++) {
    const {target}=play
    play.update(dt,gas);since+=dt
    eye.set(play.run.x,ground(play.run.x,play.run.z)+3,play.run.z)
    met.update(dt,eye)
    if(target!==play.target||(play.phase as string)==='outro'){legs.push(since);since=0}
    const off=(b:{x:number,z:number})=>Math.hypot(b.x-play.run.x,b.z-play.run.z)
    for(const {body} of met.fold!.sheep){if(off(body)<30)ewes+=dt/6;if(body.air>.1)leaps++;if(off(body)<1.1&&body.air<1.2)hits++}
    for(const body of met.horses){if(off(body)<60&&!body.graze)heads+=dt/2;if(off(body)<120&&off(body)>70)early+=body.graze?0:1;if(off(body)<2)hits++}
    if((play.phase as string)==='drive')wagged=Math.max(wagged,met.dog!.wag)
    if(off(met.dog!)<1.8)hits++
    // No animal goes along with them, and none calls.
    still.forEach((b,k)=>assert.deepEqual([b.x,b.z],stood[k],'an animal follows whoever drives'))
    assert.equal(met.dog!.bark,0,'the dog calls to whoever drives')
  }
  assert.equal(play.phase,'outro')
  assert.equal(legs.length,4)
  for(const s of legs)assert.ok(s>14&&s<35,'the legs take '+legs.map(s=>s.toFixed(1)).join(', '))
  assert.ok(legs.reduce((a,b)=>a+b)<122,'the whole ride takes '+legs.reduce((a,b)=>a+b).toFixed(1))
  assert.ok(ewes>1.5&&leaps>5,'the ewes are seen for '+ewes.toFixed(1)+' s')
  assert.ok(heads>2&&!early,'the horses lift their heads for '+heads.toFixed(1)+' s')
  assert.equal(hits,0,'nobody is touched')
  assert.equal(wagged,0,'he wags while they still drive')
  // They have stopped, and now he is glad.
  for(let i=0;i<45;i++)met.update(dt,eye)
  const dog=met.dog!
  assert.ok(Math.hypot(dog.x-play.run.x,dog.z-play.run.z)<20)
  assert.equal(dog.sit,1)
  assert.ok(dog.wag>.9)
  met.dispose()
})

test('nothing of it can call: no voice of an animal is asked for',()=>{
  assert.doesNotMatch(readFileSync(new URL('../src/trailride-met.ts',import.meta.url),'utf8'),/cryOut|singing|bark/)
})

/** Metres from the outline of the machine to a point: it is 3.1 m long and 1.8 m wide. */
const clear=(run:{x:number,z:number,yaw:number},p:{x:number,z:number})=>{
  const dx=p.x-run.x,dz=p.z-run.z,s=Math.sin(run.yaw),c=Math.cos(run.yaw)
  return Math.hypot(Math.max(0,Math.abs(dx*s-dz*c)-1.55),Math.max(0,Math.abs(dx*c+dz*s)-.9))
}
/** With the pedal held and one pull at the bars, begun so many metres before the mark: how near they come to any animal, and whether they arrive. */
function swerve(target:number,mark:number,before:number,steer:number,held:number,hz:number) {
  const {play,met,eye}=begin(target),{route,run}=play,step=1/hz,way=new Way(route),reach=[...met.fold!.sheep.map(s=>[s.body,.5] as const),...met.horses.map(b=>[b,1.1] as const),[met.dog!,.5] as const]
  // From 60 m further back, at the pace they have there.
  const from=Math.max(way.long-route.distances[target?route.stops[target-1]:0]+2,mark-before-60),index=route.distances.findIndex(d=>way.long-d>=from),p=route.path[index],q=route.path[index+1]
  Object.assign(run,{x:p.x,z:p.z,yaw:Math.atan2(q.x-p.x,p.z-q.z),speed:Math.min(16,route.limits[index])});play.cursor=index+1
  let near=99,pulls=held,t=0
  for(;t<45&&play.target===target&&play.phase==='drive';t+=step) {
    const at=way.long-route.distances[play.cursor],pull=at>=mark-before&&pulls>0
    if(pull)pulls-=step
    play.update(step,pull?{...gas,steer}:gas)
    met.update(step,eye.set(run.x,0,run.z))
    for(const [body,size] of reach)if(body.air<1.2)near=Math.min(near,clear(run,body)-size)
  }
  // And he sits there while the last picture stands.
  if(play.phase==='outro')for(let i=0;i<hz;i++){play.update(step,gas);near=Math.min(near,clear(run,met.dog!)-.5)}
  return {near,arrives:play.target!==target||(play.phase as string)==='outro',pulled:pulls<held}
}
// The ewes lie in the way and get out of it by themselves, at the last moment if need be. Everybody else stays where he is.
for(const [name,target,mark,room] of [['the ewes',0,meets.sheep,.3],['the horses',1,meets.horses+9,1],['the toolbox',2,'stop',1],['the workshop',3,'stop',1]] as const)
  test('whoever pulls at the bars on the way to '+name+' comes near no animal, and arrives',{timeout:600_000},()=>{
    const {stops,distances}=trailRoutes.six,at=mark==='stop'?distances[0]-distances[stops[target]]:mark
    let near=99,where='',runs=0
    for(const hz of [30,60])for(const steer of [-1,1])for(const held of [.2,.5,1])for(let k=1;k<=10;k++) {
      const one=swerve(target,at,k*6,steer,held,hz),how=[hz+' Hz',steer<0?'A':'D',held+' s',k*6+' m before'].join(', ')
      assert.ok(one.pulled,'he never pulled: '+how)
      assert.ok(one.arrives,'they never arrive: '+how)
      if(one.near<near){near=one.near;where=how}
      runs++
    }
    console.log(name,runs,'runs, nearest',near.toFixed(2),'m:',where)
    assert.ok(near>=room,'the machine comes as near as '+near.toFixed(2)+' m: '+where)
  })

test('what waits ahead hears the second seat: it jumps, and comes aboard the moment the machine is there',()=>{
  const wait=(call:boolean)=>{
    const {play}=begin()
    let jumped=0,stands=0
    for(let i=0;i<60*30&&!play.target;i++) {
      const item=call&&play.calling&&!play.called
      play.update(dt,{...gas,item})
      if(play.skip)jumped++
      if(play.stopped)stands+=dt
    }
    assert.equal(play.target,1)
    return {jumped,stands}
  }
  const alone=wait(false),two=wait(true)
  assert.equal(alone.jumped,0)
  assert.ok(two.jumped>8)
  assert.ok(two.stands<alone.stands-.8,'it takes '+two.stands.toFixed(1)+' s instead of '+alone.stands.toFixed(1))
})

test('whoever leaves leaves nothing of it on the graphics card',()=>{
  const {met,root}=begin(),kept=new Map<string,number>()
  root.traverse(o=>{
    if(!(o instanceof Mesh))return
    for(const part of [o.geometry,...[o.material].flat()]){kept.set(part.uuid,0);part.addEventListener('dispose',()=>kept.set(part.uuid,kept.get(part.uuid)!+1))}
  })
  assert.ok(kept.size>10)
  met.dispose()
  // The stage gives back whatever still hangs in the scene.
  dispose(root)
  assert.deepEqual([...kept.values()].filter(n=>!n),[],'something is never given back')
})