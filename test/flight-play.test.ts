import assert from 'node:assert/strict'
import test from 'node:test'
import { airstrip } from '../src/airstrip'
import { drivingSurface } from '../src/field-session'
import { FlightPlay, flightIntro, flightKey, readFlight } from '../src/flight-play'
import { flightRoute, flightStart, flightTitle, runway, runwayYaw, touchdown, type FlightId } from '../src/flight-routes'
import { isIcelandic, setLanguage } from '../src/i18n'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'
import type { Drive } from '../src/types'

const ground=drivingSurface(road624)
const land=terrainFor(road624)
const ids:FlightId[]=['heli','plane','haywing']
const gas:Drive={throttle:1,steer:0,brake:0,reset:false,handbrake:false,boost:false,
  clutch:0,shiftUp:false,shiftDown:false}
const idle={...gas,throttle:0}
const expected={
  heli:['search','lift','deliver','search','lift','deliver'],
  plane:['mail','mail','mail','mail','mail'],
  haywing:['gust','streamer','gust','streamer','gust','streamer','gust','streamer'],
}
function memory() {
  const data=new Map<string,string>()
  return {getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{data.set(key,value)}}
}
function launch(id:FlightId,store=memory()) {
  const p=new FlightPlay(id,ground,false,undefined,store)
  for(let i=0;i<p.lineCount && p.phase==='intro';i++)p.advance()
  assert.equal(p.phase,'drive')
  return p
}
function arrive(p:FlightPlay,until:()=>boolean,step:Drive=gas,seconds=120) {
  for(let i=0;i<seconds*20 && !until();i++)p.update(.05,step)
  assert.ok(until(),p.id+' stalled at '+p.target+' '+p.goal.action)
}

test('all launches and soft arrivals use the existing airstrip, and only helpers speak',t=>{
  const original=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(original))
  for(const id of ids) {
    const p=new FlightPlay(id,ground,false)
    assert.deepEqual([p.x,p.z],[flightStart.x,flightStart.z])
    assert.equal(p.height,0)
    assert.ok(Math.abs(runway.project(p.x,p.z).along-30)<1e-7)
    assert.equal(p.yaw,runwayYaw)
    const goals=flightRoute(id,ground)
    assert.equal(goals[0].action,'takeoff')
    assert.equal(goals.at(-2)?.action,'approach')
    assert.equal(goals.at(-1)?.action,'land')
    for(const g of goals) {
      assert.ok(Number.isFinite(g.yaw) && g.y>=ground(g.x,g.z))
      if(['lift','deliver','mail'].includes(g.action)) {
        assert.ok(!land.wet(g.x,g.z) && !land.inYard(g.x,g.z),'supply jobs need open ground')
      }
      if(['takeoff','land'].includes(g.action)) {
        const {along,lateral}=runway.project(g.x,g.z)
        assert.ok(along>0 && along<airstrip.length && Math.abs(lateral)<.001)
      }
    }
    for(const [i,line] of flightIntro[id].entries()) {
      p.update(.1,gas)
      assert.equal(p.phase,'intro')
      assert.equal(p.line,line)
      assert.equal(p.hostIndex,i)
      assert.equal(p.hasFollowingLine,i+1<flightIntro[id].length)
      assert.ok(!['aron','joi'].includes(line.speaker))
      setLanguage('is')
      const is=[flightTitle(id),p.line.text,p.label,p.goal.place]
      setLanguage('en')
      const en=[flightTitle(id),p.line.text,p.label,p.goal.place]
      for(let j=0;j<en.length;j++)assert.ok(is[j] && en[j] && is[j]!==en[j])
      p.advance()
    }
    assert.equal(p.phase,'drive')
    assert.equal(p.hostIndex,undefined)
    for(let i=0;i<50;i++)p.update(.1,idle)
    assert.equal(p.speed,0)
    assert.equal(p.height,0)
  }
})

