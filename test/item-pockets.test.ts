import assert from 'node:assert/strict'
import test from 'node:test'
import { drawItem, gateOpen, pickClass, pocketCount, type DrawSeat } from '../src/item-core'
import { guard, reflectShot } from '../src/item-guard'
import { makePocket } from '../src/item-rack'
import { itemBehaviours } from '../src/item-behaviours'
import { CircuitHost, CircuitPlayback } from '../src/network-circuit-sim'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { itemTime, rackTime, RaceItems, type ItemKind, type ItemShot } from '../src/race-items'
import { racingTracks, tracks } from '../src/tracks'
import type { Drive } from '../src/types'

const dt=1/120
const go:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}
const press:Drive={...go,item:true}
const next:Drive={...go,itemNext:true}
const brekka=racingTracks.find(t=>t.id==='brekka')!
const driver=(distance:number,lateral=0,speed=36)=>({distance,lateral,speed,finished:null as number|null})
type Field=ReturnType<typeof field>
function field(racers=[driver(300),driver(200)],level:'rookie'|'club'|'pro'='club',assisted=false) {
  const items=new RaceItems(brekka,racers,level,true,assisted)
  return {items,racers,seat:items.states[0]}
}
function run({items,racers}:Field,seconds:number,drive=go) {
  for(let i=0;i<Math.round(seconds/dt);i++){items.step(dt,drive);for(const r of racers)r.distance+=r.speed*dt}
}
const fill=(f:Field,kinds:readonly ItemKind[],seat=0)=>{
  f.items.states[seat].rack.length=0
  for(const kind of kinds){
    const pocket=makePocket(kind)
    pocket.charges=kind==='bazooka' ? 3 : 0
    f.items.states[seat].rack.push(pocket)
  }
}
const kinds=(f:Field,seat=0)=>f.items.states[seat].rack.map(p=>p.kind)
const events=(f:Field,kind:string)=>f.items.events.filter(e=>e.kind===kind)
// The front cog rows of this circuit: puts seat 0 on one of a row's cogs.
const crates=(items:RaceItems)=>items.gates.filter(g=>g.kind==='crate')
function drop(f:Field,gate:{distance:number,lateral:number},lap=0,seat=0) {
  f.racers[seat].distance=lap*brekka.length+gate.distance
  f.racers[seat].lateral=gate.lateral
  f.items.step(dt,go)
}

test('human drivers carry three locally and on LAN, rivals by level, Training one',()=>{
  assert.equal(pocketCount,3)
  for(const [level,count] of [['rookie',1],['club',2],['pro',3]] as const) {
    const {items}=field(undefined,level)
    assert.deepEqual([items.pocketsOf(0),items.pocketsOf(1),items.pockets],[3,count,3],level)
  }
  const scenic=tracks.find(t=>!racingTracks.includes(t) && t.id!=='road624')!
  assert.equal(new RaceItems(scenic,[driver(0),driver(0)]).pockets,1)
  const models=cars.slice(0,2)
  assert.equal(new CircuitHost(brekka,models).items.pockets,3)
  assert.equal(new CircuitPlayback(brekka,models,0).items.pockets,3)
  const race=new Race(brekka,cars[0],makeTune(cars[0]),false,'rookie')
  const second=race.addLocalDriver(makeTune(race.racers[1].car))
  assert.deepEqual([race.items.pocketsOf(0),race.items.pocketsOf(1),race.items.pocketsOf(2)],[3,3,1])
  assert.equal(second.items.pockets,3)
})

test('cogs fill the pockets in order and a full rack leaves the next one on the road',()=>{
  const f=field([driver(60),driver(10)])
  const rows=[...new Set(crates(f.items).filter(g=>!g.twin).map(g=>g.distance))].slice(0,4)
    .map(at=>crates(f.items).find(g=>g.distance===at)!)
  const reels:ItemKind[]=[]
  rows.forEach((gate,n)=>{
    drop(f,gate)
    if(n===3)return
    assert.equal(f.seat.rack.length,n+1)
    reels.push(f.seat.rack[n].kind)
    assert.equal(f.seat.rack[n].rolling,itemTime.rolling,'each pocket has its own reel')
    assert.equal(f.seat.rack[n].event,events(f,'pickup').at(-1)!.id)
    assert.equal(f.seat.rack[n].lane,Math.sign(gate.lateral))
    assert.ok(f.items.collected(gate))
  })
  assert.deepEqual(kinds(f),reels,'the first one in stays at the front')
  const pickups=events(f,'pickup').length
  assert.equal(events(f,'full').length,1)
  assert.ok(!f.items.collected(rows[3]),'the cog is still there')
  f.items.step(dt,go)
  assert.equal(events(f,'full').length,1,'once for the row')
  assert.equal(events(f,'pickup').length,pickups)
  // Rivals get no such event.
  const rival=field([driver(60),driver(10)],'rookie')
  fill(rival,['mine'],1)
  drop(rival,crates(rival.items)[0],0,1)
  assert.equal(rival.items.states[1].rack.length,1)
  assert.equal(events(rival,'full').length,0)
  // Every reel stops on its own.
  run(f,itemTime.rolling+.05,go)
  assert.ok(f.seat.rack.every(p=>p.rolling===0))
})

