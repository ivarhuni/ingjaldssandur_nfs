import { strict as assert } from 'node:assert'
import test from 'node:test'
import { baleTime, legacyReaction, itemHint, itemKinds, itemName, itemTime, oilFootprint, oilTime, practiceItemKinds, recentGuard, RaceItems } from '../src/race-items'
import { setLanguage } from '../src/i18n'
import { road624 } from '../src/road-624'
import { racingTracks, tracks } from '../src/tracks'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { raceStunts } from '../src/race-stunts'
import { forkMedian } from '../src/race-forks'
import type { Drive } from '../src/types'
import { reactionSpec, type ReactionClass } from '../src/item-core'
import { controlLocked } from '../src/reaction-pose'
import { onTodaysDeck } from './item-roster'

const dt=1/120
const track=tracks[0]
const go:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,
  shiftDown:false,handbrake:false,clutch:0,reset:false}
function driver(distance=0, lateral=0, speed=36) {
  return {distance,lateral,speed,finished:null as number|null,steer:0,brake:false}
}
function game() {
  const racers=[driver(),driver(56)]
  const items=new RaceItems(track,racers)
  return {racers,items}
}
function tick(items:RaceItems,seconds:number,pressed=false) {
  for(let n=0;n<Math.round(seconds/dt);n++)items.stepAll(dt,[{item:pressed},{}])
}

test('every circuit has visible steering choices, with clear launches, sightlines and finish lines',()=>{
  for(const t of tracks) {
    const a=new RaceItems(t,[driver(),driver()])
    const b=new RaceItems(t,[driver()],'pro',false)
    a.setSeed(23)
    b.setSeed(77)
    assert(a.enabled && a.competitive && b.enabled && !b.competitive)
    assert.deepEqual(a.gates.filter(g=>g.kind!=='crate'),b.gates)
    for(const kind of ['pad','mud','crate']) assert.ok(a.gates.some(g=>g.kind===kind),t.id)
    for(const gate of a.gates){
      assert.ok(gate.distance-gate.length/2>235 && gate.distance+gate.length/2<t.length-75)
      assert.ok(Math.abs(gate.lateral)+gate.width/2<t.width/2)
      if(gate.kind!=='crate')assert.ok(Math.abs(gate.lateral)-gate.width/2>0)
      if(gate.kind==='pad')for(let ahead=-gate.length/2;ahead<=120;ahead++){
        assert(Math.abs(t.at(gate.distance+ahead).curvature)<=1/48,t.id+' has a boost on a tight corner approach')
      }
    }
    assert.ok(a.gates.filter(g=>g.kind==='pad').length>=a.gates.filter(g=>g.kind==='mud').length,t.id)
    const centre=a.gates.find(g=>g.lateral===0)!
    assert.equal(centre.kind,'crate')
    const row=a.gates.filter(g=>g.distance===centre.distance)
    assert.equal(row.length,3)
    assert.deepEqual(row.map(g=>Math.sign(g.lateral)),[-1,0,1])
  }
  const descent=new RaceItems(road624,[driver()])
  descent.setEnabled(true)
  assert(!descent.enabled && !descent.competitive && !descent.gates.length)
})

test('each family circuit has ten or eleven reward rows and two alternatives at each fork',()=>{
  const sequences=new Set<string>()
  for(const t of racingTracks){
    const a=new RaceItems(t,[driver(),driver()])
    const solo=new RaceItems({...t,laps:1},[driver()],'rookie',false,true)
    assert.deepEqual(solo.gates,a.gates.filter(g=>g.kind!=='crate'),t.id)
    const rows=[...new Set(a.gates.map(g=>g.distance))].map(d=>a.gates.filter(g=>g.distance===d))
    assert(rows.length===10 || rows.length===11,t.id)
    const {forks}=raceStunts(t)
    assert.equal(forks.length,2,t.id)
    assert.equal(forks[0].fastSide,-forks[1].fastSide,t.id)
    assert.equal(rows[0][0].distance,85)
    assert.deepEqual(rows[0].map(g=>Math.sign(g.lateral)),[-1,0,1])
    assert(rows[1].some(g=>g.kind==='pad' && g.lateral===0 && g.width>=7),t.id)
    const pads=a.gates.filter(g=>g.kind==='pad')
    assert(pads.length>=5 && pads.filter(g=>g.lateral===0).length>=2,t.id)
    assert(rows.filter(row=>row.some(g=>g.kind==='crate')).length>=4,t.id)
    assert(rows.filter(row=>row.some(g=>g.kind==='crate') && row.some(g=>g.kind==='pad')).length>=2,t.id)
    for(const [i,row] of rows.entries()){
      const gap=row[0].distance-(i?rows[i-1][0].distance:rows.at(-1)![0].distance-t.length)
      assert(gap>=270 && gap<=315,t.id)
      const fork=forks.find(f=>f.start<=row[0].distance && f.end>=row[0].distance)
      if(fork){
        assert.equal(row.length,3,t.id)
        assert.equal(row.filter(g=>g.kind==='pad').length,1,t.id)
        for(const g of row){
          assert.equal(g.kind,Math.sign(g.lateral)===fork.fastSide?'pad':'crate')
          assert(Math.abs(g.lateral)-g.width/2>forkMedian(fork,g.distance))
        }
      } else assert(row.some(g=>g.kind!=='mud' && Math.abs(g.lateral)<g.width/2),t.id)
      for(const [j,g] of row.entries()){
        assert(Math.abs(g.lateral)+g.width/2<t.width/2,t.id)
        for(const other of row.slice(j+1)){
          assert(Math.abs(g.lateral-other.lateral)>(g.width+other.width)/2,t.id)
        }
        if(g.kind==='mud')assert(Math.abs(g.lateral)-g.width/2>=4,t.id)
        if(g.kind==='pad')for(let ahead=-g.length/2;ahead<=120;ahead++){
          assert(Math.abs(t.at(g.distance+ahead).curvature)<=1/48,t.id)
        }
      }
    }
    sequences.add(rows.map(row=>row.map(g=>g.kind+Math.sign(g.lateral)).join()).join('/'))
  }
  assert.equal(sequences.size,racingTracks.length)
})

test('assisted Rookie earns a pickup or strip every five to ten seconds on average on each family circuit',()=>{
  for(const t of racingTracks){
    const race=new Race(t,cars[0],makeTune(cars[0]),false,'rookie',0,true)
    race.seedGrid(624)
    race.items.setSeed(624)
    const rewards:number[]=[]
    while(race.player.finished===null && race.time<300){
      race.step(dt,go)
      for(const event of race.items.events){
        if(event.racer!==0 || event.age!==0)continue
        if(event.kind==='pickup' || event.kind==='pad')rewards.push(race.time)
      }
    }
    assert.equal(race.lapTimes.length,3,t.id)
    assert(rewards[0]>=5 && rewards[0]<=7,t.id)
    // Measure contacts, not individual cogs, item uses or boosted frames.
    const mean=(rewards.at(-1)!-rewards[0])/(rewards.length-1)
    assert(mean>=5 && mean<=10,t.id+' averaged '+mean.toFixed(2)+' seconds')
  }
})

test('all twelve seats can draw from one cog, once per row and lap, without emptying it for the next driver',()=>{
  const t=racingTracks[0]
  const racers=Array.from({length:12},()=>driver())
  const items=new RaceItems(t,racers,'rookie',true,true)
  const cog=items.gates[1]
  const commands=racers.map(()=>({}))
  racers.forEach(r=>r.distance=cog.distance)
  items.stepAll(dt,commands)
  assert(items.states.every(s=>s.held))
  assert.equal(items.events.filter(e=>e.kind==='pickup').length,12)
  assert.equal(cog.cooldown,0)
  assert(items.collected(cog))
  assert(!items.collected(items.gates[0]))
  items.states.forEach(s=>s.held=null)
  racers.forEach(r=>r.lateral=items.gates[0].lateral)
  items.stepAll(dt,commands)
  assert(items.states.every(s=>!s.held))
  racers.forEach(r=>r.distance+=t.length)
  assert(!items.collected(cog))
  items.stepAll(dt,commands)
  assert(items.states.every(s=>s.held))
})

test('on a split row a magnet respects a chosen strip and still pulls an off-line prize when the driver goes wide',()=>{
  for(const takePad of [true,false]){
    const p=driver()
    const items=new RaceItems(racingTracks[0],[p])
    const pad=items.gates.find(g=>g.kind==='pad' && g.lateral===0 &&
      items.gates.some(c=>c.kind==='crate' && c.distance===g.distance))!
    const prize=items.gates.find(g=>g.distance===pad.distance && g.lateral>0)!
    items.player.magnet=8
    p.distance=pad.distance-23
    p.lateral=takePad?0:7.5
    items.step(dt,go)
    assert.equal(items.collected(prize),!takePad)
    for(let i=0;i<144;i++)items.step(dt,go)
    assert.equal(items.collected(prize),!takePad)
    p.lateral=0
    p.distance=pad.distance-14
    items.step(dt,go)
    assert.equal(items.riddenPad===pad,takePad)
    assert.equal(!!items.player.held,!takePad)
  }
})

