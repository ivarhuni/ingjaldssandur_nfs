import assert from 'node:assert/strict'
import test from 'node:test'
import { keepShot, type ItemBehaviour } from '../src/item-behaviours'
import { impacts, type Impact } from '../src/impact-events'
import { blastRadius, impactEmits, popIntensity } from '../src/item-core'
import { firework, fireworkAge, fireworkFlight, fireworkHeight, fireworkLife, fireworkShot, fireworkWindow } from '../src/item-firework'
import { fireworkShow, shellLife, shells, targetRing } from '../src/item-firework-show'
import { Motion } from '../src/replay'
import * as T from 'three'
import { ride } from '../src/item-ride'
import { rideShow } from '../src/item-ride-show'
import { TrackPowers } from '../src/track-powers'
import { readPowers, showPowers, validPowers } from '../src/network-powers'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { RaceItems, type ItemEvent, type ItemKind, type ItemShot } from '../src/race-items'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'
import { onRoster } from './item-roster'
import { makeVehicle } from '../src/vehicle'

const dt=1/120
const go:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}
const press:Drive={...go,item:true}
const brekka=racingTracks.find(t=>t.id==='brekka')!
const driver=(distance=160,lateral=0,speed=30)=>({distance,lateral,speed,finished:null as number|null})
type Driver=ReturnType<typeof driver>
const catchUps=<T,>(run:()=>T)=>onRoster([ride,firework],[],run)
function weapon(kind:ItemKind, entry:Partial<ItemBehaviour>={}):ItemBehaviour {
  return {kind, replaces:[], shots:[], aimBack:false, guard:false,
    use:()=>{}, step:()=>keepShot, collide:()=>{}, forecast:()=>-1, bot:()=>false, validShot:()=>true, ...entry}
}
// Moves every car at its own fixed speed, then ticks the items; returns the
// events seen.
function race(items:RaceItems, racers:Driver[], seconds:number, input:(t:number)=>Drive=()=>go) {
  const seen:ItemEvent[]=[]
  // Speeds stay fixed, whatever pads or hits do, so the order is the test's.
  const speeds=racers.map(r=>r.speed)
  let last=0
  for(let i=0;i<Math.round(seconds/dt);i++){
    racers.forEach((r,j)=>{r.speed=speeds[j];r.distance+=r.speed*dt})
    items.step(dt,input(i*dt))
    for(const e of items.events)if(e.id>last){last=e.id;seen.push({...e})}
  }
  return seen
}
const fire=(items:RaceItems, index:number)=>{
  items.states[index].held='firework'
  items.states[index].rolling=0
}
// A pack: the leader at 660 with a car close beside it, one 40 m back,
// one further back, and the owner 460 m behind the leader.
function pack() {
  const racers=[driver(200),driver(660,0),driver(656,3),driver(620,-2),driver(450,0)]
  return {racers,items:new RaceItems(brekka,racers)}
}

test('the rocket climbs over the pack and bursts on the leader after three seconds',()=>catchUps(()=>{
  const {racers,items}=pack()
  fire(items,0)
  const events=race(items,racers,dt,()=>press)
  assert.ok(events.some(e=>e.kind==='use' && e.item==='firework' && e.racer===0))
  const rocket=items.shots.find(s=>s.kind===fireworkShot)!
  assert.equal(rocket.target,1)
  // Over the leader as the window opens, and high in the sky.
  race(items,racers,fireworkFlight-fireworkWindow-dt)
  assert.ok(Math.abs(rocket.distance-racers[1].distance)<1,String([rocket.distance,racers[1].distance]))
  assert.ok(fireworkHeight(fireworkAge(rocket))>20)
  const rest=race(items,racers,fireworkWindow+.05)
  assert.equal(items.shots.length,0)
  const blast=rest.find(e=>e.kind==='blast')!
  assert.equal(blast.item,'firework')
  assert.equal(blast.radius,blastRadius('firework'))
  assert.equal(blast.owner,0)
  const hits=new Map(rest.filter(e=>e.kind==='hit').map(e=>[e.racer,e.reaction]))
  assert.equal(hits.get(1),'flip')
  assert.equal(hits.get(2),'bounce')
  assert.ok(!hits.has(3) && !hits.has(4) && !hits.has(0))
  // The leader was warned for more than a second before the burst.
  const warning=rest.find(e=>e.kind==='warning' && e.racer===1)!
  assert.ok(blast.id>warning.id)
  const warnedAt=rest.indexOf(warning), burstAt=rest.indexOf(blast)
  assert.ok(warnedAt<burstAt)
}))