test('a full rack draws nothing, so the same seed deals the same next prize',()=>{
  const deal=(extra:boolean)=>{
    const f=field([driver(60),driver(10)])
    const rows=[...new Set(crates(f.items).map(g=>g.distance))].map(at=>crates(f.items).find(g=>g.distance===at && !g.twin)!)
    fill(f,['mine','mine','mine'])
    if(extra)drop(f,rows[0])
    fill(f,[])
    drop(f,rows[1])
    return kinds(f)
  }
  assert.deepEqual(deal(true),deal(false))
})

test('the outer cog on a fork is a twin: two different prizes for two empty pockets',()=>{
  const twins=crates(field().items).filter(g=>g.twin)
  assert.ok(twins.length>0)
  for(const track of racingTracks) {
    const gates=new RaceItems(track,[driver(0),driver(0)]).gates
    for(const gate of gates.filter(g=>g.twin)) {
      const pair=gates.filter(g=>g.kind==='crate' && g.distance===gate.distance)
      assert.equal(pair.length,2,track.id)
      assert.equal(Math.max(...pair.map(g=>Math.abs(g.lateral))),Math.abs(gate.lateral),track.id+' the outer one')
    }
  }
  for(let seed=0;seed<40;seed++) {
    const f=field([driver(60),driver(10)])
    f.items.setSeed(seed)
    drop(f,twins[0])
    assert.equal(f.seat.rack.length,2)
    assert.notEqual(f.seat.rack[0].kind,f.seat.rack[1].kind)
    assert.ok(Math.abs(f.seat.rack[1].rolling-f.seat.rack[0].rolling-rackTime.twin)<1e-9,'the second reel starts a little later')
  }
  for(const [held,count] of [[1,3],[2,3]] as const) {
    const f=field([driver(60),driver(10)])
    fill(f,Array.from({length:held},()=>'mine' as const))
    drop(f,twins[0])
    assert.equal(f.seat.rack.length,count)
  }
  const rookie=field([driver(60),driver(10)],'rookie')
  drop(rookie,twins[0],0,1)
  assert.equal(rookie.items.states[1].rack.length,1,'one pocket, one prize')
})

test('a leader with a guard in a pocket cannot draw another',()=>{
  const seat:DrawSeat={deck:['shield','mine'],bucket:'lead',lane:'help',rank:1,count:8,behindLeader:0,separatedLast:false,fireworkInFlight:false}
  assert.equal(gateOpen('shield',seat),true)
  assert.equal(gateOpen('shield',{...seat,holding:['shield']}),false)
  assert.equal(gateOpen('shield',{...seat,rank:2,holding:['shield']}),true)
  for(let roll=0;roll<1;roll+=.05)assert.equal(drawItem({...seat,holding:['mine','shield']},roll),'mine')
  const f=field([driver(60),driver(10)])
  const gate=crates(f.items).find(g=>!g.twin && g.lateral<0)!
  for(let seed=0;seed<60;seed++) {
    const g=field([driver(60),driver(10)])
    g.items.setSeed(seed)
    fill(g,['shield'])
    drop(g,gate)
    assert.equal(kinds(g).filter(k=>k==='shield').length,1)
  }
})

