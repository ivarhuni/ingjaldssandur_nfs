import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { Group, InstancedMesh, Light, Material, Matrix4, Mesh, MeshPhysicalMaterial, Object3D, RingGeometry, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { homeWalls } from '../src/farm-life'
import { parcels } from '../src/farm-parcels'
import { forgetSeen, markSeen } from '../src/cutscene-seen'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { makeFlightWorld } from '../src/flight-world'
import { FlightCraft } from '../src/flight-craft'
import { drapeRing } from '../src/flight-heli-effects'
import type { HeliControls } from '../src/flight-heli'
import { FlightPlay, flightKey, flightRouteVersion, lineTakes, promptWait, pullWait, readFlight } from '../src/flight-play'
import { flightCue } from '../src/flight-hud'
import { Flight } from '../src/flight'
import { heliSummary } from '../src/flight-heli-cues'
import { searchLeg } from '../src/ghost-clues'
import { storyVoiceClips } from '../src/story-voices'
import { finishRung } from '../src/kappalisti'
import type { FamilyField } from '../src/saga'
import { miniDocument } from './mini-dom'
import { flightRoute, flightStart, flightTitle } from '../src/flight-routes'
import { Inputs } from '../src/input'
import { StoryControls } from '../src/story-controls'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'
import type { Drive } from '../src/types'

// Þyrlubjörgun, spec sections 4 to 8. Plane and hay-wing keep their own
// cases in flight-play.test.ts.
const ground=drivingSurface(road624)
const land=terrainFor(road624)
const gas:Drive={throttle:1,steer:0,brake:0,reset:false,handbrake:false,boost:false,
  clutch:0,shiftUp:false,shiftDown:false}
const brekka={x:-7,z:-18}
const slope=(x:number,z:number)=>Math.hypot(ground(x+2,z)-ground(x-2,z),ground(x,z+2)-ground(x,z-2))/4
function memory() {
  const data=new Map<string,string>()
  return {getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{data.set(key,value)}}
}
function resumeAt(target:number,store=memory()) {
  store.setItem(flightKey('heli'),JSON.stringify({active:{target,score:0,queued:false},route:flightRouteVersion.heli}))
  return new FlightPlay('heli',ground,true,undefined,store)
}

test('the rescue: the wheel from the sand to Gummi, the lamb from Áin to Kolla and a landing on the pad at Brekka',()=>{
  const goals=flightRoute('heli',ground)
  assert.deepEqual(goals.filter(g=>g.action!=='takeoff' && g.action!=='ring').map(g=>g.action),
    ['search','lift','deliver','search','lift','deliver','touchdown'])
  assert.ok(!goals.some(g=>g.action==='approach' || g.action==='land'))
  for(const id of ['plane','haywing'] as const)
    assert.deepEqual(flightRoute(id,ground).slice(-2).map(g=>g.action),['approach','land'])
  for(const g of goals)if(g.action==='lift' || g.action==='deliver' || g.action==='touchdown')
    assert.ok(!land.wet(g.x,g.z) && !land.inYard(g.x,g.z,6) && slope(g.x,g.z)<=.3,g.action+' at '+g.x+', '+g.z+' is open ground')
  const lifts=goals.filter(g=>g.action==='lift'),drops=goals.filter(g=>g.action==='deliver')
  assert.ok(land.sand(lifts[0].x,lifts[0].z)>=.8,'the wheel lies on the sand')
  assert.ok(Math.hypot(drops[0].x-flightStart.x,drops[0].z-flightStart.z)<=80,'Gummi waits by the strip')
  for(const g of [drops[1],goals.at(-1)!]) {
    const d=Math.hypot(g.x-brekka.x,g.z-brekka.z)
    assert.ok(d>=40 && d<=120,g.action+' is '+d+' m from Brekka')
  }
  let length=0,longest=0
  goals.forEach((g,i)=>{
    const from=goals[i-1]??flightStart,d=Math.hypot(g.x-from.x,g.z-from.z)
    length+=d
    longest=Math.max(longest,d)
  })
  assert.ok(longest<=400,'longest leg '+longest)
  assert.ok(length>=4600 && length<=5300,'route '+length)
})

test('the painted ring at Brekka lies on level grass, clear of the old wall of the home field and of every house',()=>{
  const pad=flightRoute('heli',ground).at(-1)!, ring=6.76
  const [,lat,lon,bearing]=parcels.find(([id])=>id==='brekka')!, turn=(180-bearing)*Math.PI/180, c=Math.cos(turn), s=Math.sin(turn)
  const at=([x,z]:readonly [number,number])=>({x:(lon-road624.lon)*45400+c*x+s*z,z:(road624.lat-lat)*111500-s*x+c*z})
  const wall=homeWalls.brekka.map(at)
  for(let i=1;i<wall.length;i++)for(let u=0;u<=1;u+=.05) {
    const x=wall[i-1].x+(wall[i].x-wall[i-1].x)*u, z=wall[i-1].z+(wall[i].z-wall[i-1].z)*u
    // The wall bows .7 m to either side and is a metre thick, and the family stands beside the ring.
    assert.ok(Math.hypot(x-pad.x,z-pad.z)>ring+6,`the wall is ${Math.hypot(x-pad.x,z-pad.z).toFixed(1)} m from the middle of the ring`)
  }
  const high=Array.from({length:16},(_,i)=>ground(pad.x+ring*Math.cos(i*Math.PI/8),pad.z+ring*Math.sin(i*Math.PI/8)))
  assert.ok(Math.max(...high)-Math.min(...high)<1.9,`the ring leans ${(Math.max(...high)-Math.min(...high)).toFixed(2)} m`)
  assert.ok(!land.wet(pad.x,pad.z,ground(pad.x,pad.z)))
})

test('an old heli save keeps its best and completed count and starts again at the strip',()=>{
  const store=memory()
  store.setItem(flightKey('heli'),JSON.stringify({best:870,completed:2,active:{target:9,score:300,queued:true}}))
  assert.deepEqual(readFlight('heli',store),{active:null,best:870,completed:2})
  const p=new FlightPlay('heli',ground,true,undefined,store)
  assert.deepEqual([p.phase,p.target,p.best],['intro',0,870])
  const fresh=resumeAt(9,store)
  assert.deepEqual([fresh.phase,fresh.target],['drive',9])
  assert.equal(JSON.parse(store.getItem(flightKey('heli'))!).route,flightRouteVersion.heli)
})

test('touchdown is one tap and a counted descent onto the pad, and the finisher guards itself',()=>{
  const goals=flightRoute('heli',ground)
  const p=resumeAt(goals.length-1)
  let started=-1,time=0
  for(let i=0;i<60*60 && p.phase==='drive';i++) {
    p.update(1/60,{...gas,item:p.canAct})
    time+=1/60
    if(p.progress>0 && started<0)started=time
  }
  assert.equal(p.phase,'outro')
  assert.ok(p.landed)
  assert.ok(p.height<.2,'on the ground at '+p.height)
  assert.ok(Math.abs(time-started-3.6)<.1,'descent took '+(time-started))
  assert.ok(Math.hypot(p.x-goals.at(-1)!.x,p.z-goals.at(-1)!.z)<.01,'on the H')
  // A stray tap in the first 8 s does nothing; the finisher ends itself at 12 s.
  for(let i=0;i<7*60;i++)p.update(1/60,{...gas,item:i%30===0})
  p.advance()
  assert.equal(p.phase,'outro')
  for(let i=0;i<5.5*60 && p.phase==='outro';i++)p.update(1/60,gas)
  assert.equal(p.phase,'done')
  const tapped=resumeAt(goals.length-1)
  for(let i=0;i<60*60 && tapped.phase==='drive';i++)tapped.update(1/60,{...gas,item:tapped.canAct})
  for(let i=0;i<8.2*60;i++)tapped.update(1/60,gas)
  tapped.advance()
  assert.equal(tapped.phase,'done','a tap after 8 s moves on')
})

// The bot: pedal held from the first frame, every prompt tapped the frame it
// appears, no steering (spec heli 7).
function bot(hz:number,tap=true) {
  const p=new FlightPlay('heli',ground,false,undefined,memory())
  let time=0,go=true,last=p.target,prompt=false,progress=false,staying=false,slowing=false,airborne=false,lastEvent=0,gap=0
  let firstGate=0,firstJob=0,lastDelivery=0
  const event=()=>{gap=Math.max(gap,time-lastEvent);lastEvent=time}
  for(let i=0;i<hz*400 && p.phase!=='outro';i++) {
    const item=tap && p.phase==='drive' && flightCue(p)==='press'
    p.update(1/hz,{...gas,item,go})
    go=false
    if(p.phase!=='intro')time+=1/hz
    const asking=p.phase==='drive' && flightCue(p)==='press'
    if(asking && !prompt)event()
    // Over the marks of the lamp it brakes by itself, and the lamp comes on.
    const braking=p.phase==='drive' && p.goal.action==='search' && p.distance<72
    if(braking && !slowing)event()
    slowing=braking
    // A job starting is the tap's result; the end of a delivery's hold is
    // the scene below playing out (the Massey starts, Kolla gets her lamb).
    if(p.progress>0 && !progress) {event();firstJob||=time}
    if(staying && !p.stay)event()
    if(!airborne && p.height>.3) {airborne=true;event()}
    if(p.target!==last || (p.phase as string)==='outro') {
      event()
      const done=p.goals[last].action
      if(done==='ring')firstGate||=time
      if(done==='deliver')lastDelivery=time
      last=p.target
    }
    prompt=asking
    progress=p.progress>0
    staying=p.stay>0
  }
  return {p,time,gap,firstGate,firstJob,lastDelivery}
}

test('the bot lands at Brekka in 180 to 215 s at any frame rate, never 9 s without something happening',()=>{
  const runs=[30,60,120].map(hz=>bot(hz))
  for(const run of runs) {
    assert.equal(run.p.phase,'outro')
    assert.ok(run.time>=180 && run.time<=215,'touchdown after '+run.time)
    assert.ok(run.firstGate<=16,'first gate at '+run.firstGate)
    assert.ok(run.firstJob<=50,'first job at '+run.firstJob)
    assert.ok(run.gap<=9,'longest stretch with no event '+run.gap)
    assert.ok(run.time-run.lastDelivery<=25,'last delivery to the ground '+(run.time-run.lastDelivery))
    assert.equal(run.p.autos,0)
  }
  const times=runs.map(r=>r.time)
  assert.ok(Math.max(...times)-Math.min(...times)<=1.5)
})

test('a child who only holds the pedal still reaches the finisher in good time: the game does all jobs',()=>{
  assert.deepEqual([promptWait,pullWait],[4,1.5])
  const run=bot(60,false)
  assert.equal(run.p.phase,'outro')
  assert.ok(run.time<=235,'pedal only took '+run.time)
  assert.equal(run.p.autos,5)
})

test('no pedal once a prompt is up: the last 72 m fly themselves to the hover',()=>{
  const goals=flightRoute('heli',ground)
  for(const target of goals.flatMap((g,i)=>g.action==='deliver' || g.action==='touchdown'?[i]:[])) {
    const p=resumeAt(target-1)
    for(let i=0;i<60*120 && !(p.target===target && p.canAct);i++)
      p.update(1/60,{...gas,item:p.target<target && (p.canAct || p.awaiting)})
    assert.equal(p.target,target)
    assert.ok(p.canAct)
    for(let i=0;i<60*11 && !p.progress;i++)p.update(1/60,{...gas,throttle:0})
    assert.ok(p.distance<.01,'hovering over '+p.goal.action+' at '+p.distance)
    assert.equal(p.speed,0)
  }
})

test('the lamp lights itself over the wheel and over the lamb: nobody is asked, and a tap does nothing',()=>{
  const goals=flightRoute('heli',ground)
  for(const target of goals.flatMap((g,i)=>g.action==='search'?[i]:[])) {
    const p=resumeAt(target)
    for(let i=0;i<60*60 && !p.progress;i++) {
      assert.equal(flightCue(p),'fly')
      p.update(1/60,{...gas,item:i%20===0})
      assert.ok(!p.queued)
    }
    assert.ok(p.progress>0 && p.distance<.01,'it lights over its mark')
    for(let i=0;i<60*6 && p.target===target;i++)p.update(1/60,gas)
    assert.deepEqual([p.target,p.autos],[target+1,0])
  }
})

test('nine presses are left in the whole rescue: 3, 1, 3, 1, 1',()=>{
  const p=new FlightPlay('heli',ground,false,undefined,memory()),presses=new Map<number,number>()
  for(let i=0;i<60*400 && p.phase!=='outro';i++) {
    const item=p.phase==='drive' && flightCue(p)==='press'
    if(item)presses.set(p.target,(presses.get(p.target)??0)+1)
    p.update(1/60,{...gas,item,go:i===0})
  }
  assert.deepEqual([...presses.values()],[3,1,3,1,1])
  assert.equal(p.autos,0)
})

test('the winch counts three pulls: it stops at each third for a tap, or goes on by itself after 1.5 s',()=>{
  const goals=flightRoute('heli',ground)
  const lift=goals.findIndex(g=>g.action==='lift')
  const p=resumeAt(lift)
  for(let i=0;i<60*60 && !p.canAct;i++)p.update(1/60,gas)
  p.update(1/60,{...gas,item:true})
  for(let i=0;i<60*20 && !p.awaiting;i++)p.update(1/60,gas)
  assert.ok(Math.abs(p.progress-1/3)<1e-9)
  assert.deepEqual([p.pull,flightCue(p)],[1,'press'])
  for(let i=0;i<30;i++)p.update(1/60,gas)
  assert.ok(Math.abs(p.progress-1/3)<1e-9,'it waits')
  p.update(1/60,{...gas,item:true})
  assert.deepEqual([p.pull,p.awaiting],[2,false])
  for(let i=0;i<60*20 && !p.awaiting;i++)p.update(1/60,gas)
  assert.ok(Math.abs(p.progress-2/3)<1e-9)
  let waited=0
  for(;waited<6 && p.awaiting;waited+=1/60)p.update(1/60,gas)
  assert.ok(Math.abs(waited-1.5)<.05,'the third pull came by itself after '+waited)
  assert.equal(p.pull,3)
  for(let i=0;i<60*5 && p.target===lift;i++)p.update(1/60,gas)
  assert.deepEqual([p.target,p.cargo,p.autos],[lift+1,true,0])
})

test('a fresh pedal press takes off from either intro line; a pedal held from before does not',()=>{
  for(const line of [0,1]) {
    const p=new FlightPlay('heli',ground,false)
    for(let i=0;i<line;i++)p.advance()
    p.update(.05,{...gas})
    assert.equal(p.phase,'intro','a held pedal alone leaves the words up')
    p.update(.05,{...gas,go:true})
    assert.equal(p.phase,'drive')
  }
  const input=new Inputs(Object.assign(new EventTarget(),{navigator:{getGamepads:()=>[]},localStorage:{getItem:()=>null}}) as unknown as Window)
  const crew=new StoryControls(input,'aron',false)
  assert.equal(crew.frame({...gas},false).drive.go,false,'a pedal held from before the words is not go')
  crew.frame({...gas,throttle:0},false)
  assert.equal(crew.frame({...gas},false).drive.go,true,'a new press is go')
  assert.equal(crew.frame({...gas},false).drive.go,false,'holding it is not')
  crew.dispose()
})

test('no bell along the way: a ring answers with its light alone, a job done with the one answer, and nothing gives a boost',()=>{
  const notes:number[]=[]
  const p=new FlightPlay('heli',ground,false,hz=>{notes.push(hz)},memory())
  while(p.phase==='intro')p.advance()
  for(let i=0;i<60*60 && p.target<2;i++) {
    // V far from any job is no button.
    p.update(1/60,{...gas,item:p.target===1 && i%30===0 && p.distance>120})
    assert.ok(p.boost<.01)
  }
  assert.deepEqual(notes,[],'lift-off and the first ring')
  for(let i=0;i<60*120 && !p.jobs;i++) {
    p.update(1/60,gas)
    assert.ok(p.boost<.01)
  }
  assert.equal(p.jobs,1)
  assert.deepEqual(notes.slice(-2),[523.25,698.46])
  assert.ok(notes.length<4,`${notes}`)
})

const welcome=(kind:keyof typeof lineTakes)=>lineTakes[kind].reduce((a,b)=>a+b)

test('with no key at all the flight still takes off and lands at Brekka',()=>{
  const p=new FlightPlay('heli',ground,false,undefined,memory())
  const none={...gas,throttle:0}
  let time=0
  for(;time<welcome('heli')-.1;time+=1/30) {p.update(1/30,none);assert.equal(p.phase,'intro')}
  for(;time<420 && p.phase!=='done';time+=1/30)p.update(1/30,none)
  assert.equal(p.phase,'done')
  assert.equal(p.autos,5)
  // Let go in the middle it hovers first, and a hand takes it back at once.
  const q=resumeAt(2)
  for(let i=0;i<30*15;i++)q.update(1/30,none)
  assert.equal(q.speed,0)
  for(let i=0;i<30*8;i++)q.update(1/30,none)
  assert.ok(q.speed>5,'it goes on by itself')
  for(let i=0;i<30*6;i++)q.update(1/30,{...none,brake:i?0:1})
  assert.ok(q.speed<1,'touched, it waits for the pedal again')
})

test('the river legs stay low: never more than 8 m over the gate ahead',()=>{
  const p=new FlightPlay('heli',ground,false,undefined,memory())
  let worst=-Infinity,legs=0
  let go=true
  for(let i=0;i<60*400 && p.phase!=='outro';i++) {
    p.update(1/60,{...gas,go,item:p.phase==='drive' && flightCue(p)==='press'})
    go=false
    if(p.phase==='drive' && p.goal.cruise!==undefined) {
      legs++
      worst=Math.max(worst,p.y-p.goal.y)
    }
  }
  assert.ok(legs>0)
  assert.ok(worst<=8,'flew '+worst+' m over a river gate')
})

test('the helicopter leans into turns and dips its nose at cruise more than before',()=>{
  const p=resumeAt(2)
  for(let i=0;i<60*4;i++)p.update(1/60,gas)
  assert.ok(p.pitch<-.13,'nose '+p.pitch)
  for(let i=0;i<60*2;i++)p.update(1/60,{...gas,steer:1})
  assert.ok(p.bank>.35 && p.bank<=.42+1e-9,'bank '+p.bank)
})

// The rescue scene (spec heli 11.2), drawn as Flight.draw does: the craft
// follows the play, then the world updates.
function rescueScene(p:FlightPlay) {
  const ctx={track:road624,ground,root:new Group(),light:'sunset'} as FieldContext
  const craft=new Group()
  const world=makeFlightWorld(ctx,p,craft)
  const find=(name:string)=>ctx.root.getObjectByName('Flight · '+name)!
  let time=0
  const draw=(dt=1/30)=>{
    time+=dt
    craft.position.set(p.x,p.y,p.z)
    craft.rotation.set(p.pitch,-p.yaw,-p.bank,'YXZ')
    craft.updateMatrixWorld()
    world(time,dt)
  }
  return {ctx,find,draw}
}
const placed=(mesh:Object3D)=>{
  const m=new Matrix4()
  ;(mesh as InstancedMesh).getMatrixAt(0,m)
  return new Vector3().setFromMatrixPosition(m)
}
const wheelsOn=(massey:Object3D)=>{
  let n=0
  massey.traverse(node=>{if((node.name==='Rear spindle'||node.name==='Steering knuckle')&&node.children[0]?.visible)n++})
  return n
}

test('the rescue scene has its cast and cargo, no added light and no old crate',()=>{
  const p=new FlightPlay('heli',ground,false,undefined,memory())
  const {ctx,find,draw}=rescueScene(p)
  draw(0)
  for(const name of ['Massey','Gummi','Wheel','Lamb','Kolla','Basket','Lamp cone','Cable'])
    assert.ok(find(name),name)
  assert.equal(ctx.root.getObjectByName('Flight · Lamp pool'),undefined,'no light is painted on the ground')
  for(const name of ['rescue load','farm supplies','winch','searchlight','delivery zone'])
    assert.equal(ctx.root.getObjectByName('Flight · '+name),undefined,name)
  ctx.root.traverse(node=>{
    assert.ok(!(node instanceof Light),node.name+' is a light')
    if(node instanceof Mesh) {
      const a=node.geometry.getAttribute('position')
      for(let i=0;i<a.count;i++)assert.ok(Number.isFinite(a.getX(i)+a.getY(i)+a.getZ(i)),node.name)
    }
  })
})

test('the Massey, the wheel and the lamb follow the rescue, also after a resume',()=>{
  const goals=flightRoute('heli',ground)
  const [first,second]=goals.flatMap((g,i)=>g.action==='deliver'?[i]:[])
  const start=rescueScene(new FlightPlay('heli',ground,false,undefined,memory()))
  start.draw()
  const massey=start.find('Massey')
  assert.equal(wheelsOn(massey),3)
  assert.ok(massey.rotation.z<-.1,'rolled onto the jack')
  // Live: the wheel goes down at Gummi's pad, rolls on and she levels.
  const live=resumeAt(first)
  const scene=rescueScene(live)
  let rolled=0
  for(let i=0;i<60*30;i++) {
    live.update(1/30,{...gas,item:live.canAct})
    scene.draw()
    if(live.target>first) {
      // It rolls from the spot where it was set down.
      const wheel=scene.find('Wheel')
      if(wheel.visible) {
        rolled++
        const d=Math.hypot(wheel.position.x-goals[first].x,wheel.position.z-goals[first].z)
        assert.ok(d<16,'the wheel rolls '+d.toFixed(0)+' m from the pad')
      }
      if(live.since>=3)break
    }
  }
  assert.ok(rolled>10,'it is seen rolling')
  assert.equal(live.target,first+1)
  assert.equal(wheelsOn(scene.find('Massey')),4)
  assert.ok(Math.abs(scene.find('Massey').rotation.z)<1e-6,'level')
  assert.equal(scene.find('Wheel').visible,false)
  // Resumed later: the same state at once, and the lamb beside Kolla.
  for(const target of [first+1,second+1,goals.length-1]) {
    const {find,draw}=rescueScene(resumeAt(target))
    draw()
    assert.equal(wheelsOn(find('Massey')),4,'at '+target)
    if(target>second) {
      const d=placed(find('Lamb')).distanceTo(placed(find('Kolla')))
      assert.ok(d<=2,'lamb '+d.toFixed(2)+' m from Kolla at '+target)
    }
  }
})

test('Gummi, Kolla and the lamb stay 10 m from a turning rotor for the whole rescue',()=>{
  const p=new FlightPlay('heli',ground,false,undefined,memory())
  const {find,draw}=rescueScene(p)
  const heli=new Vector3(),gummi=new Vector3()
  let closest=Infinity,who=''
  for(let i=0;i<30*330 && p.phase!=='done';i++) {
    p.update(1/30,{...gas,item:p.phase==='drive' && flightCue(p)==='press',go:i===1})
    draw()
    if(p.rotor<=.36)continue
    heli.set(p.x,p.y,p.z)
    find('Gummi').getWorldPosition(gummi)
    gummi.y+=1
    for(const [name,at] of [['Gummi',gummi],['Lamb',placed(find('Lamb'))],['Kolla',placed(find('Kolla'))]] as const) {
      const d=at.distanceTo(heli)
      if(d<closest){closest=d;who=name+' at '+p.target+'/'+p.goal.action}
    }
  }
  assert.equal(p.phase,'done')
  assert.ok(closest>=10,'closest '+closest.toFixed(2)+' m: '+who)
})

test('the rescue helicopter: within budget, clear-coated, with its hoist, hook, lamp and rotor',()=>{
  const {root}=new FlightCraft('heli','aron','Aron Máni')
  let meshes=0,triangles=0
  const materials=new Set<Material>()
  root.traverse(node=>{
    if(!(node instanceof Mesh))return
    meshes++
    triangles+=node.geometry.index!.count/3
    for(const m of [node.material].flat())materials.add(m)
  })
  // A browser adds the plate and the BJÖRGUN sheet.
  assert.ok(meshes+2<=22,meshes+' meshes')
  assert.ok(triangles<=70000,triangles+' triangles')
  assert.ok(materials.size>=10,materials.size+' materials')
  const paint=[...materials].find(m=>m.name==='Bodywork')
  assert.ok(paint instanceof MeshPhysicalMaterial && paint.clearcoat>0)
  for(const name of ['Polarized glass','Polished steel'])assert.ok([...materials].some(m=>m.name===name),name)
  for(const name of ['Main rotor','Tail rotor','Rotor blades','Hoist','Hook','Lamp'])assert.ok(root.getObjectByName(name),name)
})

test('the blades of the rotor are seen at rest and at full rpm, and the eye can follow them',()=>{
  const craft=new FlightCraft('heli','joi','Jói Afi'),{root}=craft
  const heli=root.userData.heli as HeliControls
  const blades=root.getObjectByName('Rotor blades')! as Mesh,main=root.getObjectByName('Main rotor')!
  for(const level of [0,.5,1]) {
    heli.rotor(level)
    assert.ok(blades.visible && !(blades.material as Material).transparent,'level '+level)
  }
  // Four blades look the same after a quarter turn: less than an eighth between two pictures at 30 a second.
  craft.update(10,39,1,'joi',undefined)
  const before=main.rotation.y
  craft.update(10+1/30,39,1,'joi',undefined)
  const step=Math.abs(main.rotation.y-before)
  assert.ok(step>.2 && step<Math.PI/4,'turns '+step.toFixed(2)+' rad a picture')
  // The stowed hook hides while the cable is out; the lamp pod swings down.
  heli.hoist(true)
  assert.equal(root.getObjectByName('Hook')!.visible,false)
  heli.lamp(1)
  assert.ok(root.getObjectByName('Lamp')!.rotation.x<-.5)
})

/** A page for the panels of a flight, and the flight that reads its save there. */
function flightPage(t:TestContext) {
  const body=miniDocument(t)
  // The Massey letters its bonnet on a canvas: a 2D context that draws nothing.
  const page=document as unknown as {createElement:(tag:string)=>unknown}
  const make=page.createElement
  const pixels=(...size:number[])=>{
    const [w,h]=typeof size[2]==='number'?size.slice(2):size
    return {width:w,height:h,data:new Uint8ClampedArray(Math.max(1,w*h)*4)}
  }
  const pen:object=new Proxy({},{set:()=>true,get:(_,key)=>key==='measureText'?()=>({width:0}):
    key==='getImageData'||key==='createImageData'?pixels:
    String(key).startsWith('create')?()=>({addColorStop:()=>{}}):()=>{}})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{...page,
    createElement:(tag:string)=>tag==='canvas'?{width:0,height:0,style:{},getContext:()=>pen}:make(tag)}})
  const art=Object.getOwnPropertyDescriptor(globalThis,'Path2D')
  Object.defineProperty(globalThis,'Path2D',{configurable:true,value:class {}})
  t.after(()=>{if(art)Object.defineProperty(globalThis,'Path2D',art);else Reflect.deleteProperty(globalThis,'Path2D')})
  return {body,build(ctx:Partial<FieldContext>,kind:'heli'|'plane'|'haywing',store=memory(),resume=true) {
    const whole={track:road624,ground,root:new Group(),light:'sunset',hud:body,car:{id:'cx30'},
      hint:(key:string)=>key==='item'?'V':'W',draw:()=>{},end:()=>{},...ctx} as unknown as FieldContext
    // FlightPlay reads its save from window.localStorage when it is built.
    const tab=Object.getOwnPropertyDescriptor(globalThis,'window')
    Object.defineProperty(globalThis,'window',{configurable:true,value:{localStorage:store}})
    try {return {ctx:whole,flight:new Flight(whole,resume,kind)}} finally {
      if(tab)Object.defineProperty(globalThis,'window',tab)
      else Reflect.deleteProperty(globalThis,'window')
    }
  }}
}

