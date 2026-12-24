import assert from 'node:assert/strict'
import test from 'node:test'
import { itemBehaviours } from '../src/item-behaviours'
import { itemHint, itemName } from '../src/item-core'
import { setLanguage } from '../src/i18n'
import { guard } from '../src/item-guard'
import { lobSpeed, mine, mineCaps, mineShot, mineTime } from '../src/item-mine'
import { shockwave } from '../src/item-shockwave'
import { readPowers, showPowers, validPowers } from '../src/network-powers'
import { rackTime, RaceItems, type ItemShot } from '../src/race-items'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'
import { Group, type InstancedMesh } from 'three'
import { defenceDrawn } from '../src/item-defence-fx'
import { reflectShot } from '../src/item-guard'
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
const back:Drive={...press,itemBack:true}
const brekka=racingTracks.find(t=>t.id==='brekka')!
const driver=(distance:number,lateral=0,speed=36)=>({distance,lateral,speed,finished:null})
const defences=<T>(run:()=>T)=>onRoster([mine,shockwave,guard],[],run)
// A mine on the road that landed this long ago.
const laid=(owner:number,distance:number,landed:number,lateral=0):ItemShot=>
  ({kind:mineShot,owner,target:-1,distance,lateral,speed:0,sideSpeed:0,life:mineTime.life-landed})
const ticks=(items:RaceItems,seconds:number,drive=go)=>{for(let i=0;i<Math.round(seconds/dt);i++)items.step(dt,drive)}
const hits=(items:RaceItems)=>items.events.filter(e=>e.kind==='hit')

test('the kinds fit the HUD: names and hints in both languages, hints at most 25 characters',()=>{
  try {
    for(const language of ['is','en'] as const){
      setLanguage(language)
      for(const kind of ['mine','shockwave','shield'] as const){
        assert.ok(itemName(kind).length>0)
        assert.ok(itemHint(kind).length>0 && itemHint(kind).length<=25,kind+' '+language+': '+itemHint(kind))
      }
    }
    setLanguage('is')
    assert.deepEqual(['mine','shockwave','shield'].map(k=>itemName(k as 'mine')),['Tundurdufl','Hvellur','Vörn'])
  } finally {setLanguage('en')}
})

test('the mine takes the slick\'s column on circuits and the Training Ground keeps today\'s prizes',()=>defences(()=>{
  const circuit=new RaceItems(brekka,[driver(160)])
  for(const kind of ['mine','shockwave','shield'])assert.ok(circuit.availableKinds.includes(kind as 'mine'),kind)
  for(const kind of ['oil','parcel','spring'])assert.ok(!(circuit.availableKinds as readonly string[]).includes(kind),kind)
  const training=new RaceItems(brekka,[driver(160)],'club',true,false,undefined,[{distance:500,prize:'oil'}])
  assert.ok(training.availableKinds.includes('oil'))
  assert.equal(itemBehaviours.get('shield',true)?.kind,'shield')
  assert.notEqual(itemBehaviours.get('shield',true),guard)
  assert.equal(itemBehaviours.get('shield'),guard)
}))

test('a press lobs the mine ahead on the parcel\'s arc and Back drops it at the bumper',()=>defences(()=>{
  const items=new RaceItems(brekka,[driver(160),driver(2000)])
  items.states[0].held='mine'
  items.step(dt,press)
  const lob=items.shots[0]
  assert.equal(lob.kind,mineShot)
  assert.equal(lob.speed,lobSpeed(36))
  ticks(items,mineTime.cast-dt*2)
  assert.ok(lob.speed>0,'still flying')
  ticks(items,dt*3)
  assert.equal(lob.speed,0)
  assert.ok(lob.distance-160>=60 && lob.distance-160<=90,String(lob.distance))
  items.states[0].held='mine'
  items.step(dt,back)
  const drop=items.shots.at(-1)!
  assert.equal(drop.speed,0)
  assert.ok(Math.abs(drop.distance-157)<1e-6,String(drop.distance))
  assert.ok(Math.abs(drop.life-mineTime.life)<=dt+1e-9)
}))

test('a mine arms 0.6 s after landing and a car within 2.6 m sets it off',()=>defences(()=>{
  const items=new RaceItems(brekka,[driver(100),driver(300),driver(300,3)])
  ;(items.shots as ItemShot[]).push(laid(0,300,0))
  ticks(items,mineTime.arm-.05)
  assert.equal(items.shots.length,1,'not armed yet')
  assert.equal(hits(items).length,0)
  ticks(items,.1)
  assert.equal(items.shots.length,0)
  const blast=items.events.find(e=>e.kind==='blast')!
  assert.equal(blast.item,'mine')
  assert.equal(blast.radius,5)
  assert.equal(blast.owner,0)
  // A car 3 m to the side does not set it off on its own.
  const wide=new RaceItems(brekka,[driver(100),driver(300,3)])
  ;(wide.shots as ItemShot[]).push(laid(0,300,1))
  ticks(wide,1)
  assert.equal(wide.shots.length,1)
  assert.equal(hits(wide).length,0)
}))

