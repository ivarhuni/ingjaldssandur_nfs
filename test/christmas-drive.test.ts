import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { ChristmasDrive, christmasConvoy, christmasKey, christmasStops, readChristmas } from '../src/christmas-drive'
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
function start(store=memory(),resume=true,seed=31,kit:Tune['kit']='street') {
  const notes:number[]=[]
  const drive=new ChristmasDrive(resume,hz=>notes.push(hz),store,seed)
  const run=new RoamDrive(land,car,{...makeTune(car),kit})
  drive.place(run)
  function tick(input:Drive & {helper?:boolean}=gas,dt=1/30) {
    run.update(dt,drive.controls(dt,run,input))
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
  assert.equal(drive.lineCount,3)
  for(let i=0;i<3;i++) {
    assert.equal(drive.phase,'intro')
    say(drive)
    drive.advance()
  }
}

test('gas alone crosses Áin, visits all four farms and lights Sæból without a recovery',()=>{
  const deck=road624.at(bridge).position
  for(const [hz,kit,collect] of [[15,'rally',true],[30,'street',false],[60,'turbo',true],
      [120,'rally',false]] as const) {
    const store=memory()
    const {drive,run,tick,notes}=start(store,false,12345,kit)
    tick()
    assert.equal(run.speed,0)
    go(drive)
    let crossed=false,boosted=false,possible=0
    for(const [leg,stop] of christmasStops.entries()) {
      assert.equal(drive.lit,leg)
      assert.equal(drive.stop,stop)
      say(drive)
      assert.ok(drive.distance>800)
      possible+=drive.stars.filter(s=>s.bonus).length
      for(let frame=0;frame<hz*120 && drive.phase==='drive';frame++) {
        const before=drive.bonus
        tick(collect && drive.canCollect?{...gas,item:true}:gas,1/hz)
        if(drive.bonus>before) {
          assert.equal(drive.spark,1)
          assert.equal(drive.boost,1)
          assert.equal(run.nitro,1)
        }
        boosted ||= run.boosting
        crossed ||= Math.hypot(run.x-deck.x,run.z-deck.z)<1
        assert.equal(run.impact,0)
        if(drive.phase==='drive')assert.equal(run.recovered,false)
      }
      assert.equal(drive.phase,'game',stop.name+' '+kit)
      assert.equal(drive.lit,leg)
      assert.deepEqual([run.x,run.z,run.speed],[stop.x,stop.z,0])
      assert.equal(readChristmas(store).active?.phase,'game')
      if(collect)assert.equal(drive.bonus,possible,'a child can call each blue star with one early press')
      drive.light(run)
      if(leg<3) {
        assert.equal(drive.arrival,1)
        tick()
        assert.equal(run.speed,0,'wait for the house lights')
        assert.equal(readChristmas(store).active?.leg,leg+1)
      }
    }
    assert.ok(crossed)
    assert.ok(possible>24)
    if(collect)assert.ok(boosted)
    assert.equal(notes.length,drive.bonus+4)
    assert.equal(drive.score,400+10*drive.bonus)
    assert.deepEqual(readChristmas(store),{completed:1,active:null,best:drive.score})
    drive.light(run)
    tick()
    assert.equal(drive.lineIndex,0)
    for(let i=0;i<3;i++) {
      assert.equal(drive.phase,'finale')
      say(drive)
      tick({...gas,item:true})
    }
    assert.equal(drive.phase,'done')
    assert.equal(readChristmas(store).completed,1)
    const fresh=start(store,true,99)
    assert.equal(fresh.drive.phase,'intro')
    assert.equal(fresh.drive.seed,99)
    go(fresh.drive)
    assert.equal(readChristmas(store).best,drive.score)
  }
})

test('every checkpoint, including partial minigames, resumes on its route with the same stars',()=>{
  const store=memory()
  let {drive,run,tick}=start(store,false,881)
  go(drive)
  const other=start(store,false,989).drive
  assert.notDeepEqual(drive.stars,other.stars)
  for(let leg=0;leg<4;leg++) {
    const stars=drive.stars
    for(let frame=0;frame<6000 && drive.phase==='drive';frame++) {
      const before=drive.target
      tick({...gas,helper:true,boost:true})
      if(drive.target!==before) {
        const saved=readChristmas(store).active!
        assert.equal(saved.target,drive.target)
        assert.equal(saved.bonus,drive.bonus)
        assert.equal(saved.leg,leg)
        assert.equal(saved.seed,881)
        const again=start(store)
        assert.deepEqual(again.drive.stars,stars)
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
    drive.milestone(5)
    drive.milestone(3)
    drive.milestone(99)
    const before=readChristmas(store).active
    assert.equal(before?.earned,5)
    ;({drive,run,tick}=start(store))
    assert.equal(drive.phase,'game')
    assert.equal(drive.seed,881)
    assert.equal(drive.earned,5)
    assert.equal(drive.leg,leg)
    assert.equal(drive.bonus,before?.bonus)
    assert.deepEqual([run.x,run.z],[drive.stop.x,drive.stop.z])
    drive.advance()
    assert.equal(drive.phase,'game')
    drive.light(run)
  }
  assert.equal(drive.lit,4)
  assert.equal(readChristmas(store).active,null)
})

test('manual steering overrides guidance and the passenger can call a star without steering',()=>{
  const {drive,run,tick}=start()
  go(drive)
  const turn={...gas,steer:-.71}
  assert.equal(drive.controls(.05,run,turn).steer,turn.steer)
  const brake={...gas,throttle:0,brake:1}
  assert.equal(drive.controls(.05,run,brake).brake,1)
  for(let i=0;i<300 && !drive.canCollect;i++)tick()
  assert.equal(drive.canCollect,true)
  tick({...gas,item:true})
  assert.equal(drive.canCollect,false)
  for(let i=0;i<150 && !drive.bonus;i++)tick()
  assert.equal(drive.bonus,1)
  assert.equal(drive.score,10)
  tick({...gas,reset:true})
  assert.equal(drive.score,10)
  assert.equal(drive.boost,0)
})

test('a malformed or unwritable Christmas journal cannot block the route',()=>{
  const empty={completed:0,best:0,active:null}
  for(const invalid of ['null','[]','not json',JSON.stringify({completed:-3,best:1.4,
    active:{phase:'game',leg:4,earned:4,target:999,seed:1,bonus:0}})]) {
    assert.deepEqual(readChristmas(memory(invalid)),empty)
  }
  const denied={getItem(){throw Error('denied')},setItem(){throw Error('denied')}}
  const drive=new ChristmasDrive(false,undefined,denied,64)
  go(drive)
  assert.equal(readChristmas(denied).active?.seed,64)
  assert.equal(new ChristmasDrive(true,undefined,denied).phase,'drive')
})

test('the convoy home waits on the ploughed road record of mission 16',()=>{
  assert.equal(christmasConvoy.ploughed(),undefined)
})

test('a mid-stop checkpoint from a build that counted eight lights resumes as whole rounds',()=>{
  const store=memory()
  const {drive,tick}=start(store,false,881)
  go(drive)
  for(let frame=0;frame<6000 && drive.phase==='drive';frame++)tick({...gas,helper:true,boost:true})
  assert.equal(drive.phase,'game')
  drive.milestone(2)
  const marked=JSON.parse(store.getItem(christmasKey)!)
  assert.equal(readChristmas(store).active?.earned,2)
  // v1.2.0 and v1.3.0 wrote the same shape with no format mark and earned
  // counted out of 8; rounds of 3, 3 and 2 lights end at 3, 6 and 8.
  for(const [lights,rounds] of [[0,0],[2,0],[3,1],[5,1],[6,2],[7,2],[8,3]]) {
    const {format,...old}=marked
    assert.equal(format,2)
    const legacy=memory(JSON.stringify({...old,active:{...old.active,earned:lights}}))
    assert.equal(readChristmas(legacy).active?.earned,rounds,lights+' of 8 lights')
  }
})
