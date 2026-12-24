import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { itemBehaviours, type ItemHost } from '../src/item-behaviours'
import { itemShows } from '../src/item-show'
import { itemHint } from '../src/item-core'
import * as T from 'three'
import { baleBomb, baleShot } from '../src/item-balebomb'
import { keepShot, type ItemBehaviour } from '../src/item-seam'
import { ItemBlasts } from '../src/item-blasts'
import { blastBudgets } from '../src/particle-detail'
import { blastSizes } from '../src/item-core'
import { impacts, type Impact } from '../src/impact-events'
import { readPowers, validPowers } from '../src/network-powers'
import { Race } from '../src/race'
import { practiceItemKinds, RaceItems, type ItemShot, type ItemState } from '../src/race-items'
import { TrackPowers } from '../src/track-powers'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'
import { setLanguage } from '../src/i18n'
import { balebomb } from '../src/item-balebomb'
import { balebombShow, balesInFlight } from '../src/item-balebomb-show'
import { jet } from '../src/item-jet'
import { jetShow } from '../src/item-jet-show'
import { turbo } from '../src/item-turbo'
import { turboShow } from '../src/item-turbo-show'
import { wave } from '../src/item-wave'
import { waveShow } from '../src/item-wave-show'
import { onRoster } from './item-roster'

const brekka=racingTracks.find(t=>t.id==='brekka')!
const dt=1/120
const go:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}
const press:Drive={...go,item:true}
const driver=(distance:number,lateral=0,speed=36)=>({distance,lateral,speed,finished:null})
// Only this slice's weapons and shows, whatever else the rosters hold.
const on=<T>(run:()=>T)=>onRoster([balebomb,wave,jet,turbo],[balebombShow,waveShow,jetShow,turboShow],run)
// Steps the race and moves each car on at its own speed.
function drive(items:RaceItems, racers:{distance:number,speed:number}[], seconds:number, first:Drive=go) {
  for(let tick=0;tick<Math.round(seconds/dt);tick++){
    items.step(dt,tick ? go : first)
    for(const racer of racers)racer.distance+=racer.speed*dt
  }
}
const hits=(items:RaceItems, racer:number, seen:Set<number>)=>{
  for(const e of items.events)if(e.kind==='hit' && e.racer===racer)seen.add(e.id)
  return seen
}

const baleRadius=blastSizes.balebomb!.radius
const bowled=(items:RaceItems)=>items.shots.find(s=>s.kind===baleShot)

test('the four specials hold their roster slots in both registries',()=>{
  for(const kind of ['balebomb','wave','jet','turbo']){
    assert.ok(itemBehaviours.isWeapon(kind),kind)
    assert.ok(itemShows.get(kind),kind)
  }
})

test('the specials\' hints fit the 25-character slot in both languages',()=>{
  try {
    for(const language of ['is','en'] as const){
      setLanguage(language)
      for(const kind of ['balebomb','wave','jet','turbo'] as const){
        const hint=itemHint(kind)
        assert.ok(hint.length>3 && hint.length<=25,language+' '+kind+': '+hint)
      }
    }
  } finally {setLanguage('en')}
})

test('Brekka deals the bale bomb in place of the woolly guard; the Training Ground keeps today\'s prizes',()=>on(()=>{
  const kinds=new RaceItems(brekka,[driver(160)]).availableKinds as readonly string[]
  assert.ok(kinds.includes('balebomb'))
  assert.ok(!kinds.includes('wool'))
  const training=new RaceItems(brekka,[driver(160)],'club',true,false,undefined,[{distance:500,prize:'tyre'}])
  assert.deepEqual(training.availableKinds,practiceItemKinds)
}))

test('the bale bomb bowls down its lane at max(v+25, 60) m/s and keeps its offset; Back rolls it at -25 m/s',()=>on(()=>{
  for(const [speed,expected] of [[36,61],[50,75],[10,60]]){
    const racers=[driver(160,2.4,speed)]
    const items=new RaceItems(brekka,racers)
    items.states[0].held='balebomb'
    items.step(dt,press)
    const shot=bowled(items)!
    assert.equal(shot.speed,expected)
    assert.equal(shot.sideSpeed,0)
    assert.equal(shot.lateral,2.4)
    // Launched and stepped once in the same tick.
    assert.ok(Math.abs(shot.life-(baleBomb.fuse+baleBomb.tail-dt))<1e-9)
    assert.equal(items.states[0].held,null)
    drive(items,racers,1)
    assert.equal(bowled(items)!.lateral,2.4)
  }
  const racers=[driver(160,0,36)]
  const items=new RaceItems(brekka,racers)
  items.states[0].held='balebomb'
  items.step(dt,{...press,itemBack:true})
  const back=bowled(items)!
  assert.equal(back.speed,baleBomb.back)
  assert.ok(back.distance<160)
}))