test('one-lap playback can restore or clear the collected cog for a single remote seat',()=>{
  const t={...racingTracks[0],laps:1}
  const items=new RaceItems(t,[driver(80),driver(80)])
  const cog=items.gates[1]
  items.showChoice(1,false,itemTime.turbo,0,cog)
  assert.equal(items.choiceAt(1).pickup,cog)
  assert(!items.collected(cog))
  items.playerIndex=1
  assert(items.collected(cog))
  items.showChoice(1,false,itemTime.turbo)
  assert(!items.collected(cog))
})

test('the shuffled prize deck is reproducible without moving the collectables',()=>{
  function draw(seed:number,position:number) {
    const drivers=[driver(),driver(),driver()]
    const items=new RaceItems(track,drivers)
    items.setSeed(seed)
    const deck:string[]=[]
    for(const g of items.gates) {
      if(g.kind!=='crate' || g.cooldown || g.distance===drivers[0].distance)continue
      drivers[0].distance=g.distance
      drivers[0].lateral=g.lateral
      drivers[1].distance=g.distance+(position===1?-30:30)
      drivers[2].distance=g.distance+(position===3?50:-50)
      items.stepAll(dt,[{},{},{}])
      assert.ok(items.player.held)
      deck.push(items.player.held)
      items.player.held=null
    }
    assert.ok(deck.length>3)
    assert(deck.every((kind,i)=>i===0 || kind!==deck[i-1]))
    return deck
  }
  assert.deepEqual(draw(2,2),draw(2,2))
  assert.notDeepEqual(draw(2,2),draw(476,2))
  assert(!draw(17,1).includes('bale'))
  assert(!draw(17,3).includes('oil'))
  const seen=new Set([2,14,24,44].flatMap(seed=>draw(seed,2)))
  assert.deepEqual(seen,new Set(practiceItemKinds))
})

test('steering to blue, gold and red cogs changes the odds without guaranteeing any prize',()=>{
  const odds=[0,0,0]
  const varieties=odds.map(()=>new Set())
  for(let seed=0;seed<256;seed++)for(let lane=0;lane<3;lane++){
    const racers=[driver(),driver(365),driver(105)]
    const items=new RaceItems(track,racers)
    items.setSeed(seed)
    const g=items.gates[lane]
    Object.assign(racers[0],{distance:g.distance,lateral:g.lateral})
    items.stepAll(dt,[{},{},{}])
    const kind=items.player.held
    assert(kind)
    varieties[lane].add(kind)
    if(kind==='tyre' || kind==='oil' || kind==='bale')odds[lane]++
  }
  assert(odds[0]+30<odds[1] && odds[1]+30<odds[2],String(odds))
  for(const seen of varieties)assert.deepEqual(seen,new Set(practiceItemKinds))
})

test('a queued press spends only one prize even when held through the next pickup',()=>{
  const {items,racers}=game()
  const a=items.gates[0]
  const b=items.gates.find(g=>g.kind==='crate' && g.distance>a.distance)!
  racers[0].distance=a.distance
  racers[0].lateral=a.lateral
  tick(items,dt)
  const item=items.player.held
  assert.ok(item)
  assert.equal(items.player.rolling,itemTime.rolling)
  assert.ok(a.cooldown>0)
  tick(items,.24,true)
  assert.equal(items.player.held,item)
  tick(items,.2,false)
  tick(items,.37,true)
  assert.equal(items.player.held,null)
  assert.equal(items.events.filter(e=>e.kind==='use').length,1)
  assert.equal(items.events.filter(e=>e.kind==='pickup').length,1)
  assert.equal(a.cooldown,0)
  racers[0].distance=b.distance
  racers[0].lateral=b.lateral
  tick(items,itemTime.rolling+.1,true)
  assert.ok(items.player.held)
  assert.equal(items.player.rolling,0)
  tick(items,dt,false)
  tick(items,dt,true)
  assert.equal(items.player.held,null)
  assert.equal(items.events.filter(e=>e.kind==='use').length,1)
})

test('a remote command already in flight on the first host frame cannot spend a prize',()=>{
  const {items,racers}=game()
  racers[0].distance=items.gates[0].distance
  tick(items,dt)
  tick(items,.1,true)
  tick(items,.65)
  assert.ok(items.player.held)
  assert.equal(items.events.filter(e=>e.kind==='use').length,0)
})

test('a deliberate tap at any point after collection queues one prize until the reveal',()=>{
  for(const wait of [0,.1,.25,.48]){
    const {items,racers}=game()
    racers[0].distance=items.gates[0].distance
    items.step(dt,go)
    const prize=items.player.held
    assert.ok(prize)
    for(let n=0;n<Math.round(wait/dt);n++)items.step(dt,go)
    items.step(dt,{...go,item:true})
    assert.equal(items.player.held,prize)
    assert.ok(items.itemQueued)
    while(items.player.rolling>dt)items.step(dt,go)
    assert.ok(items.itemQueued)
    items.step(dt,go)
    assert.equal(items.player.held,null)
    assert.equal(items.itemQueued,false)
    assert.equal(items.events.filter(e=>e.kind==='use' && e.item===prize).length,1)
  }
})

test('a held item key before collection is never an edge on the awarded prize',()=>{
  const {items,racers}=game()
  const held={...go,item:true}
  items.step(dt,held)
  racers[0].distance=items.gates[0].distance
  for(let n=0;n<(itemTime.rolling+.1)/dt;n++)items.step(dt,held)
  assert.ok(items.player.held)
  assert.equal(items.itemQueued,false)
  assert.equal(items.events.some(e=>e.kind==='use'),false)
  items.step(dt,go)
  items.step(dt,held)
  assert.equal(items.player.held,null)
  assert.equal(items.events.filter(e=>e.kind==='use').length,1)
})

test('a remote tap 100 ms into the draw survives intervening releases',()=>{
  const {items,racers}=game()
  racers[0].distance=items.gates[0].distance
  tick(items,.1)
  tick(items,dt,true)
  assert.equal(items.itemQueued,true)
  tick(items,.5)
  assert.equal(items.player.held,null)
  assert.equal(items.events.filter(e=>e.kind==='use').length,1)
})

test('only assisted Rookie auto-uses a prize, leaving a four second manual window',()=>{
  for(const [assist,level] of [[true,'rookie'],[false,'rookie'],[true,'club']] as const){
    const p=driver()
    const items=new RaceItems(track,[p],level,true,assist)
    p.distance=items.gates[0].distance+42
    items.player.held='turbo'
    items.player.rolling=itemTime.rolling
    for(let n=0;n<Math.round((itemTime.rolling+3.5)/dt);n++)items.step(dt,go)
    const auto=assist && level==='rookie'
    assert(items.player.held)
    assert.equal(items.autoUseIn>0,auto)
    for(let n=0;n<90;n++)items.step(dt,go)
    assert.equal(items.player.held===null,auto)
    assert.equal(items.autoUseIn,0)
    assert.equal(items.events.some(e=>e.kind==='use'),auto)
  }
})

test('assisted Rookie waits for a real target after the timer expires and still accepts a trade',()=>{
  for(const choice of ['target','trade'] as const){
    const racers=[driver(42),driver(330)]
    const items=new RaceItems(track,racers,'rookie',true,true)
    items.player.held='bale'
    for(let n=0;n<600;n++)items.step(dt,go)
    assert.equal(items.player.held,'bale')
    assert.equal(items.shots.length,0)
    assert(items.autoUseIn>0 && items.autoUseIn<.1)
    if(choice==='target'){
      racers[1].distance=180
      items.step(dt,go)
      assert.equal(items.shots.length,1)
      assert.equal(items.shots[0].target,1)
      assert.equal(items.player.turbo,0)
    }else{
      const g=items.gates[0]
      Object.assign(racers[0],{distance:g.distance,lateral:g.lateral})
      racers[1].distance=g.distance+310
      items.step(dt,go)
      assert.equal(items.shots.length,0)
      assert.equal(items.events.at(-1)?.kind,'pickup')
      assert.equal(items.events.at(-1)?.traded,'bale')
      assert(items.player.rolling>0)
    }
    assert.equal(items.autoUseIn,0)
  }
})

test('a guard on assisted Rookie reacts to a warning before automatic use would expire',()=>{
  const racers=[driver(23),driver()]
  const items=new RaceItems(track,racers,'rookie',true,true)
  items.player.held='shield'
  items.states[1].held='bale'
  items.step(dt,go)
  assert.ok(items.player.warning>0)
  assert.ok(items.autoUseIn>3)
  items.step(dt,go)
  assert.ok(items.player.shield>0)
  assert.equal(items.autoUseIn,0)
})

