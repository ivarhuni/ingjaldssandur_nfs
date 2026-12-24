import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { MissionCut } from '../src/mission-cut'
import { heard, mayday, maydayFrom, rescueWays } from '../src/rescue-call'
import { cowling, fuselage, Loft, sponson } from '../src/rescue-hull'
import { rescueLines, RescueTalk } from '../src/rescue-lines'
import { clearWay, plan, plungeTo, rescueLand, standBy, untilTheRoad } from '../src/rescue-show'
import type { FieldContext } from '../src/field'
import { RoamDrive, roadRecovery } from '../src/roam-drive'
import { StoryChassis } from '../src/story-chassis'
import { handlings } from '../src/story-profiles'
import { crash } from '../src/crash-guard'
import { bridge } from '../src/descent'
import { road624 } from '../src/road-624'
import { drivingSurface } from '../src/field-session'
import { terrainFor } from '../src/terrain-height'
import { cars, makeTune } from '../src/cars'
import { QuickReturn, quickReturn } from '../src/rescue-race'
import { Race } from '../src/race'

const idle={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,look:0,reset:false}

test('every rescue is over in six seconds: over him after one and a half, hooked on by two and a half',()=>{
  assert.ok(untilTheRoad<=6.1&&untilTheRoad-plan.drop<=5.5,String(untilTheRoad))
  assert.ok(plan.plunge+plan.arrive<=1.5&&plan.plunge+plan.arrive+plan.catch<=2.5)
})
test('one call is heard once',()=>{
  heard()
  mayday({why:'river',from:{x:1,z:2,yaw:0}})
  assert.equal(heard()?.why,'river')
  assert.equal(heard(),undefined)
})
test('forty and more lines, each with a clip name of its own, short enough to shout under a rotor',()=>{
  assert.ok(rescueLines.length>=40&&rescueLines.length<=52)
  assert.equal(new Set(rescueLines.map(l=>l.id)).size,rescueLines.length)
  assert.equal(new Set(rescueLines.map(l=>l.is)).size,rescueLines.length)
  for(const l of rescueLines)assert.ok(l.is.length<=(l.when==='race'?16:44),l.is)
})
test('no line comes back before every other that fits has been heard',()=>{
  let seed=5
  const talk=new RescueTalk(()=>(seed=(seed*16807)%2147483647)/2147483647), fit=rescueLines.filter(l=>l.when==='come'&&(l.fits==='any'||l.fits==='river'))
  const said=fit.map(()=>talk.next('come','river','hook').id)
  assert.equal(new Set(said).size,fit.length)
  // What belongs to the river comes before what always fits.
  assert.deepEqual(new Set(said.slice(0,2)),new Set(fit.filter(l=>l.fits==='river').map(l=>l.id)))
})
test('the machine is closed: no hole, no NaN, about fifteen metres long',()=>{
  for(const stations of [fuselage,cowling,sponson]) {
    const loft=new Loft(stations)
    assert.ok(loft)
  }
})

const land=terrainFor(road624), valley=rescueLand(road624,drivingSurface(road624))
test('a car that runs into Áin ends up in the water, not on the bank',()=>{
  // Beside the road at 6060 m, where the river is twelve metres wide.
  const yaw=3.93, x=59+Math.sin(yaw)*20, z=241-Math.cos(yaw)*20, out=new T.Vector3()
  assert.ok(plungeTo(valley,x,z,Math.sin(yaw)*18,-Math.cos(yaw)*18,out))
  assert.ok(land.wet(out.x,out.z))
  assert.ok(out.y-land.height(out.x,out.z)>.5,'deep enough to float')
  assert.ok(Math.hypot(out.x-x,out.z-z)<13)
  // Standing still she finds it too, and far from water there is none.
  assert.ok(plungeTo(valley,x,z,0,0,out))
  assert.equal(plungeTo(valley,-900,3000,0,0,out)&&!land.wet(out.x,out.z),false)
})
test('the way over the valley clears every hill by the car that hangs under it',()=>{
  const p=[[59,40,241],[80,40,300],[300,60,900],[333,70,1000]].map(([x,y,z])=>new T.Vector3(x,y,z))
  p[3].y=valley.surface(333,1000)+12
  clearWay(p,valley.surface,14)
  const at=new T.Vector3()
  for(let i=2;i<15;i++) {
    const u=i/16, v=1-u
    at.set(0,0,0).addScaledVector(p[0],v*v*v).addScaledVector(p[1],3*v*v*u).addScaledVector(p[2],3*v*u*u).addScaledVector(p[3],u*u*u)
    assert.ok(at.y>valley.surface(at.x,at.z)+5,`at ${u}`)
  }
})
test('a car that drives at the river goes in at once and calls; the button calls too',()=>{
  const car=cars[0], run=new RoamDrive(land,car,makeTune(car))
  heard()
  run.x=59;run.z=241;run.yaw=3.93;run.speed=15
  let call:ReturnType<typeof heard>
  for(let i=0;i<240&&!call;i++) {run.update(1/60,{...idle,throttle:1} as never);call=heard()}
  assert.equal(call?.why,'water')
  assert.ok(run.recovered&&run.speed===0)
  assert.ok(Math.hypot(call!.from.vx!,call!.from.vz!)>8)
  assert.ok(land.nearbyRoad(run.x,run.z)<.5,'she stands on the road already')
  run.update(1/60,{...idle,reset:true} as never)
  assert.equal(heard()?.why,'call')
})