test('it bursts on the first car: over the nose from the 2.2 m core, a bounce to the 6 m edge, nothing beyond',()=>on(()=>{
  const racers=[driver(160,0,36),driver(220,0,20),driver(220,4,20),driver(220,8,20)]
  const items=new RaceItems(brekka,racers)
  items.states[0].held='balebomb'
  const blasts:number[]=[]
  drive(items,racers,dt,press)
  for(let tick=0;tick<400 && !blasts.length;tick++){
    drive(items,racers,dt)
    for(const e of items.events)if(e.kind==='blast' && e.item==='balebomb')blasts.push(e.id)
  }
  assert.equal(blasts.length,1)
  const blast=items.events.find(e=>e.id===blasts[0])!
  assert.equal(blast.radius,6)
  assert.equal(blast.owner,0)
  assert.equal(bowled(items),undefined)
  assert.equal(items.states[1].reaction?.kind,'flip')
  assert.equal(items.states[1].reaction?.pose,'endOver')
  assert.equal(items.states[2].reaction?.kind,'bounce')
  assert.equal(items.states[3].reaction,null)
  assert.equal(items.states[0].reaction,null)
  // Every car it reached took one hit event; the blast booms once.
  assert.deepEqual(items.events.filter(e=>e.kind==='hit').map(e=>e.racer).sort(),[1,2])
}))

test('a tractor or the Surtur 900 in the core flies round and round and stays upright',()=>on(()=>{
  const tractor=cars.find(c=>c.id.startsWith('massey'))!
  const racers=[driver(160,0,36),{...driver(220,0,20),car:tractor}]
  const items=new RaceItems(brekka,racers)
  items.states[0].held='balebomb'
  drive(items,racers,dt,press)
  for(let tick=0;tick<400 && !items.states[1].reaction;tick++)drive(items,racers,dt)
  assert.equal(items.states[1].reaction?.kind,'flip')
  assert.equal(items.states[1].reaction?.pose,'whirl')
}))

test('with nothing to hit, the fuse bursts it after six seconds and harms nobody',()=>on(()=>{
  const racers=[driver(160,0,36),driver(60,0,36)]
  const items=new RaceItems(brekka,racers)
  items.states[0].held='balebomb'
  drive(items,racers,dt,press)
  let at=-1
  for(let tick=1;tick<900 && at<0;tick++){
    drive(items,racers,dt)
    if(items.events.some(e=>e.kind==='blast' && e.item==='balebomb'))at=(tick+1)*dt
  }
  assert.ok(Math.abs(at-baleBomb.fuse)<=2*dt,String(at))
  assert.equal(items.events.filter(e=>e.kind==='hit').length,0)
  assert.equal(bowled(items),undefined)
}))

test('it bursts on another projectile and takes it off the road',()=>on(()=>{
  const racers=[driver(160,0,36)]
  const items=new RaceItems(brekka,racers)
  ;(items.shots as ItemShot[]).push({id:900,kind:'oil',owner:0,target:-1,distance:230,lateral:.5,speed:0,sideSpeed:0,life:12})
  items.states[0].held='balebomb'
  drive(items,racers,dt,press)
  let blast
  for(let tick=0;tick<300 && !blast;tick++){
    drive(items,racers,dt)
    blast=items.events.find(e=>e.kind==='blast' && e.item==='balebomb')
  }
  assert.ok(blast && Math.abs(blast.distance-230)<2,String(blast?.distance))
  assert.equal(items.shots.length,0)
}))

test('from a car on the verge the bale starts inside the road edge',()=>on(()=>{
  const racers=[driver(160,40,36)]
  const items=new RaceItems(brekka,racers)
  items.states[0].held='balebomb'
  items.step(dt,press)
  const shot=bowled(items)!
  assert.ok(shot.lateral<40 && shot.lateral>0)
  assert.equal(items.events.filter(e=>e.kind==='blast').length,0)
}))