test('the warning on the leader runs at least a second, up to the burst',()=>catchUps(()=>{
  const {racers,items}=pack()
  fire(items,0)
  let warned=-1, burst=-1
  for(let i=0;i<Math.round(3.4/dt) && burst<0;i++){
    for(const r of racers){r.speed=30;r.distance+=r.speed*dt}
    items.step(dt,i ? go : press)
    if(warned<0 && items.states[1].warning>0)warned=i*dt
    if(items.events.some(e=>e.kind==='blast'))burst=i*dt
    if(warned>=0 && burst<0)assert.ok(items.states[1].warning>0,'the warning ran out before the burst')
  }
  assert.ok(warned>=0 && burst>0)
  assert.ok(burst-warned>=1,String([warned,burst]))
}))

test('the rocket follows a new leader before the window and keeps its target inside it',()=>catchUps(()=>{
  const {racers,items}=pack()
  fire(items,0)
  race(items,racers,dt,()=>press)
  const rocket=items.shots[0]
  // Car 3 takes the lead before the window: the rocket turns to it.
  racers[3].distance=racers[1].distance+40
  race(items,racers,.5)
  assert.equal(rocket.target,3)
  race(items,racers,fireworkFlight-fireworkWindow-.5+.1)
  // Inside the window car 1 passes again: the target stays.
  racers[1].distance=racers[3].distance+30
  const rest=race(items,racers,fireworkWindow)
  const hits=new Map(rest.filter(e=>e.kind==='hit').map(e=>[e.racer,e.reaction]))
  assert.equal(hits.get(3),'flip')
  assert.ok(!hits.has(1))
}))

test('an assisted leader takes the bounce class',()=>catchUps(()=>{
  const racers=[driver(600),driver(200)]
  const items=new RaceItems(brekka,racers,'club',true,true)
  fire(items,1)
  const events=race(items,racers,3.3)
  assert.ok(events.some(e=>e.kind==='use' && e.racer===1),'the bot fires at an assisted leader')
  const hit=events.find(e=>e.kind==='hit' && e.racer===0)
  assert.equal(hit?.reaction,'bounce')
  assert.equal(items.states[0].reaction?.kind,'bounce')
}))