test('chapter six borrows the aircraft for the clues and gives it back, the real one as well',t=>{
  const {body,build}=flightPage(t)
  markSeen('s06-open')
  finishRung(4,false)
  t.after(forgetSeen)
  for(const kind of ['haywing','heli'] as const) {
    const {ctx,flight}=build({winter:false,motion:true,car:cars.find(c=>c.id==='cx30')!,tune:makeTune,heroPedals:()=>({aron:1,joi:0}),
      film:()=>({voice:{play(){},clear(){},position:undefined},frame(){},stop(){}})} as unknown as Partial<FieldContext>,kind,memory(),false)
    assert.deepEqual([flight.phase,flight.sagaBusy],['intro',false])
    searchLeg({field:flight as unknown as FamilyField,ctx,mission:kind,moment:'intro',step:0,say(){}})
    assert.ok(flight.sagaBusy,'the clues have the floor')
    for(let i=0;i<1300 && flight.sagaBusy;i++)flight.update(.1,gas)
    assert.ok(!flight.sagaBusy,'they give the '+kind+' back')
    assert.equal(body.querySelector('.sporin'),null)
    for(let i=0;i<30*30 && flight.phase!=='drive';i++)flight.update(1/30,{...gas,throttle:i%60<30?1:0})
    assert.equal(flight.phase,'drive')
    flight.dispose()
  }
})

