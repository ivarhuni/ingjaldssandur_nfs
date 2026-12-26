import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { ChristmasDrive, christmasConvoy, christmasKey, christmasStops, idleHelp, lightTime, readChristmas } from '../src/christmas-drive'
import { bridge } from '../src/descent'
import { setLanguage } from '../src/i18n'
import { road624 } from '../src/road-624'
import { RoamDrive } from '../src/roam-drive'
import { terrainFor } from '../src/terrain-height'
import type { Drive, Tune } from '../src/types'

const land=terrainFor(road624)
const car=cars.find(c=>c.id==='cx30')!
const gas:Drive={throttle:1,steer:0,brake:0,handbrake:false,reset:false,clutch:0,
  boost:false,shiftUp:false,shiftDown:false}
function memory(value:string|null=null) {
  return {
    getItem(key:string) {assert.equal(key,christmasKey);return value},
    setItem(key:string,next:string) {assert.equal(key,christmasKey);value=next},
  }
}
test('begun anew is begun anew, also for whoever leaves in the introduction, and the best stays',()=>{
  const s=memory(JSON.stringify({format:3,completed:1,best:400,active:{leg:2,target:0,phase:'drive',earned:0}}))
  assert.equal(new ChristmasDrive(true,undefined,s).leg,2)
  new ChristmasDrive(false,undefined,s)
  assert.deepEqual(readChristmas(s),{completed:1,best:400,active:null})
  assert.equal(new ChristmasDrive(true,undefined,s).phase,'intro')
})
function start(store=memory(),resume=true,kit:Tune['kit']='street') {
  const notes:number[]=[]
  const drive=new ChristmasDrive(resume,hz=>notes.push(hz),store)
  const run=new RoamDrive(land,car,{...makeTune(car),kit})
  drive.place(run)
  function tick(input:Drive=gas,dt=1/30) {
    const controls=drive.controls(dt,run,input)
    if(drive.phase!=='game')run.update(dt,controls)
    drive.update(dt,run,input)
  }
  return {drive,run,tick,notes}
}

function say(drive:ChristmasDrive) {
  const line=drive.line
  assert.ok(!['aron','joi'].includes(line.speaker))
  setLanguage('is')
  const is=line.text
  setLanguage('en')
  assert.notEqual(is,line.text)
  assert.ok(is && line.text)
}
function go(drive:ChristmasDrive) {
  assert.equal(drive.lineCount,2)
  for(let i=0;i<2;i++) {
    assert.equal(drive.phase,'intro')
    say(drive)
    drive.advance()
  }
}

test('a held pedal and nothing else drives to all four farms, lights them and ends by itself in under six minutes',()=>{
  const deck=road624.at(bridge).position
  for(const [hz,kit] of [[15,'rally'],[30,'street'],[60,'turbo'],[120,'rally']] as const) {
    const store=memory()
    const {drive,run,tick,notes}=start(store,false,kit)
    let crossed=false,seconds=0,fastest=0,leg=-1
    while(drive.phase!=='done') {
      seconds+=1/hz
      assert.ok(seconds<360,kit+' stands in '+drive.phase+' at '+drive.stop.name)
      const phase=drive.phase
      tick(gas,1/hz)
      if(phase==='intro')assert.ok(seconds<1.2)
      fastest=Math.max(fastest,run.speed)
      crossed ||= Math.hypot(run.x-deck.x,run.z-deck.z)<1
      assert.equal(run.impact,0)
      if(phase==='drive' && drive.phase==='drive')assert.equal(run.recovered,false)
      if(phase==='drive' && drive.phase==='game') {
        assert.equal(drive.leg,++leg)
        assert.deepEqual([run.x,run.z,run.speed],[drive.stop.x,drive.stop.z,0])
        assert.equal(readChristmas(store).active?.phase,'game')
        assert.equal(notes.length,leg*2)
      }
    }
    assert.equal(leg,3)
    assert.ok(crossed)
    assert.ok(fastest*3.6<=107,'at most about a hundred on the dial, not '+fastest*3.6)
    // Two soft notes for a house, and no other sound of the mission's own.
    assert.deepEqual(notes,[0,1,2,3].flatMap(()=>[392,523.25]))
    assert.equal(drive.score,400)
    assert.deepEqual(readChristmas(store),{completed:1,active:null,best:400})
    assert.equal(start(store,true).drive.phase,'intro')
  }
})

test('with no key at all the evening still goes on by itself to the end',()=>{
  const {drive,tick}=start(memory(),false)
  const still={...gas,throttle:0}
  let seconds=0,first=0
  while(drive.phase!=='done') {
    tick(still)
    seconds+=1/30
    if(!first && drive.leg)first=seconds
    assert.ok(seconds<600,drive.phase+' '+drive.stop.name)
  }
  assert.ok(first>idleHelp)
})

test('the lights come on while a pedal is held, stay when it is let go, and a press adds an eighth',()=>{
  const store=memory()
  const {drive,run,tick}=start(store,false)
  go(drive)
  while(drive.phase==='drive')tick()
  const still={...gas,throttle:0}
  assert.equal(drive.glow,0)
  for(let i=0;i<60;i++)tick()
  const reached=drive.glow
  assert.ok(Math.abs(reached-2/lightTime)<.02)
  for(let i=0;i<60;i++)tick(still)
  assert.equal(drive.glow,reached)
  tick({...still,item:true})
  assert.ok(Math.abs(drive.glow-reached-1/8)<1e-9)
  assert.equal(readChristmas(store).active?.earned,Math.floor(drive.glow*8))
  // Left for a while and come back to: as many lights as before.
  const again=start(store)
  assert.equal(again.drive.phase,'game')
  assert.equal(again.drive.glow,drive.earned/8)
  assert.deepEqual([again.run.x,again.run.z],[run.x,run.z])
  again.drive.advance()
  assert.equal(again.drive.phase,'game')
})