test('the three counters: a guard, a Hvellur just before the dive, a boost at impact',()=>{
  const shockwave=weapon('shockwave')
  onRoster([ride,firework,shockwave],[],()=>{
    const run=(setup:(items:RaceItems,t:number)=>Drive|void)=>{
      const racers=[driver(600),driver(200)]
      const items=new RaceItems(brekka,racers,'club')
      fire(items,1)
      // The owner's own press: a bot seat, so make it fire at once.
      return {items,events:race(items,racers,3.4,t=>setup(items,t) || go)}
    }
    // A guard blocks it.
    const guard=run((items,t)=>{if(t>2.7 && t<2.71)items.states[0].shield=1})
    assert.ok(guard.events.some(e=>e.kind==='blast' && e.item==='firework'))
    assert.ok(guard.events.some(e=>e.kind==='block' && e.racer===0 && e.item==='firework'))
    assert.ok(!guard.events.some(e=>e.kind==='hit'))
    // A Hvellur that goes off just before the dive bursts it harmlessly.
    const pop=run((items,t)=>{
      if(t>2.5 && t<2.51)items.states[0].held='shockwave'
      if(t>2.52 && t<2.6)return press
    })
    assert.ok(pop.events.some(e=>e.kind==='use' && e.item==='shockwave'))
    assert.ok(!pop.events.some(e=>e.kind==='hit' || e.kind==='blast'))
    assert.ok(pop.events.some(e=>e.kind==='block' && e.item==='firework' && e.racer===0))
    // One set off too early does not. Stub roster only: the real Hvellur (I6)
    // pops any rocket within 12 m, so with I6 merged the ring means press.
    const early=run((items,t)=>{
      if(t>1.4 && t<1.41)items.states[0].held='shockwave'
      if(t>1.42 && t<1.5)return press
    })
    assert.ok(early.events.some(e=>e.kind==='use' && e.item==='shockwave'))
    assert.equal(early.events.find(e=>e.kind==='hit')?.reaction,'flip')
    // A boost running at impact softens the flip to a bounce.
    const boost=run((items,t)=>{if(t>2.7 && t<2.71)items.states[0].turbo=1})
    assert.equal(boost.events.find(e=>e.kind==='hit')?.reaction,'bounce')
  })
})

test('one firework flies at a time: a second waits on its car until the sky clears',()=>catchUps(()=>{
  const racers=[driver(200),driver(900),driver(210,3)]
  const items=new RaceItems(brekka,racers,'pro')
  // Two presses on the same tick: the local seat and a bot told to fire.
  fire(items,0)
  fire(items,2)
  ;(items as unknown as {choices:{queue:boolean}[]}).choices[2].queue=true
  let flying=0, bursts=0, both=false
  for(let i=0;i<Math.round(7/dt);i++){
    for(const r of racers)r.distance+=r.speed*dt
    items.step(dt,i ? go : press)
    const rockets=items.shots.filter(s=>s.kind===fireworkShot)
    if(rockets.length===2)both=true
    flying=Math.max(flying,rockets.filter(s=>fireworkAge(s)>0).length)
    bursts+=items.events.filter(e=>e.kind==='blast' && e.age===0).length
  }
  assert.ok(both,'both rockets were used')
  assert.equal(flying,1)
  assert.equal(bursts,2)
  // While one is up, nobody draws another.
  const draw=new RaceItems(brekka,[driver(900),driver(200)],'pro')
  ;(draw.shots as ItemShot[]).push({kind:fireworkShot,owner:1,target:0,distance:300,lateral:0,speed:0,sideSpeed:0,life:fireworkLife-.5})
  assert.ok(!drawsFor(draw,1).includes('firework'))
}))

// Drives seat index through the cogs while the others keep their gaps.
function drawsFor(items:RaceItems, index:number, laps=6) {
  const racers=(items as unknown as {racers:Driver[]}).racers
  const offsets=racers.map(r=>r.distance-racers[index].distance)
  const kinds:ItemKind[]=[]
  let seen=0
  const start=racers[index].distance
  const length=(items as unknown as {track:{length:number}}).track.length
  for(let d=start;d<start+length*laps;d+=.3){
    racers.forEach((r,j)=>{r.distance=d+offsets[j]})
    const at=d%length
    const ahead=items.gates.find(g=>g.kind==='crate' && g.distance>at)
    if(ahead)racers[index].lateral=ahead.lateral
    items.step(dt,go)
    for(const e of items.events)if(e.id>seen){
      seen=e.id
      if(e.kind==='pickup' && e.racer===index){
        kinds.push(items.states[index].held!)
        items.states[index].held=null
        items.states[index].rolling=0
      }
    }
  }
  return kinds
}

