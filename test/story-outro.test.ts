import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { drivingSurface } from '../src/field-session'
import { Flight } from '../src/flight'
import { FlightPlay } from '../src/flight-play'
import { Kubb } from '../src/kubb'
import { KubbMatch } from '../src/kubb-match'
import { road624 } from '../src/road-624'
import type { FamilyField } from '../src/saga'
import { flockSize, ShepherdPlay } from '../src/shepherd-play'
import { terrainFor } from '../src/terrain-height'
import { atlasIds, type AtlasId } from '../src/story-atlas'
import { ValleyJournal } from '../src/story-journal'
import { Trailride } from '../src/trailride'
import { TrailDrive } from '../src/trailride-drive'
import type { Drive } from '../src/types'

// Exercise the real activity state and field getters without constructing a 3D scene.
registerHooks({
  load:(url,context,next)=>url.endsWith('.css') ? {format:'module',source:'',shortCircuit:true} : next(url,context),
})
const {Shepherd}=await import('../src/shepherd')
const {stampOutro}=await import('../src/saga')
const gas:Drive={throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}

function trip(id:AtlasId) {
  const data=new Map<string,string>()
  let writes=0
  const store={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{
    data.set(key,value)
    if(key==='sandur.story.valley.v1')writes++
  }}
  const reopen=()=>new ValleyJournal(atlasIds,()=>store)
  const journal=reopen()
  journal.visit(id)
  function check(field:FamilyField,score?:number) {
    stampOutro(field,journal)
    assert.deepEqual(reopen().stamps(0),score===undefined?[]:[id])
    if(score===undefined) {
      assert.equal(writes,1)
      return
    }
    assert.equal(field.phase,'outro')
    // Reaching the results screen or a lower-scoring replay cannot pay twice.
    journal.finish(id,score)
    journal.finish(id,score-1)
    assert.equal(writes,2)
    assert.equal(JSON.parse(data.get('sandur.story.valley.v1')!).records[id],score)
  }
  return {store,check}
}

test('landing stamps each flight before the goodbye can be interrupted',()=>{
  const ground=drivingSurface(road624)
  for(const kind of ['plane','heli','haywing'] as const) {
    const {store,check}=trip(kind)
    const play=new FlightPlay(kind,ground,false,undefined,store)
    const field=Object.assign(Object.create(Flight.prototype),{kind,play})
    while(play.phase==='intro')play.advance()
    check(field)
    for(let i=0;i<3200 && play.phase==='drive';i++)play.update(.1,{...gas,item:play.canAct})
    check(field,play.score)
  }
})

test('returning home stamps all three trail rides and the completed flock',()=>{
  const bike=cars.find(c=>c.id==='motorbike')!
  for(const kind of ['quad','six','sled'] as const) {
    const {store,check}=trip(kind)
    const play=new TrailDrive(kind,bike,makeTune(bike),false,store)
    const field=Object.assign(Object.create(Trailride.prototype),{kind,play})
    play.advance()
    check(field)
    for(let i=0;i<3600 && play.phase==='drive';i++)play.update(.1,gas)
    check(field,play.score)
  }
  const {store,check}=trip('shepherd')
  const bikes=makeTune(bike),land=terrainFor(road624)
  const play=new ShepherdPlay(false,land,bike,bikes,store)
  const field=Object.assign(Object.create(Shepherd.prototype),{play})
  play.advance()
  check(field)
  for(let i=0;i<9000 && play.phase==='drive';i++)play.update(.1,gas)
  check(field,flockSize)
})

test('a film of the round-up that is ended early takes the rest of its sounds with it',()=>{
  const heard:string[]=[], shake={name:'shake',t:0,long:5}, ram={name:'ram',t:0,long:4.4}, play={film:shake as object|undefined}
  const field=Object.assign(Object.create(Shepherd.prototype),{play,later:[]})
  const {after,soon}=field as {after(seconds:number,run:()=>void):void,soon(dt:number):void}
  after.call(field,.5,()=>heard.push('rattle'))
  after.call(field,2.4,()=>heard.push('bark'))
  soon.call(field,.6)
  assert.deepEqual(heard,['rattle'])
  play.film=ram
  after.call(field,1.4,()=>heard.push('line'))
  for(let i=0;i<40;i++)soon.call(field,.1)
  assert.deepEqual(heard,['rattle','line'],'the bark belongs to the film before')
  // What play itself asked for goes on into the next film.
  play.film=undefined
  after.call(field,.55,()=>heard.push('answer'))
  play.film=ram
  soon.call(field,.6)
  assert.deepEqual(heard,['rattle','line','answer'])
})

test('only a winning Kubb final stamps the valley before dismissing the result',()=>{
  const {store,check}=trip('kubb')
  const match=new KubbMatch(false,store)
  const field=Object.assign(Object.create(Kubb.prototype),{match})
  for(let round=0;round<3;round++) {
    match.advance()
    for(let i=0;i<3000 && match.phase==='drive';i++)match.update(1/60,{throttle:1})
    assert.equal(match.result,'win')
    check(field,match.complete?match.score:undefined)
  }
  assert(match.complete)
})

test('an old Christmas greeting cannot advance the new line after a manual tap',async()=>{
  const {Christmas}=await import('../src/christmas')
  const {ChristmasDrive}=await import('../src/christmas-drive')
  const {advanceHost,hostIndex}=await import('../src/saga')
  const drive=new ChristmasDrive(false)
  const field=Object.assign(Object.create(Christmas.prototype),{drive,advance:()=>drive.advance()})
  const intro=hostIndex(field)
  field.advance()
  assert.equal(drive.lineIndex,1)
  advanceHost(field,intro)
  assert.equal(drive.lineIndex,1)
  while(drive.lineIndex+1<drive.lineCount) {
    const index:number=drive.lineIndex
    advanceHost(field,index)
    assert.equal(drive.lineIndex,index+1)
  }
  advanceHost(field,hostIndex(field))
  assert.equal(drive.phase,'intro','the last greeting waits for the player')
  field.advance()
  assert.equal(drive.phase,'drive')
})
