import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Vector3, type Mesh, type Object3D } from 'three'
import { cars, makeTune } from '../src/cars'
import { impacts, type Impact } from '../src/impact-events'
import { impactEmits, popIntensity } from '../src/item-core'
import { fireworkShow } from '../src/item-firework-show'
import { rideRise, rideShow } from '../src/item-ride-show'
import { bodyBox, mountFor } from '../src/item-mounts'
import { TrackPowers } from '../src/track-powers'
import { makeVehicle } from '../src/vehicle'
import { keepShot, type ItemBehaviour } from '../src/item-behaviours'
import { itemHint, itemName } from '../src/item-core'
import { firework } from '../src/item-firework'
import { ride, rideFloor, rideGrace, rideShoulder, rideTime, rideTop } from '../src/item-ride'
import { setLanguage } from '../src/i18n'
import { readPowers, validPowers } from '../src/network-powers'
import { Race } from '../src/race'
import { RaceItems, type ItemKind, type ItemShot } from '../src/race-items'
import { withOpenSides } from '../src/open-track'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'
import { onRoster } from './item-roster'

const dt=1/120
const go:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}
const press:Drive={...go,item:true}
const brekka=racingTracks.find(t=>t.id==='brekka')!
const driver=(distance=160,lateral=0,speed=36)=>({distance,lateral,speed,finished:null as number|null})
const catchUps=<T,>(run:()=>T)=>onRoster([ride,firework],[],run)
function weapon(kind:ItemKind, entry:Partial<ItemBehaviour>={}):ItemBehaviour {
  return {kind, replaces:[], shots:[], aimBack:false, guard:false,
    use:()=>{}, step:()=>keepShot, collide:()=>{}, forecast:()=>-1, bot:()=>false, validShot:()=>true, ...entry}
}
const shot=(kind:string,owner:number,distance:number,extra:Partial<ItemShot>={}):ItemShot=>
  ({kind,owner,target:-1,distance,lateral:0,speed:0,sideSpeed:0,life:5,...extra})
const ticks=(items:RaceItems, seconds:number, input=go)=>{for(let i=0;i<Math.round(seconds/dt);i++)items.step(dt,input)}
// A seeded stream for the steering patterns.
function stream(seed:number) {
  let n=seed>>>0
  return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296}
}
// A race on the registered roster, past its countdown.
function race(track=brekka, car=cars[0]) {
  const r=new Race(track,car,makeTune(car),false,'club')
  r.countdown=0
  return r
}
const ignite=(r:Race, index=0)=>Object.assign(r.items.states[index],{held:null,rolling:0,active:'ride',activeLeft:rideTime})
// The seat's reaction class, read fresh (a narrowed null does not carry over a tick).
const reactionOf=(items:RaceItems, index:number)=>items.states[index].reaction?.kind ?? null
const roadEdge=(r:Race, index=0)=>(r.racers[index] as unknown as {limit:number}).limit-rideShoulder

test('both hints fit the HUD in both languages',()=>{
  for(const language of ['is','en'] as const){
    setLanguage(language)
    for(const kind of ['ride','firework'] as const){
      assert.ok(itemName(kind).length>0)
      assert.ok(itemHint(kind).length<=25,itemHint(kind))
    }
  }
  setLanguage('is')
})

test('a press starts a four-second ride that rights the car, then a sparkle and a short grace',()=>catchUps(()=>{
  const items=new RaceItems(brekka,[driver(160),driver(900)])
  Object.assign(items.states[0],{held:'ride',reaction:{kind:'flip',pose:'barrelRoll',soft:false},react:.2})
  items.step(dt,press)
  assert.equal(items.states[0].active,'ride')
  assert.equal(items.states[0].activeLeft,rideTime)
  assert.equal(items.states[0].reaction,null)
  assert.ok(items.events.some(e=>e.kind==='use' && e.item==='ride'))
  ticks(items,rideTime+dt)
  assert.equal(items.states[0].active,null)
  assert.ok(items.states[0].immune>rideGrace-.02 && items.states[0].immune<=rideGrace,String(items.states[0].immune))
  assert.ok(items.events.some(e=>e.kind==='blast' && e.item==='ride' && e.racer===0))
  // The ride's timer and its events are on the wire.
  assert.ok(validPowers(readPowers(items),2,items.gates,items.availableKinds))
}))