test('both catch-up gates: never the top half; the ride from 250 m back, the rocket from 300 m',()=>catchUps(()=>{
  // Twelve cars; the drawing seat is last, close behind the pack, with a
  // leader the given distance ahead.
  const field=(leader:number)=>{
    const racers=[driver(1000),...Array.from({length:10},(_,i)=>driver(1060+i*3)),driver(1000+leader)]
    for(const r of racers)r.speed=0
    return new RaceItems(brekka,racers,'pro')
  }
  const near=drawsFor(field(200),0)
  assert.ok(near.length>30,String(near.length))
  assert.ok(!near.includes('ride') && !near.includes('firework'),near.join())
  const ride=drawsFor(field(270),0)
  assert.ok(ride.includes('ride'),ride.join())
  assert.ok(!ride.includes('firework'),ride.join())
  // Ten farm items share the box now, so the rare rocket takes more laps to come up.
  const both=drawsFor(field(340),0,30)
  assert.ok(both.includes('ride') && both.includes('firework'),both.join())
  // On the run to the line the table deals both to every place but the
  // leader. 500 m behind the leader in sixth of twelve: neither; in eighth,
  // both come up.
  // Alfadalur has a cog row 200 m before its line.
  const alfadalur=racingTracks.find(t=>t.id==='alfadalur')!
  const run=(ahead:number)=>{
    const kinds:ItemKind[]=[]
    for(let seed=0;seed<80;seed++){
      const finish=alfadalur.length*alfadalur.laps
      const racers=[driver(finish-405),...Array.from({length:11},(_,i)=>driver(finish-405+(i<ahead ? 500+i : -20-i)))]
      const items=new RaceItems(alfadalur,racers,'pro')
      items.setSeed(seed)
      kinds.push(...drawsFor(items,0,400/alfadalur.length))
    }
    return kinds
  }
  const sixth=run(5), eighth=run(7)
  assert.ok(sixth.length>40 && eighth.length>40,String([sixth.length,eighth.length]))
  assert.ok(!sixth.includes('ride') && !sixth.includes('firework'),sixth.join())
  assert.ok(eighth.includes('ride') && eighth.includes('firework'),eighth.join())
}))

test('rookie bots keep the rocket; club bots fire it at an open leader; an assisted child fires it',()=>catchUps(()=>{
  const rookie=new RaceItems(brekka,[driver(900),driver(200)],'rookie')
  fire(rookie,1)
  race(rookie,[],3)
  assert.equal(rookie.states[1].held,'firework')
  const club=new RaceItems(brekka,[driver(900),driver(200)],'club')
  club.states[0].shield=2
  fire(club,1)
  race(club,[],.5)
  assert.equal(club.states[1].held,'firework','the bot waits while the leader is guarded')
  club.states[0].shield=0
  race(club,[],.1)
  assert.equal(club.states[1].held,null)
  const child=new RaceItems(brekka,[driver(200),driver(900)],'rookie',true,true)
  fire(child,0)
  assert.ok(race(child,[],4.5).some(e=>e.kind==='use' && e.item==='firework' && e.racer===0))
}))

test('a rocket in flight and its burst pass the guest validator and reach the guest',()=>catchUps(()=>{
  const {racers,items}=pack()
  fire(items,0)
  race(items,racers,dt,()=>press)
  race(items,racers,2)
  const frame=readPowers(items)
  assert.ok(frame.shots.some(s=>s.kind===fireworkShot))
  assert.ok(validPowers(frame,racers.length,items.gates,items.availableKinds))
  const guest=new RaceItems(brekka,racers.map(r=>driver(r.distance)))
  showPowers(guest,frame,racers.map((_,i)=>i))
  assert.equal(guest.shots[0]?.target,items.shots[0].target)
  race(items,racers,1.1)
  const burst=readPowers(items)
  assert.ok(burst.events.some(e=>e.kind==='blast' && e.item==='firework'))
  assert.ok(validPowers(burst,racers.length,items.gates,items.availableKinds))
}))

// ---- The show --------------------------------------------------------------

