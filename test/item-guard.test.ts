import assert from 'node:assert/strict'
import test from 'node:test'
import { keepShot, type ItemBehaviour, type ItemHost } from '../src/item-behaviours'
import { isFlight } from '../src/item-flight'
import { guard, guardTime, reflectShot, reflectTime } from '../src/item-guard'
import { mine, mineShot, mineTime } from '../src/item-mine'
import { shockwave } from '../src/item-shockwave'
import { readPowers, showPowers, validPowers } from '../src/network-powers'
import { RaceItems, type ItemShot } from '../src/race-items'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import type { Drive, TrackFrame } from '../src/types'
import { Group, PerspectiveCamera, type InstancedMesh } from 'three'
import { defenceCover, defenceDrawn } from '../src/item-defence-fx'
import { cars, makeTune } from '../src/cars'
import { guardShow } from '../src/item-guard-show'
import { mineShow } from '../src/item-mine-show'
import { shockwaveShow } from '../src/item-shockwave-show'
import { Race } from '../src/race'
import { TrackPowers } from '../src/track-powers'
import { onRoster } from './item-roster'

const dt=1/120
const go:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}
const press:Drive={...go,item:true}
const brekka=racingTracks.find(t=>t.id==='brekka')!
const driver=(distance:number,lateral=0,speed=36)=>({distance,lateral,speed,finished:null})
const choices=(items:RaceItems)=>(items as unknown as {choices:{delay:number}[]}).choices
// A stand-in for another slice's weapon: a shot that flies at its speed,
// warns its target and strikes it with the given class.
function stub(kind:'bazooka'|'homing'|'gatling', strike:(host:ItemHost,shot:ItemShot,racer:number)=>void):ItemBehaviour {
  return {kind, replaces:[], shots:[kind+'.shot'], aimBack:false, guard:false,
    use:()=>{}, forecast:()=>-1, bot:()=>false, validShot:()=>true,
    step:(host,shot,step)=>{
      shot.distance+=shot.speed*step
      if(shot.target>=0 && host.warned(shot)===undefined)host.alert(shot,shot.target)
      return shot.target>=0 && host.contact(shot,1.83,shot.target)>=0 ? shot.target : keepShot
    },
    collide:(host,shot,racer)=>strike(host,shot,racer)}
}
const rocket=stub('bazooka',(host,shot,racer)=>host.strike(racer,shot,'flip'))
const gatling=stub('gatling',(host,shot,racer)=>host.strike(racer,shot,'wobble',{count:4,reward:false,soak:true}))
const shot=(kind:string,owner:number,target:number,distance:number,speed=0,lateral=0):ItemShot=>
  ({kind,owner,target,distance,lateral,speed,sideSpeed:0,life:5})
// Steps the race with every car driving at its own speed.
function drive(items:RaceItems, racers:{distance:number,speed:number}[], seconds:number, until=()=>false) {
  for(let i=0;i<Math.round(seconds/dt) && !until();i++){
    items.step(dt,go)
    for(const r of racers)r.distance+=r.speed*dt
  }
}

// The circuit scene with these slices' shows, as the item-show tests build it.
function scene<T>(run:(fx:TrackPowers,race:Race)=>T) {
  return onRoster([mine,shockwave,guard],[mineShow,shockwaveShow,guardShow],()=>{
    const fx=new TrackPowers(brekka,'day')
    const race=new Race(brekka,cars[0],makeTune(cars[0]),false,'club')
    race.countdown=0
    fx.update(race,race,true,true)
    return run(fx,race)
  })
}
const frames=(fx:TrackPowers,race:Race,count=2)=>{for(let i=0;i<count;i++){race.time+=1/60;fx.update(race,race,true)}}
const drawn=(fx:TrackPowers,name:string)=>{
  let count=0
  fx.root.traverse(node=>{if(node.name.startsWith(name) && (node as InstancedMesh).isInstancedMesh && node.visible)count+=(node as InstancedMesh).count})
  return count
}
const roster=<T>(run:()=>T)=>onRoster([mine,shockwave,guard,rocket,gatling],[],run)
const raise=(items:RaceItems,index=0)=>{items.states[index].held='shield';items.step(dt,index ? go : press);items.step(dt,go)}