test('the rider cannot be hit, and the grace turns hits away for half a second after',()=>catchUps(()=>{
  const items=new RaceItems(brekka,[driver(190),driver(160)])
  Object.assign(items.states[0],{active:'ride',activeLeft:.5})
  const tyre=()=>(items.shots as ItemShot[]).push(shot('tyre',1,190,{life:4.8}))
  tyre()
  items.step(dt,go)
  assert.equal(items.shots.length,0)
  assert.equal(items.states[0].reaction,null)
  assert.ok(items.events.some(e=>e.kind==='block' && e.racer===0 && e.item==='tyre'))
  assert.ok(!items.events.some(e=>e.kind==='hit'))
  ticks(items,.5)
  assert.equal(items.states[0].active,null)
  ticks(items,.3)
  tyre()
  items.step(dt,go)
  assert.equal(items.states[0].reaction,null)
  assert.ok(!items.events.some(e=>e.kind==='hit'))
  ticks(items,.3)
  tyre()
  items.step(dt,go)
  assert.equal(reactionOf(items,0),'spin')
}))

test('cars the rocket touches bounce aside once a ride, without spinning or rewarding the rider',()=>catchUps(()=>{
  const racers=[driver(190,0,90),driver(194,1.2),driver(150,0)]
  const items=new RaceItems(brekka,racers)
  Object.assign(items.states[0],{active:'ride',activeLeft:3})
  items.step(dt,go)
  assert.equal(items.states[1].reaction?.kind,'bounce')
  assert.equal(items.states[2].reaction,null)
  assert.deepEqual(items.events.filter(e=>e.kind==='hit').map(e=>[e.racer,e.item,e.reaction,e.owner]),[[1,'ride','bounce',0]])
  assert.ok(items.events.some(e=>e.kind==='blast' && e.item==='ride' && e.racer===1 && e.owner===0))
  assert.equal(items.states[0].turbo,0)
  // The touched car is shoved away from the rocket, and only once a ride.
  ticks(items,1.2)
  assert.ok(racers[1].lateral>1.2+1.4,String(racers[1].lateral))
  racers[1].lateral=0
  // Being hit is a flight now: a little longer until it stands again.
  ticks(items,.6)
  assert.ok(items.states[0].active==='ride','the ride is still on')
  assert.equal(items.events.filter(e=>e.kind==='hit').length,0)
  assert.equal(items.states[1].reaction,null)
}))

test('a mine the rocket reaches goes off with nobody hurt',()=>{
  const struck:number[]=[]
  const mine=weapon('mine',{shots:['mine.mine'],
    step:(host,s)=>{
      for(let j=0;j<host.racers.length;j++)
        if(j!==s.owner && Math.hypot(host.racers[j].distance-s.distance,host.racers[j].lateral-s.lateral)<4)return j
      return keepShot
    },
    collide:(host,s,racer)=>{struck.push(racer);host.strike(racer,s,'flip')}})
  onRoster([ride,firework,mine],[],()=>{
    const racers=[driver(196,1),driver(400),driver(193,4.5)]
    const items=new RaceItems(brekka,racers)
    Object.assign(items.states[0],{active:'ride',activeLeft:3})
    ;(items.shots as ItemShot[]).push(shot('mine.mine',1,200,{lateral:2}))
    items.step(dt,go)
    assert.equal(items.shots.length,0)
    assert.deepEqual(struck,[])
    for(const s of items.states)assert.equal(s.reaction,null)
    const blast=items.events.find(e=>e.kind==='blast' && e.item==='mine')
    assert.equal(blast?.owner,1)
    assert.equal(blast?.distance,200)
    // Without the ride the same mine flips the car.
    const plain=new RaceItems(brekka,[driver(196,1),driver(400)])
    ;(plain.shots as ItemShot[]).push(shot('mine.mine',1,198,{lateral:1}))
    plain.step(dt,go)
    assert.deepEqual(struck,[0])
  })
})