function scene<T>(run:(fx:TrackPowers,r:Race)=>T) {
  return onRoster([ride,firework],[rideShow,fireworkShow],()=>{
    const fx=new TrackPowers(brekka,'day')
    const r=new Race(brekka,cars[0],makeTune(cars[0]),false,'club')
    r.countdown=0
    fx.update(r,r,true,true)
    return run(fx,r)
  })
}
const frames=(fx:TrackPowers,r:Race,count=1)=>{for(let i=0;i<count;i++){r.time+=1/60;fx.update(r,r,true)}}
function listen(run:()=>void) {
  const heard:Impact[]=[]
  const stop=impacts.subscribe(e=>heard.push({...e}))
  try {run()} finally {stop()}
  return heard
}

test('the rocket arcs high over the road, and a gold ring tightens on its target in the window',()=>scene((fx,r)=>{
  const rocket=()=>fx.root.getObjectByName('New Year rocket in flight')!
  const ring=()=>fx.root.getObjectByName('New Year rocket target')!
  const at=r.player.distance+60
  const shot:ItemShot={id:3,kind:fireworkShot,owner:2,target:0,distance:at,lateral:0,speed:90,sideSpeed:0,life:fireworkLife-1}
  ;(r.items.shots as ItemShot[]).push(shot)
  frames(fx,r)
  assert.ok(rocket().visible)
  assert.ok(Math.abs(rocket().position.y-brekka.at(at).position.y-fireworkHeight(1))<1.5,String(rocket().position.y))
  assert.ok(!ring().visible)
  shot.life=fireworkLife-2.5
  frames(fx,r)
  assert.ok(ring().visible)
  assert.ok(Math.abs(ring().scale.x-targetRing(2.5))<1e-9)
  assert.ok(targetRing(2.5)<targetRing(1.6) && targetRing(1.6)<=7 && targetRing(fireworkFlight)===2.5)
  ;(r.items.shots as ItemShot[]).length=0
  frames(fx,r)
  assert.ok(!rocket().visible && !ring().visible)
}))

// A chase lens like the stage's (59 degrees, 16:9) behind and above a road
// point, pitched down 7 degrees; returns the camera and the road frame.
function lens(distance:number, back:number, height=2.7) {
  const f=brekka.at(distance)
  const normal=new T.Vector3().crossVectors(f.right,f.forward).normalize()
  const camera=new T.PerspectiveCamera(59,16/9,.1,4000)
  camera.position.copy(f.position).addScaledVector(f.forward,-back).addScaledVector(normal,height)
  const look=camera.position.clone().addScaledVector(f.forward,10).addScaledVector(normal,-10*Math.tan(7*Math.PI/180))
  camera.up.copy(normal)
  camera.lookAt(look)
  camera.updateMatrixWorld()
  return {camera,frame:f,normal}
}
// Pixels on a 1280 by 720 frame for a world point, or null behind the lens.
function pixel(camera:T.PerspectiveCamera, p:T.Vector3) {
  const v=p.clone().applyMatrix4(camera.matrixWorldInverse)
  if(v.z>-.1)return null
  const n=p.clone().project(camera)
  return {x:(n.x+1)*640,y:(1-n.y)*360,inside:Math.abs(n.x)<=1 && Math.abs(n.y)<=1}
}
// The drawn sparkle points: world position and colour of every live one.
function sparkles(fx:TrackPowers) {
  const points=fx.root.getObjectByName('New Year sparkles') as T.Points
  assert.ok(points,'the sparkle layer is built in attach')
  const position=points.geometry.getAttribute('position'), tint=points.geometry.getAttribute('tint'), look=points.geometry.getAttribute('look')
  const out:{p:T.Vector3,c:T.Color,alpha:number,glow:number}[]=[]
  for(let i=0;i<points.geometry.drawRange.count;i++){
    if(look.getX(i)<=.02)continue
    out.push({p:new T.Vector3().fromBufferAttribute(position,i),c:new T.Color(tint.getX(i),tint.getY(i),tint.getZ(i)),alpha:look.getX(i),glow:look.getY(i)})
  }
  return out
}
const nearestShell=(c:T.Color)=>{
  let best=-1, gap=Infinity
  shells.forEach((s,i)=>{for(const hex of s.colors){const k=new T.Color(hex);const d=Math.hypot(k.r-c.r,k.g-c.g,k.b-c.b);if(d<gap){gap=d;best=i}}})
  return best
}
const materials=(root:T.Object3D)=>{
  const seen=new Set<string>()
  root.traverse(node=>{const m=(node as T.Mesh).material;for(const x of [m].flat())if(x)seen.add((x as T.Material).uuid)})
  return seen
}