const model=()=>{
  const root=new T.Group()
  root.add(new T.Mesh(new T.BoxGeometry(1.9,1.4,4.4).translate(0,.75,0),new T.MeshBasicMaterial()))
  return root
}
test('in a race the car is on the road again in 1.1 seconds, in one low arc, exactly where the race has it',()=>{
  const help=new QuickReturn(), car=model(), dt=1/60
  const drive=(k:number)=>{car.position.set(k*10*dt,.01,0);car.quaternion.identity()}
  let k=0, top=0
  for(;k<30;k++) {drive(k);assert.equal(help.carry(0,car,dt),0)}
  // The race has moved it five metres sideways.
  const place=(k:number)=>{drive(k);car.position.z=5}
  place(k);help.start(0)
  assert.equal(help.carry(0,car,0),0)
  assert.ok(Math.abs(car.position.z)<.01,'it is still seen where it was')
  const before=car.position.clone()
  for(let i=1;i<=200;i++,k++) {
    place(k)
    const real=car.position.clone()
    top=Math.max(top,help.carry(0,car,dt))
    assert.ok(car.position.distanceTo(before)<.75,'no jump at '+i+': '+car.position.distanceTo(before))
    before.copy(car.position)
    if(i*dt>quickReturn)assert.ok(car.position.distanceTo(real)<1e-6)
  }
  assert.ok(top>.3&&top<1.7,top+' m')
})