test('a bot rides at once, and an assisted child rides automatically',()=>catchUps(()=>{
  const items=new RaceItems(brekka,[driver(900),driver(160)])
  items.states[1].held='ride'
  items.step(dt,go)
  assert.equal(items.states[1].active,'ride')
  const assisted=new RaceItems(brekka,[driver(160),driver(900)],'rookie',true,true)
  assisted.states[0].held='ride'
  ticks(assisted,4.5)
  assert.ok(assisted.events.some(e=>e.kind==='use' && e.item==='ride' && e.racer===0))
}))

test('the rocket carries the car at the ride speed and the line ends the ride',()=>catchUps(()=>{
  const r=race()
  for(let i=0;i<Math.round(3/dt);i++)r.step(dt,go)
  const before=r.player.speed
  const top=rideTop(r.player.boostTop)
  assert.ok(top>before+10,String([top,before]))
  ignite(r)
  for(let i=0;i<Math.round(1.5/dt);i++)r.step(dt,go)
  assert.ok(Math.abs(r.player.speed-top)<1.5,String([r.player.speed,top]))
  assert.equal(rideFloor(r.items.states[0],r.player.boostTop),top)
  for(let i=0;i<Math.round(3/dt);i++)r.step(dt,go)
  assert.equal(r.items.states[0].active,null)
  assert.equal(rideFloor(r.items.states[0],r.player.boostTop),-1)
  // A ride still running at the finish ends at the line.
  const end=race()
  end.player.distance=end.track.length*end.track.laps-40
  end.player.speed=40
  for(const rival of end.racers.slice(1))rival.distance=end.player.distance-300
  ignite(end)
  for(let i=0;i<Math.round(2/dt) && end.player.finished===null;i++)end.step(dt,go)
  assert.notEqual(end.player.finished,null)
  assert.equal(end.items.states[0].active,null)
}))

test('steering moves the car across the road for the whole ride',()=>catchUps(()=>{
  const lateral=(steer:number)=>{
    const r=race()
    for(let i=0;i<Math.round(3/dt);i++)r.step(dt,go)
    ignite(r)
    const start=r.player.lateral
    const moved:number[]=[]
    for(let i=0;i<Math.round(rideTime/dt);i++){
      r.step(dt,{...go,steer:i<Math.round(1/dt) ? 0 : i<Math.round(2/dt) ? steer : -steer})
      if(i===Math.round(1/dt)-1 || i===Math.round(2/dt)-1 || i===Math.round(rideTime/dt)-1)moved.push(r.player.lateral-start)
    }
    return moved
  }
  const [, right, back]=lateral(1)
  const [, left]=lateral(-1)
  assert.ok(right-left>3,String([right,left]))
  // Steering the other way in the last two seconds moves it back.
  assert.ok(back<right-1.5,String([right,back]))
}))

