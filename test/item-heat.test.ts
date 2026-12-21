import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Quaternion, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { amp, blastRadius, heatCap, heatColors, heatFor, heatKinds, homeSpecials, hotLaunch, impactEmits, itemKinds as weaponKinds, reactionFor,
  type Heat } from '../src/item-core'
import { ItemBlasts } from '../src/item-blasts'
import { burstTicks, gatling, streamLife, streamShot } from '../src/item-gatling'
import { heatCaps, HeatFx, heatTime, recoilReach } from '../src/item-heat-show'
import { homingRange, rocketSpeed } from '../src/item-rocket'
import { makePocket } from '../src/item-rack'
import { maxBlastRadius, running, warningTime } from '../src/item-seam'
import { blastBudgets } from '../src/particle-detail'
import { Race } from '../src/race'
import { RaceItems, type ItemDriver, type ItemEvent, type ItemKind, type ItemShot } from '../src/race-items'
import { SplitRace } from '../src/split-race'
import { racingTracks, tracks } from '../src/tracks'
import type { Drive, SlideState, Track } from '../src/types'

const dt=1/120
const go:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}
const press:Drive={...go,item:true}
const course=(id:string)=>racingTracks.find(t=>t.id===id)!
const brekka=course('brekka')
const slide=(on=true):SlideState=>({on,tier:0,released:Infinity,releasedTier:0})
type Car=ItemDriver & {distance:number, speed:number}
const driver=(distance:number,lateral=0,speed=36,on?:boolean):Car=>
  ({distance,lateral,speed,finished:null,...on===undefined ? {} : {slide:slide(on)}})
const homeOf=(kind:ItemKind)=>course(Object.keys(homeSpecials).find(id=>homeSpecials[id]===kind) ?? 'brekka')
const inside=(items:RaceItems)=>items as unknown as {heat(index:number,kind:ItemKind):Heat}
// A race whose cogs and pads stay shut, so nobody picks anything up.
function field(track:Track, racers:Car[], level:'rookie'|'club'|'pro'='club', assisted=false) {
  const items=new RaceItems(track,racers,level,true,assisted)
  for(const gate of items.gates)gate.cooldown=1e9
  return items
}
const start=400
// Every car keeps its own speed, whatever hits it. Returns each event once.
function run(items:RaceItems, racers:Car[], seconds:number, first:Drive=go, until?:(seen:ItemEvent[])=>boolean) {
  const seen:ItemEvent[]=[], speeds=racers.map(r=>r.speed)
  let last=0
  for(let i=0;i<Math.round(seconds/dt);i++){
    racers.forEach((r,j)=>{r.speed=speeds[j];r.distance+=r.speed*dt})
    items.step(dt,i ? go : first)
    for(const e of items.events)if(e.id>last){last=e.id;seen.push(e)}
    if(until?.(seen))break
  }
  return seen
}

test('each flame adds a fifth, three at most, and only style lights one',()=>{
  assert.deepEqual([0,1,2,3,9,-1,undefined].map(h=>+amp(h).toFixed(3)),[1,1.2,1.4,1.6,1.6,1,1])
  assert.equal(heatFor({}),0)
  assert.equal(heatFor({sliding:true}),1)
  // A slide and the spark it earned are one reason, not two.
  assert.equal(heatFor({sliding:true,releaseTier:2}),2)
  assert.equal(heatFor({sliding:true,airborne:true,sog:true,caught:true}),heatCap)
  assert.equal(heatColors.length,heatCap+1)
  assert.deepEqual(weaponKinds.filter(kind=>!heatKinds.includes(kind)),['shield','turbo','ride'])
  for(const kind of weaponKinds)assert.ok(blastRadius(kind,amp(3)*3)<=maxBlastRadius)
})

test('a hot shot reaches further and never hits harder',()=>{
  for(const kind of heatKinds)for(const assisted of [false,true])for(let offset=.1;offset<14;offset+=.25){
    const plain=reactionFor(kind,offset,assisted,false), hot=reactionFor(kind,offset*1.2,assisted,false,{heat:1})
    assert.deepEqual(hot,plain,kind+' '+offset)
  }
  // The straight rocket still spins an assisted driver and never flips one.
  assert.equal(reactionFor('bazooka',0,true,false,{heat:3}).reaction,'spin')
})

