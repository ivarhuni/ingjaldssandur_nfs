import assert from 'node:assert/strict'
import test from 'node:test'
import { road624 } from '../src/road-624'
import { bumpStations, doneStations, holeLanes, holeStations, parkStations, readRoadworks, roadMachines,
  roadworksKey, RoadworksPlay, roverSpot, stripEnd, stripStart, tapeStation, verge, type PlayInput } from '../src/roadworks-play'

function book() {
  const data=new Map<string,string>()
  return {data,getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{data.set(key,value)}}
}
const none:PlayInput={throttle:0,steer:0,press:false,held:false}
const pedal:PlayInput={...none,throttle:1}
// Run until a condition or a time limit; the input may depend on the play.
function run(play:RoadworksPlay,input:(p:RoadworksPlay,t:number)=>PlayInput,until:(p:RoadworksPlay)=>boolean,limit=60,dt=1/60,
  after?:(p:RoadworksPlay)=>void) {
  let t=0
  for(;t<limit&&!until(play)&&play.phase==='drive';t+=dt){play.update(dt,input(play,t));after?.(play)}
  return t
}
const atTool=(p:RoadworksPlay)=>p.mode==='tool'&&p.wants!=='none'

test('T7 the work zone, park, done-row and tape lie on the open road at Brekka, holes 16 m apart',()=>{
  const stations=[...holeStations,...parkStations,...doneStations,tapeStation,roverSpot.station,stripStart,stripEnd]
  for(const station of stations) {
    const {position}=road624.at(station)
    assert(Math.hypot(position.x,position.z)<200,String(station))
  }
  assert.deepEqual(holeStations.slice(1).map((s,i)=>s-holeStations[i]),[16,16])
  for(const lane of holeLanes)assert(Math.abs(lane)+1.7<road624.width/2)
  assert(verge<-road624.width/2-2)
  assert(holeStations.every(s=>s>stripStart&&s<stripEnd))
  assert(Math.min(...doneStations)>tapeStation&&tapeStation>stripEnd)
  assert(Math.max(...parkStations)<stripStart)
})

test('T1 a held pedal alone never digs: the machine waits at the stop until the demo stroke, then still finishes everything',()=>{
  for(const dt of [1/120,1/60,1/24,.1]) {
    const store=book(),play=new RoadworksPlay(false,store)
    const seen=new Set<string>()
    let arrived=-1,spots=0,demos=0
    for(let t=0;t<900&&play.phase==='drive';t+=dt) {
      seen.add(play.kind)
      const wasTool=play.mode==='tool'
      play.update(dt,{...pedal,steer:Math.sin(t)})
      for(const e of play.events) {
        if(e.kind==='arrive'&&arrived<0)arrived=t
        if(e.kind==='demo')demos++
        if(e.kind==='spot'){spots++;assert(demos>0,'a spot finished before any demo stroke')}
      }
      if(play.mode==='leg'||play.mode==='pass')assert(Math.abs(play.lateral)<2.2||play.station<stripStart,'lane '+play.lateral)
      if(wasTool&&play.mode==='tool'&&play.kind!=='dozer')assert.equal(play.speed,0)
    }
    assert.deepEqual([...seen],['tracked','wheeled','hauler','truck','dozer','roller'],String(dt))
    assert.equal(spots,9)
    assert.equal(play.phase,'done',String(dt))
    assert.equal(play.gold,0b110000,'demo strokes cost the four tool machines their gold rims')
    assert.equal(readRoadworks(store).completed,true)
    assert.equal(readRoadworks(store).active,false)
  }
})

test('a child who does nothing at all still reaches the card, in about seven minutes',()=>{
  const play=new RoadworksPlay(false,book())
  const t=run(play,()=>none,()=>false,900,1/30)
  assert.equal(play.phase,'done')
  assert(t>300&&t<540,'idle run '+t)
})