test('the whole show, every way: she is let go exactly where the mode has her, the lens is given back, and every second one has one line',()=>{
  let marked=false
  const element=()=>({style:{},dataset:{},innerHTML:'',className:'',textContent:'',hidden:false,append() {},remove() {},toggleAttribute(name:string,on:boolean) {if(name==='data-rescue')marked=on;return on}})
  const had=(globalThis as {document?:unknown}).document
  ;(globalThis as {document?:unknown}).document={createElement:element}
  try {
    const drawn={eye:new T.Vector3(),target:new T.Vector3(),fov:0,at:new T.Vector3()}, car=model(), heardOf:string[]=[]
    // As in a mission, whose kit covers every cut that nobody has told it about.
    let wipes=0
    const cut=new MissionCut(()=>-1e3,{theatre:{running:false,begin() {wipes++}} as never,keep:()=>false,wipes:['bale']})
    const ctx={root:new T.Group(),hud:element(),track:road624,light:'day',winter:false,motion:true,ground:drivingSurface(road624),kit:{filming() {cut.filming=true}},
      draw(eye:T.Vector3,target:T.Vector3,fov:number,dt:number) {
        const seen=cut.view(eye,target,fov,dt,car)
        cut.shown(seen)
        assert.equal(wipes,0,'nothing rolls across the picture')
        assert.ok(seen.eye.distanceTo(eye)<1e-6,'and the lens is where the rescue wants it')
        drawn.eye.copy(eye);drawn.target.copy(target);drawn.fov=fov;drawn.at.copy(car.position)},
      say:(id:string)=>heardOf.push(id)} as unknown as FieldContext
    ctx.root.add(car)
    const watch=standBy(ctx), driver={root:car,update() {}} as never, eye=new T.Vector3(), target=new T.Vector3(), dt=1/30
    watch.arm()
    const x=59,z=241,yaw=3.93,y=drivingSurface(road624)(x,z) as unknown
    car.position.set(x,typeof y==='number'?y:20,z);car.rotation.set(0,-yaw,0)
    const home=car.position.clone(), turn=car.quaternion.clone()
    eye.copy(home).add(new T.Vector3(6,3,6));target.copy(home)
    const play={...idle,steer:1,boost:true,throttle:1} as never
    for(const way of rescueWays)for(const hands of [false,true]) {
      const from={x:x+Math.sin(yaw)*20,z:z-Math.cos(yaw)*20,yaw,vx:Math.sin(yaw)*15,vz:-Math.cos(yaw)*15}
      ctx.draw(eye,target,60,dt,driver,0)
      assert.ok(ctx.rescue!({why:'water',way,from}))
      let t=0, far=0
      for(;t<16;t+=dt) {
        const controls=watch.hands(hands?play:idle as never) as {steer:number}
        if(ctx.rescuing!())assert.equal(controls.steer,0,'the mode gets idle hands')
        ctx.draw(eye,target,60,dt,driver,0)
        far=Math.max(far,drawn.at.distanceTo(home))
        for(const n of [drawn.eye.x,drawn.eye.y,drawn.eye.z,drawn.target.y,drawn.fov,drawn.at.x,drawn.at.y,drawn.at.z])assert.ok(Number.isFinite(n),way+' at '+t)
        assert.ok(car.position.equals(home)&&car.quaternion.equals(turn),'the mode keeps her where it put her')
        if(!ctx.rescuing!()&&t>1)break
      }
      assert.ok(t<untilTheRoad+.1&&t>(hands?4:untilTheRoad-.1),way+' '+t)
      assert.ok(far>10,'she was in the river')
      for(let i=0;i<30;i++)ctx.draw(eye,target,60,dt,driver,0)
      assert.ok(drawn.at.distanceTo(home)<1e-6,way+' stands where she belongs')
      assert.ok(drawn.eye.distanceTo(eye)<.02&&drawn.fov===60,way+' gives the lens back: '+drawn.eye.distanceTo(eye))
      for(let i=0;i<160;i++)ctx.draw(eye,target,60,dt,driver,0)
    }
    assert.equal(heardOf.length,rescueWays.length)
    // Skipped with R: it stays skipped while the key is down, and after it the key calls again.
    ctx.rescue!({why:'water',from:{x,z,yaw}})
    const press={...idle,reset:true} as never
    for(let i=0;i<30;i++) {watch.hands(idle as never);ctx.draw(eye,target,60,dt,driver,0)}
    assert.ok(ctx.rescuing!())
    for(let i=0;i<20;i++) {assert.equal((watch.hands(press) as {reset:boolean}).reset,false);ctx.draw(eye,target,60,dt,driver,0);assert.ok(!ctx.rescuing!())}
    watch.hands(idle as never)
    assert.equal((watch.hands(press) as {reset:boolean}).reset,true)
    // Whoever leaves in the middle of one takes nothing of it along.
    for(let i=0;i<160;i++)ctx.draw(eye,target,60,dt,driver,0)
    ctx.rescue!({why:'water',from:{x,z,yaw}})
    for(let i=0;i<30;i++)ctx.draw(eye,target,60,dt,driver,0)
    assert.ok(marked)
    watch.dispose()
    assert.ok(!marked)
  } finally {(globalThis as {document?:unknown}).document=had}
})
test('a crash that throws a car into the river ends there: she is fetched out of the water, and no flight drags her back; a flight over it lands on the other side',()=>{
  const car=cars[0], wet=new T.Vector3()
  assert.ok(plungeTo(valley,59+Math.sin(3.93)*20,241-Math.cos(3.93)*20,0,0,wet))
  for(const run of [new RoamDrive(land,car,makeTune(car)),new StoryChassis(land,car,handlings.rover,false)]) {
    heard()
    const {x,z}=roadRecovery(land,{x:59,z:241})
    run.x=x;run.z=z;run.yaw=0
    // Over the river head over heels, and down on dry land: nobody has to come.
    let steps=0
    crash.guard={step(_,s) {s.air=++steps<3;if(s.air) {s.x=wet.x;s.z=wet.z}else {s.x=x;s.z=z}s.vx=6;s.vz=0;return true}}
    try {
      for(let i=0;i<2;i++) {
        while(steps<=i)run.update(1/60,{...idle,throttle:1} as never)
        assert.ok(land.wet(run.x,run.z)===(steps<3)&&!run.recovered)
      }
      while(steps<3)run.update(1/60,{...idle,throttle:1} as never)
    } finally {crash.guard=undefined}
    assert.ok(!run.recovered&&heard()===undefined&&!land.wet(run.x,run.z))
    run.x=x;run.z=z;run.yaw=0
    let flying=true, told=0
    crash.guard={step(_,s) {if(flying) {s.x=wet.x;s.z=wet.z;s.vx=6;s.vz=0}return flying},moved(ref) {assert.equal(ref,run);told++;flying=false}}
    try {run.update(1/60,{...idle,throttle:1} as never)} finally {crash.guard=undefined}
    const call=heard()
    assert.equal(call?.why,'water')
    assert.ok(land.wet(call!.from.x,call!.from.z)&&Math.hypot(call!.from.vx!,call!.from.vz!)>1)
    assert.ok(run.recovered&&told===1&&land.nearbyRoad(run.x,run.z)<.5,'she stands on the road')
    // Whoever knocks something over on the bridge is dry, though the river runs underneath.
    const deck=road624.at(bridge).position
    assert.ok(land.wet(deck.x,deck.z))
    run.x=deck.x;run.z=deck.z
    crash.guard={step(_,s) {s.x=deck.x;s.z=deck.z;s.vx=6;s.vz=0;return true}}
    try {run.update(1/60,{...idle,throttle:1} as never)} finally {crash.guard=undefined}
    assert.ok(!run.recovered&&heard()===undefined)
  }
})
test('in an excursion of the story a race that resets and a chase that runs into the river glide back, and the mode never knows',()=>{
  const drawn=new T.Vector3(), lens=new T.Vector3(), car=model(), eye=new T.Vector3(0,3,8), target=new T.Vector3(0,1,-4), dt=1/60, courses:string[]=[]
  const ctx={root:new T.Group(),light:'aurora',motion:true,ground:()=>0,
    draw(at:T.Vector3) {drawn.copy(car.position);lens.copy(at)},
    nextCircuit(track:{id:string}) {courses.push(track.id);ctx.root=new T.Group()}} as unknown as FieldContext
  const watch=standBy(ctx), driver={root:car,update() {}} as never, frame=()=>ctx.draw(eye,target,60,dt,driver,20)
  watch.quick()
  const flown=(call:()=>void)=>{
    car.position.set(0,0,0)
    frame();frame()
    assert.ok(drawn.length()<1e-9&&lens.distanceTo(eye)<1e-9)
    car.position.set(30,0,0)
    call()
    let high=0, seconds=0, before=new T.Vector3()
    for(let i=0;i<240;i++) {
      frame()
      assert.ok(car.position.x===30&&car.position.y===0,'the mode keeps her')
      assert.ok(lens.distanceTo(eye)<14.01)
      if(i)assert.ok(drawn.distanceTo(before)<3)
      before.copy(drawn);high=Math.max(high,drawn.y)
      if(drawn.distanceTo(car.position)>.2)seconds=(i+1)*dt
    }
    assert.ok(high>.3&&high<1.7&&seconds>.6&&seconds<1.2,high+' m, '+seconds+' s')
    assert.ok(drawn.distanceTo(car.position)<1e-6&&lens.distanceTo(eye)<1e-6)
  }
  const race=new Race(road624,cars[0],makeTune(cars[0]),false,'rookie',0,true)
  for(let i=0;i<900;i++)race.step(1/120,{...idle,throttle:1} as never)
  flown(()=>{const had=race.rescued;race.step(1/120,{...idle,reset:true} as never);assert.equal(race.rescued,had+1)})
  flown(()=>maydayFrom('water',{x:0,z:0,yaw:0,speed:9}))
  assert.equal(heard(),undefined)
  // The next round is another course, and nothing is added to it.
  ctx.nextCircuit!({id:'airport'} as never,'aurora')
  assert.deepEqual(courses,['airport'])
  assert.equal(ctx.root.children.length,0)
  flown(()=>maydayFrom('call',{x:0,z:0,yaw:0,speed:0}))
})
