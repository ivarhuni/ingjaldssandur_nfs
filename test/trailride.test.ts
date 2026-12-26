import assert from 'node:assert/strict'
import test from 'node:test'
import {Vector2,type Mesh} from 'three'
import {closing} from '../src/closing'
import {makeTrailVehicle} from '../src/trail-vehicles'
import {cars,makeTune} from '../src/cars'
import {linePlaces} from '../src/farm-line'
import {brekkaLane} from '../src/descent-drives'
import {groveTrees} from '../src/groves'
import {Shrubs} from '../src/shrubs'
import {road624} from '../src/road-624'
import {fieldMotor} from '../src/field-session'
import type {Race} from '../src/race'
import {terrainFor} from '../src/terrain-height'
import {TrailDrive,readTrail,trailRoutes,type TrailKind} from '../src/trailride-drive'
import type {Drive,Tune} from '../src/types'

const ride=cars.find(c=>c.id==='motorbike')!
const gas:Drive={throttle:1,brake:0,steer:0,boost:false,clutch:0,shiftDown:false,shiftUp:false,
  handbrake:false,reset:false,item:false}
const kinds:TrailKind[]=['quad','six','sled']
function store() {
  const map=new Map<string,string>()
  return { getItem:(key:string)=>map.get(key)??null, setItem:(key:string,s:string)=>map.set(key,s) }
}
test('begun anew is begun anew, also for whoever leaves in the introduction, and the best stays',()=>{
  for(const kind of kinds) {
    const s=store(), key='sandur.trail.'+kind+(kind==='quad'?'.v2':'.v1')
    s.setItem(key,JSON.stringify({target:2,score:3,best:5}))
    assert.equal(new TrailDrive(kind,ride,makeTune(ride),true,s).target,2,key)
    new TrailDrive(kind,ride,makeTune(ride),false,s)
    assert.deepEqual(readTrail(kind,s),{target:0,score:0,best:5})
    assert.equal(new TrailDrive(kind,ride,makeTune(ride),true,s).phase,'intro')
  }
  // The place of an older quad is behind them too.
  const s=store()
  s.setItem('sandur.trail.quad.v1','{"target":8,"best":4}')
  assert.equal(readTrail('quad',s).target,4)
  new TrailDrive('quad',ride,makeTune(ride),false,s)
  assert.deepEqual(readTrail('quad',s),{target:0,score:0,best:4})
})
function start(kind:TrailKind,kit:Tune['kit']='street',s=store(),resume=false){
  const play=new TrailDrive(kind,ride,{...makeTune(ride),kit},resume,s)
  if(play.phase==='intro')play.advance()
  return play
}

test('all three expeditions take open paths and keep manual free steering',()=>{
  const land=terrainFor(road624)
  for(const kind of kinds){
    const {path,stops,distances}=trailRoutes[kind]
    assert.ok(distances[0]>{quad:2100,six:1700,sled:2800}[kind])
    assert.equal(stops.length,{quad:6,six:4,sled:trailRoutes.sled.stops.length}[kind])
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i]
      for(let j=0;j<=5;j++){
        const x=a.x+(b.x-a.x)*j/5,z=a.z+(b.z-a.z)*j/5
        assert.ok(!land.wet(x,z)&&!land.inYard(x,z),kind+' '+i)
      }
    }
    const play=start(kind),origin=play.run.yaw
    for(let i=0;i<30;i++)play.update(1/30,{...gas,steer:.8})
    assert.ok(play.run.yaw-origin>.25)
    play.update(.05,{...gas,reset:true})
    assert.equal(play.run.yaw,origin)
    assert.equal(play.run.speed,0)
  }
})

test('a young driver who only holds the pedal gets from the first second to the end',()=>{
  const samples=[[10,'turbo',true],[30,'street',false],[120,'rally',false]] as const
  for(const kind of kinds)for(const [hz,kit,boost] of samples) {
    const record=store(),play=new TrailDrive(kind,ride,{...makeTune(ride),kit},false,record)
    let air=0,clock=0
    for(;clock<400*hz && play.phase!=='outro';clock++){
      play.update(1/hz,{...gas,boost})
      if(play.phase==='drive'&&play.time>.1)assert.equal(play.run.recovered,false,kind+' recovered at '+play.cursor)
      air=Math.max(air,play.altitude)
    }
    assert.equal(play.phase,'outro',kind+' '+hz+' stalled at '+play.cursor)
    assert.ok(clock/hz<(kind==='quad'?260:300),kind+' took '+clock/hz)
    assert.equal(play.score,play.route.stops.length)
    assert.equal(play.run.speed,0)
    assert.equal(air>.95,kind==='sled')
    if(kind==='quad')assert.equal(play.run.nitro,0)
    for(let i=0;i<(closing-.2)*hz;i++)play.update(1/hz,gas)
    assert.equal(play.phase,'outro')
    for(let i=0;i<.4*hz;i++)play.update(1/hz,gas)
    assert.equal(play.phase,'done')
    assert.deepEqual(readTrail(kind,record),{target:0,score:0,best:play.score})
  }
})