test('held throttle and single helper taps complete all flights through real terrain at different frame rates',()=>{
  for(const id of ids)for(const [hz,boost] of [[10,true],[30,false],[60,true],[120,false]] as const) {
    const store=memory()
    const p=launch(id,store)
    const jobs:string[]=[]
    let touchdownAt=0,worked=false,extraLift=0
    for(let i=0;i<hz*320 && p.phase==='drive';i++) {
      const {y,goal,cargo}=p
      const item=p.canAct
      if(item)jobs.push(goal.action)
      p.update(1/hz,{...gas,item,boost,helper:true})
      const surface=ground(p.x,p.z)
      assert.ok(p.y>=surface && p.y>=0,'aircraft went into the terrain')
      assert.ok(Math.abs(p.y-y)*hz<=15.5,id+' abrupt altitude change on '+goal.action)
      assert.ok(Math.abs(p.bank)<=.6 && Math.abs(p.pitch)<.5)
      assert.ok(p.rotor>=0 && p.rotor<=1 && p.boost>=0 && p.boost<=1)
      if(p.boost>.8)worked=true
      if(p.progress && ['lift','deliver','search'].includes(p.goal.action)) {
        assert.equal(p.distance,0)
        assert.equal(p.speed,0)
        assert.equal(p.cargo,p.goal.action==='deliver')
        assert.ok(Math.abs(p.height-(p.goal.action==='search'?36:12))<.001)
      }
      if(cargo!==p.cargo)assert.equal(goal.action,p.cargo?'lift':'deliver')
      if(p.goal.action==='gust' && p.progress)extraLift=Math.max(extraLift,p.y-p.goal.y)
      if(goal.action==='land' && !p.height && !touchdownAt)touchdownAt=runway.project(p.x,p.z).along
      if(p.height===0)assert.ok(Math.abs(runway.project(p.x,p.z).lateral)<.05)
    }
    if(boost)assert.ok(worked)
    if(id==='haywing')assert.ok(extraLift>23)
    assert.equal(p.phase,'outro')
    assert.equal(p.landed,true)
    assert.equal(p.jobs,p.total)
    assert.deepEqual(jobs,expected[id])
    assert.equal(p.cargo,false)
    assert.ok(Math.abs(touchdownAt-(id==='heli'?312:touchdown))<4)
    assert.equal(p.yaw,runwayYaw)
    assert.deepEqual([p.speed,p.height,p.pitch,p.bank],[0,0,0,0])
    assert.equal(p.score,p.total*100+100+10*p.goals.filter(g=>g.action==='ring').length)
    assert.deepEqual(readFlight(id,store),{active:null,completed:1,best:p.score})
    p.update(.1,gas)
    assert.equal(p.phase,'outro')
    assert.ok(!['aron','joi'].includes(p.line.speaker))
    p.advance()
    p.advance()
    assert.equal(p.phase,'done')
    assert.equal(readFlight(id,store).completed,1)
    assert.equal(new FlightPlay(id,ground,true,undefined,store).phase,'intro')
  }
})

test('letting go holds the helicopter or circles a missed job and an early press survives the next pass',()=>{
  for(const id of ids) {
    const p=launch(id)
    arrive(p,()=>p.interact && p.distance<160)
    if(id!=='heli')assert.equal(p.canAct,false)
    arrive(p,()=>p.inRange)
    const first=p.target
    for(let i=0;i<700;i++) {
      p.update(.05,idle)
      assert.equal(p.target,first)
      assert.ok(p.canAct && p.distance<105)
      assert.ok(p.height>=10)
    }
    if(id==='heli')assert.deepEqual([p.speed,p.distance,p.bank],[0,0,0])
    else assert.ok(p.speed>15 && p.bank>0)
    p.update(.05,{...idle,item:true})
    assert.ok(p.progress>0 || p.queued)
    arrive(p,()=>p.target>first,idle,18)
    assert.equal(p.jobs,1)
    assert.ok(!p.queued && !p.progress)
    if(id==='heli')assert.equal(p.goal.action,'lift')
  }
})