test('each farm calls for five seconds at the start of its own stretch, and nobody calls to Hraun',()=>{
  const {drive,run,tick}=start()
  go(drive)
  assert.equal(drive.calling,false)
  for(const [leg,who] of [[1,'sigurvins'],[2,'gummi'],[3,'betty']] as const) {
    drive.phase='game'
    drive.light(run)
    assert.equal(drive.leg,leg)
    assert.equal(drive.calling,false,'first the lit house')
    while(drive.arrival)tick()
    say(drive)
    assert.equal(drive.line.speaker,who)
    let shown=0
    while(drive.calling) {tick();shown+=1/30}
    assert.ok(Math.abs(shown-5)<.1)
  }
})

test('a trigger pressed two fifths of the way lights every bulb it has driven to, and so does nobody who only steers',()=>{
  for(const [input,most] of [[{...gas,throttle:.4},7],[{...gas,throttle:0,steer:1},27]] as const) {
    const {drive,tick}=start()
    go(drive)
    drive.phase='game'
    let clock=0
    while(drive.phase==='game'&&clock<60) {tick(input);clock+=1/30}
    assert.equal(drive.lit,1)
    assert.ok(clock<most,'it took '+clock.toFixed(1)+' s')
  }
})

test('every checkpoint resumes on its route and a called helicopter sets him back on it',()=>{
  const store=memory()
  let {drive,run,tick}=start(store,false)
  go(drive)
  for(let leg=0;leg<4;leg++) {
    for(let frame=0;frame<9000 && drive.phase==='drive';frame++) {
      const before=drive.target
      tick()
      if(drive.target!==before && drive.phase==='drive') {
        const saved=readChristmas(store).active!
        assert.equal(saved.target,drive.target)
        assert.equal(saved.leg,leg)
        const again=start(store)
        assert.deepEqual(again.drive.posts,drive.posts)
        assert.equal(again.drive.target,drive.target)
        if(drive.target===4) {
          ;({drive,run,tick}=again)
          const startX=run.x,startZ=run.z
          for(let i=0;i<8;i++)tick()
          tick({...gas,reset:true})
          assert.deepEqual([run.x,run.z,run.speed],[startX,startZ,0])
          assert.deepEqual(readChristmas(store).active,saved)
        }
      }
    }
    assert.equal(drive.phase,'game')
    ;({drive,run,tick}=start(store))
    assert.equal(drive.phase,'game')
    assert.equal(drive.leg,leg)
    assert.deepEqual([run.x,run.z],[drive.stop.x,drive.stop.z])
    drive.light(run)
  }
  assert.equal(drive.lit,4)
  assert.equal(readChristmas(store).active,null)
})

test('manual steering and the brake override the guidance, and a press on the road does nothing',()=>{
  const {drive,run,tick,notes}=start()
  go(drive)
  const turn={...gas,steer:-.71}
  assert.equal(drive.controls(.05,run,turn).steer,turn.steer)
  const brake={...gas,throttle:0,brake:1}
  assert.equal(drive.controls(.05,run,brake).brake,1)
  for(let i=0;i<90;i++)tick({...gas,item:true,boost:true})
  assert.equal(run.boosting,false)
  assert.deepEqual(notes,[])
})

test('a malformed or unwritable Christmas journal cannot block the route',()=>{
  const empty={completed:0,best:0,active:null}
  for(const invalid of ['null','[]','not json',JSON.stringify({completed:-3,best:1.4,
    active:{phase:'game',leg:4,earned:4,target:999,seed:1,bonus:0}})]) {
    assert.deepEqual(readChristmas(memory(invalid)),empty)
  }
  const denied={getItem(){throw Error('denied')},setItem(){throw Error('denied')}}
  const drive=new ChristmasDrive(false,undefined,denied)
  go(drive)
  assert.equal(readChristmas(denied).active?.phase,'drive')
  assert.equal(new ChristmasDrive(true,undefined,denied).phase,'drive')
})

test('the convoy home waits on the ploughed road record of mission 16',()=>{
  assert.equal(christmasConvoy.ploughed(),undefined)
})

test('a stop left half lit by an older game goes on with the lights it had',()=>{
  const store=memory()
  const {drive,run}=start(store,false)
  go(drive)
  drive.target=drive.posts.length-1
  drive.phase='game'
  drive.place(run)
  drive.update(.001,run,{...gas,item:true})
  const {format,active}=JSON.parse(store.getItem(christmasKey)!)
  assert.equal(format,3)
  assert.equal(active.earned,1)
  const old=(format:number|undefined,earned:number)=>
    readChristmas(memory(JSON.stringify({format,active:{...active,bonus:7,seed:12,earned}}))).active?.earned
  // The first two versions counted eighths, format 2 rounds of 3, 3 and 2.
  for(const n of [0,3,7,8])assert.equal(old(undefined,n),n)
  for(const [rounds,lights] of [[0,0],[1,3],[2,6],[3,8]])assert.equal(old(2,rounds),lights)
})