test('the sled has a belt and no gears: its note stays where it is from bend to bend',()=>{
  const heard:Race[]=[],sled={...ride,voice:'sled' as const},tune=makeTune(ride)
  const motor=fieldMotor({update:(_:number,race:Race)=>{heard[0]=race},prepareDrive(){},primeField(){}} as never,road624,ride,tune)
  const at=(speed:number)=>{for(let i=0;i<180;i++)motor(1/60,speed,1,false,0,false,sled,tune);return heard[0]}
  const slow=at(10).rpm
  assert.equal(at(33).gear,1)
  assert.ok(12*Math.log2(at(33).rpm/slow)<4,'it climbs '+(12*Math.log2(at(33).rpm/slow)).toFixed(1)+' semitones')
})

test('with no key at all every ride still comes home, slowly',()=>{
  for(const kind of kinds){
    const play=new TrailDrive(kind,ride,makeTune(ride),false,store()),none={...gas,throttle:0}
    let asleep=0,clock=0
    for(;clock<1500*20&&play.phase!=='done';clock++){
      play.update(.05,none)
      if(play.phase==='drive'&&!asleep&&play.run.speed)asleep=play.idle
    }
    assert.ok(asleep>=20&&asleep<20.5,kind+' waited '+asleep)
    assert.equal(play.phase,'done',kind+' stands at '+play.cursor)
  }
})

test('the opening waits for its line, a held pedal or a press',()=>{
  const open=(drive:Drive)=>{
    const play=new TrailDrive('six',ride,makeTune(ride),false,store())
    let i=0
    for(;play.phase==='intro';i++)play.update(.05,drive)
    return i*.05
  }
  assert.ok(Math.abs(open({...gas,throttle:0})-4)<.11)
  assert.ok(Math.abs(open(gas)-1)<.11)
  assert.ok(open({...gas,throttle:0,item:true})<.11)
})

test('the sled hops through every star by itself, and between them as often as once a second',()=>{
  const play=start('sled')
  let hops=0,was=0,through=0
  for(let i=0;i<360*60&&play.phase==='drive';i++){
    const {target}=play
    play.update(1/60,gas)
    if(play.lift&&!was)hops++
    was=play.lift
    if(play.target>target&&play.altitude>.8)through++
  }
  assert.equal(hops,play.route.stops.length-1)
  assert.equal(through,play.route.stops.length-1)
  const free=start('sled')
  for(let i=0;i<60*4;i++)free.update(1/60,gas)
  let taps=0;was=0
  for(let i=0;i<60*4;i++){
    free.update(1/60,{...gas,item:true})
    if(free.lift&&!was)taps++
    was=free.lift
  }
  assert.ok(taps>=3&&taps<=4,'hops '+taps)
})

test('a crawling sled takes its star without a hop',()=>{
  const play=start('sled')
  Object.assign(play.run,{x:play.goal.x,z:play.goal.z+8,yaw:0,speed:2})
  for(let i=0;i<60*8&&!play.target;i++){play.update(1/60,{...gas,throttle:.05});assert.equal(play.lift,0);play.run.speed=Math.min(play.run.speed,3)}
  assert.equal(play.target,1)
})