for(const id of ['plane','haywing'] as const) {
  test(id+' accepts a single late tap after an off-centre pass',()=>{
    const p=launch(id)
    for(let i=0;i<60*90 && (!p.interact || p.distance>30);i++)p.update(1/60,gas)
    assert.ok(p.interact && p.distance<=30)
    const target=p.target,score=p.score
    for(let i=0;i<60;i++)p.update(1/60,{...gas,steer:1})
    // Let a whole orbit go by without a tap, then ask on the far side.
    for(let i=0;i<60*18;i++)p.update(1/60,idle)
    assert.ok(p.canAct && !p.inRange)
    assert.equal(p.target,target)
    assert.equal(p.jobs,0)
    p.update(1/60,{...idle,item:true})
    assert.ok(p.queued)
    arrive(p,()=>p.target>target,idle,18)
    assert.equal(p.jobs,1)
    assert.equal(p.score,score+100)
    assert.ok(!p.queued && !p.progress)
  })
}

test('the passenger can point, steering can earn a bullseye, and releasing the stick brings the pilot back',()=>{
  const p=launch('plane')
  arrive(p,()=>p.target===1)
  p.update(.05,{...gas,item:true})
  assert.ok(p.signal>0)
  assert.equal(p.score,0)
  arrive(p,()=>p.distance<30)
  arrive(p,()=>p.target===2,{...gas,steer:.21},2)
  assert.ok(p.precise)
  assert.equal(p.score,35)
  for(let i=0;i<43;i++)p.update(.05,{...gas,steer:-1,boost:true})
  assert.ok(p.bank<-.4)
  arrive(p,()=>p.target===3,gas,40)
  assert.equal(p.score,45)
  arrive(p,()=>p.distance<190)
  assert.ok(!p.canAct)
  p.update(.05,{...gas,item:true})
  assert.ok(p.queued,'the helper pressed before the cue')
  arrive(p,()=>p.jobs===1,gas,15)
})

test('the steering assist rejoins every leg after a boosted turn in either direction',()=>{
  for(const id of ids) {
    const goals=flightRoute(id,ground)
    for(let target=1;target<goals.length-1;target++)for(const steer of [-1,1]) {
      const store=memory()
      store.setItem(flightKey(id),JSON.stringify({active:{target,score:0,queued:false}}))
      const p=new FlightPlay(id,ground,true,undefined,store)
      for(let i=0;i<800 && p.target===target;i++) {
        p.update(.1,{...gas,boost:true,item:p.canAct,steer:i<24?steer:0})
        assert.ok(p.y>=ground(p.x,p.z))
      }
      assert.equal(p.target,target+1,id+' at '+target)
      if(goals[target].action==='ring')assert.ok(Math.abs(p.y-goals[target].y)<goals[target].radius)
    }
  }
})

test('exit, reload and reset preserve independent checkpoints, queued actions and the sling load',()=>{
  const store=memory()
  for(const id of ids) {
    let p=launch(id,store)
    for(let i=0;i<7000 && p.phase==='drive';i++) {
      const before=p.target
      const pressed=p.canAct
      p.update(.05,{...gas,item:pressed,helper:i%2===0})
      if(p.phase!=='drive' || (!pressed && before===p.target))continue
      const {target,cargo,jobs,score}=p
      const saved=readFlight(id,store).active!
      assert.equal(saved.target,target)
      assert.equal(saved.score,score)
      assert.equal(saved.queued,pressed)
      p=new FlightPlay(id,ground,true,undefined,store)
      assert.deepEqual([p.phase,p.target,p.cargo,p.jobs,p.score,p.queued],
        ['drive',target,cargo,jobs,score,pressed])
      const {x,z}=p
      p.update(.05,gas)
      p.update(.05,{...gas,reset:true})
      assert.deepEqual([p.x,p.z,p.queued],[x,z,pressed])
    }
    assert.equal(p.phase,'outro')
  }
  for(const id of ids)assert.equal(readFlight(id,store).completed,1)
  const best=readFlight('heli',store).best
  store.setItem(flightKey('heli'),JSON.stringify({best,active:{score:5000,target:100,queued:true}}))
  assert.deepEqual(readFlight('heli',store),{completed:0,best,active:null})
  const blocked={getItem(){throw Error('disabled')},setItem(){throw Error('full')}}
  for(const id of ids) {
    const p=new FlightPlay(id,ground,false,undefined,blocked)
    p.advance()
    p.advance()
    arrive(p,()=>p.target===1)
    assert.equal(readFlight(id,blocked).active?.target,1)
  }
})