test('Vörn is a 7 s bubble that blocks one hit',()=>roster(()=>{
  const racers=[driver(300),driver(200)]
  const items=new RaceItems(brekka,racers)
  raise(items)
  assert.ok(items.states[0].shield>guardTime-.05)
  assert.equal(items.states[0].active,'shield')
  drive(items,racers,1)
  ;(items.shots as ItemShot[]).push(shot('bazooka.shot',1,0,racers[0].distance-3,90))
  drive(items,racers,.2)
  assert.equal(items.states[0].reaction,null)
  assert.ok(items.events.some(e=>e.kind==='block' && e.racer===0 && e.item==='bazooka'))
  assert.equal(items.states[0].shield,0)
  assert.ok(!items.shots.some(s=>s.kind===reflectShot),'too late for a perfect block')
  drive(items,racers,.1)
  assert.equal(items.states[0].active,null)
}))

test('a rocket in the first 0.3 s goes back as a homing rocket and flips the car that fired it',()=>roster(()=>{
  const racers=[driver(300),driver(250)]
  const items=new RaceItems(brekka,racers)
  ;(items.shots as ItemShot[]).push(shot('bazooka.shot',1,0,295,90))
  raise(items)
  drive(items,racers,.1)
  assert.equal(items.states[0].reaction,null)
  const back=items.shots.find(s=>s.kind===reflectShot)!
  assert.ok(back,'reflected')
  assert.deepEqual([back.owner,back.target],[0,1])
  let warned=false
  drive(items,racers,3,()=>{
    warned||=items.events.some(e=>e.kind==='warning' && e.racer===1 && e.item==='shield')
    return !items.shots.includes(back)
  })
  const hit=items.events.find(e=>e.kind==='hit' && e.racer===1)!
  assert.equal(hit.reaction,'flip')
  assert.equal(hit.item,'shield')
  assert.ok(isFlight(items.states[1].reaction!.pose))
  const blast=items.events.find(e=>e.kind==='blast')!
  assert.deepEqual([blast.item,blast.radius,blast.owner],['bazooka',4,0])
  // It warned its target first.
  assert.ok(warned)
}))

test('the perfect block sends back rockets only: a mine in the window is just blocked',()=>roster(()=>{
  const racers=[driver(300),driver(250)]
  const items=new RaceItems(brekka,racers)
  ;(items.shots as ItemShot[]).push({...shot(mineShot,1,-1,300),life:mineTime.life-1})
  raise(items)
  assert.ok(items.events.some(e=>e.kind==='block' && e.item==='mine'))
  assert.ok(!items.shots.some(s=>s.kind===reflectShot))
}))

test('pelts soak into Vörn and the eighth pops it without harm',()=>roster(()=>{
  const racers=[driver(300),driver(280)]
  const items=new RaceItems(brekka,racers)
  raise(items)
  const pelt=()=>{(items.shots as ItemShot[]).push(shot('gatling.shot',1,0,racers[0].distance));items.step(dt,go);items.step(dt,go)}
  pelt()
  assert.ok(items.states[0].shield>6)
  pelt()
  assert.equal(items.states[0].shield,0)
  assert.equal(items.states[0].reaction,null)
  const pop=items.events.filter(e=>e.kind==='block' && e.item==='shield')
  assert.deepEqual(pop.map(e=>[e.racer,e.owner]),[[0,1]])
  assert.equal(items.states[0].active,null)
}))

test('only Pro bots try a perfect block, on about 40 % of their chances',()=>roster(()=>{
  const reflected=(difficulty:'club'|'pro',seed:number)=>{
    // The rocket is 1.25 s out when it warns: a bot that raises the guard
    // at once is far too early for the perfect block.
    const racers=[driver(3000),driver(400),driver(260)]
    const items=new RaceItems(brekka,racers,difficulty)
    items.setSeed(seed)
    choices(items)[1].delay=0
    items.states[1].held='shield'
    ;(items.shots as ItemShot[]).push(shot('bazooka.shot',2,1,270,140))
    let back=false
    drive(items,racers,1.6,()=>back||=items.shots.some(s=>s.kind===reflectShot))
    assert.equal(items.states[1].reaction,null,difficulty+' '+seed+' blocked')
    return back
  }
  const seeds=Array.from({length:60},(_,i)=>i+1)
  const pro=seeds.filter(seed=>reflected('pro',seed)).length
  assert.ok(pro>=12 && pro<=36,String(pro))
  assert.equal(seeds.filter(seed=>reflected('club',seed)).length,0)
}))