test('a six-wheeler parks to load, saves only delivered pickups and resumes independently',()=>{
  const s=store(),play=start('six','street',s)
  for(let i=0;i<3000&&!play.stopped;i++)play.update(.05,gas)
  for(let i=0;i<80&&play.run.speed;i++)play.update(.05,gas)
  assert.equal(play.run.speed,0)
  assert.equal(play.target,0)
  assert.equal(play.winch,0)
  for(let i=0;i<22&&!play.winch;i++)play.update(.05,gas)
  assert.ok(play.winch,'it comes aboard after a second, with the pedal still held')
  assert.equal(readTrail('six',s).target,0)
  for(let i=0;i<40;i++)play.update(.05,gas)
  assert.equal(play.target,1)
  const resume=start('six','street',s,true)
  assert.equal(resume.target,1)
  assert.equal(resume.score,1)
  assert.equal(resume.run.x,play.route.path[play.route.stops[0]].x)
  assert.equal(readTrail('quad',s).target,0)
  const fresh=start('six','street',s,false)
  assert.equal(fresh.target,0)
  assert.equal(readTrail('six',s).target,0)
})

test('a quad ride saved by release 1.6.0 goes on at the last bell it had passed, and is not written over before that',()=>{
  // As 1.5.1 and 1.6.0 wrote them, for a ride of nine stops: what is next, up to three points a stop, the best ride.
  const next=[0,0,1,2,3,3,3,3,4]
  for(let target=1;target<9;target++) {
    const s=store(),old=JSON.stringify({target,score:target*(target%3+1),best:9+target})
    s.setItem('sandur.trail.quad.v1',old)
    assert.deepEqual(readTrail('quad',s),{target:next[target],score:next[target],best:9+target},'old stop '+target)
    const play=new TrailDrive('quad',ride,makeTune(ride),true,s)
    assert.equal(s.getItem('sandur.trail.quad.v2'),null,'nothing is written by looking')
    assert.equal(play.target,next[target])
    for(let i=0;i<4000&&play.target===next[target]&&play.phase!=='outro';i++)play.update(.05,gas)
    assert.equal(readTrail('quad',s).target,play.phase==='outro'?0:next[target]+1)
    assert.equal(readTrail('quad',s).best,9+target)
    assert.equal(s.getItem('sandur.trail.quad.v1'),old)
  }
  const done=store()
  done.setItem('sandur.trail.quad.v1','{"target":0,"score":0,"best":27}')
  assert.deepEqual(readTrail('quad',done),{target:0,score:0,best:27})
  const play=start('quad','street',done)
  assert.equal(play.target,0)
  assert.equal(readTrail('quad',done).best,27)
  for(const broken of ['[','{"target":9,"score":2,"best":28}','{"target":"3"}']){
    done.setItem('sandur.trail.quad.v2','')
    done.setItem('sandur.trail.quad.v1',broken)
    assert.deepEqual(readTrail('quad',done),{target:0,score:0,best:0})
  }
})

test('whoever presses once more on arriving still sees that he is home',()=>{
  for(const kind of kinds){
    const play=start(kind)
    for(let i=0;i<9000&&play.phase==='drive';i++)play.update(.05,gas)
    for(let i=0;i<34;i++){play.advance();play.update(.05,{...gas,item:i%8===0})}
    assert.equal(play.phase,'outro',kind)
    for(let i=0;i<3;i++)play.update(.05,gas)
    assert.equal(play.phase,'done',kind)
  }
})

test('a boosted manual approach cannot coast out of a pickup during loading',()=>{
  const play=start('six')
  Object.assign(play.run,{x:play.goal.x-6.95,z:play.goal.z,yaw:0,speed:32})
  play.update(.1,{...gas,boost:true,item:true,steer:1})
  for(let i=0;i<15;i++)play.update(.1,gas)
  assert.equal(play.target,1)
  assert.equal(play.score,1)
})

test('a damaged or inaccessible checkpoint never blocks a drive',()=>{
  for(const invalid of ['[',null,'{"target":390,"score":20}','{"target":-1,"score":-2}','{"target":2,"score":999}']){
    const s={getItem:()=>invalid,setItem:()=>{throw new Error('No storage')}}
    const play=new TrailDrive('six',ride,makeTune(ride),true,s)
    assert.equal(play.phase,'intro')
    play.advance()
    assert.equal(play.phase,'drive')
    play.update(.05,gas)
    assert.ok(play.run.speed>0)
  }
})