test('the burst is three staggered shells, gold, green and aurora, that read from far and near',()=>scene((fx,r)=>{
  const at=r.player.distance+60
  const before=materials(fx.root)
  r.items.events.push({id:70,kind:'blast',racer:1,owner:4,item:'firework',radius:7,distance:at,lateral:0,age:0})
  const heard=listen(()=>frames(fx,r))
  assert.equal(heard.filter(e=>e.cause==='blast').length,1,'still one boom through the bus')
  // The kit draws only the road boom; the shells are the show's own sprites.
  assert.equal(fx.blasts.live,1)
  assert.ok(fx.blasts.flashCount<=1)
  // Staggered: at first only the gold shell, then all three colours.
  frames(fx,r,6)
  const early=new Set(sparkles(fx).map(s=>nearestShell(s.c)))
  assert.deepEqual([...early],[0])
  frames(fx,r,24)
  const all=sparkles(fx)
  assert.deepEqual(new Set(all.map(s=>nearestShell(s.c))),new Set([0,1,2]))
  frames(fx,r,12)
  // High and wide over the road ahead of the target.
  const f=brekka.at(at), normal=new T.Vector3().crossVectors(f.right,f.forward).normalize()
  const wideOpen=sparkles(fx)
  for(let k=0;k<shells.length;k++){
    const mine=wideOpen.filter(s=>nearestShell(s.c)===k).map(s=>s.p)
    const centre=mine.reduce((a,p)=>a.add(p),new T.Vector3()).divideScalar(mine.length)
    const up=centre.clone().sub(f.position).dot(normal), ahead=centre.clone().sub(f.position).dot(f.forward)
    assert.ok(up>15 && up<45,'shell '+k+' height '+up)
    assert.ok(ahead>8 && ahead<70,'shell '+k+' ahead '+ahead)
    const spread=Math.max(...mine.map(p=>p.distanceTo(centre)))
    assert.ok(spread>shells[k].radius*.7,'shell '+k+' spread '+spread)
  }
  // From 350 m back the burst spans 60 px or more for at least 0.8 s.
  const far=lens(at,350)
  let wide=0
  for(let t=0;t<shellLife;t+=.05){
    const px=sparkles(fx).map(s=>pixel(far.camera,s.p)).filter(p=>!!p)
    const span=px.length ? Math.max(Math.max(...px.map(p=>p!.x))-Math.min(...px.map(p=>p!.x)),Math.max(...px.map(p=>p!.y))-Math.min(...px.map(p=>p!.y))) : 0
    if(span>=60)wide+=.05
    frames(fx,r,3)
  }
  assert.ok(wide>=.8,'wide for '+wide.toFixed(2)+' s')
  // Gone after its life, and no material was made for it.
  assert.equal(sparkles(fx).length,0)
  assert.deepEqual(materials(fx.root),before)
}))