test('the wire carries the bale in flight and its blast, and refuses a bale that steers',()=>on(()=>{
  const racers=[driver(160,0,36),driver(260,0,20)]
  const items=new RaceItems(brekka,racers)
  items.states[0].held='balebomb'
  drive(items,racers,dt,press)
  const valid=()=>validPowers(readPowers(items),racers.length,items.gates,items.availableKinds)
  assert.ok(valid())
  const shot=bowled(items)!
  assert.ok(itemBehaviours.validShot(shot,items.availableKinds))
  assert.ok(!itemBehaviours.validShot({...shot,sideSpeed:1},items.availableKinds))
  assert.ok(!itemBehaviours.validShot({...shot,life:9},items.availableKinds))
  assert.ok(!itemBehaviours.validShot({...shot,speed:20},items.availableKinds))
  for(let tick=0;tick<600 && !items.events.some(e=>e.kind==='blast');tick++)drive(items,racers,dt)
  assert.ok(items.events.some(e=>e.kind==='blast' && e.radius===6))
  assert.ok(valid())
}))

test('a bot bowls only at a car lined up ahead, never at a guarded or immune one',()=>on(()=>{
  const fires=(target:Partial<ItemState>,lateral=0)=>{
    const racers=[driver(100,0,36),driver(300,0,40),driver(360,lateral,20)]
    const items=new RaceItems(brekka,racers,'club')
    Object.assign(items.states[2],target)
    items.states[1].held='balebomb'
    ;(items as unknown as {choices:{delay:number}[]}).choices[1].delay=0
    items.step(dt,go)
    return !!bowled(items)
  }
  assert.ok(fires({}))
  assert.ok(!fires({},6))
  assert.ok(!fires({shield:3}))
  assert.ok(!fires({immune:2}))
}))

test('a bot bowls at an assisted human ahead on about a third of its draws',()=>{
  let seed=1
  const memory=new Map<string,unknown>()
  const host={
    racers:[{distance:100,lateral:0,speed:40,finished:null},{distance:160,lateral:0,speed:20,finished:null}],
    states:[{immune:0,shield:0},{immune:0,shield:0}],
    length:5000,
    live:()=>true, helps:(index:number)=>index===1, next:(index:number)=>index===0 ? 1 : -1,
    roll:()=>(seed=(Math.imul(seed,1103515245)+12345)>>>0)/4294967296,
    memory:<T,>(kind:string,create:()=>T)=>(memory.has(kind) ? memory.get(kind) : memory.set(kind,create()).get(kind)) as T,
  } as unknown as ItemHost
  let fired=0
  for(let draw=0;draw<2000;draw++){
    balebomb.drawn!(host,0)
    if(balebomb.bot(host,0))fired++
  }
  assert.ok(fired>2000*.3 && fired<2000*.4,String(fired))
  // An unassisted car ahead is always fair game.
  ;(host as unknown as {helps:()=>boolean}).helps=()=>false
  assert.ok(balebomb.bot(host,0))
})

test('the bale hops down the lane in flight and bursts in straw, booming once',()=>on(()=>{
  const fx=new TrackPowers(brekka,'day')
  const race=new Race(brekka,cars[0],makeTune(cars[0]),false,'club')
  race.countdown=0
  fx.update(race,race,true,true)
  const at=race.player.distance
  ;(race.items.shots as ItemShot[]).push({id:5,kind:baleShot,owner:0,target:-1,distance:at+30,lateral:0,speed:61,sideSpeed:0,life:4})
  race.items.events.push({id:40,kind:'blast',racer:0,owner:0,item:'balebomb',radius:6,distance:at+60,lateral:0,age:0})
  const heard:Impact[]=[]
  const stop=impacts.subscribe(e=>heard.push({...e}))
  try {for(let i=0;i<3;i++){race.time+=1/60;fx.update(race,race,true)}} finally {stop()}
  const flying=flight(fx,'Bale bombs in flight')
  assert.equal(flying.instanceMatrix.count,balesInFlight)
  assert.ok(flying.visible)
  assert.equal(flying.count,1)
  assert.equal(fx.blasts.live,1)
  assert.equal(heard.filter(e=>e.cause==='blast').length,1)
}))