test('when the two dance outside nobody sits in the aircraft any more',t=>{
  const {build}=flightPage(t)
  for(const kind of ['heli','plane','haywing'] as const) {
    const store=memory(),goals=flightRoute(kind,ground)
    store.setItem(flightKey(kind),JSON.stringify({active:{target:goals.length-1,score:0,queued:false},route:flightRouteVersion[kind]}))
    let ended=false
    const {ctx,flight}=build({end:()=>{ended=true}} as Partial<FieldContext>,kind,store)
    const seats=()=>['Aron Máni','Jói'].map(who=>ctx.root.getObjectByName(who)?.visible)
    flight.update(1/30,gas)
    assert.deepEqual(seats(),[true,true],kind+' flies with both')
    for(let i=0;i<90*30 && !ended;i++)flight.update(1/30,gas)
    assert.ok(ended,kind+' ends by itself')
    assert.deepEqual(seats(),[false,false],kind+' is empty when they dance')
    flight.dispose()
  }
})

test('the lines of the welcome follow each other with no key, and the flight begins when the last one is said, within nine seconds',t=>{
  const {build}=flightPage(t)
  for(const kind of ['heli','plane','haywing'] as const) {
    const most=welcome(kind)
    assert.ok(most<=9,kind)
    lineTakes[kind].forEach((seconds,i)=>assert.ok(seconds>storyVoiceClips['host-'+kind+'-'+(i+1)].duration,kind+' line '+(i+1)+' is heard out'))
    // Also for two on one pedal, held since the loading picture: no pedal, no fresh press.
    const {flight}=build({},kind,memory(),false)
    let time=0
    for(;time<30 && flight.phase==='intro';time+=1/30)flight.update(1/30,{...gas,throttle:0})
    assert.equal(flight.phase,'drive')
    assert.ok(time>=most-.1 && time<most+.2,kind+' after '+time.toFixed(1)+' s')
    flight.dispose()
  }
})