test('1,000 seeded rides never leave the road, whatever the steering',()=>catchUps(()=>{
  const step=1/60
  let rides=0, worst=-Infinity
  for(let seed=0;rides<1000;seed++){
    // The marked road alone: out in the heath a rival rides where he likes.
    const track=withOpenSides(racingTracks[seed%racingTracks.length],false)
    const r=race(track,cars[seed%cars.length])
    const random=stream(624+seed)
    for(let i=0;i<Math.round(2/step);i++)r.step(step,go)
    while(rides<1000 && r.player.finished===null && r.player.distance<r.track.length*r.track.laps-600){
      // Start on the road, at any line.
      r.player.lateral=(random()*2-1)*roadEdge(r)
      ignite(r)
      const rival=1+Math.floor(random()*(r.racers.length-1))
      // One who is out on the heath already rides there.
      const seats=r.racers[rival].open ? [0] : [0,rival]
      if(r.racers[rival].finished===null)ignite(r,rival)
      let steer=0
      for(let i=0;i<Math.round(rideTime/step);i++){
        if(i%15===0)steer=random()<.4 ? 0 : random()<.5 ? -1 : 1
        r.step(step,{...go,steer,brake:random()<.05 ? 1 : 0})
        for(const index of seats){
          if(r.racers[index].finished!==null)continue
          const over=Math.abs(r.racers[index].lateral)-roadEdge(r,index)
          worst=Math.max(worst,over)
          // Without a wall beside the road a push may put a wheel on the shoulder, never beyond it.
          assert.ok(over<=.5,`${track.id} seed ${seed} ride ${rides} seat ${index} is ${over.toFixed(3)} m off the road`)
        }
      }
      rides++
      for(let i=0;i<Math.round(.6/step);i++)r.step(step,go)
    }
  }
  assert.equal(rides,1000)
  assert.ok(worst<=.5 && rideShoulder>.5,String(worst))
}))

// ---- The show --------------------------------------------------------------

function scene<T>(run:(fx:TrackPowers,r:Race,roots:Group[])=>T) {
  return onRoster([ride,firework],[rideShow,fireworkShow],()=>{
    const fx=new TrackPowers(brekka,'day')
    const r=race()
    fx.update(r,r,true,true)
    const roots=r.racers.map(d=>makeVehicle(d.car,makeTune(d.car)).root)
    fx.bindCars(roots.map((root,i)=>({root,id:r.racers[i].car.id})))
    return run(fx,r,roots)
  })
}
// Poses every car as the stage does each frame (from scratch), then draws.
function frame(fx:TrackPowers, r:Race, roots:Group[]) {
  roots.forEach((root,i)=>{root.position.set(i*4,0,-r.racers[i].distance);root.quaternion.identity()})
  r.time+=1/60
  fx.update(r,r,true)
}
function listen(run:()=>void) {
  const heard:Impact[]=[]
  const stop=impacts.subscribe(e=>heard.push({...e}))
  try {run()} finally {stop()}
  return heard
}

test('the rider sits on the rocket with a flame, and the car settles when it ends',()=>scene((fx,r,roots)=>{
  const holder=fx.root.children.find(node=>node.name.startsWith('Weapon mounts '+r.racers[1].car.id))!
  const flame=()=>holder.getObjectByName('Ride flame')!
  Object.assign(r.items.states[1],{held:'ride',rolling:0})
  frame(fx,r,roots)
  assert.ok(holder.visible)
  assert.equal(roots[1].position.y,0)
  assert.ok(!flame().visible)
  Object.assign(r.items.states[1],{held:null,active:'ride',activeLeft:rideTime-1})
  frame(fx,r,roots)
  const lift=roots[1].position.y
  assert.ok(lift>1 && lift<2,String(lift))
  assert.ok(holder.visible && flame().visible)
  assert.equal(holder.position.y,lift)
  // Rising at ignition, settling at the end, gone after.
  r.items.states[1].activeLeft=rideTime-rideRise/2
  frame(fx,r,roots)
  assert.ok(roots[1].position.y>0 && roots[1].position.y<lift)
  Object.assign(r.items.states[1],{active:null,activeLeft:0})
  frame(fx,r,roots)
  assert.equal(roots[1].position.y,0)
  assert.ok(!holder.visible)
}))