test('the blast throws the core end over end, bounces to 5 m and spares its owner and everyone farther',()=>defences(()=>{
  const racers=[driver(298),driver(300),driver(300,4),driver(306),driver(300,-6)]
  const items=new RaceItems(brekka,racers)
  ;(items.shots as ItemShot[]).push(laid(0,300,1))
  items.step(dt,go)
  const by=(racer:number)=>hits(items).find(e=>e.racer===racer)?.reaction
  assert.equal(by(1),'flip')
  assert.equal(items.states[1].reaction?.pose,'endOver')
  assert.equal(by(2),'bounce')
  assert.equal(by(3),'bounce')
  assert.equal(by(4),undefined)
  assert.equal(by(0),undefined)
  assert.equal(items.events.filter(e=>e.kind==='blast').length,1)
}))

test('three per driver and ten per race: the oldest fizzles first, and a fizzling mine is harmless',()=>defences(()=>{
  const racers=[driver(100),...Array.from({length:6},(_,i)=>driver(1500+i*100))]
  const items=new RaceItems(brekka,racers)
  for(let i=0;i<4;i++){
    // The fire gap passes before each drop, so the last one is still fresh.
    ticks(items,rackTime.gap+dt)
    items.states[0].held='mine'
    items.step(dt,back)
    racers[0].distance+=20
    items.step(dt,go)
  }
  const own=items.shots.filter(s=>s.owner===0)
  assert.equal(own.length,4)
  assert.ok(own[0].life<=mineTime.fizzle)
  assert.equal(own.filter(s=>s.life>mineTime.fizzle).length,mineCaps.driver)
  // Ten across the race.
  const race=new RaceItems(brekka,racers)
  for(let owner=1;owner<=5;owner++)for(let i=0;i<2;i++)(race.shots as ItemShot[]).push(laid(owner,500+owner*40+i*10,2))
  race.states[0].held='mine'
  race.step(dt,back)
  assert.ok(race.shots[0].life<=mineTime.fizzle)
  assert.equal(race.shots.filter(s=>s.life>mineTime.fizzle).length,mineCaps.race)
  // A fizzling mine under a car, then the end of its life: no blast, no hit.
  const end=new RaceItems(brekka,[driver(100),driver(300)])
  ;(end.shots as ItemShot[]).push(laid(0,300,mineTime.life-mineTime.fizzle+.01))
  ticks(end,1)
  assert.equal(end.shots.length,0)
  assert.equal(end.events.filter(e=>e.kind==='blast' || e.kind==='hit').length,0)
}))

test('a mine lives fifteen seconds, then fizzles without a boom',()=>defences(()=>{
  const items=new RaceItems(brekka,[driver(100),driver(3000)])
  items.states[0].held='mine'
  items.step(dt,back)
  ticks(items,mineTime.life-.1)
  assert.equal(items.shots.length,1)
  ticks(items,.2)
  assert.equal(items.shots.length,0)
  assert.equal(items.events.filter(e=>e.kind==='blast').length,0)
}))

test('the car heading onto an armed mine gets the standard warning, one beside it does not',()=>defences(()=>{
  const items=new RaceItems(brekka,[driver(100),driver(270),driver(272,5)])
  ;(items.shots as ItemShot[]).push(laid(0,300,1))
  items.step(dt,go)
  assert.ok(items.states[1].warning>0)
  assert.equal(items.states[2].warning,0)
  const warning=items.events.find(e=>e.kind==='warning')!
  assert.equal(warning.item,'mine')
  assert.equal(warning.racer,1)
  // A lobbed mine warns the car that will reach its landing spot.
  const lob=new RaceItems(brekka,[driver(160),driver(200,0,30)])
  lob.states[0].held='mine'
  lob.step(dt,press)
  ticks(lob,.5)
  assert.ok(lob.states[1].warning>0)
}))

test('a guard absorbs the mine: a block, no reaction',()=>defences(()=>{
  const items=new RaceItems(brekka,[driver(100),driver(300)])
  items.states[1].shield=3
  ;(items.shots as ItemShot[]).push(laid(0,300,1))
  items.step(dt,go)
  assert.equal(items.states[1].reaction,null)
  assert.ok(items.events.some(e=>e.kind==='block' && e.racer===1 && e.item==='mine'))
  assert.equal(items.states[1].shield,0)
}))

test('bots drop a mine for a pursuer in the wake and lob one at a pair ahead',()=>defences(()=>{
  const items=new RaceItems(brekka,[driver(1000),driver(400),driver(360)])
  ;(items as unknown as {choices:{delay:number}[]}).choices[1].delay=0
  items.states[1].held='mine'
  items.step(dt,go)
  assert.equal(items.states[1].held,null)
  const drop=items.shots.at(-1)!
  assert.equal(drop.speed,0)
  assert.ok(drop.distance<400)
  const pair=new RaceItems(brekka,[driver(3000),driver(400),driver(470),driver(475,2)])
  pair.states[1].held='mine'
  ;(pair as unknown as {choices:{delay:number}[]}).choices[1].delay=0
  pair.step(dt,go)
  assert.equal(pair.states[1].held,null)
  assert.ok(pair.shots.at(-1)!.speed>0)
  // Nothing to aim at: the bot keeps it.
  const alone=new RaceItems(brekka,[driver(3000),driver(400),driver(900)])
  alone.states[1].held='mine'
  ;(alone as unknown as {choices:{delay:number}[]}).choices[1].delay=0
  alone.step(dt,go)
  assert.equal(alone.states[1].held,'mine')
}))