test('a bale burst 15 m ahead stays within the cover budget of §2.7 from the chase lens',()=>{
  const camera=new T.PerspectiveCamera(59,1280/720,.1,2000)
  camera.position.set(0,2.68,6.55)
  camera.lookAt(0,.5,-14)
  camera.updateMatrixWorld()
  const one=new ItemBlasts(blastBudgets.high), six=new ItemBlasts(blastBudgets.high)
  one.blast(1,'L','straw',0,0,-15,baleRadius,'circuit',false,0)
  let peak=0, peakSix=0
  for(let clock=0;clock<3;clock+=1/60){
    const k=Math.floor(clock/.1)
    if(k<6)six.blast(k+1,'L','straw',(k-2.5)*3,0,-15-2*k,baleRadius,'circuit',false,0)
    one.update(clock,camera,true)
    six.update(clock,camera,true)
    peak=Math.max(peak,one.cover(camera))
    peakSix=Math.max(peakSix,six.cover(camera))
  }
  assert.ok(peak>.3 && peak<=5,String(peak))
  assert.ok(peakSix<=8,String(peakSix))
})

// The bale bomb's own pools under the circuit item layer.
const flight=(fx:TrackPowers, name:string)=>fx.root.children.find(node=>node.name===name) as T.InstancedMesh

test('the bale in flight is today\'s bale size, rolls with the road, casts a shadow and trails straw',()=>on(()=>{
  const fx=new TrackPowers(brekka,'day')
  const race=new Race(brekka,cars[0],makeTune(cars[0]),false,'club')
  race.countdown=0
  fx.update(race,race,true,true)
  const shot:ItemShot={id:5,kind:baleShot,owner:0,target:-1,distance:race.player.distance+30,lateral:0,speed:61,sideSpeed:0,life:4}
  ;(race.items.shots as ItemShot[]).push(shot)
  const turn=(motion:boolean)=>{
    race.time+=1/60
    fx.update(race,race,motion)
    const m=new T.Matrix4(), at=new T.Vector3(), turn=new T.Quaternion(), size=new T.Vector3()
    flight(fx,'Bale bombs in flight').getMatrixAt(0,m)
    m.decompose(at,turn,size)
    return turn
  }
  // Today's homing bale is 0.724 m in radius (track-machinery hayRoll).
  const roll=flight(fx,'Bale bombs in flight').geometry
  roll.computeBoundingBox()
  const box=roll.boundingBox!
  assert.ok(box.max.y-box.min.y>=1.4 && box.max.x-box.min.x>=1.4,JSON.stringify(box))
  const a=turn(true)
  shot.distance+=1.1
  const b=turn(true)
  // 1.1 m of road turns a 0.72 m bale about 1.5 rad.
  assert.ok(a.angleTo(b)>1.2,String(a.angleTo(b)))
  for(const name of ['Bale bombs in flight','Bale bomb sparks','Bale bomb shadows','Bale bomb straw'])
    assert.equal(flight(fx,name).count,1,name)
  // With Motion off it slides flat: no roll, no flying straw, the shadow stays.
  const c=turn(false)
  shot.distance+=1.1
  const d=turn(false)
  assert.ok(c.angleTo(d)<.1,String(c.angleTo(d)))
  assert.equal(flight(fx,'Bale bomb shadows').count,1)
  assert.equal(flight(fx,'Bale bomb straw').count,0)
  assert.ok(!flight(fx,'Bale bomb straw').visible)
}))

test('a New Year rocket over the bale is not on the road: the bale rolls on and the rocket flies on',()=>{
  // A stand-in for I8's rocket, named by the <kind>.<name> rule.
  const sky={kind:'firework',replaces:[],shots:['firework.rocket'],aimBack:false,guard:false,
    use(){},step:()=>keepShot,collide(){},forecast:()=>-1,bot:()=>false,validShot:()=>true} as unknown as ItemBehaviour
  onRoster([balebomb,wave,jet,turbo,sky],[balebombShow,waveShow,jetShow,turboShow],()=>{
    const racers=[driver(160,0,36)]
    const items=new RaceItems(brekka,racers)
    const rocket={id:900,kind:'firework.rocket',owner:0,target:-1,distance:230,lateral:.5,speed:0,sideSpeed:0,life:12} as unknown as ItemShot
    ;(items.shots as ItemShot[]).push(rocket)
    items.states[0].held='balebomb'
    drive(items,racers,dt,press)
    for(let tick=0;tick<240;tick++)drive(items,racers,dt)
    assert.ok(items.shots.includes(rocket))
    assert.ok(!items.events.some(e=>e.kind==='blast' && e.item==='balebomb' && Math.abs(e.distance-230)<3))
    assert.ok((bowled(items)?.distance ?? 0)>240,String(bowled(items)?.distance))
  })
})