test('the reflected rocket and the pop reach a LAN guest',()=>roster(()=>{
  const racers=[driver(300),driver(250)]
  const items=new RaceItems(brekka,racers)
  ;(items.shots as ItemShot[]).push(shot('bazooka.shot',1,0,295,90))
  raise(items)
  drive(items,racers,.3)
  const frame=readPowers(items)
  assert.ok(frame.shots.some(s=>s.kind===reflectShot))
  assert.ok(validPowers(frame,2,items.gates,items.availableKinds),JSON.stringify(frame))
  const guest=new RaceItems(brekka,racers)
  showPowers(guest,frame,[0,1])
  assert.ok(guest.shots.some(s=>s.kind===reflectShot))
  assert.ok(!validPowers({...frame,shots:[{...frame.shots[0],life:20}]},2,items.gates,items.availableKinds))
}))

// The chase lens of src/stage.ts: 6.55 m back, 2.68 m up, looking 12 m
// ahead, 59 degrees tall on a 16:9 view.
function chase(camera:PerspectiveCamera, at:TrackFrame) {
  camera.position.copy(at.position).addScaledVector(at.forward,-6.55)
  camera.position.y+=2.68
  const target=at.position.clone().addScaledVector(at.forward,12)
  target.y-=.06
  camera.lookAt(target)
  camera.updateMatrixWorld()
}

test('a raise shows a rim, not a flash; the white flash comes with the reflect, inside 12 % of the view, halved with Motion off',()=>scene((fx,race)=>{
  const index=race.items.playerIndex
  const roots=race.racers.map(()=>new Group())
  fx.bindCars(roots.map((root,i)=>({root,id:race.racers[i].car.id})))
  const frame=makeTrackFrame(), camera=new PerspectiveCamera(59,16/9,.1,2000)
  const at=race.player.distance
  for(let i=0;i<roots.length;i++){brekka.at(i===index ? at : at+300+i*30,frame);roots[i].position.copy(frame.position)}
  brekka.at(at,frame)
  chase(camera,frame)
  const view=(motion=true)=>{race.time+=1/60;fx.update(race,race,motion);return defenceDrawn(fx.root)!}
  // A raise with no rocket: the perfect window shows as a rim.
  Object.assign(race.items.states[index],{active:'shield',activeLeft:guardTime,shield:guardTime-.05})
  let drawnNow=view()
  assert.deepEqual([drawnNow.telegraph,drawnNow.flash],[1,0])
  assert.ok(defenceCover(fx.root,camera).cover<.12,'the rim is light')
  // The reflect: a white flash round the car.
  race.items.states[index].shield=guardTime-.5
  const back={...shot(reflectShot,index,1,at,20),life:reflectTime.life}
  ;(race.items.shots as ItemShot[]).push(back)
  drawnNow=view()
  assert.equal(drawnNow.flash,1)
  const on=defenceCover(fx.root,camera)
  assert.ok(on.area<=.12,'flash area '+on.area.toFixed(3))
  assert.equal(drawn(fx,'Vörn reflected rockets'),1)
  back.life-=1/60
  const offDrawn=view(false)
  const off=defenceCover(fx.root,camera)
  assert.equal(offDrawn.flash,1)
  assert.ok(off.cover>0 && off.cover<=on.cover*.55,'Motion off halves it: '+off.cover.toFixed(3)+' against '+on.cover.toFixed(3))
  // Gone after a moment.
  back.life-=.3
  assert.equal(view().flash,0)
}))

test('the reflect flash counts against the kit\'s three flashes in any one second',()=>scene((fx,race)=>{
  const index=race.items.playerIndex
  const roots=race.racers.map(r=>{const root=new Group();root.position.set(0,0,r.distance);return root})
  fx.bindCars(roots.map((root,i)=>({root,id:race.racers[i].car.id})))
  for(let k=0;k<3;k++)fx.blasts.blast(900+k,'M','bazooka',0,0,race.player.distance+40,4,'circuit',false,.1)
  frames(fx,race,1)
  assert.equal(fx.blasts.flashCount,3)
  ;(race.items.shots as ItemShot[]).push({...shot(reflectShot,index,1,race.player.distance,20),life:reflectTime.life})
  frames(fx,race,1)
  assert.equal(defenceDrawn(fx.root)?.flash,0)
}))