// Isolate one bend, as in the drift tests.
function bend(assisted=false) {
  const track:Track={...tracks[0],length:2000,width:15,laps:1,at:d=>({position:new Vector3(0,0,-d),forward:new Vector3(0,0,-1),
    right:new Vector3(1,0,0),curvature:d<160 ? 1/72 : 0})}
  const car=cars.find(c=>c.id==='cx30')!
  const race=new Race(track,car,makeTune(car),false,'rookie',1,assisted)
  race.countdown=0
  race.gear=5
  Object.assign(race.player,{distance:10,lateral:0,speed:40})
  const hold=(seconds:number,drive:Drive)=>{for(let i=0;i<Math.round(seconds/dt);i++)race.step(dt,drive)}
  return {race,hold}
}
const drift:Drive={...go,steer:.5,handbrake:true}

test('a slide counts once its tyres are loaded, and its release names the spark',()=>{
  const {race,hold}=bend()
  hold(.1,{...go,steer:.5})
  assert.equal(race.player.slide!.on,false,'a corner on the racing line')
  hold(.12,{...go,handbrake:true})
  assert.equal(race.player.slide!.on,false,'a tap of the handbrake')
  let loaded=0
  while(!race.player.slide!.on && loaded++<240)race.step(dt,drift)
  assert.ok(race.drifting && race.driftCharge>=.1 && loaded<80,String(loaded*dt))
  hold(1.1,drift)
  const tier=race.driftTier
  assert.ok(tier>0)
  assert.equal(race.player.slide!.tier,tier)
  assert.equal(race.player.slide!.released,Infinity)
  race.player.distance=170
  hold(.1,go)
  const after=race.player.slide!
  assert.deepEqual([after.on,after.releasedTier],[false,tier])
  assert.ok(after.released>0 && after.released<.12,String(after.released))
})

test('a hit ends the slide and takes its spark along',()=>{
  const {race,hold}=bend()
  hold(1.4,drift)
  assert.ok(race.player.slide!.on)
  ;(race.items as unknown as {host:{strike(i:number,s:ItemShot,r:string,o?:object):void}}).host
    .strike(0,{kind:'bazooka.rocket',owner:-1,target:0,distance:0,lateral:0,speed:0,sideSpeed:0,life:1},'spin',{reward:false})
  hold(.3,drift)
  const {on,released,releasedTier}=race.player.slide!
  assert.deepEqual([on,released,releasedTier],[false,Infinity,0])
})

test('a child with steering help slides on the steering alone',()=>{
  const {race,hold}=bend(true)
  let lit=false
  for(let i=0;i<15 && !lit;i++){hold(.1,{...go,steer:.6});lit=race.player.slide!.on}
  assert.ok(lit,'auto drift loads the tyres')
})

test('every attack fired in a slide leaves hot, and a plain one leaves as before',()=>{
  for(const kind of weaponKinds)for(const on of [false,true]){
    const items=field(homeOf(kind),[driver(start,0,36,on),driver(start+90)])
    items.states[0].held=kind
    const hot=on && heatKinds.includes(kind)
    assert.equal(items.heatOf(),hot ? 1 : 0,kind+' preview')
    items.step(dt,press)
    const use=items.events.find(e=>e.kind==='use' && e.racer===0)
    assert.equal(use?.item,kind)
    assert.equal(use!.heat,hot ? 1 : undefined,kind+' use')
    const shot=items.shots.find(s=>s.owner===0), seat=running(items.states[0],kind)
    assert.ok(shot || seat,kind)
    if(shot)assert.equal('heat' in shot,hot,kind+' shot')
    if(seat)assert.equal(seat.heat,hot ? 1 : 0,kind+' run')
  }
})

test('a hot shot strikes a car that a plain one leaves alone',()=>{
  // Metres from the shooter to the car it would just miss, and a car the
  // burst needs to go off on.
  const reach:{kind:ItemKind, car:[number,number], near?:[number,number], back?:boolean, seconds:number}[]=[
    {kind:'bazooka',car:[30,2.4],seconds:1.5},
    {kind:'gatling',car:[38,0],seconds:1.5},
    {kind:'mine',car:[-30,2.9],back:true,seconds:2.5},
    {kind:'shockwave',car:[13,0],seconds:.6},
    {kind:'firework',car:[92,0],near:[100,0],seconds:5},
    {kind:'balebomb',car:[32.4,0],near:[28,0],seconds:3},
    {kind:'wave',car:[0,4.3],seconds:1},
    {kind:'jet',car:[-17,0],seconds:1},
  ]
  for(const {kind,car,near,back,seconds} of reach){
    const struck=[false,true].map(on=>{
      const racers=[driver(start,0,36,on),driver(start+car[0],car[1]),...near ? [driver(start+near[0],near[1])] : []]
      const items=field(homeOf(kind),racers)
      items.states[0].held=kind
      const seen=run(items,racers,seconds,{...press,itemBack:back})
      if(near)assert.ok(seen.some(e=>e.kind==='hit' && e.racer===2),kind+' went off')
      return seen.some(e=>e.kind==='hit' && e.racer===1)
    })
    assert.deepEqual(struck,[false,true],kind)
  }
})