test('T2 each press is one stroke: three bites at A and C, five slams at the boulder; early presses earn nothing',()=>{
  const play=new RoadworksPlay(false,book())
  // Mash the button the whole way to the first hole: nothing is dug.
  let early=0
  run(play,(p,t)=>{if(p.mode==='leg'&&Math.floor(t*10)%2===0)early++;return {...pedal,press:Math.floor(t*10)%2===0}},p=>p.mode==='tool',30)
  assert(early>0)
  assert.equal(play.strokes,0)
  assert.equal(play.stroke,undefined)
  const strokes:number[]=[]
  for(const spot of [0,1,2]) {
    run(play,()=>pedal,p=>p.spot===spot&&atTool(p),30)
    let presses=0,slams=0,bites=0
    run(play,p=>{
      const press=atTool(p)
      if(press)presses++
      return {...none,press}
    },p=>p.success||p.spot!==spot,20,1/60,p=>{
      for(const e of p.events){if(e.kind==='slam'||e.kind==='shatter')slams++;if(e.kind==='bite')bites++}
    })
    strokes.push(presses)
    if(spot===1)assert.equal(slams,5);else assert.equal(bites,3)
  }
  assert.deepEqual(strokes,[3,5,3])
})

test('T3 Hjólagrafa: a 1.2 s hold then release is one scoop, a tap is a third; two, two and one giant scoop',()=>{
  const store=book()
  store.setItem(roadworksKey,JSON.stringify({active:true,step:1,spot:0,metres:0,gold:0}))
  const play=new RoadworksPlay(true,store)
  assert.equal(play.kind,'wheeled')
  run(play,()=>pedal,atTool,30)
  assert.equal(play.legs,1,'outriggers planted on arrival')
  // One held scoop.
  let held=0
  run(play,(p)=>{held+=1/60;return {...none,press:held<1/50,held:held<1.2}},p=>p.dug>0,5)
  assert(Math.abs(play.dug-1)<.02,'held scoop '+play.dug)
  // Taps: each a third.
  run(play,()=>none,atTool,5)
  run(play,p=>({...none,press:atTool(p)}),p=>p.dug>1.3,5)
  assert(Math.abs(play.dug-4/3)<.02,'tap '+play.dug)
  run(play,p=>({...none,press:atTool(p)}),p=>p.success,8)
  run(play,()=>pedal,p=>p.spot===1&&atTool(p),20)
  assert.equal(play.legs,1)
  run(play,p=>({...none,press:atTool(p),held:true}),p=>p.success,10)
  run(play,()=>pedal,p=>p.spot===2&&atTool(p),20)
  let flings=0,giant=false
  run(play,p=>({...none,press:atTool(p),held:true}),p=>p.success,10,1/60,p=>{
    for(const e of p.events)if(e.kind==='fling'){flings++;giant||=!!e.strong}
  })
  assert.equal(flings,1)
  assert(giant,'the last hole takes one giant scoop')
})

test('T4 Búkolla reverses tail-first, both holding and mashing raise the bed, and a started pour finishes by itself',()=>{
  const store=book()
  store.setItem(roadworksKey,JSON.stringify({active:true,step:2,spot:0,metres:0,gold:0}))
  const play=new RoadworksPlay(true,store)
  assert.equal(play.kind,'hauler')
  assert(Math.cos(play.heading)<-.9,'nose up the road')
  let tail=-Infinity
  run(play,p=>{tail=Math.max(tail,p.tool);return pedal},atTool,30)
  assert(tail<=holeStations[0]+1e-6,'the tail never passes an open hole')
  assert(play.station<play.tool,'tail first')
  // Holding raises the bed; below half tilt nothing pours.
  run(play,()=>({...none,held:true}),p=>p.tilt>.4,3)
  assert.equal(play.pouring,-1)
  const raised=play.tilt
  run(play,()=>none,()=>false,1)
  assert(play.tilt<raised&&play.tilt>raised-.2,'released, it sinks slowly')
  // One more press passes half tilt; the pour then finishes with no input.
  play.update(1/60,{...none,press:true})
  run(play,()=>none,p=>p.pouring>=0,1)
  assert(play.pouring>=0)
  run(play,()=>none,p=>p.success,6)
  assert(play.success)
  assert(Math.abs(play.load-2/3)<.01)
  // Mashing alone does the next hole.
  run(play,()=>pedal,p=>{tail=Math.max(tail,p.tool);return p.spot===1&&atTool(p)},30)
  assert(tail<=holeStations[1]+1e-6)
  let presses=0
  run(play,(p,t)=>{const press=Math.floor(t*4)%2===0&&atTool(p);if(press)presses++;return {...none,press}},p=>p.success,8)
  assert(play.success&&presses>=2)
})