test('the finisher ignores a tap, ends itself after 8 s and hands ctx.end the summary',t=>{
  const goals=flightRoute('heli',ground)
  const store=memory()
  store.setItem(flightKey('heli'),JSON.stringify({active:{target:goals.length-1,score:0,queued:false},route:flightRouteVersion.heli}))
  const ended:string[]=[]
  const {body,build}=flightPage(t)
  const {flight}=build({end:(summary:string)=>{ended.push(summary)}} as Partial<FieldContext>,'heli',store)
  const {play}=flight
  assert.equal(play.target,goals.length-1)
  for(let i=0;i<60*30 && play.phase!=='outro';i++)flight.update(1/30,{...gas,item:flightCue(play)==='press'})
  assert.equal(play.phase,'outro')
  const root=body.querySelector('.flight-hud')!
  for(let i=0;i<5*30;i++)flight.update(1/30,gas)
  assert.equal(root.dataset.phase,'outro')
  flight.advance()
  assert.equal(play.phase,'outro','a tap does nothing')
  assert.deepEqual(ended,[])
  for(let i=0;i<8*30 && !ended.length;i++)flight.update(1/30,gas)
  assert.deepEqual(ended,[heliSummary()])
  assert.notEqual(ended[0],flightTitle('heli'))
  assert.ok(play.outroTime>=7.9&&play.outroTime<8.2,'ended by itself at '+play.outroTime)
})

test('the rings on the ground follow the slope at the pad and at both drops',()=>{
  const ring=new Mesh(new RingGeometry(.35,1,32,2).rotateX(-Math.PI/2))
  const at=new Vector3(),points=ring.geometry.getAttribute('position')
  const goals=flightRoute('heli',ground).filter(g=>g.action==='deliver'||g.action==='touchdown')
  assert.equal(goals.length,3)
  let steepest=0
  for(const goal of goals)for(const radius of [3,10]) {
    drapeRing(ring,ground,goal.x,goal.z,radius,.05)
    ring.updateMatrixWorld()
    for(let i=0;i<points.count;i++) {
      at.fromBufferAttribute(points,i).applyMatrix4(ring.matrixWorld)
      assert.ok(Math.abs(at.y-ground(at.x,at.z)-.05)<1e-3,goal.action+' ring floats or sinks at '+at.x+', '+at.z)
      steepest=Math.max(steepest,Math.abs(at.y-.05-ground(goal.x,goal.z)))
    }
  }
  // A flat ring would have been buried or left hanging by this much.
  assert.ok(steepest>.3,'the ground under the rings is not flat: '+steepest)
})