test('the numbers of one flame',()=>{
  assert.deepEqual([0,1,2,3].map(h=>Math.round(rocketSpeed(36,amp(h)))),[100,120,140,160])
  assert.deepEqual([0,1,2,3].map(h=>burstTicks(h)),[12,14,17,19])
  const stream=(heat:Heat,life:number):ItemShot=>({kind:streamShot,owner:0,target:-1,distance:0,lateral:0,speed:0,sideSpeed:0,life,...heat ? {heat} : {}})
  for(const heat of [0,1,2,3] as const){
    assert.ok(gatling.validShot(stream(heat,streamLife(heat))))
    assert.ok(!gatling.validShot(stream(heat,streamLife(heat)+.01)))
  }
  for(const [kind,radius] of [['mine',6],['balebomb',7.2],['firework',8.4],['bazooka',4.8]] as const){
    const racers=[driver(start,0,36,true),driver(start+(kind==='mine' ? -30 : 45))]
    const items=field(homeOf(kind),racers)
    items.states[0].held=kind
    const blast=run(items,racers,5,{...press,itemBack:kind==='mine'},seen=>seen.some(e=>e.kind==='blast')).find(e=>e.kind==='blast')
    assert.ok(blast && Math.abs(blast.radius!-radius)<1e-9,kind+' '+blast?.radius)
    assert.equal(blast.heat,1,kind)
  }
})

test('a hot Eltiflaug locks on further and still warns its full time',()=>{
  const targets=[false,true].map(on=>{
    const items=field(brekka,[driver(start,0,36,on),driver(start+homingRange+30)])
    items.states[0].held='homing'
    items.step(dt,press)
    return items.shots[0].target
  })
  assert.deepEqual(targets,[-1,1])
  // Within a tenth of a second of the full time from a distance, hot or not;
  // point blank there is always the half second a driver needs to dodge.
  for(const gap of [30,60,110,170])for(const heat of [0,1,2,3] as const){
    const racers=[driver(start),driver(start+gap)]
    const items=field(brekka,racers)
    items.states[0].held='homing'
    items.step(dt,press)
    if(heat)items.shots[0].heat=heat
    let clock=0, warned=NaN, hit=NaN
    while(clock<7 && Number.isNaN(hit)){
      run(items,racers,dt)
      clock+=dt
      if(Number.isNaN(warned) && items.events.some(e=>e.kind==='warning' && e.racer===1))warned=clock
      if(items.events.some(e=>e.kind==='hit' && e.racer===1))hit=clock
    }
    assert.ok(hit-warned>=(gap>30 ? warningTime-.13 : .5),`heat ${heat}, ${gap} m: ${(hit-warned).toFixed(3)} s of warning`)
  }
})

test('a Basúka is judged rocket by rocket',()=>{
  const me=driver(start,0,36,false)
  const items=field(brekka,[me,driver(start+900)])
  items.states[0].held='bazooka'
  const heats:(number|undefined)[]=[]
  for(const on of [false,true,false]){
    me.slide!.on=on
    const fired=run(items,[me],.4,press).filter(e=>e.kind==='use' && e.racer===0)
    assert.equal(fired.length,heats.length+1)
    heats.push(fired.at(-1)!.heat)
  }
  assert.deepEqual(heats,[undefined,1,undefined])
})

test('a reel hides the preview, a wired race still launches hot',()=>{
  const me=driver(400,0,36,true)
  const items=new RaceItems(brekka,[me,driver(500)],'club')
  assert.equal(items.heatOf(),0,'an empty rack')
  items.states[0].rack.push({...makePocket('bazooka'),rolling:.4})
  assert.equal(items.heatOf(),0,'the reel hides its prize')
  items.states[0].rolling=0
  assert.equal(items.heatOf(),1)
  items.hosted=true
  assert.equal(items.heatOf(),1,'hosted races use the same preview')
  items.step(dt,press)
  assert.equal(items.events.find(e=>e.kind==='use')!.heat,1)
  assert.equal(items.shots[0].heat,1)
})