test('T5 passes move only with the pedal until the creep; the shove and vibration are optional; the eighth bump starts the finisher',()=>{
  const store=book()
  store.setItem(roadworksKey,JSON.stringify({active:true,step:3,spot:0,metres:0,gold:0}))
  const play=new RoadworksPlay(true,store)
  assert.equal(play.kind,'truck')
  run(play,()=>pedal,atTool,30)
  run(play,p=>({...none,press:atTool(p)}),p=>p.mode==='pass',8)
  assert.equal(play.tilt,1)
  const from=play.tool
  run(play,()=>none,()=>false,7)
  assert.equal(play.tool,from,'no pedal, no pour before the creep')
  run(play,()=>none,()=>false,3)
  assert(play.tool>from,'the creep carries an idle child on')
  run(play,()=>pedal,p=>p.kind==='dozer',30)
  run(play,()=>pedal,p=>p.mode==='pass',30)
  let boulders=0,shoves=0
  run(play,()=>pedal,p=>p.kind==='roller',40,1/60,p=>{for(const e of p.events){if(e.kind==='boulder')boulders++;if(e.kind==='shove')shoves++}})
  assert.equal(boulders,4)
  assert.equal(shoves,0)
  run(play,()=>pedal,p=>p.mode==='pass',30)
  let bumps=0,shaken=0
  run(play,(_,t)=>({...pedal,held:t%4<2}),p=>p.mode==='finale',40,1/60,p=>{for(const e of p.events)if(e.kind==='bump'){bumps++;if(e.strong)shaken++}})
  assert.equal(bumps,8)
  assert(shaken>0&&shaken<8)
  assert.equal(play.mode,'finale')
  assert.equal(play.flattened,bumpStations.length)
})

test('T6 save v2 resumes at every spot and mid-pass; a v1 record yields only completed; bad storage stays playable',()=>{
  const store=book(),play=new RoadworksPlay(false,store)
  const resumed=new Set<string>()
  for(let t=0;t<600&&play.mode!=='finale';t+=1/30) {
    play.update(1/30,{...pedal,press:atTool(play)})
    const saved=readRoadworks(store)
    if(!saved.active)continue
    const key=saved.step+':'+saved.spot+':'+saved.metres
    if(resumed.has(key))continue
    resumed.add(key)
    const copy=new RoadworksPlay(true,store)
    assert.equal(copy.step,saved.step,key)
    assert.equal(copy.spot,saved.spot,key)
    assert.notEqual(copy.mode,'open',key)
    if(roadMachines[saved.step].pass&&saved.metres>0)assert(Math.abs(copy.tool-stripStart-saved.metres)<1e-6,key)
  }
  assert(resumed.size>=12,'checkpoints '+resumed.size)
  assert.equal(new RoadworksPlay(true,store).mode,'finale','the ending resumes at the tape')
  const old=book()
  old.setItem('sandur.roadworks.v1',JSON.stringify({active:true,completed:true,step:3,target:1,stars:7}))
  assert.deepEqual(readRoadworks(old),{completed:true,active:false,step:0,spot:0,metres:0,gold:0,ending:false})
  assert.equal(new RoadworksPlay(true,old).mode,'open')
  const bad=book()
  bad.setItem('sandur.story.year.v1','keep')
  for(const text of ['bad','null','{"active":true,"step":6,"spot":0}','{"active":true,"step":2,"spot":3}']) {
    bad.setItem(roadworksKey,text)
    assert.equal(new RoadworksPlay(true,bad).mode,'open',text)
  }
  assert.equal(bad.getItem('sandur.story.year.v1'),'keep')
  const denied={getItem:()=>{throw Error()},setItem:()=>{throw Error()}}
  const blocked=new RoadworksPlay(false,denied)
  run(blocked,p=>({...pedal,press:atTool(p)}),p=>p.spot===1,60)
  assert.equal(new RoadworksPlay(true,denied).spot,1,'a denied store keeps progress in memory')
})

test('the finisher answers the horn and calls the end once, also when confirm is mashed',()=>{
  const store=book()
  store.setItem(roadworksKey,JSON.stringify({active:true,step:5,spot:0,metres:40,gold:63,ending:true}))
  const play=new RoadworksPlay(true,store)
  assert.equal(play.mode,'finale')
  let ends=0
  run(play,p=>{p.advance();return {...pedal,kvitta:true}},()=>false,60,1/60,p=>{for(const e of p.events)if(e.kind==='end')ends++})
  assert.equal(play.phase,'done')
  assert.equal(ends,1)
  assert.equal(readRoadworks(store).completed,true)
  assert.equal(readRoadworks(store).active,false)
  assert.equal(new RoadworksPlay(true,store).mode,'open')
})