test('two pockets never fire within half a second, and a press in the gap waits',()=>{
  const f=field([driver(300),driver(290)])
  fill(f,['mine','turbo','mine'])
  f.items.step(dt,press)
  f.items.step(dt,go)
  f.items.step(dt,press)
  assert.deepEqual(kinds(f),['turbo','mine'])
  assert.ok(f.items.itemQueued)
  run(f,rackTime.gap-.1)
  assert.deepEqual(kinds(f),['turbo','mine'])
  run(f,.11)
  assert.deepEqual(kinds(f),['mine'],'the buffered press goes by itself')
  // A bazooka keeps its own quicker spacing.
  fill(f,['bazooka','mine'])
  run(f,1)
  f.items.step(dt,press);run(f,.26);f.items.step(dt,press);f.items.step(dt,go)
  assert.equal(f.seat.charges,1)
  // A guard answers a live warning at once.
  fill(f,['turbo','shield'])
  run(f,1)
  f.items.step(dt,press);f.items.step(dt,go)
  f.seat.warning=1
  f.items.step(dt,press)
  assert.ok(f.seat.shield>6)
})

test('Switch turns the rack by one, skips a spinning reel and keeps what each pocket holds',()=>{
  const f=field()
  fill(f,['bazooka','mine','turbo'])
  f.seat.rack[0].charges=2
  f.items.step(dt,next)
  assert.deepEqual(kinds(f),['mine','turbo','bazooka'])
  f.items.step(dt,next)
  assert.deepEqual(kinds(f),['mine','turbo','bazooka'],'a held button switches once')
  assert.deepEqual(events(f,'switch').map(e=>[e.racer,e.item,!!e.auto]),[[0,'mine',false]])
  f.items.step(dt,go)
  f.seat.rack[1].rolling=1
  f.items.step(dt,next)
  assert.deepEqual(kinds(f),['bazooka','mine','turbo'])
  assert.equal(f.seat.charges,2)
  f.items.step(dt,go)
  fill(f,['mine'])
  f.items.step(dt,next)
  f.seat.rack.push(makePocket('turbo'))
  run(f,.1)
  assert.deepEqual(kinds(f),['mine','turbo'],'nothing to switch to, nothing remembered')
})

test('a switch waits for a queued use, a gatling burst and a Hvellur',()=>{
  const f=field()
  fill(f,['mine','turbo','bazooka'])
  f.seat.rack[0].rolling=.5
  f.items.step(dt,press)
  f.items.step(dt,next)
  assert.equal(kinds(f)[0],'mine','the press was for this one')
  run(f,.6)
  assert.deepEqual(kinds(f),['bazooka','turbo'],'then it switches')
  for(const kind of ['gatling','shockwave'] as const) {
    const g=field()
    fill(g,[kind,'turbo','bazooka'])
    g.items.step(dt,press)
    g.items.step(dt,next)
    assert.deepEqual(kinds(g),['turbo','bazooka'],kind)
    run(g,1.4)
    assert.deepEqual(kinds(g),['bazooka','turbo'],kind)
  }
})

test('the automatic pick answers a warning, then aims, then boosts on a clear road',()=>{
  const auto:Drive={...go,itemAuto:true}
  const road=(f:Field)=>{
    // The longest straight near the start, clear of every gate.
    for(let at=300;at<brekka.length;at+=10){
      let clear=true
      for(let k=0;k<=160 && clear;k+=5)clear=Math.abs(brekka.at(at+k).curvature)<1/60
      if(clear && !f.items.gates.some(g=>Math.abs(g.distance-at)<40))return at
    }
    throw new Error('no straight')
  }
  const f=field([driver(0),driver(-500)])
  f.racers[0].distance=road(f)
  fill(f,['mine','shield','turbo'])
  f.items.step(dt,auto)
  assert.equal(kinds(f)[0],'turbo')
  assert.deepEqual(events(f,'switch').map(e=>[e.item,e.auto]),[['turbo',true]])
  // Háls has a hairpin tighter than a boost can take.
  const hals=racingTracks.find(t=>t.id==='hals')!
  const hairpin=Array.from({length:hals.length/5|0},(_,n)=>n*5).find(at=>at>300 && Math.abs(hals.at(at).curvature)>1/44)!
  const tight={items:new RaceItems(hals,[driver(hairpin),driver(0)]),racers:[],seat:undefined as never}
  fill(tight,['mine','shield','turbo'])
  for(let i=0;i<120;i++)tight.items.step(dt,auto)
  assert.equal(kinds(tight)[0],'mine','no boost into a bend')
  // A car in the sights: the rarest attack goes first.
  const g=field([driver(0),driver(0)])
  g.racers[0].distance=road(g)
  g.racers[1].distance=g.racers[0].distance+30
  fill(g,['shield','bazooka','homing'])
  g.items.step(dt,auto)
  assert.equal(kinds(g)[0],'homing')
  // Nothing changes hands more than twice a second.
  fill(g,['shield','bazooka'])
  for(let i=0;i<50;i++){g.items.step(dt,auto);assert.equal(kinds(g)[0],'shield')}
  run(g,.2,auto)
  assert.equal(kinds(g)[0],'bazooka')
  // A live warning brings the guard, whatever was in front.
  g.seat.warning=1
  g.items.step(dt,auto)
  fill(g,['bazooka','shield'])
  g.items.step(dt,auto)
  assert.equal(kinds(g)[0],'shield')
  // A Hvellur goes ahead of it once it can pop the shot.
  fill(g,['bazooka','shield','shockwave'])
  g.seat.warning=1
  ;(g.items.shots as ItemShot[]).push({kind:'homing.rocket',owner:1,target:0,distance:g.racers[0].distance-9,lateral:0,speed:60,sideSpeed:0,life:5})
  g.items.step(dt,auto)
  assert.equal(kinds(g)[0],'shockwave')
})