test('the held rocket lies in its cradle on the left rail, off the road ahead, and swings under the car as it rises',()=>{
  for(const id of ['cx30','massey','motorbike'] as const){
    const car=cars.find(c=>c.id===id)!
    onRoster([ride,firework],[rideShow,fireworkShow],()=>{
      const fx=new TrackPowers(brekka,'day')
      const r=race(brekka,car)
      fx.update(r,r,true,true)
      const roots=r.racers.map(d=>makeVehicle(d.car,makeTune(d.car)).root)
      fx.bindCars(roots.map((root,i)=>({root,id:r.racers[i].car.id})))
      const holder=fx.root.children.find(node=>node.name==='Weapon mounts '+id)!
      const hull=holder.getObjectByName('Sunburst express') as Mesh
      const cradle=holder.getObjectByName('Ride cradle')!
      const shown=(node:Object3D)=>{for(let n:Object3D|null=node;n;n=n.parent)if(!n.visible)return false;return true}
      // The hull's own box in the car's frame (the cars stand unrotated).
      const box=()=>{
        hull.updateWorldMatrix(true,false)
        hull.geometry.computeBoundingBox()
        return hull.geometry.boundingBox!.clone().applyMatrix4(hull.matrixWorld).translate(roots[0].position.clone().negate())
      }
      Object.assign(r.items.states[0],{held:'ride',rolling:0})
      frame(fx,r,roots)
      const body=bodyBox(roots[0]), held=box(), centre=held.getCenter(new Vector3())
      assert.ok(shown(hull),id)
      if(mountFor(id).rider){
        // On a bike the rocket rides in the left case, clear of the rider.
        assert.ok(held.max.x<body.min.x+.05 || held.min.x>body.max.x-.05,id+' clear of the rider '+held.min.x.toFixed(2)+'..'+held.max.x.toFixed(2))
        assert.ok(held.min.y>.2,id)
      } else {
        // In its cradle beside the crown of the roof, where the lens looks past it.
        const {height,halfSpan}=mountFor(id,roots[0]), gap=held.min.y-height, top=held.max.y-height
        assert.ok(gap>0 && gap<.12,id+' lies in its cradle '+gap.toFixed(2))
        assert.ok(top<.42,id+' height over the rack '+top.toFixed(2))
        assert.ok(Math.abs(centre.x+halfSpan)<.03 && held.max.x<-.3,id+' on the left rail '+centre.x.toFixed(2))
        assert.ok(held.min.z>body.min.z && held.max.z<body.max.z,id+' inside the car length')
        assert.ok(shown(cradle),id+' its cradle carries it')
      }
      // Ignition: halfway up the rocket is on its way down beside the car.
      Object.assign(r.items.states[0],{held:null,active:'ride',activeLeft:rideTime-rideRise/2})
      frame(fx,r,roots)
      const half=box()
      assert.ok(half.max.y<held.max.y+roots[0].position.y,id+' going down')
      if(!mountFor(id).rider)assert.ok(half.max.x<body.min.x || half.min.x>body.max.x,id+' swings clear of the body')
      // Up: the car on the saddle, the rocket under its floor.
      r.items.states[0].activeLeft=rideTime-rideRise-.01
      frame(fx,r,roots)
      const flying=box()
      assert.ok(flying.max.y<.05,id+' under the floor '+flying.max.y.toFixed(2))
    })
  }
})

test('a touch and the detach pop small and quiet; ignition booms only on the rider',()=>scene((fx,r,roots)=>{
  const at=r.player.distance+20
  r.items.events.push({id:40,kind:'blast',racer:3,owner:0,item:'ride',distance:at,lateral:2,age:0},
    {id:41,kind:'use',racer:0,item:'ride',distance:r.player.distance,lateral:0,age:0})
  const heard=listen(()=>frame(fx,r,roots))
  const booms=heard.filter(e=>e.cause==='blast' && e.seat===-1)
  assert.equal(booms.length,1)
  assert.ok(booms[0].intensity<=popIntensity.max,String(booms[0].intensity))
  assert.equal(heard.filter(e=>e.seat===0 && e.intensity===impactEmits.launch.intensity).length,1)
  assert.equal(fx.blasts.live,2)
}))