test('an incoming hazard takes priority over a guard reveal when tapped or assisted',()=>{
  for(const assisted of [true,false]){
    const items=new RaceItems(track,[driver(60),driver(10)],'rookie',true,assisted)
    const p=items.player
    p.held='shield'
    p.rolling=.4
    p.warning=.5
    if(!assisted){
      items.step(dt,go)
      assert.equal(p.shield,0)
    }
    items.step(dt,{...go,item:!assisted})
    assert.equal(p.rolling,0)
    assert.equal(p.held,null)
    assert.equal(p.shield,itemTime.shield)
    assert.equal(items.itemQueued,false)
    assert.equal(items.events.filter(e=>e.kind==='use').length,1)
  }
})

test('a spare automatic guard waits out overlapping protection',()=>{
  for(const protection of ['shield','immune'] as const){
    const items=new RaceItems(track,[driver(60),driver(10)],'rookie',true,true)
    const p=items.player
    p.held='shield'
    p[protection]=.3
    p.warning=.8
    for(let n=0;n<20;n++)items.step(dt,go)
    assert.equal(p.held,'shield')
    for(let n=0;n<30;n++)items.step(dt,go)
    assert.equal(p.held,null)
    assert.ok(p.shield>6)
  }
})

// Give the driver a real approach so the recovery tests still begin with damage.
function driveIntoTyre(items:RaceItems,racers:ReturnType<typeof driver>[],online=false){
  items.shots.push({kind:'tyre',owner:1,target:-1,distance:20,lateral:0,speed:70,sideSpeed:0,life:2})
  let warned=0
  for(let i=0;i<150 && items.shots.length;i++){
    if(online)items.stepAll(dt,[{},{},{}])
    else items.step(dt,go)
    if(items.player.warning)warned++
    for(const d of racers)d.distance+=d.speed*dt
  }
  return warned
}

test('only local assisted Rookie deflects a surprise crossing, without rewarding either driver',()=>{
  for(const kind of ['oil','tyre'] as const)for(const mode of ['assisted','manual','pro','network','guard','immune']){
    const racers=[driver(60),driver(20)]
    const items=new RaceItems(track,racers,mode==='pro'?'pro':'rookie',true,mode!=='manual')
    if(mode==='guard')items.player.shield=3
    if(mode==='immune')items.player.immune=2
    items.shots.push({kind,owner:1,target:-1,distance:60,lateral:0,speed:kind==='oil'?0:70,sideSpeed:0,life:2})
    if(mode==='network')items.stepAll(dt,[{},{}])
    else items.step(dt,go)
    const guarded=mode==='guard'||mode==='immune'
    const save=mode==='assisted'
    assert.equal(items.shots.length,0)
    assert.equal(items.events.at(-1)?.kind,save||guarded?'block':'hit')
    assert.equal(!!items.events.at(-1)?.deflected,save)
    assert.equal(recentGuard(items.events,0),guarded)
    if(guarded)assert.ok(items.player.immune>0 && !items.player.shield)
    if(save){
      assert.equal(racers[0].speed,36)
      assert.equal(items.player.slip+items.player.immune+items.player.hit+items.states[1].turbo,0)
    }
  }
})

test('assisted crossings need a full second on the same hazard, down to one physics tick',()=>{
  for(const kind of ['oil','tyre'] as const)for(const ticks of [119,120]){
    const racers=[driver(60),driver(20)]
    const items=new RaceItems(track,racers,'rookie',true,true)
    // Both hazards close by 0.3 m per tick. A moving tyre advances before
    // contact is checked, so include its first step in the initial gap.
    const gap=oilFootprint.halfLength+(ticks-.5)*36*dt
    const oil=kind==='oil'
    items.shots.push({kind,owner:1,target:-1,distance:oil?60+gap:60-gap-72*dt,
      lateral:0,speed:oil?0:72,sideSpeed:0,life:2})
    for(let i=0;i<ticks;i++){
      items.step(dt,go)
      assert.ok(items.player.warning>0)
      for(const d of racers)d.distance+=d.speed*dt
    }
    assert.equal(items.shots.length,1)
    items.step(dt,go)
    assert.equal(items.shots.length,0)
    assert.equal(items.player.hit>0,ticks===120)
  }
})

test('assisted Rookie cannot take damage on a warning shown only to a rival',()=>{
  for(const kind of ['oil','tyre'] as const){
    const oil=kind==='oil'
    const racers=[driver(60,4),driver(20),driver(oil?50:70)]
    const items=new RaceItems(track,racers,'rookie',true,true)
    items.shots.push({kind,owner:1,target:-1,distance:oil?95:25,
      lateral:0,speed:oil?0:72,sideSpeed:0,life:2})
    for(let i=0;i<100;i++){
      items.step(dt,go)
      for(const d of racers)d.distance+=d.speed*dt
    }
    assert.equal(items.shots[0].target,2)
    assert.ok(items.states[2].warning>0)
    racers[0].lateral=0
    for(let i=0;i<20 && items.shots.length;i++){
      items.step(dt,go)
      for(const d of racers)d.distance+=d.speed*dt
    }
    assert.equal(items.shots.length,0)
    assert.ok(!items.events.some(e=>e.kind==='warning' && e.racer===0))
    assert.equal(items.events.at(-1)?.racer,0)
    assert.equal(items.player.hit+items.player.slip+items.player.immune,0)
    assert.equal(racers[0].speed,36)
  }
})

test('a deflected spill leaves the next tyre warning and impact intact',()=>{
  const racers=[driver(60),driver(20)]
  const items=new RaceItems(track,racers,'rookie',true,true)
  items.shots.push({kind:'oil',owner:1,target:-1,distance:60,lateral:0,speed:0,sideSpeed:0,life:2})
  items.step(dt,go)
  assert.ok(items.events.some(e=>e.item==='oil' && e.deflected))
  assert.ok(driveIntoTyre(items,racers)>=120)
  assert.equal(items.events.at(-1)?.kind,'hit')
  assert.ok(items.player.hit>0)
})

test('a warning hidden behind immunity does not authorize a sudden tyre hit',()=>{
  const racers=[driver(60),driver(20)]
  const items=new RaceItems(track,racers,'rookie',true,true)
  items.player.immune=.44
  driveIntoTyre(items,racers)
  assert.equal(items.player.immune,0)
  assert.ok(items.events.at(-1)?.deflected)
})

test('only assisted local Rookie gets a short break from targeted bot bales after damage',()=>{
  for(const [level,help,online,blocked] of [
    ['rookie',true,false,false],['rookie',false,false,false],
    ['club',true,false,false],['pro',true,false,false],
    ['rookie',true,true,false],['rookie',true,false,true],
  ] as const){
    const racers=[driver(60),driver(20),driver(100)]
    const items=new RaceItems(track,racers,level,true,help)
    if(blocked)items.player.shield=4
    driveIntoTyre(items,racers,online)
    assert.equal(items.player.hit>0,!blocked)
    items.states[1].held='bale'
    if(online)items.stepAll(dt,[{},{item:true},{}])
    else items.step(dt,go)
    const pause=level==='rookie' && help && !online && !blocked
    assert.equal(items.states[1].held,pause?'bale':null)
    if(!pause)continue
    items.player.held='bale'
    items.step(dt,{...go,item:true})
    assert.equal(items.shots[0].owner,0)
    assert.equal(items.shots[0].target,2)
    for(let i=0;i<11*120;i++)items.step(dt,go)
    assert.equal(items.player.immune,0)
    assert.equal(items.states[1].held,'bale')
    for(let i=0;i<120;i++)items.step(dt,go)
    assert.equal(items.states[1].held,null)
    assert.ok(items.shots.some(s=>s.owner===1 && s.target===0))
  }
})

test('the assisted recovery interval still lets a bot challenge a nearer rival',()=>{
  const racers=[driver(60),driver(20),driver(45,4)]
  const items=new RaceItems(track,racers,'rookie',true,true)
  driveIntoTyre(items,racers)
  assert.ok(items.player.hit)
  items.states[1].held='bale'
  items.step(dt,go)
  assert.equal(items.shots[0].target,2)
})

test('an expiring guard resolves an already warned bale instead of revealing a last-instant hit',()=>{
  const racers=[driver(126),driver(78)]
  const items=new RaceItems(track,racers)
  items.player.shield=.97
  items.shots.push({kind:'bale',owner:1,target:0,distance:100,lateral:0,
    speed:59,sideSpeed:0,life:5})
  let blocked=-1
  for(let i=0;i<155;i++){
    items.stepAll(dt,[{},{}])
    if(items.events.at(-1)?.kind==='block'){blocked=i*dt;break}
    assert.ok(items.player.warning>0 && items.player.shield>0)
    for(const p of racers)p.distance+=p.speed*dt
  }
  assert.ok(blocked>.97 && blocked<=itemTime.warning)
  assert.equal(items.player.shield,0)
  assert.equal(items.player.hit,0)
  assert.equal(items.player.warning,0)
})