test("the struck leader's chase lens holds one whole shell",()=>scene((fx,r)=>{
  const at=r.player.distance+60
  r.items.events.push({id:71,kind:'blast',racer:1,owner:4,item:'firework',radius:7,distance:at,lateral:0,age:0})
  frames(fx,r,45)
  const near=lens(at,7)
  const all=sparkles(fx)
  const whole=shells.some((_,k)=>{
    const mine=all.filter(s=>nearestShell(s.c)===k)
    return mine.length>20 && mine.every(s=>pixel(near.camera,s.p)?.inside)
  })
  assert.ok(whole)
}))

test("the launch eases off the roof and trails sparks the shooter's lens can follow",()=>scene((fx,r)=>{
  // Gentle at first, at the apex as the window opens.
  assert.ok(fireworkHeight(.3)>2 && fireworkHeight(.3)<4.5,String(fireworkHeight(.3)))
  assert.ok(fireworkHeight(.6)<10,String(fireworkHeight(.6)))
  assert.ok(Math.abs(fireworkHeight(fireworkFlight-fireworkWindow)-34)<1e-9)
  const roots=r.racers.map(d=>makeVehicle(d.car,makeTune(d.car)).root)
  fx.bindCars(roots.map((root,i)=>({root,id:r.racers[i].car.id})))
  const rocket=()=>fx.root.getObjectByName('New Year rocket in flight')!
  const pose=()=>roots.forEach((root,i)=>{
    const f=brekka.at(r.racers[i].distance)
    root.position.copy(f.position).addScaledVector(f.right,r.racers[i].lateral)
  })
  const owner=0, start=r.racers[owner].distance
  r.racers.forEach((d,i)=>{if(i)d.distance=start+420})
  const shot:ItemShot={id:9,kind:fireworkShot,owner,target:1,distance:start,lateral:0,speed:280,sideSpeed:0,life:fireworkLife}
  ;(r.items.shots as ItemShot[]).push(shot)
  let seen=0
  for(let age=1/60;age<=.9;age+=1/60){
    // The shooter drives at 40 m/s; the rocket's ground track runs at 280.
    r.racers[owner].distance=start+40*age
    shot.distance=start+280*age
    shot.life=fireworkLife-age
    pose()
    frames(fx,r)
    const chase=lens(r.racers[owner].distance,6.5)
    const p=pixel(chase.camera,rocket().getWorldPosition(new T.Vector3()))
    const range=rocket().getWorldPosition(new T.Vector3()).distanceTo(chase.camera.position)
    if(rocket().visible && p?.inside && range<90)seen=age
    else break
  }
  assert.ok(seen>=.6,'in the shooter frame for '+seen.toFixed(2)+' s')
  // A trail of sparks and smoke hangs behind it, back towards the car.
  const trail=sparkles(fx)
  assert.ok(trail.length>=20,String(trail.length))
  assert.ok(trail.some(s=>s.glow>.5) && trail.some(s=>s.glow<.5),'sparks and smoke')
}))

test('a held rocket stands in its cup on the car until it is fired',()=>scene((fx,r)=>{
  const roots=r.racers.map(d=>makeVehicle(d.car,makeTune(d.car)).root)
  fx.bindCars(roots.map((root,i)=>({root,id:r.racers[i].car.id})))
  const holder=fx.root.children.find(node=>node.name.startsWith('Weapon mounts '+r.racers[1].car.id))!
  const shell=()=>holder.getObjectByName('Midnight firework')!
  Object.assign(r.items.states[1],{held:'firework',rolling:0,charges:0})
  frames(fx,r)
  assert.ok(holder.visible && shell().visible)
  Object.assign(r.items.states[1],{held:null})
  // The empty cup folds away first.
  frames(fx,r,90)
  assert.ok(!holder.visible)
}))