test('both drivers of a split screen light their own flames',()=>{
  const first=new Race(brekka,cars[0],makeTune(cars[0]),false,'rookie',0,false)
  const {second}=new SplitRace(first,makeTune(first.racers[1].car))
  first.countdown=0
  second.player.slide=slide()
  first.items.states[0].held='bazooka'
  first.items.states[1].held='bazooka'
  assert.deepEqual([first.items.heatOf(),second.items.heatOf()],[0,1])
  first.items.step(dt,press,press)
  const heats=first.items.shots.map(s=>[s.owner,s.heat])
  assert.deepEqual(heats.sort(),[[0,undefined],[1,1]])
})

test('rivals share the slide shot by level and never aim it near a child',()=>{
  let at=0, most=0
  for(let d=200;d<brekka.length-200;d+=2){
    const k=Math.abs(brekka.at(d).curvature)
    if(k>most){most=k;at=d}
  }
  const share=(level:'rookie'|'club'|'pro',{assisted=false,child=-400,rival=200,speed=45}={})=>{
    const racers=[driver(at+child),driver(at,0,speed),driver(at+rival)]
    const items=new RaceItems(brekka,racers,level,true,assisted)
    let hot=0
    for(let i=0;i<3000;i++)hot+=inside(items).heat(1,'bazooka')
    return hot/3000
  }
  assert.ok(most*45*45>4,'the bend is loaded')
  assert.equal(share('rookie'),0)
  assert.ok(Math.abs(share('club')-.15)<.03)
  assert.ok(Math.abs(share('pro')-.35)<.04)
  assert.equal(share('pro',{speed:4}),0,'a crawl loads nothing')
  assert.equal(share('pro',{assisted:true,child:50}),0,'a child close by')
  assert.equal(share('pro',{assisted:true,child:-50}),0)
  assert.ok(share('pro',{child:50})>.3,'a driver without help takes the same risk as everyone')
  assert.ok(share('pro',{assisted:true})>.3,'a child far away')
  // The same seed gives the same flames.
  assert.equal(share('pro'),share('pro'))
})

test('a Pro field throws some hot shots and a Rookie field none',()=>{
  const hot=(level:'rookie'|'pro')=>{
    const race=new Race(brekka,cars[0],makeTune(cars[0]),false,level,0,false)
    race.countdown=0
    let uses=0, flames=0, last=0
    for(let i=0;i<100/dt;i++){
      race.step(dt,go)
      for(const e of race.items.events)if(e.id>last){
        last=e.id
        if(e.kind==='use' && e.racer && heatKinds.includes(e.item as typeof heatKinds[number])){uses++;if(e.heat)flames++}
      }
    }
    return {uses,flames}
  }
  const rookie=hot('rookie'), pro=hot('pro')
  assert.ok(rookie.uses>5 && pro.uses>10,JSON.stringify({rookie,pro}))
  assert.equal(rookie.flames,0)
  assert.ok(pro.flames>0 && pro.flames<pro.uses*.5,JSON.stringify(pro))
})

test('the one-button child sees the hot shot: the game fires it in the slide',()=>{
  const fired=(on:boolean)=>{
    const racers=[driver(100,0,30,on),driver(128,0,30)]
    const items=field(brekka,racers,'rookie',true)
    items.states[0].held='bazooka'
    let clock=0
    while(clock<6){
      clock+=dt
      if(run(items,racers,dt).some(e=>e.kind==='use' && e.racer===0))break
    }
    return {clock,heat:items.events.find(e=>e.kind==='use' && e.racer===0)?.heat}
  }
  const plain=fired(false), hot=fired(true)
  assert.equal(hot.heat,1)
  assert.equal(plain.heat,undefined)
  assert.ok(hot.clock>.7 && hot.clock<1,String(hot.clock))
  assert.ok(plain.clock>hot.clock+1,String(plain.clock))
})

// ---- What the players see ------------------------------------------------

const kit=()=>new ItemBlasts(blastBudgets.high)
const use=(id:number,racer:number,age:number,heat?:1|2|3):ItemEvent=>
  ({id,kind:'use',racer,item:'bazooka',distance:0,lateral:0,age,...heat ? {heat} : {}}) as ItemEvent
const count=(fx:HeatFx,name:string)=>(fx.root.getObjectByName(name) as unknown as {count:number}).count
const far=new Vector3(0,3,60)