test('only a seat without a switch button, an assisted driver and a rival get the automatic pick',()=>{
  const setup=(assisted:boolean)=>{
    const f=field([driver(300),driver(330)],'club',assisted)
    fill(f,['shield','homing'])
    return f
  }
  const plain=setup(false)
  run(plain,1)
  assert.deepEqual(kinds(plain),['shield','homing'],'a driver with the button decides')
  const helped=setup(true)
  helped.items.step(dt,go)
  assert.deepEqual(kinds(helped),['homing','shield'])
  // The driver's own switch holds the game's hands off for three seconds.
  helped.items.step(dt,next)
  assert.deepEqual(kinds(helped),['shield','homing'])
  run(helped,2.5)
  assert.deepEqual(kinds(helped),['shield','homing'])
  run(helped,.6)
  assert.equal(kinds(helped)[0],'homing')
  // Never while a use waits.
  const queued=setup(true)
  queued.seat.rack[0].rolling=.4
  queued.items.step(dt,{...press})
  assert.ok(queued.items.itemQueued)
  assert.equal(kinds(queued)[0],'shield')
  const rival=field([driver(330),driver(300)],'club')
  fill(rival,['shield','homing'],1)
  rival.items.step(dt,go)
  assert.ok(kinds(rival,1)[0]==='homing' || kinds(rival,1).length===1)
  assert.equal(events(rival,'switch').length,0,'rivals switch quietly')
})

test('a rival breathes between two items and ends one boost before the next',()=>{
  for(const [level,least,most] of [['club',.9,1.6],['pro',.62,1.11]] as const) {
    const f=field([driver(2000),driver(300)],level)
    fill(f,['turbo','jet'],1)
    f.racers[1].distance=crates(f.items)[0].distance+60
    f.items.step(dt,go)
    assert.deepEqual(kinds(f,1),['jet'])
    const choice=f.items.choiceAt(1) as unknown as {delay:number}
    assert.ok(choice.delay>=least-.01 && choice.delay<=most+.01,level+' '+choice.delay)
    for(let i=0;i<1.8/dt;i++)f.items.step(dt,go)
    assert.deepEqual(kinds(f,1),['jet'],'the turbo is still burning')
    for(let i=0;i<.5/dt;i++)f.items.step(dt,go)
    assert.deepEqual(kinds(f,1),[])
  }
})

test("a Pro rival's perfect block never sends an assisted child's rocket back",()=>{
  for(const assisted of [true,false]) {
    let reflected=0, blocked=0
    for(let seed=0;seed<30;seed++) {
      const f=field([driver(300),driver(340)],'pro',assisted)
      f.items.setSeed(seed)
      fill(f,['homing'])
      fill(f,['shield'],1)
      f.items.states[1].rack[0].drawnAt=340
      f.items.step(dt,press)
      for(let i=0;i<4/dt && !events(f,'block').length;i++) {
        f.items.step(dt,go)
        for(const r of f.racers)r.distance+=r.speed*dt
        if(f.items.shots.some(s=>s.kind===reflectShot))reflected++
      }
      if(events(f,'block').length)blocked++
    }
    if(assisted)assert.equal(reflected,0)
    else assert.ok(reflected>0,'grown-ups still meet it')
    assert.ok(blocked>10,'the plain block stays')
  }
  assert.equal(itemBehaviours.get('shield'),guard)
})

test('every kind has a part in the automatic pick',()=>{
  for(const kind of field().items.availableKinds)assert.ok(pickClass[kind as keyof typeof pickClass],kind)
})