test('a sled jump leaves the old grooves in place and starts fresh tracks at touchdown',()=>{
  const play=start('sled')
  const sled=makeTrailVehicle('sled',ride,makeTune(ride),()=>0,undefined,()=>play.altitude>0)
  const tracks=sled.root.getObjectByName('Ski tracks') as Mesh
  const wake=sled.root.getObjectByName('Powder wake')!
  const {drawRange,index}=tracks.geometry
  const step=(z:number,lift=0,motion=true,speed=10)=>{
    play.lift=lift
    sled.root.position.set(0,play.altitude,-z)
    sled.update(.05,speed,0,false,false,motion)
  }
  step(0)
  step(.5)
  assert.ok(tracks.visible&&wake.visible)
  const before=index!.array.slice(0,18)
  for(const [z,lift] of [[.55,.91],[1,.46],[1.45,.01]]) {
    step(z,lift)
    assert.ok(tracks.visible&&!wake.visible)
    assert.equal(drawRange.count,18)
    sled.root.updateMatrixWorld(true)
    assert.ok(Math.abs(tracks.matrixWorld.elements[13])<1e-6)
    assert.ok(Math.abs(tracks.matrixWorld.elements[14])<1e-6)
  }
  step(1.5)
  assert.ok(tracks.visible&&wake.visible)
  step(2)
  assert.deepEqual(index!.array.slice(0,18),before)
  assert.ok(index!.array.slice(18,36).every(i=>i===0))
  assert.ok(index!.array.slice(36,54).every(i=>i>=12))
  // Even a hop shorter than the normal sample interval breaks the strip.
  step(2.05,.01,true,1)
  step(2.1,0,true,1)
  assert.ok(tracks.visible&&!wake.visible)
  step(2.6)
  assert.equal(drawRange.count,90)
  assert.ok(index!.array.slice(54,72).every(i=>i===0))
  assert.ok(index!.array.slice(72,90).every(i=>i>=24))
  step(3,.5)
  sled.resetMotion!()
  assert.ok(!tracks.visible&&!wake.visible)
  step(3.5,.3)
  step(4)
  assert.ok(!tracks.visible)
  step(4.5)
  assert.ok(tracks.visible)
  assert.equal(drawRange.count,18)
  step(5,.1,false)
  assert.ok(!tracks.visible&&!wake.visible)
})

test('no ride leads into a pole of the power line',()=>{
  for(const kind of ['quad','six','sled'] as const)for(const {x,z} of linePlaces(road624))
    for(const p of trailRoutes[kind].path)assert.ok(Math.hypot(x-p.x,z-p.z)>3,kind+' at '+Math.round(p.x)+' '+Math.round(p.z))
})

test('no bush stands between the lens and the quad or the six-wheeler, and the six comes home clear of the old wall',()=>{
  const origin={value:new Vector2((road624.lon+23.69)*45400,(66.04-road624.lat)*111500)},shrubs=new Shrubs(road624,{origin},{}),tile=24
  for(const kind of ['quad','six'] as const) {
    const {path}=trailRoutes[kind]
    const squares=new Set(path.flatMap(p=>[-8,8].flatMap(a=>[-8,8].map(b=>Math.floor((p.x+a)/tile)+','+Math.floor((p.z+b)/tile)))))
    for(const square of squares) {
      const [i,j]=square.split(',').map(Number)
      for(const {kind:plant,seats} of shrubs.bed(i,j))if(plant<2)for(let k=0;k<seats.length;k+=4)
        for(const p of path)assert.ok(Math.hypot(seats[k]-p.x,seats[k+1]-p.z)>4,kind+' at '+Math.round(p.x)+' '+Math.round(p.z))
    }
  }
  // Where the wall of the home field at Ástún ends (farm-life.ts).
  for(const p of trailRoutes.six.path)assert.ok(Math.hypot(p.x+626.9,p.z+1250.9)>10)
})

test('the quad rides clear of every tree, and between two of the bales along the lane to Brekka',()=>{
  // The twelve rolls of neon-signs.ts, on either side of the lane.
  const [[ax,az],[bx,bz]]=[brekkaLane.points[6],brekkaLane.points[7]],l=Math.hypot(bx-ax,bz-az),ux=(bx-ax)/l,uz=(bz-az)/l
  const rolls=Array.from({length:12},(_,i)=>5+i*(l-10)/11).flatMap(s=>[-3.5,3.5].map(off=>({x:ax+ux*s-uz*off,z:az+uz*s+ux*off})))
  for(const {x,z} of [...rolls,...groveTrees(road624)])
    for(const p of trailRoutes.quad.path)assert.ok(Math.hypot(x-p.x,z-p.z)>3.9,Math.round(x)+' '+Math.round(z)+' stands in the way')
})