test('mines, their warnings and blasts reach a LAN guest; the wire refuses a mine flying backwards',()=>defences(()=>{
  const racers=[driver(160),driver(300),driver(600)]
  const items=new RaceItems(brekka,racers)
  ;(items.shots as ItemShot[]).push(laid(0,300,1),laid(0,580,0))
  items.states[0].held='mine'
  items.step(dt,press)
  assert.equal(items.shots.length,2)
  assert.ok(items.events.some(e=>e.kind==='blast') && items.events.some(e=>e.kind==='hit'))
  const frame=readPowers(items)
  assert.ok(validPowers(frame,3,items.gates,items.availableKinds),JSON.stringify(frame.events))
  const guest=new RaceItems(brekka,racers)
  showPowers(guest,frame,[0,1,2])
  assert.deepEqual(guest.shots.map(s=>s.kind),[mineShot,mineShot])
  const flying=frame.shots.find(s=>s.speed>0)!
  assert.ok(!validPowers({...frame,shots:[{...flying,speed:-5}]},3,items.gates,items.availableKinds))
  assert.ok(!validPowers({...frame,shots:[{...flying,life:30}]},3,items.gates,items.availableKinds))
}))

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

test('the shows build every mesh before the race and draw a lobbed and a landed mine with its ring',()=>scene((fx,race)=>{
  // The warm-up frame drew one of each, far below the road.
  const names=['Tundurdufl · Horned mine','Defence ground rings','Defence shells','Vörn reflected rockets']
  const meshes=names.map(name=>{
    let found:InstancedMesh|undefined
    fx.root.traverse(node=>{if(node.name.startsWith(name))found=node as InstancedMesh})
    return found
  })
  assert.ok(meshes.every(Boolean),'every mesh exists after attach: '+names.filter((_,i)=>!meshes[i]).join(', '))
  const materials=new Set<unknown>()
  fx.root.traverse(node=>{const m=(node as InstancedMesh).material;if(m)materials.add(m)})
  const at=race.player.distance
  ;(race.items.shots as ItemShot[]).push(laid(1,at+30,2),{...laid(1,at+40,0),speed:80,life:mineTime.life+.4})
  frames(fx,race)
  assert.equal(drawn(fx,'Tundurdufl · Horned mine'),2)
  assert.equal(defenceDrawn(fx.root)?.hazard,1,'only the landed one has a ring')
  const after=new Set<unknown>()
  fx.root.traverse(node=>{const m=(node as InstancedMesh).material;if(m)after.add(m)})
  assert.deepEqual([...after].filter(m=>!materials.has(m)),[],'no material after attach')
  race.items.shots.length=0
  frames(fx,race,1)
  assert.equal(drawn(fx,'Tundurdufl'),0)
}))

test('the I6 pools take at most five draw calls with every one alive, and none with none',()=>scene((fx,race)=>{
  const roots=race.racers.map(r=>{const root=new Group();root.position.set(0,0,r.distance);return root})
  fx.bindCars(roots.map((root,i)=>({root,id:race.racers[i].car.id})))
  const at=race.player.distance
  const pools=()=>{
    let calls=0
    fx.root.traverse(node=>{
      if(/^(Tundurdufl|Hvellur|Vörn|Defence)/.test(node.name) && (node as InstancedMesh).isInstancedMesh && node.visible &&
        (node as InstancedMesh).count>0)calls++
    })
    return calls
  }
  ;(race.items.shots as ItemShot[]).push(laid(1,at+30,2),laid(2,at+50,2),
    {kind:reflectShot,owner:2,target:0,distance:at+25,lateral:0,speed:20,sideSpeed:0,life:7})
  Object.assign(race.items.states[1],{active:'shockwave',activeLeft:.1})
  Object.assign(race.items.states[2],{active:'shield',activeLeft:7,shield:7-.05})
  race.items.events.push({id:80,kind:'blast',racer:3,owner:3,item:'shockwave',radius:9,distance:at+60,lateral:0,age:0})
  frames(fx,race,2)
  const drawnNow=defenceDrawn(fx.root)!
  assert.ok(drawnNow.hazard===2 && drawnNow.windUp===1 && drawnNow.telegraph===1 && drawnNow.flash===1 && drawnNow.shock>0,JSON.stringify(drawnNow))
  assert.ok(pools()<=5,'draw calls '+pools())
  race.items.shots.length=0
  race.items.events.length=0
  Object.assign(race.items.states[1],{active:null,activeLeft:0})
  Object.assign(race.items.states[2],{active:null,activeLeft:0,shield:0})
  race.time+=2
  frames(fx,race,1)
  assert.equal(pools(),0)
}))