test('a later warning cannot chain a spent guard after the covered threat misses',()=>{
  const racers=[driver(126),driver(50)]
  const items=new RaceItems(track,racers)
  items.player.shield=.05
  items.shots.push({kind:'tyre',owner:1,target:-1,distance:100,lateral:0,
    speed:76,sideSpeed:0,life:4})
  for(let i=0;i<180;i++){
    if(i===22) {
      racers[0].lateral=3
      items.shots.push({kind:'tyre',owner:1,target:-1,distance:racers[0].distance-44,
        lateral:3,speed:76,sideSpeed:0,life:4})
    }
    items.stepAll(dt,[{},{}])
    if(i===15)assert(items.player.shield>0 && items.player.shield<=dt)
    if(i===105){
      assert.equal(items.player.shield,0)
      assert.ok(items.player.warning>0)
    }
    if(items.player.hit)break
    for(const p of racers)p.distance+=p.speed*dt
  }
  assert.ok(items.player.hit>0)
  assert.equal(items.player.immune,itemTime.immune)
})

test('manual drivers can miss between cogs, while driver assistance forgives the gap',()=>{
  for(const assist of [false,true]){
    const p=driver()
    const items=new RaceItems(track,[p],'rookie',true,assist)
    const g=items.gates[0]
    Object.assign(p,{distance:g.distance,lateral:g.lateral+1.8})
    items.step(dt,go)
    assert.equal(!!items.player.held,assist)
  }
})

test('a rival takes a shared cog, which respawns on a short cooldown for a trailing car',()=>{
  const {items,racers}=game()
  const gate=items.gates[0]
  for(const p of racers) {
    p.lateral=gate.lateral
    p.distance=gate.distance
  }
  racers[0].distance-=7
  tick(items,dt)
  racers[0].distance+=7
  tick(items,.18)
  assert.ok(items.states[1].held)
  assert.equal(items.player.held,null)
  tick(items,.55)
  assert.ok(items.player.held)
  assert.deepEqual(items.events.map(e=>e.racer),[1,0])
  assert(items.events[1].id>items.events[0].id)
})

test('the field magnet collects an off-line cog that an ordinary car misses',()=>{
  const {items,racers}=game()
  const p=racers[0]
  p.distance=items.gates[0].distance
  p.lateral=track.width*.49
  tick(items,dt)
  assert.equal(items.player.held,null)
  items.player.held='magnet'
  tick(items,dt,true)
  assert(items.player.magnet>0)
  assert.ok(items.player.held && items.player.held!=='magnet')
  assert(p.speed>36)
  tick(items,8.2)
  assert.equal(items.player.magnet,0)
})

test('magnetic pickups originate on the road ahead and cannot be collected again while passing',()=>{
  const {items,racers}=game()
  const cog=items.gates[0]
  const p=racers[0]
  p.distance=track.length+cog.distance-25
  p.lateral=cog.lateral
  items.player.held='magnet'
  tick(items,dt,true)
  assert.equal(items.player.held,null)
  p.distance+=2
  tick(items,dt)
  const e=items.events.at(-1)!
  assert.equal(e.kind,'pickup')
  assert.equal(e.distance,track.length+cog.distance)
  assert.equal(e.lateral,cog.lateral)
  tick(items,.48)
  tick(items,.22,true)
  p.distance+=23
  tick(items,1)
  assert.equal(items.player.held,null)
})

test('a short bale throw leaves the target a reaction window before contact',()=>{
  const {items,racers}=game()
  const s=items.states[1]
  racers[1].distance=5
  items.player.held='bale'
  s.held='shield'
  for(let i=0;i<Math.floor(baleTime.launch/dt)-1;i++){
    items.stepAll(dt,[{item:i===0},{}])
    assert.equal(s.hit,0)
    assert(s.warning>0)
    for(const p of racers)p.distance+=p.speed*dt
  }
  for(let i=0;i<30;i++){
    items.stepAll(dt,[{},{item:true}])
    for(const p of racers)p.distance+=p.speed*dt
  }
  assert.equal(items.shots.length,0)
  assert.equal(s.hit,0)
  assert.equal(items.events.at(-1)?.kind,'block')
})

test('a decelerating homing bale reaches a steady target within its warning window',()=>{
  const airport=racingTracks.find(t=>t.id==='airport')!
  for(const speed of [36,48,60])for(let gap=3;gap<=85;gap++){
    const racers=[driver(150,0,speed),driver(150+gap)]
    const items=new RaceItems(airport,racers)
    items.player.held='bale'
    let warned=0
    for(let i=0;i<480;i++){
      items.step(dt,{...go,item:i===0})
      if(items.states[1].hit)break
      if(items.states[1].warning)warned++
      for(const d of racers)d.distance+=d.speed*dt
    }
    const label='launch '+speed+' gap '+gap
    assert.ok(items.states[1].hit,label)
    assert.ok(warned*dt>=baleTime.dodge && warned*dt<=itemTime.warning,label)
    assert.equal(items.shots.length,0)
  }
})

test('an intervening car or a second car after a miss gets a directional bale warning and can steer away',()=>{
  for(const passed of [false,true])for(const side of [-1,1])for(const dodge of [false,true]){
    const racers=[driver(126,0,40),driver(passed?101:144,-side*4,40),driver(80,0,40)]
    const items=new RaceItems(track,racers)
    items.shots.push({kind:'bale',owner:2,target:1,distance:100,lateral:side,
      speed:68,sideSpeed:0,life:baleTime.life-baleTime.launch-.1})
    let warning=-1,hit=-1
    for(let frame=0;frame<190;frame++){
      const now=frame*dt
      items.stepAll(dt,[{},{},{}])
      if(items.player.warning && warning<0) {
        warning=now
        const event=items.events.find(e=>e.kind==='warning' && e.racer===0)
        assert.equal(event?.item,'bale')
        assert.equal(event?.lateral,side)
        assert.equal(items.shots[0].target,0)
        assert.equal(items.states[1].warning,0)
      }
      if(items.player.hit){hit=now;break}
      if(warning>=0 && items.shots.length){
        assert.equal(items.shots[0].sideSpeed,0)
        assert.equal(items.shots[0].lateral,side)
        if(dodge && now-warning>.35)racers[0].lateral=-side*Math.min(3,(now-warning-.35)*5)
      }
      for(const racer of racers)racer.distance+=dt*racer.speed
    }
    assert(warning>=0)
    if(dodge)assert.equal(hit,-1)
    else assert(hit-warning>=baleTime.dodge-1e-8)
    assert.equal(items.player.warning,0)
  }
})

test('cutting in at point-blank range cannot take an unwarned bale hit',()=>{
  const racers=[driver(101),driver(143,4),driver(80)]
  const items=new RaceItems(track,racers)
  items.shots.push({kind:'bale',owner:2,target:1,distance:100,lateral:0,
    speed:66,sideSpeed:0,life:4})
  for(let frame=0;frame<45;frame++){
    items.stepAll(dt,[{},{},{}])
    for(const racer of racers)racer.distance+=dt*racer.speed
  }
  assert.equal(racers[0].speed,36)
  assert.equal(items.player.hit,0)
  assert.equal(items.events.some(e=>e.racer===0 && e.kind==='hit'),false)
})

test('only the warned car takes a bale hit when a full grid bunches up',()=>{
  const racers=Array.from({length:12},(_,i)=>driver(i===11?6:-i*4))
  const items=new RaceItems(track,racers)
  items.player.held='bale'
  items.step(dt,{...go,item:true})
  assert.equal(items.shots[0].target,11)
  assert(items.states[11].warning>0)
  for(let i=1;i<11;i++)racers[i].distance=racers[11].distance
  for(let frame=0;frame<100 && items.shots.length;frame++){
    for(const racer of racers)racer.distance+=dt*racer.speed
    items.step(dt,go)
  }
  assert.deepEqual(items.events.filter(e=>e.kind==='hit').map(e=>e.racer),[11])
  assert.equal(items.shots.length,0)
})

test('an oil strike costs less speed in a tight pack without teleporting the driver',()=>{
  function cost(gap:number){
    const racers=[driver(83),driver(80),driver(75),driver(80-gap)]
    const items=new RaceItems(track,racers)
    items.player.held='oil'
    tick(items,oilTime.prime+.02,true)
    assert.equal(items.events.at(-1)?.kind,'hit')
    assert.equal(racers[1].distance,80)
    return 36-racers[1].speed
  }
  assert.ok(cost(10)>0 && cost(10)<cost(80))
})