test('the burst booms once as an L boom; a Hvellur pop is small',()=>scene((fx,r)=>{
  const at=r.player.distance+30
  r.items.events.push({id:50,kind:'blast',racer:1,owner:4,item:'firework',radius:7,distance:at,lateral:0,age:0},
    {id:51,kind:'hit',racer:1,owner:4,item:'firework',reaction:'flip',distance:at,lateral:0,age:0})
  const heard=listen(()=>frames(fx,r))
  const booms=heard.filter(e=>e.cause==='blast')
  assert.equal(booms.length,1)
  assert.equal(booms[0].intensity,impactEmits.boomL.intensity)
  assert.equal(fx.blasts.live,1)
  const quiet=scene((fx2,r2)=>{
    r2.items.events.push({id:60,kind:'block',racer:1,owner:4,item:'firework',distance:r2.player.distance+30,lateral:0,age:0})
    const pops=listen(()=>frames(fx2,r2)).filter(e=>e.cause==='blast')
    return {pops,live:fx2.blasts.live}
  })
  assert.equal(quiet.pops.length,1)
  assert.ok(quiet.pops[0].intensity<=popIntensity.max)
  assert.equal(quiet.live,1)
}))

test('a strike is drawn in the live view: Motion.view carries the reaction mark',()=>catchUps(()=>{
  const r=new Race(brekka,cars[0],makeTune(cars[0]),false,'club')
  r.countdown=0
  const motion=new Motion(r)
  // The player far behind the field; the leader out in front.
  r.racers[0].distance=40
  r.racers.forEach((d,i)=>{if(i)d.distance=420+i*6})
  fire(r.items,0)
  let struck=-1
  for(let i=0;i<Math.round(3.6/dt) && struck<0;i++){
    motion.beforeTick()
    r.step(dt,i<3 ? press : go)
    struck=r.racers.findIndex(d=>!!d.reaction)
  }
  assert.ok(struck>0,'the rocket struck someone')
  for(let i=0;i<12;i++){motion.beforeTick();r.step(dt,go)}
  const live=r.racers[struck], drawn=motion.view(1).racers[struck]
  assert.ok(live.reaction && (live.react ?? 0)>0)
  assert.equal(drawn.reaction,live.reaction)
  assert.equal(drawn.react,live.react)
}))

// The tuning run: leader strikes per twelve-car race, by the rocket, across
// every circuit, difficulty with item-using bots, seed and driving style.
if(process.env.SANDUR_RACE_SWEEP==='1'){
  test('the sweep: New Year rockets strike the leader at most once a race at the median',()=>{
    const step=1/60
    const strikes:number[]=[]
    let rides=0, rockets=0
    for(const track of racingTracks)for(const level of ['club','pro'] as const)for(const seed of [624,625,626])
      for(const style of ['driven','held'] as const){
        const r=new Race(track,cars[seed%cars.length],makeTune(cars[seed%cars.length]),false,level)
        r.items.setSeed(seed)
        assert.equal(r.racers.length,12)
        let last=0, burst=0
        for(let i=0;i<track.length*track.laps/4/step && r.player.finished===null;i++){
          const p=r.player
          const bend=track.at(p.distance+p.speed*.18).curvature
          const steer=style==='held' ? 0 : Math.max(-1,Math.min(1,.03*bend*p.speed**2-.25*p.lateral-.1*p.sideSpeed))
          r.step(step,{...go,steer,item:!!r.items.player.held && !r.items.player.rolling})
          for(const e of r.items.events)if(e.id>last){
            last=e.id
            if(e.kind==='use' && e.item==='ride')rides++
            if(e.kind==='use' && e.item==='firework')rockets++
            if(e.kind==='blast' && e.item==='firework')burst++
          }
        }
        strikes.push(burst)
      }
    const sorted=[...strikes].sort((a,b)=>a-b)
    const median=sorted[Math.floor(sorted.length/2)]
    console.log('leader strikes',{races:strikes.length,median,mean:Number((strikes.reduce((a,b)=>a+b,0)/strikes.length).toFixed(2)),
      max:sorted.at(-1),rides,rockets})
    assert.ok(median<=1,String(median))
  })
}
