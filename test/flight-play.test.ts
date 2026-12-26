import assert from 'node:assert/strict'
import test from 'node:test'
import { airstrip } from '../src/airstrip'
import { drivingSurface } from '../src/field-session'
import { promptWait, FlightPlay, flightIntro, flightKey, flightRouteVersion, readFlight } from '../src/flight-play'
import { flightRoute, flightStart, flightTitle, landing, runway, runwayYaw, type FlightId } from '../src/flight-routes'
import { isIcelandic, setLanguage } from '../src/i18n'
import { Inputs, keyName } from '../src/input'
import { FlightCamera } from '../src/flight-world-camera'
import { Drone } from '../src/herd-drone'
import { StoryControls } from '../src/story-controls'
import { PerspectiveCamera, Vector3 } from 'three'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'
import type { Drive } from '../src/types'

const ground=drivingSurface(road624)
const land=terrainFor(road624)
const ids:FlightId[]=['heli','plane','haywing']
// The helicopter's rescue has its own cases in flight-heli.test.ts.
const winged:FlightId[]=['plane','haywing']
const gas:Drive={throttle:1,steer:0,brake:0,reset:false,handbrake:false,boost:false,
  clutch:0,shiftUp:false,shiftDown:false}
const idle={...gas,throttle:0}
test('begun anew is begun anew, also for whoever leaves in the introduction, and the best stays',()=>{
  for(const id of ids) {
    const map=new Map<string,string>(), s={getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>{map.set(k,v)}}
    s.setItem(flightKey(id),JSON.stringify({active:{target:2,score:100,queued:false},best:300,completed:2,route:flightRouteVersion[id]}))
    assert.equal(new FlightPlay(id,ground,true,undefined,s).target,2)
    new FlightPlay(id,ground,false,undefined,s)
    assert.deepEqual(readFlight(id,s),{active:null,best:300,completed:2})
    assert.equal(new FlightPlay(id,ground,true,undefined,s).phase,'intro')
  }
})
const expected={
  // The lamp lights itself and the hook goes down by itself: nobody is asked for either.
  heli:['deliver','deliver','touchdown'],
  plane:['mail','mail','mail','mail','mail'],
  haywing:['streamer','streamer','streamer','streamer'],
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
    if(id==='heli')assert.equal(goals.at(-1)?.action,'touchdown')
    else {
      assert.equal(goals.at(-2)?.action,'approach')
      assert.equal(goals.at(-1)?.action,'land')
    }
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
  for(const id of winged)for(const [hz,boost] of [[10,true],[30,false],[60,true],[120,false]] as const) {
    const store=memory()
    const p=launch(id,store)
    const jobs:string[]=[]
    let touchdownAt=0,worked=false
    for(let i=0;i<hz*320 && p.phase==='drive';i++) {
      const {y,goal,cargo}=p
      const item=p.canAct
      if(item)jobs.push(goal.action)
      p.update(1/hz,{...gas,item,boost,helper:true})
      const surface=ground(p.x,p.z)
      assert.ok(p.y>=surface && p.y>=0,'aircraft went into the terrain')
      // From the last ring to the landing is a cut.
      assert.ok(goal.action==='approach'&&p.goal.action==='land'||Math.abs(p.y-y)*hz<=15.5,id+' abrupt altitude change on '+goal.action)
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
      if(goal.action==='land' && !p.height && !touchdownAt)touchdownAt=runway.project(p.x,p.z).along
      if(p.height===0)assert.ok(Math.abs(runway.project(p.x,p.z).lateral)<.05)
    }
    if(boost)assert.ok(worked)
    assert.equal(p.phase,'outro')
    assert.equal(p.landed,true)
    assert.equal(p.jobs,p.total)
    assert.deepEqual(jobs,expected[id])
    assert.equal(p.cargo,false)
    assert.ok(Math.abs(touchdownAt-landing.touch)<4)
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

test('over a job the helicopter waits for a hand, and not for long',()=>{
  const p=launch('heli')
  arrive(p,()=>p.canAct && p.goal.action==='deliver',gas,240)
  const first=p.target, before=p.autos, done=p.jobs
  let waited=0
  while(p.canAct && waited<10) {
    p.update(.05,idle)
    waited+=.05
    assert.equal(p.target,first)
    assert.ok(p.height>=10)
  }
  assert.ok(Math.abs(waited-promptWait)<.11,'it pressed after '+waited)
  assert.equal(p.autos,before+1)
  arrive(p,()=>p.target>first,idle,18)
  assert.equal(p.jobs,done+1)
  arrive(p,()=>p.canAct && p.goal.action==='touchdown')
  const alone=p.autos
  p.update(.05,{...idle,item:true})
  assert.ok(p.progress>0 || p.queued)
  assert.equal(p.autos,alone,'a hand was quicker')
})

for(const [id,most] of [['plane',200],['haywing',230]] as const) {
  test(id+' does every job in its ring and comes home with only the pedal',()=>{
    const p=launch(id)
    let t=0,jobs=0
    for(;t<most && p.phase==='drive';t+=.05) {
      const {target,progress,x,z}=p,goal=p.goals[target]
      p.update(.05,gas)
      // A job begins in its own ring on the first pass, and nobody goes round.
      if(!progress && p.progress){jobs++;assert.ok(Math.hypot(goal.x-x,goal.z-z)<=goal.radius+3)}
    }
    assert.equal(p.phase,'outro')
    assert.equal(jobs,p.total)
    assert.equal(p.jobs,p.total)
    for(let i=0;i<20*9;i++)p.update(.05,gas)
    assert.equal(p.phase,'done','the finish comes by itself')
  })
  test(id+' does nothing twice when the item key is pressed before the ring',()=>{
    const p=launch(id)
    arrive(p,()=>p.canAct)
    const first=p.target
    p.update(1/60,{...gas,item:true})
    assert.ok(p.queued)
    assert.equal(p.progress,0,'the ring is where it happens')
    arrive(p,()=>p.target>first,gas,18)
    assert.equal(p.jobs,1)
    assert.ok(!p.queued && !p.progress)
  })
}

test('far from a job a tap does nothing, steering can earn a bullseye, and releasing the stick brings the pilot back',()=>{
  const p=launch('plane')
  arrive(p,()=>p.target===1)
  p.update(.05,{...gas,item:true})
  assert.ok(!p.queued)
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
      store.setItem(flightKey(id),JSON.stringify({active:{target,score:0,queued:false},route:flightRouteVersion[id]}))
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


// Story decision P12 and P13: a hand on the height axis, one rule per aircraft.
const lifted=(lift:number,throttle=1)=>({...gas,throttle,lift})
// Fly the route with hold and taps until a fresh leg, far from its goal.
function leg(p:FlightPlay,target:number) {
  for(let i=0;i<20*200 && !(p.target>=target && !p.progress && p.distance>200);i++)p.update(.05,{...gas,item:p.canAct})
  assert.ok(p.target>=target && p.distance>200)
}
function handFlight(hz:number) {
  const p=launch('heli')
  const run=(seconds:number,input:Drive & {lift?:number})=>{for(let i=0;i<seconds*hz;i++)p.update(1/hz,input)}
  const marks:Record<string,number[]>={}
  const mark=(name:string)=>{marks[name]=[p.x,p.y,p.z,p.speed,p.height]}
  run(20,gas)
  assert.equal(p.hand,0,'guidance flies while no hand is on the height')
  mark('cruise')
  run(4,lifted(1))
  mark('climb')
  run(4,lifted(-1))
  mark('dive')
  run(6,lifted(0,0))
  const y=p.y
  run(5,lifted(0,0))
  mark('hover')
  assert.equal(p.y,y,'let go with no pedal, the helicopter holds its height')
  run(14,lifted(-1,0))
  mark('down')
  return {p,run,marks}
}

test('a scripted hand flight climbs, dives, hovers and sets the helicopter down, the same at 30, 60 and 120 Hz',()=>{
  const runs=[30,60,120].map(hz=>{
    const {p,run,marks}=handFlight(hz)
    assert.ok(marks.climb[4]>marks.cruise[4]+20,'up on the stick climbs')
    assert.ok(marks.dive[4]<marks.climb[4]-25,'down on the stick dives')
    assert.equal(marks.hover[3],0,'hands off means hover')
    assert.equal(p.hand,1)
    assert.ok(p.settled,'a slow helicopter comes down to the grass')
    assert.equal(p.height,0)
    assert.deepEqual([p.speed,p.pitch,p.bank],[0,0,0])
    run(3,lifted(1,0))
    assert.ok(p.height>15,'up again lifts off')
    assert.ok(!p.settled)
    // The rest of the route by hold and taps alone, with the same presses.
    let presses=0
    for(let i=0;i<hz*400 && p.phase==='drive';i++) {
      const item=p.canAct
      if(item)presses++
      p.update(1/hz,{...gas,item})
      assert.ok(p.y>=ground(p.x,p.z))
    }
    assert.equal(p.phase,'outro')
    assert.equal(p.jobs,p.total)
    assert.equal(presses,expected.heli.length)
    return marks
  })
  // Every hand manoeuvre steps on the fixed clock: one path at every rate.
  for(const name of Object.keys(runs[0]))for(const r of runs.slice(1))
    r[name].forEach((v,i)=>assert.ok(Math.abs(v-runs[0][name][i])<1e-9,name))
})

test('a hand sets the helicopter down only on open ground: never in the river, on a farm pad or a steep slope',()=>{
  const slope=(x:number,z:number)=>Math.hypot(ground(x+2,z)-ground(x-2,z),ground(x,z+2)-ground(x,z-2))/4
  const spots=[
    ['Áin',132,610,false],['the Sæból yard',-966,-2570,false],['a steep bank',-136,-432,false],['a meadow',-689,-2301,true],
  ] as const
  assert.ok(land.wet(132,610) && land.inYard(-966,-2570,6) && slope(-136,-432)>1,'the spots are what they say')
  for(const [name,x,z,open] of spots) {
    const p=launch('heli')
    leg(p,2)
    p.x=x
    p.z=z
    p.y=ground(x,z)+30
    p.speed=0
    for(let i=0;i<60*20;i++)p.update(1/60,lifted(-1,0))
    assert.ok(Math.hypot(p.x-x,p.z-z)<1,name+': held over the spot')
    if(open) {
      assert.ok(p.settled,name+': settles')
      assert.equal(p.height,0)
    } else {
      assert.ok(!p.settled,name+': refuses to settle')
      assert.ok(p.height>3.9,name+': hovers clear at '+p.height)
    }
  }
})

test('a hand held up through the approach still lands in the film of the landing, seven seconds and no longer',()=>{
  for(const id of winged) {
    const p=launch(id)
    let start=-1,touchdownAt=0,seconds=0
    for(let i=0;i<60*400 && p.phase==='drive';i++) {
      const was=p.goal.action
      p.update(1/60,{...lifted(1),item:p.canAct})
      if(was==='approach' && p.goal.action==='land')start=p.height
      if(was==='land')seconds+=1/60
      if(p.goal.action==='land' && !p.height && !touchdownAt)touchdownAt=runway.project(p.x,p.z).along
    }
    assert.equal(p.phase,'outro')
    assert.ok(start>4 && start<7,id+' starts its landing at '+start+' m')
    assert.ok(Math.abs(touchdownAt-landing.touch)<4,id+' touches down at '+touchdownAt)
    assert.ok(seconds>6 && seconds<8,id+' lands for '+seconds.toFixed(1)+' s')
  }
})

test('a helicopter flown in high by hand eases onto every job without a jump',()=>{
  const hz=120
  const p=launch('heli')
  let worst=0
  for(let i=0;i<hz*400 && p.phase==='drive';i++) {
    const y=p.y,near=p.interact && p.distance<40
    p.update(1/hz,{...lifted(1),item:p.canAct})
    if(near)worst=Math.max(worst,Math.abs(p.y-y)*hz)
  }
  assert.equal(p.phase,'outro')
  assert.ok(worst<=15.5,'worst vertical speed near a job '+worst)
})

// Frame times at a display rate that is not a whole number of fixed steps.
function frames(kind:'144'|'60 jittered',count:number) {
  if(kind==='144')return Array.from({length:count},()=>1/144)
  // Stamps cut to 0.1 ms with a little scheduling jitter, as browsers report them.
  let seed=7,last=0
  const out:number[]=[]
  for(let i=1;i<=count;i++) {
    seed=(seed*16807)%2147483647
    const stamp=Math.round((i/60+(seed/2147483647-.5)*.0016)*1e4)/1e4
    out.push(stamp-last)
    last=stamp
  }
  return out
}

test('the aircraft is drawn where the fixed clock has carried it, so odd and uneven displays move it evenly',()=>{
  for(const id of ['plane','heli'] as const)for(const kind of ['144','60 jittered'] as const) {
    const p=launch(id)
    leg(p,id==='plane'?6:2)
    const times=frames(kind,400)
    let worst=0
    for(const [i,dt] of times.entries()) {
      const {x,z,speed}=p
      p.update(dt,gas)
      if(i<60)continue
      const expected=(speed+p.speed)/2*dt
      worst=Math.max(worst,Math.abs(Math.hypot(p.x-x,p.z-z)-expected)/expected)
    }
    assert.ok(worst<.05,id+' at '+kind+' Hz moves unevenly: '+worst.toFixed(3))
  }
})

test('the plane always flies forward, trades height for speed and stays between its floor and ceiling',()=>{
  const p=launch('plane'),hand=launch('plane')
  leg(p,6)
  leg(hand,6)
  const start=hand.y
  for(let i=0;i<60;i++) {
    p.update(.05,gas)
    hand.update(.05,lifted(1))
  }
  assert.ok(hand.y>start+20 && hand.y>p.y+10,'up climbs')
  assert.ok(hand.speed<p.speed-5,'a climb costs speed')
  let floor=Infinity,ceiling=0
  for(let i=0;i<30*20;i++) {
    // Down with no pedal, then up at full pedal.
    hand.update(.05,i<200?lifted(-1,0):lifted(1))
    assert.ok(hand.speed>=12,'the plane always flies forward')
    floor=Math.min(floor,hand.height)
    ceiling=Math.max(ceiling,hand.height)
  }
  assert.ok(floor>=17.99 && floor<19,'down stops at the floor: '+floor)
  // The ceiling is 150 m over the ground below; a falling slope can add a
  // step's worth before the hand height follows it down.
  assert.ok(ceiling>140 && ceiling<152,'up stops at the ceiling: '+ceiling)
  // Released, the hand height holds a moment, then guidance takes it back.
  leg(hand,hand.target+1)
  hand.update(.05,lifted(1))
  for(let i=0;i<20;i++)hand.update(.05,gas)
  assert.equal(hand.hand,1)
  for(let i=0;i<40;i++)hand.update(.05,gas)
  assert.equal(hand.hand,0)
})

test('the hay-wing glides: a hand climbs slowly and sinks when let go',()=>{
  const p=launch('haywing')
  leg(p,9)
  assert.equal(p.goal.action,'ring')
  const y=p.y
  for(let i=0;i<40;i++)p.update(.05,lifted(1))
  assert.ok(p.y-y<=2.2*2+.01 && p.y>y,'a glider climbs slowly in still air')
  const top=p.y
  for(let i=0;i<20;i++)p.update(.05,gas)
  assert.ok(p.y<top,'let go, it sinks')
})

test('the horizon stays level in the camera through a hard bank and a hand dive',()=>{
  const p=launch('plane')
  const camera=new FlightCamera(),view=new PerspectiveCamera()
  const right=new Vector3()
  arrive(p,()=>p.target>=2,gas)
  for(let i=0;i<400;i++) {
    p.update(1/60,{...gas,steer:i<200?1:-1,lift:i%160<80?-1:1})
    camera.update(p,ground,1/60)
    view.position.copy(camera.eye)
    view.lookAt(camera.aim)
    right.set(1,0,0).applyQuaternion(view.quaternion)
    if(Math.abs(p.bank)>.3)assert.ok(Math.abs(right.y)<1e-9,'the view never rolls with the wings')
  }
})

test('the drone lifts by hand, holds that height when let go and gives it back to guidance',()=>{
  const drone=new Drone(0,0,0),there={x:300,z:-400}
  const fly=(seconds:number,input:Drive & {lift?:number},hz=60)=>{for(let i=0;i<seconds*hz;i++)drone.step(1/hz,input,there,there,7)}
  fly(3,{...idle,steer:.5})
  const start=drone.altitude
  fly(4,{...idle,lift:1})
  assert.ok(drone.altitude>start+10,'up means up')
  fly(30,{...idle,lift:1})
  assert.ok(drone.altitude<=24.01,'and stops at the ceiling')
  fly(3,idle)
  const held=drone.altitude
  fly(3,idle)
  assert.ok(Math.abs(drone.altitude-held)<.5,'hands off, she waits at that height')
  fly(8,gas)
  assert.ok(drone.altitude<12,'the pedal flies her again at guidance height')
})

test('lift reaches the story seat from a stick or two keys per seat, and Drive never carries it',t=>{
  const original=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(original))
  setLanguage('en')
  const pad={id:'DualSense Wireless Controller',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
    buttons:Array.from({length:18},()=>({pressed:false,value:0}))}
  const pads:typeof pad[]=[]
  const host=Object.assign(new EventTarget(),{
    navigator:{getGamepads:()=>pads},localStorage:{getItem:()=>null},
  }) as unknown as Window
  const input=new Inputs(host)
  const key=(code:string,down=true)=>host.dispatchEvent(
    Object.assign(new Event(down?'keydown':'keyup',{cancelable:true}),{code,repeat:false}))
  const frame=(crew:StoryControls)=>{input.poll();return crew.frame(input.drive(),true).drive}
  const solo=new StoryControls(input,'aron',false)
  assert.equal(frame(solo).lift,undefined)
  key('KeyE')
  assert.equal(frame(solo).lift,1)
  assert.equal('lift' in input.drive(),false,'racing never sees the axis')
  key('KeyE',false);key('KeyQ')
  assert.equal(frame(solo).lift,-1)
  key('KeyQ',false)
  solo.dispose()
  const pair=new StoryControls(input,'aron',true)
  for(const [code,lift] of [['KeyE',1],['KeyQ',-1],['Quote',0],['Slash',0]] as const) {
    key(code)
    assert.equal(frame(pair).lift,lift,code+' in the driving seat')
    key(code,false)
  }
  pair.swap()
  for(const [code,lift] of [['Quote',1],['Slash',-1],['KeyE',0]] as const) {
    key(code)
    assert.equal(frame(pair).lift,lift,code+' after the swap')
    key(code,false)
  }
  assert.equal(pair.label('shiftUp'),keyName('Quote'))
  pair.dispose()
  pads.push(pad)
  const stick=new StoryControls(input,'aron',false)
  pad.axes[1]=-1
  input.poll()
  input.device=input.devices[0].label
  assert.equal(frame(stick).lift,1,'up on the stick means up')
  pad.axes[1]=.6
  assert.ok(Math.abs(frame(stick).lift!+.5)<1e-9)
  pad.axes[1]=.1
  assert.equal(frame(stick).lift,undefined,'inside the dead zone')
  assert.equal(stick.label('shiftUp'),'Stick ↑')
  stick.dispose()
})

test('a wheel that reports as a standard pad names the height keys, not a stick it cannot lift with',t=>{
  const original=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(original))
  setLanguage('en')
  const wheel={id:'Logitech G29 Driving Force Racing Wheel',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
    buttons:Array.from({length:18},()=>({pressed:false,value:0}))}
  const host=Object.assign(new EventTarget(),{
    navigator:{getGamepads:()=>[wheel]},localStorage:{getItem:()=>null},
  }) as unknown as Window
  const input=new Inputs(host)
  input.poll()
  input.device=input.devices[0].label
  assert.equal(input.devices[0].standard,true)
  const solo=new StoryControls(input,'aron',false)
  assert.equal(input.lift(input.devices[0]),0,'the wheel has no height stick')
  assert.equal(solo.label('shiftUp'),keyName('KeyE'))
  assert.equal(solo.label('shiftDown'),keyName('KeyQ'))
  solo.dispose()
})