test('a forward bale telegraphs its chase and a timed guard protects the target',()=>{
  for(const block of [false,true]){
    const {items,racers}=game()
    racers[1].lateral=3.5
    items.player.held='bale'
    items.stepAll(dt,[{item:true},{}])
    assert.equal(items.shots[0].target,1)
    let warned=false
    for(let n=0;n<360 && items.shots.length;n++){
      const s=items.states[1]
      if(s.warning>0 && !warned) {
        warned=true
        if(block)s.held='shield'
      }
      for(const p of racers)p.distance+=p.speed*dt
      items.stepAll(dt,[{}, {item:block && warned}])
    }
    assert.ok(warned)
    assert.equal(items.shots.length,0)
    assert.equal(items.states[1].shield,0)
    assert.equal(items.states[1].warning,0)
    assert.equal(items.events.at(-1)?.kind,block?'block':'hit')
    assert.equal(items.events.at(-1)?.racer,1)
    assert.equal(items.events.at(-1)?.owner,0)
    // A bale is the flip class: speed x0.40 at full severity.
    assert.equal(racers[1].speed,block?36:36*.4)
    assert.equal(racers[0].speed,36)
    assert.equal(items.player.turbo>0,!block)
    items.stepAll(dt,[{throttle:1},{}])
    assert.equal(racers[0].speed>36,!block)
  }
})

test('a firm lane change after the warning dodges a bale without spending a guard',()=>{
  const {items,racers}=game()
  items.player.held='bale'
  let warning=0
  for(let n=0;n<360;n++){
    items.stepAll(dt,[{item:n===0},{}])
    if(items.states[1].warning || warning>0)warning+=dt
    if(warning>.31)racers[1].lateral=Math.min(4,racers[1].lateral+dt*4.8)
    for(const p of racers)p.distance+=p.speed*dt
  }
  assert.ok(warning>.5)
  assert.equal(items.states[1].warning,0)
  assert.equal(racers[1].speed,36)
  assert.equal(racers[0].speed,36)
  assert.equal(items.player.turbo,0)
  assert.ok(items.shots[0].distance>racers[1].distance+2.25)
  assert.equal(items.shots[0].sideSpeed,0)
})

test('a Pro challenge for first gives either seat the same longer pass, without extra leader drag',()=>{
  for(const level of ['rookie','club','pro'] as const)for(const first of [true,false])for(const owner of [0,1]){
    const target=1-owner
    const racers=[driver(),driver(),driver(first?-25:125)]
    racers[target].distance=42
    const items=new RaceItems(track,racers,level)
    items.playerIndex=owner
    items.player.held='tyre'
    for(let i=0;i<180;i++){
      items.stepAll(dt,[{item:owner===0 && !i},{item:owner===1 && !i},{}])
      if(items.states[target].hit)break
      for(const r of racers)r.distance+=r.speed*dt
    }
    // A tyre is the spin class: speed x0.60 at full severity.
    assert.equal(racers[target].speed,36*.6)
    const seconds=level==='pro' && first?3.5:2.4
    assert.equal(items.player.turbo,seconds)
    assert.equal(items.turboDuration,seconds)
    if(seconds===3.5){
      items.player.held='turbo'
      items.stepAll(dt,[{item:owner===0},{item:owner===1},{}])
      assert.equal(items.player.turbo,seconds-dt)
      assert.equal(items.turboDuration,seconds)
      tick(items,1.5)
      items.player.held='turbo'
      items.stepAll(dt,[{item:owner===0},{item:owner===1},{}])
      assert.equal(items.player.turbo,itemTime.turbo-dt)
      assert.equal(items.turboDuration,itemTime.turbo)
    }
  }
})

test('a loose tyre banks off a verge and crosses the lap seam to hit the next driver',()=>{
  const {items,racers}=game()
  Object.assign(racers[0],{distance:track.length-10,lateral:track.width*.5-.58,steer:1})
  Object.assign(racers[1],{distance:12,lateral:3})
  items.player.held='tyre'
  tick(items,.04,true)
  assert.ok(items.shots[0].sideSpeed<0)
  tick(items,.32)
  assert.equal(items.shots.length,0)
  assert.equal(items.events.at(-1)?.kind,'hit')
  assert.ok(racers[1].speed<36)
  assert.equal(racers[0].speed,36)
})

test('the aim cue distinguishes an exposed rival from a protected, missed or absent target',()=>{
  const {items,racers}=game()
  assert.equal(items.targetRacer,-1)
  assert.equal(items.inRange,false)
  items.player.held='tyre'
  assert.equal(items.inRange,true)
  assert.equal(items.targetRacer,1)
  assert.equal(items.guardedRacer,-1)
  racers[1].lateral=4
  assert.equal(items.inRange,false)
  items.player.held='bale'
  assert.equal(items.inRange,true)
  items.states[1].shield=3
  assert.equal(items.targetRacer,-1)
  assert.equal(items.guardedRacer,1)
  assert.equal(items.immuneRacer,-1)
  assert.equal(items.immunityFraction,0)
  assert.equal(items.inRange,false)
  items.states[1].shield=0
  items.states[1].immune=.8
  assert.equal(items.targetRacer,-1)
  assert.equal(items.guardedRacer,1)
  assert.equal(items.immuneRacer,1)
  assert.equal(items.immunityFraction,.8/itemTime.immune)
  items.states[1].immune=0
  items.states[1].held='shield'
  assert.equal(items.targetRacer,-1)
  assert.equal(items.guardedRacer,1)
  assert.equal(items.immuneRacer,-1)
  items.player.held='tyre'
  assert.equal(items.targetRacer,-1)
  items.states[1].held=null
  items.player.held='bale'
  racers[1].distance=9
  assert.equal(items.inRange,false)
  racers[1].lateral=0
  assert.equal(items.inRange,true)
  racers[1].distance=250
  assert.equal(items.inRange,false)
})

test('focus accounts for crossing traffic and can still suggest a close tyre past a held guard',()=>{
  const racers=[driver(),{...driver(48),sideSpeed:6}]
  const items=new RaceItems(track,racers)
  items.player.held='tyre'
  assert.equal(items.targetRacer,-1)
  racers[1].lateral=-2
  assert.equal(items.targetRacer,1)
  Object.assign(racers[1],{distance:10,lateral:0,sideSpeed:0})
  items.states[1].held='shield'
  assert.equal(items.targetRacer,1)
  assert.equal(items.guardedRacer,-1)
  items.player.held='bale'
  assert.equal(items.targetRacer,-1)
  assert.equal(items.guardedRacer,1)
})

test('a tyre only warns on a collision course and never homes in on a dodging rival',()=>{
  const {items,racers}=game()
  racers[1].lateral=3
  items.player.held='tyre'
  tick(items,.06,true)
  assert.equal(items.states[1].warning,0)
  racers[1].lateral=0
  tick(items,.08)
  assert.ok(items.states[1].warning)
  assert.equal(items.events.at(-1)?.item,'tyre')
  racers[1].lateral=-3
  tick(items,.7)
  assert.equal(items.shots[0].lateral,0)
  assert.equal(items.shots[0].sideSpeed,0)
  assert.equal(items.states[1].warning,0)
  assert.equal(racers[1].speed,36)
})

test('oil leaves one avoidable patch behind and repeated attacks cannot trap a slow driver',()=>{
  const {items,racers}=game()
  items.player.held='oil'
  racers[0].distance=80
  racers[1].distance=71
  tick(items,oilTime.prime+.05,true)
  assert.equal(items.shots[0].distance,77)
  assert.equal(items.shots[0].speed,0)
  racers[1].distance=77
  racers[1].lateral=3
  tick(items,dt)
  assert.equal(items.shots.length,1)
  racers[1].lateral=0
  tick(items,dt)
  assert.ok(items.states[1].slip>0 && items.states[1].immune>0)
  const speed=racers[1].speed
  items.player.held='oil'
  tick(items,oilTime.prime+.05,true)
  assert.equal(items.events.at(-1)?.kind,'block')
  // Existing slip continues to drain speed, but no second impact is applied.
  assert.ok(racers[1].speed>speed*Math.exp(-.14*itemTime.slip))
  tick(items,3)
  assert.equal(items.events.length,0)
  assert.equal(items.states[1].immune,0)
  assert.ok(racers[1].speed>20)
})

test('a rival leaves a visible, steerable oil dodge from 30 to 72 m/s',()=>{
  for(const speed of [30,45,60,72])for(const dodge of [false,true]){
    const racers=[driver(50,0,speed),driver(50+5.25+speed*.94,0,speed)]
    const items=new RaceItems(track,racers)
    items.states[1].held='oil'
    const player=racers[0]
    let warned=-1,hit=-1,sideSpeed=0
    for(let frame=0;frame<165;frame++){
      const now=frame*dt
      items.step(dt,go)
      if(warned<0 && items.player.warning>0){
        warned=now
        assert.equal(items.events.at(-1)?.kind,'warning')
        assert.equal(items.events.at(-1)?.item,'oil')
      }
      if(items.player.hit){hit=now;break}
      if(dodge && warned>=0 && now-warned>.3)sideSpeed=Math.min(6,sideSpeed+20*dt)
      player.lateral=Math.min(4,player.lateral+sideSpeed*dt)
      for(const p of racers)p.distance+=p.speed*dt
    }
    assert(warned>=0)
    if(dodge){
      assert.equal(hit,-1)
      assert.equal(items.player.warning,0)
      assert.equal(player.speed,speed)
    }else{
      assert(hit-warned>=oilTime.prime)
      assert(items.player.slip>0)
    }
  }
})