test('a hot shot wears a glow and fire, a plain one nothing, and the lens stays clear',()=>{
  const fx=new HeatFx(), at=new Vector3(0,1,0), level=new Quaternion()
  const shot=(heat?:1|2|3):ItemShot=>({kind:'bazooka.rocket',owner:0,target:-1,distance:0,lateral:0,speed:120,sideSpeed:0,life:2,id:4,...heat ? {heat} : {}})
  const draw=(heat:1|2|3|undefined,eye=far)=>{
    fx.begin([],()=>0,i=>i,1,eye)
    fx.shot(shot(heat),at,level)
    fx.end(false)
    const fire=fx.root.getObjectByName('Hot shot fire and tyre smoke')!
    assert.equal(fire.visible,count(fx,fire.name)>0,'a pool with fire in it is drawn')
    return [count(fx,'Hot shot glow'),count(fx,fire.name)>3]
  }
  assert.deepEqual(draw(undefined),[0,false])
  assert.equal(fx.root.visible,false)
  assert.deepEqual(draw(1),[1,true])
  assert.equal(fx.root.visible,true)
  assert.deepEqual(draw(1,new Vector3(0,1,3)),[0,false],'next to the lens')
  for(let i=0;i<heatCaps.glow+5;i++)fx.shot(shot(3),at,level)
  assert.ok(count(fx,'Hot shot glow')<=heatCaps.glow)
})

test('the launch whips smoke into the muzzle, kicks the mount out and back, and shouts once a second',()=>{
  const fx=new HeatFx(), car=new Group(), blasts=kit(), fit={height:1.4,z:0,halfSpan:.6,tail:[0,.6,2] as [number,number,number]}
  const frame=(time:number,events:ItemEvent[],steer=1)=>{
    fx.begin(events,()=>steer,i=>i,time,far)
    fx.car(0,car,fit,blasts,false)
    fx.end(false)
    blasts.update(time,undefined,true)
    return {smoke:count(fx,'Hot shot fire and tyre smoke'),kick:fx.recoil(0),words:blasts.drawn.word}
  }
  assert.deepEqual(frame(4,[use(1,0,.05)]),{smoke:0,kick:-0+0,words:0})
  const first=frame(5,[use(2,0,.1,1)])
  assert.ok(first.smoke>6 && first.smoke<=24)
  assert.equal(first.words,1)
  assert.ok(first.kick<0 && first.kick>=-recoilReach*amp(1),String(first.kick))
  assert.ok(frame(5.02,[use(2,0,.12,1)],-1).kick>0,'out against the slide, whichever way it goes')
  // The second rocket of the burst draws its smoke but no second word.
  const second=frame(5.3,[use(2,0,.4,1),use(3,0,.1,1)])
  assert.ok(second.smoke>6)
  assert.equal(second.words,1)
  const quiet=frame(5.8,[use(2,0,.9,1),use(3,0,.6,1)])
  assert.deepEqual([quiet.smoke,quiet.kick,quiet.words],[0,0,0])
  assert.equal(frame(6.1,[use(4,0,.1,1)]).words,1,'a second later it may shout again')
  assert.ok(heatTime.launch<heatTime.word)
  // A restart forgets the last word.
  fx.reset()
  blasts.reset()
  assert.equal(frame(.5,[use(1,0,.1,1)]).words,1)
})

test('both halves of the screen shout for the same launch',()=>{
  const fx=new HeatFx(), car=new Group(), fit={height:1.4,z:0,halfSpan:.6,tail:[0,.6,2] as [number,number,number]}
  const words=(events:ItemEvent[],racer:number,seatOf:(i:number)=>number)=>{
    const blasts=kit()
    fx.begin(events,()=>1,seatOf,5,far)
    fx.car(racer,car,fit,blasts,false)
    fx.end(false)
    blasts.update(5,undefined,true)
    return blasts.drawn.word
  }
  // The second view holds its own driver at zero.
  assert.equal(words([use(7,0,.1,1)],0,i=>i),1)
  assert.equal(words([use(7,1,.1,1)],1,i=>1-i),1)
  assert.equal(words([use(8,0,.05,1)],0,i=>i),0)
})

test('a hot launch shakes its own seat harder',()=>{
  assert.equal(hotLaunch(0),impactEmits.launch)
  assert.ok(hotLaunch(1).intensity>impactEmits.launch.intensity && hotLaunch(1).kick!>impactEmits.launch.kick!)
  assert.ok(hotLaunch(3).intensity<=impactEmits.boomM.intensity)
})