test('an oil alert can move once to an earlier crossing without oscillating between cars',()=>{
  const racers=[driver(60,0,40),driver(74,4,40),driver(120)]
  const items=new RaceItems(track,racers)
  items.shots.push({kind:'oil',owner:2,target:-1,distance:100,lateral:0,speed:0,sideSpeed:0,life:9})
  tick(items,dt)
  const oil=items.shots[0]
  assert.equal(oil.target,0)
  racers[1].lateral=0
  tick(items,.18)
  assert.equal(oil.target,0)
  tick(items,.06)
  assert.equal(oil.target,1)
  assert.equal(items.player.warning,0)
  assert.ok(items.states[1].warning>0)
  racers[0].distance=86
  tick(items,.32)
  assert.equal(oil.target,1)
  assert.deepEqual(items.events.map(e=>e.racer),[0,1])
})

test('oil warnings stay put for a close tie or a last-moment cut-in',()=>{
  for(const distance of [62,94]){
    const racers=[driver(60,0,40),driver(distance,4,40),driver(120)]
    const items=new RaceItems(track,racers)
    items.shots.push({kind:'oil',owner:2,target:-1,distance:100,lateral:0,speed:0,sideSpeed:0,life:9})
    tick(items,.35)
    racers[1].lateral=0
    tick(items,.2)
    assert.equal(items.shots[0].target,0)
    assert.equal(items.states[1].warning,0)
  }
})

test('a close drop cannot hit a tailgater before the patch is ready',()=>{
  const racers=[driver(50,0,45),driver(42,0,45)]
  const items=new RaceItems(track,racers)
  items.player.held='oil'
  for(let frame=0;frame<120;frame++){
    items.stepAll(dt,[{item:frame===0},{}])
    for(const p of racers)p.distance+=p.speed*dt
  }
  assert.equal(racers[1].speed,45)
  assert.equal(items.states[1].warning,0)
  assert.equal(items.states[1].hit,0)
})

test('turbo and pads accelerate on throttle only, expire at rest, and mud never forces a stop',()=>{
  for(const mode of ['turbo','pad','mud'] as const){
    const {items,racers}=game()
    const p=racers[0]
    if(mode==='turbo')items.player.held='turbo'
    else {
      const g=items.gates.find(g=>g.kind===mode)!
      p.distance=g.distance-g.length/2
      p.lateral=g.lateral
    }
    items.stepAll(dt,[{throttle:0,item:true},{}])
    if(mode!=='mud')assert.equal(p.speed,36)
    for(let n=0;n<84;n++){
      p.distance+=p.speed*dt
      tick(items,dt)
    }
    if(mode==='mud')assert.ok(p.speed<34 && p.speed>30)
    else assert.ok(p.speed>43)
    tick(items,3)
    assert.equal(items.player.pad+items.player.slow+items.player.turbo,0)
    const speed=p.speed
    tick(items,2)
    assert.equal(p.speed,speed)
  }
})

test('a complete stretch of mud costs less speed than an open bale, with kinder assisted edges',()=>{
  for(const assist of [false,true])for(const edge of [false,true]){
    const p=driver()
    const items=new RaceItems(track,[p],'rookie',true,assist)
    const mud=items.gates.find(g=>g.kind==='mud')!
    p.distance=mud.distance
    p.lateral=mud.lateral+(edge?1.65:0)
    tick(items,1.2)
    assert.equal(items.player.slow,0)
    if(assist && edge)assert.equal(p.speed,36)
    else if(assist)assert(p.speed>36*.87 && p.speed<36*.89)
    else assert(p.speed>36*.85 && p.speed<36*.86)
  }
})

test('full-throttle recovery after mud costs less road than a direct tyre hit at four speeds',()=>{
  const flat={...track, at:(distance:number,frame?:ReturnType<typeof track.at>)=>{
    const at=track.at(distance,frame)
    at.curvature=0
    return at
  }}
  function run(speed:number,terrain:'clear'|'mud'|'tyre'){
    const race=new Race(flat,cars[0],makeTune(cars[0]),false,'club')
    race.countdown=0
    race.gear=speed>=45?5:4
    Object.assign(race.player,{distance:100,lateral:0,speed})
    // Isolate the recovery from pickups farther down the straight.
    for(const g of race.items.gates)g.lateral=100
    if(terrain==='mud')race.items.player.slow=itemTime.slow
    if(terrain==='tyre')race.items.shots.push({kind:'tyre',owner:1,target:-1,
      distance:100,lateral:0,speed,sideSpeed:0,life:1})
    for(let i=0;i<480;i++)race.step(dt,go)
    return race.player.distance
  }
  for(const speed of [30,45,60,72]){
    const clean=run(speed,'clear')
    const mud=clean-run(speed,'mud')
    const tyre=clean-run(speed,'tyre')
    assert.ok(mud>0 && mud<tyre*.65,`${speed} m/s: mud lost ${mud} m, tyre ${tyre} m`)
  }
})

test('the last car can earn recovery thrust without a free ride, higher cap or leader slowdown',()=>{
  for(const item of ['turbo','magnet'] as const)for(const distance of [99,100,150]){
    const seat={...driver(),boostTop:40}
    const items=new RaceItems(track,[driver(distance),driver(190),seat])
    items.playerIndex=2
    items.stepAll(dt,[{},{},{}])
    assert.equal(seat.speed,36)
    items.player.held=item
    items.stepAll(dt,[{},{},{item:true,throttle:0}])
    assert.equal(seat.speed,36)
    assert.equal(items.turboDuration,distance>=100?6.5:itemTime.turbo)
    assert.equal(items.player.turbo>6,distance>=100)
    for(let i=0;i<60;i++)items.stepAll(dt,[{},{},{throttle:1}])
    assert(seat.speed<=40)
    if(distance>=100)assert.equal(seat.speed,40)
    assert.equal(items.states[1].hit,0)
    assert.equal(items.states[1].slow,0)
  }
})

test('a duel, a disconnected driver and a close follower cannot trigger recovery thrust',()=>{
  for(const mode of ['duel','inactive','behind'] as const){
    const racers=[driver(),driver(150)]
    if(mode!=='duel')racers.push(driver(mode==='inactive'?180:-1))
    const items=new RaceItems(track,racers)
    items.player.held='turbo'
    items.stepAll(dt,[{item:true},{},{active:mode!=='inactive'}])
    assert.equal(items.turboDuration,itemTime.turbo)
  }
})

test('a distant clean pass attempt earns recovery thrust, while a shielded contact does not',()=>{
  for(const guard of [false,true]){
    const racers=[driver(),driver(145),driver(190)]
    const items=new RaceItems(track,racers)
    items.player.held='tyre'
    if(guard)items.states[1].shield=itemTime.shield
    for(let i=0;i<480;i++){
      items.stepAll(dt,[{item:i===0},{},{}])
      if(items.events.some(e=>e.kind==='hit'||e.kind==='block'))break
      for(const p of racers)p.distance+=p.speed*dt
    }
    assert.equal(items.events.at(-1)?.kind,guard?'block':'hit')
    assert.equal(items.player.turbo,guard?0:6.5)
  }
})

test('stacking item boosts never exceeds the tuned chassis limit or brakes a downhill run',()=>{
  const p={...driver(),boostTop:45}
  const items=new RaceItems(track,[p])
  const pad=items.gates.find(g=>g.kind==='pad')!
  Object.assign(p,{distance:pad.distance-pad.length/2,lateral:pad.lateral})
  items.player.held='turbo'
  items.player.magnet=1
  for(let n=0;n<53;n++){
    tick(items,dt,true)
    p.distance+=p.speed*dt
  }
  assert(items.player.turbo>0 && items.player.pad>0)
  assert.equal(p.speed,p.boostTop)
  p.speed=54
  tick(items,.1)
  assert.equal(p.speed,54)
})

test('a full strip gives at most 1.2 s of push even at walking speed, with about half on a half ride',()=>{
  function payout(fraction:number,speed:number) {
    const {items,racers}=game()
    const pad=items.gates.find(g=>g.kind==='pad')!
    const p=racers[0]
    assert.equal(pad.length,30)
    let paid=0
    for(let n=0;n<1000;n++){
      // Fix approach speed to isolate the total impulse on this line.
      const metres=n*dt*speed
      p.distance=pad.distance-pad.length/2+metres
      p.lateral=metres<=pad.length*fraction+.001?pad.lateral:0
      p.speed=speed
      tick(items,dt)
      paid+=(p.speed-speed)/17
      if(metres>pad.length && !items.player.pad)break
    }
    return paid
  }
  for(const speed of [5,15,30,45,60,72]){
    for(const fraction of [0,.25,.5,.75,1]){
      const earned=payout(fraction,speed)
      assert(Math.abs(earned-itemTime.pad*fraction)<.041)
      assert(earned<=itemTime.pad+1e-8)
    }
  }
})

// Ride one whole strip at a fixed speed under braking, then release.
// Only the corner assist braking a local assisted Rookie seat holds time.
function strip(mode:string,brakeFor:number,speed=30) {
  const racers=[driver(),driver(56)]
  const items=new RaceItems(track,racers,mode==='club'?'club':'rookie',true,mode!=='unassisted')
  const seat=mode==='second'?1:0
  const view=items.secondView([racers[1],racers[0]])
  const pad=items.gates.find(g=>g.kind==='pad')!
  const p=racers[seat]
  const own={...go,brake:mode==='brake'?1:0,handbrake:mode==='handbrake',throttle:mode==='lift'?0:1}
  let paid=0
  for(let n=0;n<1000;n++){
    const metres=n*dt*speed,braking=n*dt<brakeFor
    Object.assign(p,{distance:pad.distance-pad.length/2+metres,lateral:pad.lateral,speed,brake:braking})
    const input=braking?own:go
    if(mode==='network')items.stepAll(dt,[input,{}])
    else items.step(dt,seat?go:input,seat?input:undefined)
    paid+=(p.speed-speed)/17
    if(metres>pad.length && !(seat?view.player:items.player).pad)break
  }
  return paid
}

test('assist-only braking on local assisted Rookie holds a quarter second of each strip for the same push',()=>{
  const own=strip('brake',1)
  assert(own>.1 && own<.3)
  for(const mode of ['assisted','second']) assert(Math.abs(strip(mode,1)-own-.25)<.01,mode)
  for(const mode of ['handbrake','lift','unassisted','club','network']) assert(Math.abs(strip(mode,1)-own)<1e-9,mode)
  // A held quarter second never waits for a later launch.
  for(const mode of ['assisted','second','brake']) assert.equal(strip(mode,2.6),0,mode)
})

test('assist-only braking on local assisted Rookie holds a quarter second of item boost, never in a network race',()=>{
  for(const item of ['turbo','spring','wave','jet'] as const){
    const left=(mode:string)=>{
      const racers=[driver(),driver(56)]
      const items=new RaceItems(track,racers,mode==='club'?'club':'rookie',true,true)
      items.player.held=item
      racers[0].brake=true
      for(let n=0;n<120;n++){
        const input={...go,brake:mode==='brake'?1:0,item:n===0}
        if(mode==='network')items.stepAll(dt,[input,{}])
        else items.step(dt,input)
      }
      assert.equal(items.player.held,null)
      return items.player.turbo
    }
    const own=left('brake')
    assert(own>0,item)
    assert(Math.abs(left('assisted')-own-.25)<1e-6,item)
    for(const mode of ['network','club'])assert(Math.abs(left(mode)-own)<1e-9,item+' '+mode)
  }
})

test('a rival saves a guard for danger and waits for a nearby pursuer to lay oil',()=>{
  const {items,racers}=game()
  const bot=items.states[1]
  bot.held='shield'
  for(let n=0;n<240;n++)items.step(dt,go)
  assert.equal(bot.held,'shield')
  items.player.held='bale'
  racers[1].distance=17
  items.step(dt,{...go,item:true})
  for(let n=0;n<15;n++)items.step(dt,go)
  assert.equal(bot.held,'shield')
  for(let n=0;n<150;n++)items.step(dt,go)
  assert.equal(bot.held,null)
  assert.equal(bot.hit,0)
  assert.equal(racers[1].speed,36)
  bot.held='oil'
  racers[1].distance=67
  for(let n=0;n<120;n++)items.step(dt,go)
  assert.equal(bot.held,'oil')
  racers[0].distance=29
  racers[0].lateral=4
  items.step(dt,go)
  assert.equal(bot.held,'oil')
  racers[0].lateral=0
  items.step(dt,go)
  assert.equal(bot.held,null)
  assert.equal(items.shots.at(-1)?.kind,'oil')
})

test('opening choices rotate among rivals without moving the gate or forcing a player line',()=>{
  const items=new RaceItems(track,[driver(),driver(),driver(),driver()],'pro')
  const initial=items.gates.slice(0,3).map(g=>g.lateral)
  assert(Math.max(...initial)<=3.8)
  const at=items.gates[0].distance-52
  const assignments=new Set<string>()
  for(let seed=1;seed<=24;seed++){
    items.setSeed(seed)
    const picks=[1,2,3].map(index=>items.line(index,at,0,0))
    assignments.add(picks.join(','))
    assert.deepEqual(picks.sort((a,b)=>a-b),initial)
    assert.equal(items.line(0,at,0,0),0)
    assert.deepEqual(items.gates.slice(0,3).map(g=>g.lateral),initial)
  }
  assert.equal(assignments.size,3)
})

test('a host ignores inactive and finished racers, and never activates a human item on its own',()=>{
  const {items,racers}=game()
  racers[0].distance=items.gates[0].distance
  racers[0].lateral=items.gates[0].lateral
  items.states[1].held='turbo'
  for(let i=0;i<180;i++)items.stepAll(dt,[{active:false},{item:false}])
  assert.equal(items.player.held,null)
  assert.equal(items.states[1].held,'turbo')
  racers[1].finished=15
  items.stepAll(dt,[{}, {item:true}])
  assert.equal(racers[1].speed,36)
  assert.equal(items.shots.length,0)
  items.setEnabled(false)
  const state=JSON.stringify(items.states)
  tick(items,1,true)
  assert.equal(JSON.stringify(items.states),state)
})

test('bots seek cogs and spend prizes, while pass and play racers only encounter surface choices',()=>{
  const {items,racers}=game()
  const cog=items.gates[0]
  const line=items.line(1,cog.distance-47,cog.lateral+.3,-.2)
  assert(line<-.5)
  racers[1].lateral=cog.lateral
  racers[1].distance=cog.distance
  items.step(dt,go)
  assert.ok(items.states[1].held)
  for(let i=0;i<400;i++)items.step(dt,go)
  assert.equal(items.states[1].held,null)
  const a=new Race(track,cars[0],makeTune(cars[0]),false,'rookie',1)
  const b=new Race(track,cars[0],makeTune(cars[0]),false,'rookie',2)
  assert.deepEqual(a.items.gates,b.items.gates)
  assert(a.items.enabled && !a.items.competitive)
  assert(a.items.gates.every(g=>g.kind!=='crate'))
  const pad=a.items.gates.find(g=>g.kind==='pad')!
  a.player.distance=pad.distance
  a.player.lateral=pad.lateral
  a.step(dt,go)
  assert.equal(a.items.player.pad,0)
  a.countdown=0
  a.step(dt,go)
  assert(a.items.player.pad>0)
  assert.equal(b.items.player.pad,0)
})

test('all race item labels and action hints are available in both languages',()=>onTodaysDeck(()=>{
  try {
    setLanguage('is')
    const is=itemKinds.map(kind=>[itemName(kind),itemHint(kind)])
    setLanguage('en')
    for(const [index,kind] of itemKinds.entries()){
      assert.notEqual(itemName(kind),is[index][0])
      assert.notEqual(itemHint(kind),is[index][1])
      for(const hint of [is[index][1],itemHint(kind)]){
        assert(hint.length && hint.length<=25)
      }
    }
  } finally {setLanguage('en')}
}))

test('assisted Rookie also protects a short bale with less than a second to respond',()=>{
  for(const assisted of [false,true]){
    const racers=[driver(60),driver(55)]
    const items=new RaceItems(track,racers,'rookie',true,assisted)
    items.shots.push({kind:'bale',owner:1,target:0,distance:57.4,lateral:0,speed:66,sideSpeed:0,life:baleTime.life})
    for(let tick=0;tick<72 && items.shots.length;tick++){
      items.step(dt,go)
      for(const racer of racers)racer.distance+=racer.speed*dt
    }
    assert.equal(items.shots.length,0)
    const contact=items.events.at(-1)!
    assert.equal(contact.kind,assisted?'block':'hit')
    assert.equal(!!contact.deflected,assisted)
    assert.equal(items.player.hit>0,!assisted)
  }
})

test('every seat rolls the same 1.5 s reveal, and the stamp names the prize drawn at pickup',()=>{
  assert.equal(itemTime.rolling,1.5)
  const racers=[driver(),driver(56),driver(-40),driver(90)]
  const items=new RaceItems(track,racers,'club')
  const row=items.gates.filter(g=>g.kind==='crate')
  for(const [i,d] of racers.entries())Object.assign(d,{distance:row[0].distance,lateral:row[i%row.length].lateral})
  items.stepAll(dt,racers.map(()=>({})))
  const drawn=items.states.map(s=>s.held)
  const first=items.events.filter(e=>e.kind==='pickup')
  for(const s of items.states)if(s.held)assert.equal(s.rolling,itemTime.rolling)
  const seen=new Map<number,(typeof items.events)[number]>()
  for(let t=0;t<itemTime.rolling+.05;t+=dt){
    for(const e of items.events)seen.set(e.id,e)
    items.stepAll(dt,racers.map(()=>({})))
  }
  for(const e of items.events)seen.set(e.id,e)
  const reveals=[...seen.values()].filter(e=>e.kind==='reveal')
  assert.ok(first.length>=2)
  for(const pickup of first){
    assert.ok(pickup.bucket)
    const mine=reveals.filter(e=>e.racer===pickup.racer)
    assert.equal(mine.length,1)
    assert.equal(mine[0].item,drawn[pickup.racer])
    assert.equal(mine[0].item,pickup.item)
  }
})

test('a press during the reel slams it, never under 0.4 s in all, and uses the prize exactly once',()=>{
  for(const wait of [0,.05,.2,.6,1.1,1.4]){
    const {items,racers}=game()
    racers[0].distance=items.gates[0].distance
    items.step(dt,go)
    const prize=items.player.held
    assert.ok(prize)
    let elapsed=dt
    for(;elapsed<wait;elapsed+=dt)items.step(dt,go)
    const before=items.player.rolling
    items.step(dt,{...go,item:true})
    elapsed+=dt
    const left=items.player.rolling
    assert.ok(left<=before)
    assert.ok(left<=Math.max(.25,.4-(elapsed-dt))+1e-9,String(wait))
    let total=elapsed
    while(items.player.rolling>0){items.step(dt,go);total+=dt}
    assert.ok(total>=.4-1e-9,String(wait))
    items.step(dt,go)
    assert.equal(items.player.held,null)
    assert.equal(items.events.filter(e=>e.kind==='use' && e.item===prize).length,1)
    assert.equal(items.events.filter(e=>e.kind==='reveal').length,1)
    // The reveal comes before the use it permits.
    assert.ok(items.events.findIndex(e=>e.kind==='reveal')<items.events.findIndex(e=>e.kind==='use'))
  }
})

test('bots wait the reveal plus their unchanged reaction delay',()=>{
  const racers=[driver(),driver(56)]
  const items=new RaceItems(track,racers,'club')
  racers[1].distance=items.gates[0].distance
  racers[1].lateral=items.gates[0].lateral
  items.step(dt,go)
  const choice=items.choiceAt(1) as unknown as {delay:number}
  assert.ok(items.states[1].held)
  const extra=choice.delay-itemTime.rolling
  assert.ok(extra>=.45-1e-9 && extra<=1.45+1e-9,String(extra))
})

// One hazard dropped on the first seat, which leads with nobody close
// behind, so severity is 1 unless pursuers are placed.
function struck(kind:'tyre'|'oil'|'parcel', assisted=false, pursuers:number[]=[20]) {
  const racers=[driver(60),...pursuers.map(d=>driver(d))]
  const items=new RaceItems(track,racers,'club',true,[assisted,false])
  items.shots.push({kind,owner:1,target:-1,distance:60,lateral:0,speed:kind==='tyre'?70:0,sideSpeed:0,life:2})
  items.stepAll(dt,racers.map(()=>({})))
  return {items,racers,state:items.player,event:items.events.at(-1)!}
}
// The leader throws a bale at the second seat, as a race would.
function baled(assisted=false, car?:typeof cars[number]) {
  const racers=[driver(),{...driver(56,3.5),...(car ? {car} : {})}]
  const items=new RaceItems(track,racers,'club',true,[false,assisted])
  items.player.held='bale'
  items.stepAll(dt,[{item:true},{}])
  for(let n=0;n<360 && items.shots.length;n++){
    for(const p of racers)p.distance+=p.speed*dt
    items.stepAll(dt,[{},{}])
  }
  return {items,racers,state:items.states[1],event:items.events.at(-1)!}
}

test('the reaction class follows the item: bale flips, tyre spins, parcel bounces, oil wobbles',()=>{
  assert.deepEqual(legacyReaction,{bale:'flip',tyre:'spin',parcel:'bounce',oil:'wobble'})
  const cases=[['bale',baled()],...(['tyre','parcel','oil'] as const).map(k=>[k,struck(k)] as const)] as const
  for(const [kind,{state,event,racers}] of cases){
    const reaction:ReactionClass=legacyReaction[kind]!
    const index=kind==='bale' ? 1 : 0
    assert.equal(event.kind,'hit',kind)
    assert.equal(event.reaction,reaction)
    assert.equal(state.reaction?.kind,reaction)
    assert.equal(state.reaction?.soft,false)
    // The racer carries the same mark for the stage and the replay.
    assert.equal((racers[index] as {reaction?:unknown}).reaction,state.reaction)
    assert.equal(racers[index].speed,36*reactionSpec[reaction].speed,kind)
  }
  assert.equal(baled().state.reaction?.pose,'barrelRoll')
  assert.equal(struck('tyre').state.reaction?.pose,'spin')
  assert.equal(struck('parcel').state.reaction?.pose,'hop')
  assert.equal(struck('oil').state.reaction?.pose,'shake')
})

test('a vehicle with a visible driver hops and spins instead of rolling over',()=>{
  const {state}=baled(false,cars.find(c=>c.id==='motorbike')!)
  assert.equal(state.reaction?.kind,'flip')
  assert.equal(state.reaction?.pose,'hopSpin')
})

test('assisted drivers get no control lock and 0.55 of the speed loss',()=>{
  const cases=[[baled(),baled(true),1,'flip'],[struck('tyre'),struck('tyre',true),0,'spin']] as const
  for(const [plain,helped,index,reaction] of cases){
    const loss=1-reactionSpec[reaction].speed
    assert.equal(plain.racers[index].speed,36*(1-loss))
    assert.ok(Math.abs(helped.racers[index].speed-36*(1-.55*loss))<1e-9)
    assert.ok(controlLocked(plain.state))
    assert.equal(helped.state.reaction?.soft,true)
    assert.equal(controlLocked(helped.state),false)
  }
})

test('severity scales the speed cost and never the class',()=>{
  // Two pursuers close behind halve the cost; the class and pose stay a spin.
  const close=struck('tyre',false,[57,56]), open=struck('tyre')
  assert.equal(close.state.reaction?.kind,'spin')
  assert.equal(close.state.reaction?.pose,open.state.reaction?.pose)
  const lostClose=36-close.racers[0].speed, lostOpen=36-open.racers[0].speed
  assert.ok(Math.abs(lostClose-lostOpen*.5)<1e-9,lostClose+' vs '+lostOpen)
})

test('immunity follows the class: 1 s after a bounce, 2.5 s after a spin or flip',()=>{
  assert.equal(struck('parcel').state.immune,reactionSpec.bounce.immunity)
  assert.equal(struck('tyre').state.immune,reactionSpec.spin.immunity)
  assert.equal(baled().state.immune,reactionSpec.flip.immunity)
  const {items,racers,state}=struck('parcel')
  const drop=()=>items.shots.push({kind:'tyre',owner:1,target:-1,distance:racers[0].distance,lateral:racers[0].lateral,speed:0,sideSpeed:0,life:2})
  // A second hazard inside the window is a block; after it, a hit.
  drop()
  items.stepAll(dt,[{},{}])
  assert.equal(items.events.at(-1)?.kind,'block')
  for(let t=0;t<1;t+=dt)items.stepAll(dt,[{},{}])
  assert.equal(state.immune,0)
  drop()
  items.stepAll(dt,[{},{}])
  assert.equal(items.events.at(-1)?.kind,'hit')
})

test('a bounce shoves the car sideways and every reaction clears when its pose ends',()=>{
  const {items,racers,state}=struck('parcel')
  for(let t=0;t<1;t+=dt)items.stepAll(dt,[{},{}])
  // 1.5 m to 3 m by severity.
  assert.ok(Math.abs(racers[0].lateral)>=1.5-1e-9 && Math.abs(racers[0].lateral)<=3+1e-9,String(racers[0].lateral))
  assert.equal(state.reaction,null)
  assert.equal((racers[0] as {reaction?:unknown}).reaction,null)
})

test('the twelve-second bot cool-off after hitting an assisted child covers the flip class',()=>{
  const thrown=(hitFirst:boolean)=>{
    const racers=[driver(60),driver(20)]
    const items=new RaceItems(track,racers,'rookie',true,true)
    if(hitFirst){
      // An oil slick the child saw for a full second still lands.
      const gap=oilFootprint.halfLength+119.5*36*dt
      items.shots.push({kind:'oil',owner:1,target:-1,distance:60+gap,lateral:0,speed:0,sideSpeed:0,life:2})
      for(let i=0;i<121;i++){items.step(dt,go);for(const d of racers)d.distance+=d.speed*dt}
      assert.equal(items.events.at(-1)?.kind,'hit')
      racers[1].distance=racers[0].distance-40
      racers[0].speed=36
      items.player.slip=0
    }
    items.states[1].held='bale'
    for(let t=0;t<11;t+=dt){
      items.step(dt,go)
      for(const d of racers)d.distance+=d.speed*dt
      if(items.shots.some(s=>s.kind==='bale' && s.target===0))return true
    }
    return false
  }
  assert.equal(legacyReaction.bale,'flip')
  assert.equal(thrown(false),true)
  assert.equal(thrown(true),false)
})
