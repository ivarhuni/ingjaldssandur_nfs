import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { arenaDeck, deckAim, DeckItems, hitStrength, homingWarning, type DeckCar } from '../src/deck-items'
import { blastRadius, type ItemHostEvent, type ItemKind } from '../src/item-core'
import { revealTime, slam } from '../src/item-reveal'
import { itemTime } from '../src/race-items'

const dt=1/60
const car=(x:number,z:number,o:Partial<DeckCar>={}):DeckCar=>({x,z,yaw:0,speed:0,bot:false,assisted:false,...o})
// A car at an angle off the shooter's nose (yaw 0 faces -z) and a distance.
const ahead=(degrees:number,distance:number,o:Partial<DeckCar>={})=>
  car(distance*Math.sin(degrees*Math.PI/180),-distance*Math.cos(degrees*Math.PI/180),o)

interface Logged {t:number; e:ItemHostEvent}
interface Run {
  cars:(t:number)=>DeckCar[]
  seconds:number
  use?:(seat:number,t:number)=>boolean
  back?:(seat:number,t:number)=>boolean
  rank?:(seat:number)=>number
  each?:(t:number,fresh:readonly Logged[])=>void
}
// Steps from the items' own clock; a press is true for the one step that
// starts at or after its time.
function sim(items:DeckItems, run:Run, log:Logged[]=[]) {
  const steps=Math.round(run.seconds/dt)
  for(let n=0;n<steps;n++){
    const t=(clock.get(items) ?? 0)
    const fresh:Logged[]=[]
    items.step(dt,run.cars(t),seat=>({use:run.use?.(seat,t) ?? false,back:run.back?.(seat,t) ?? false}),
      run.rank ?? (()=>2),e=>fresh.push({t:t+dt,e}))
    clock.set(items,t+dt)
    log.push(...fresh)
    run.each?.(t+dt,fresh)
  }
  return log
}
const clock=new WeakMap<DeckItems,number>()
const at=(time:number)=>(t:number)=>t>=time-1e-9 && t<time+dt-1e-9

// One seat holding a revealed item of one kind, standing where it took it.
function armed(kind:ItemKind, cars:DeckCar[], o:{blastScale?:number}={}) {
  const items=new DeckItems({seats:cars.length,seed:7,deck:[kind],...o})
  items.place([{x:cars[0].x,z:cars[0].z,drop:'ground',respawn:60}])
  sim(items,{cars:()=>cars,seconds:revealTime+.1})
  assert.equal(items.states[0].held,kind)
  assert.equal(items.states[0].rolling,0)
  return items
}
const fire=(items:DeckItems, cars:DeckCar[], seconds=3, back=false)=>{
  const start=clock.get(items)!
  return sim(items,{cars:()=>cars,seconds,use:(seat,t)=>seat===0 && at(start)(t),back:()=>back})
}
const shots=(log:readonly Logged[])=>log.flatMap(({e})=>e.type==='shot' ? [e] : [])
const blasts=(log:readonly Logged[])=>log.flatMap(({e})=>e.type==='blast' ? [e] : [])
const hits=(log:readonly Logged[])=>log.flatMap(({t,e})=>e.type==='carHit' ? [{t,...e}] : [])

test('the cone assist snaps within 18 degrees, 35 for an assisted seat, and never beyond 60 m',()=>{
  const aimOf=(target:DeckCar, assisted=false)=>{
    const cars=[car(0,0,{assisted}),target]
    const items=armed('bazooka',cars)
    const reticle=items.reticle(0)!
    const [shot]=shots(fire(items,cars,.2))
    return {shot,reticle}
  }
  const towards=(shot:{dx:number,dz:number},target:DeckCar)=>{
    const d=Math.hypot(target.x,target.z)
    return Math.abs(shot.dx-target.x/d)<1e-9 && Math.abs(shot.dz-target.z/d)<1e-9
  }
  assert.deepEqual(deckAim,{cone:18,assistedCone:35,reach:60})
  for(const [degrees,distance,assisted,snaps] of [[17,30,false,true],[19,30,false,false],[34,30,true,true],[36,30,true,false],
    [10,59,false,true],[10,61,false,false],[30,61,true,false]] as const){
    const target=ahead(degrees,distance)
    const {shot,reticle}=aimOf(target,assisted)
    const label=degrees+' deg '+distance+' m'+(assisted ? ' assisted' : '')
    assert.equal(towards(shot,target),snaps,label)
    assert.equal(reticle.locked,snaps ? 1 : -1,label)
    if(snaps) assert.deepEqual({x:reticle.x,z:reticle.z},{x:target.x,z:target.z},label)
    // Free aim follows the car's heading.
    else assert.ok(Math.abs(shot.dx)<1e-9 && Math.abs(shot.dz+1)<1e-9,label)
  }
})

test('free aim follows the heading and Aim behind fires the other way',()=>{
  const yaw=.6
  const cars=[car(0,0,{yaw})]
  const forward=shots(fire(armed('bazooka',cars),cars,.2))[0]
  assert.ok(Math.abs(forward.dx-Math.sin(yaw))<1e-9 && Math.abs(forward.dz+Math.cos(yaw))<1e-9)
  const behind=shots(fire(armed('bazooka',cars),cars,.2,true))[0]
  assert.ok(Math.abs(behind.dx+Math.sin(yaw))<1e-9 && Math.abs(behind.dz-Math.cos(yaw))<1e-9)
  // No reticle without an aimed item in hand.
  assert.equal(new DeckItems({seats:1,seed:1,deck:arenaDeck}).reticle(0),undefined)
})

test('the bazooka fires three rockets, one per press, at least 0.25 s apart',()=>{
  const cars=[car(0,0)]
  const items=armed('bazooka',cars)
  const start=clock.get(items)!
  const presses=[0,.1,.3,.6,.9].map(s=>start+s)
  const log=sim(items,{cars:()=>cars,seconds:2,use:(seat,t)=>presses.some(p=>at(p)(t))})
  const times=shots(log).map((_,i)=>log.filter(l=>l.e.type==='shot')[i].t-start)
  assert.equal(times.length,3)
  // A press inside the gap stays queued and fires when the rack is ready.
  assert.ok(times[1]-times[0]>=.25-1e-9 && times[2]-times[1]>=.25-1e-9)
  assert.equal(items.states[0].held,null)
})

test('a homing shot warns its target for at least 1.25 s before it lands',()=>{
  assert.equal(homingWarning,itemTime.warning)
  const cars=[car(0,0),car(0,-12)]
  const items=armed('homing',cars)
  let warnedAt:number|undefined, gap=false
  let hitAt:number|undefined
  const start=clock.get(items)!
  sim(items,{cars:()=>cars,seconds:4,use:(seat,t)=>seat===0 && at(start)(t),each:(t,fresh)=>{
    const warning=items.states[1].warning
    if(warning>0 && warnedAt===undefined) warnedAt=t
    for(const hit of hits(fresh)) if(hit.victim===1 && hitAt===undefined) hitAt=t
    if(warnedAt!==undefined && hitAt===undefined && !(warning>0)) gap=true
  }})
  assert.ok(warnedAt!==undefined && hitAt!==undefined,'warned and hit')
  assert.ok(hitAt!-warnedAt!>=itemTime.warning-1e-9,'warned '+(hitAt!-warnedAt!).toFixed(3)+' s ahead')
  assert.equal(gap,false,'the warning holds until the hit')
})

test('an air drop reports its eta 2 s ahead and a site respawns on the mode\'s time',()=>{
  const items=new DeckItems({seats:1,seed:3,deck:arenaDeck})
  items.place([{x:0,z:0,drop:'air',respawn:5},{x:50,z:0,drop:'ground',respawn:4}])
  assert.deepEqual(items.pickups.map(p=>[p.state,p.eta]),[['falling',2],['ready',0]])
  const away=car(-40,-40)
  sim(items,{cars:()=>[away],seconds:1})
  assert.equal(items.pickups[0].state,'falling')
  assert.ok(Math.abs(items.pickups[0].eta-1)<1e-6)
  sim(items,{cars:()=>[away],seconds:1})
  assert.equal(items.pickups[0].state,'ready')
  // Take the air drop: it cools, falls for the last 2 s, then waits ready.
  sim(items,{cars:()=>[car(0,0)],seconds:dt})
  assert.equal(items.pickups[0].state,'cooling')
  const states:string[]=[]
  sim(items,{cars:()=>[away],seconds:5,each:()=>states.push(items.pickups[0].state+' '+items.pickups[0].eta.toFixed(2))})
  const firstFall=states.findIndex(s=>s.startsWith('falling'))
  assert.equal(states[firstFall],'falling 2.00')
  assert.ok(Math.abs((firstFall+1)*dt-3)<dt+1e-9,'falls 2 s before the 5 s respawn')
  assert.ok(states.at(-1)!.startsWith('ready'))
  // A ground site cools for its own respawn time.
  const ground=new DeckItems({seats:1,seed:3,deck:arenaDeck})
  ground.place([{x:0,z:0,drop:'ground',respawn:4}])
  sim(ground,{cars:()=>[car(0,0)],seconds:dt})
  assert.deepEqual([ground.pickups[0].state,ground.pickups[0].eta],['cooling',4])
  sim(ground,{cars:()=>[away],seconds:4})
  assert.equal(ground.pickups[0].state,'ready')
})

test('pickups: false leaves none',()=>{
  const items=new DeckItems({seats:1,seed:3,deck:arenaDeck,pickups:false})
  items.place([{x:0,z:0,drop:'ground',respawn:1},{x:0,z:0,drop:'air',respawn:1}])
  assert.equal(items.pickups.length,0)
  sim(items,{cars:()=>[car(0,0)],seconds:3})
  assert.equal(items.states[0].held,null)
})

test('one held item per seat: a holder drives over a pickup and leaves it',()=>{
  const items=new DeckItems({seats:1,seed:3,deck:arenaDeck})
  items.place([{x:0,z:0,drop:'ground',respawn:9},{x:20,z:0,drop:'ground',respawn:9}])
  sim(items,{cars:()=>[car(0,0)],seconds:.5})
  const held=items.states[0].held
  assert.ok(held)
  // Still rolling, then revealed: neither takes the second pickup.
  sim(items,{cars:()=>[car(20,0)],seconds:2})
  assert.equal(items.pickups[1].state,'ready')
  assert.equal(items.states[0].held,held)
  assert.equal(items.reel(0)!.at(-1),held)
  assert.equal(items.reel(0)!.length,12)
})

test('the first press during the reel slams it, stays queued and uses the item exactly once',()=>{
  const items=new DeckItems({seats:1,seed:3,deck:['bazooka']})
  items.place([{x:0,z:0,drop:'ground',respawn:60}])
  // Press on the pickup step, release, and press again two steps later.
  const presses=[0,2*dt]
  let rollingAfterSlam=0
  const log=sim(items,{cars:()=>[car(0,0)],seconds:1,use:(_seat,t)=>presses.some(p=>at(p)(t)),
    each:t=>{if(Math.abs(t-dt)<1e-9) rollingAfterSlam=items.states[0].rolling}})
  assert.ok(Math.abs(rollingAfterSlam-slam(revealTime))<1e-9,'the first press slams to '+rollingAfterSlam)
  const fired=log.filter(l=>l.e.type==='shot')
  assert.equal(fired.length,1,'the queued press fires once')
  // The draw never runs under 0.4 s from the pickup step.
  assert.ok(fired[0].t-dt>=.4-1e-9,'revealed '+(fired[0].t-dt).toFixed(3)+' s after the pickup')
  assert.equal(items.states[0].charges,2)
})

test('a guard drawn under a warning goes up at once on a press during the reel',()=>{
  // Seat 0 draws a homing rocket; seat 1 draws the guard from an air drop
  // that lands after the rocket is away.
  const cars=[car(0,0),car(0,-15)]
  let found:DeckItems|undefined
  for(let seed=1;seed<300 && !found;seed++){
    const items=new DeckItems({seats:2,seed,deck:['homing','shield']})
    items.place([{x:0,z:0,drop:'ground',respawn:60},{x:0,z:-15,drop:'air',respawn:60}])
    sim(items,{cars:()=>cars,seconds:2.1})
    if(items.states[0].held==='homing' && items.states[1].held==='shield') found=items
  }
  assert.ok(found,'a seed deals a homing rocket and a guard')
  const seeded=found!
  seeded.reset(); clock.set(seeded,0)
  let shieldAfterPress=0
  const log=sim(seeded,{cars:()=>cars,seconds:4,use:(seat,t)=>(seat===0 && at(1.6)(t)) || (seat===1 && at(2.3)(t)),
    each:t=>{if(Math.abs(t-(2.3+dt))<dt/2) shieldAfterPress=seeded.states[1].shield}})
  assert.ok(shieldAfterPress>0,'the guard is up on the press step')
  assert.equal(hits(log).filter(h=>h.victim===1).length,0,'and it blocks the rocket')
})

test('draws follow the rank the mode reports',()=>{
  const draw=(rank:number,seed:number)=>{
    const items=new DeckItems({seats:4,seed,deck:arenaDeck})
    items.place([{x:0,z:0,drop:'ground',respawn:9}])
    sim(items,{cars:()=>[car(0,0),car(30,0),car(60,0),car(90,0)],seconds:dt,rank:()=>rank})
    return items.states[0].held!
  }
  const tally=(rank:number)=>{
    const counts=new Map<ItemKind,number>()
    for(let seed=1;seed<=400;seed++){const kind=draw(rank,seed); counts.set(kind,(counts.get(kind) ?? 0)+1)}
    return counts
  }
  const leader=tally(1), last=tally(4)
  // The leader's row deals no homing rocket and mostly guards.
  assert.equal(leader.get('homing') ?? 0,0)
  assert.ok((last.get('homing') ?? 0)>40)
  assert.ok((leader.get('shield') ?? 0)>2*(last.get('shield') ?? 0))
})

test('bots hold fire for 3 s on a just-hit human, then use their item',()=>{
  const victim=car(0,-30), shooter=car(5,0)
  const botAt=(t:number)=>t<2 ? car(-40,40,{bot:true}) : car(-5,0,{bot:true})
  const items=new DeckItems({seats:3,seed:11,deck:['bazooka']})
  items.place([{x:5,z:0,drop:'ground',respawn:60},{x:-5,z:0,drop:'ground',respawn:60}])
  const log=sim(items,{cars:t=>[victim,botAt(t),shooter],seconds:9,use:(seat,t)=>seat===2 && at(1.6)(t)})
  const firstHit=hits(log).find(h=>h.victim===0 && h.owner===2)
  assert.ok(firstHit,'the human shooter hits the human victim')
  const botShot=log.find(l=>l.e.type==='shot' && l.e.owner===1)
  assert.ok(botShot,'the bot fires once the hold ends')
  assert.ok(botShot!.t>=firstHit!.t+3-1e-9,'bot fired '+(botShot!.t-firstHit!.t).toFixed(2)+' s after the hit')
})

test('a bot never aims onto a spared human, even with another car in its cone',()=>{
  // The spared human sits at a smaller angle than the decoy bot.
  const victim=car(0,-30), shooter=car(5,0), decoy=car(-5-30*Math.sin(15*Math.PI/180),-30*Math.cos(15*Math.PI/180),{bot:true})
  const botAt=(t:number)=>t<2 ? car(-40,40,{bot:true}) : car(-5,0,{bot:true})
  for(const seed of [11,12,13,14,15,16]){
    const items=new DeckItems({seats:4,seed,deck:['bazooka']})
    items.place([{x:5,z:0,drop:'ground',respawn:60},{x:-5,z:0,drop:'ground',respawn:60}])
    const log=sim(items,{cars:t=>[victim,botAt(t),shooter,decoy],seconds:9,use:(seat,t)=>seat===2 && at(1.6)(t)})
    const firstHit=hits(log).find(h=>h.victim===0 && h.owner===2)!
    assert.ok(firstHit)
    const botShots=shots(log).filter(s=>s.owner===1)
    assert.ok(botShots.length>0,'the bot fires at the decoy')
    const early=hits(log).filter(h=>h.victim===0 && h.owner===1 && h.t<firstHit.t+3-1e-9)
    assert.deepEqual(early,[],'seed '+seed)
    const firstShot=log.find(l=>l.e.type==='shot' && l.e.owner===1)!
    if(firstShot.t<firstHit.t+3 && firstShot.e.type==='shot')
      assert.ok(firstShot.e.dx<0,'the early shot heads for the decoy')
  }
})

test('a bot fires at an assisted human on about 35 % of its opportunities',()=>{
  const share=(assisted:boolean)=>{
    let fired=0
    for(let seed=1;seed<=200;seed++){
      const items=new DeckItems({seats:2,seed,deck:['bazooka']})
      items.place([{x:0,z:0,drop:'ground',respawn:60}])
      // The human stays in the cone the whole time: one opportunity.
      if(shots(sim(items,{cars:()=>[car(0,0,{bot:true}),car(0,-30,{assisted})],seconds:4})).length) fired++
    }
    return fired/200
  }
  assert.equal(share(false),1)
  const assisted=share(true)
  assert.ok(assisted>.25 && assisted<.45,'fired on '+assisted)
})

test('an assisted human takes no projectile hit it was not warned of for a full second',()=>{
  // A rocket from 20 m lands in about 0.2 s.
  const rocket=(assisted:boolean)=>{
    const cars=[car(0,0),car(0,-20,{assisted})]
    return hits(fire(armed('bazooka',cars),cars,1))
  }
  assert.equal(rocket(false).length,1)
  assert.equal(rocket(true).length,0)
  // A homing rocket warns its target for 1.25 s and lands; an assisted
  // bystander it never warned is spared.
  const homingCars=[car(0,0),car(0,-12,{assisted:true}),car(2,-12,{assisted:true})]
  const homing=hits(fire(armed('homing',homingCars),homingCars,4))
  assert.deepEqual(homing.map(h=>h.victim),[1])
  // A mine lobbed onto an assisted car warns it from the throw; a car that
  // jumps onto a live mine unannounced is spared and the mine is spent.
  const lobCars=[car(0,0),car(0,-22,{assisted:true})]
  assert.equal(hits(fire(armed('mine',lobCars),lobCars,3)).length,1)
  const dropCars=[car(0,0),car(60,60,{assisted:true})]
  const items=armed('mine',dropCars)
  const start=clock.get(items)!
  // The owner drives off before the car lands on its mine.
  const log=sim(items,{cars:t=>t<start+1 ? dropCars : t<start+2 ? [car(0,-50),dropCars[1]] : [car(0,-50),car(0,3,{assisted:true})],seconds:3,
    use:(seat,t)=>seat===0 && at(start)(t),back:()=>true})
  assert.equal(blasts(log).length,1)
  assert.equal(hits(log).length,0)
  assert.equal(items.shots.length,0)
})

test('no more than ten mines lie on the deck, the oldest fizzling first',()=>{
  const seats=4
  const cars=Array.from({length:seats},(_,i)=>car(i*30,0))
  const items=new DeckItems({seats,seed:5,deck:['mine']})
  items.place(cars.map(c=>({x:c.x,z:c.z,drop:'ground' as const,respawn:.1})))
  let most=0, oldest=0, ordered=true
  sim(items,{cars:()=>cars,seconds:14,use:(_seat,t)=>Math.round(t/dt)%30===0,back:()=>true,each:()=>{
    const mines=items.shots.filter(s=>s.kind==='mine')
    most=Math.max(most,mines.length)
    const first=mines[0]?.id ?? 0
    if(first<oldest) ordered=false
    oldest=Math.max(oldest,first)
  }})
  assert.equal(most,10)
  assert.ok(ordered)
})

test('bots ride the same reveal and one-held rule and do use items',()=>{
  const {log,items,rolling}=busyRound(42)
  assert.ok(shots(log).length>3)
  assert.ok(blasts(log).length>0)
  assert.ok(hits(log).length>0)
  assert.equal(rolling,0,'no bot used an item while its reveal was rolling')
  // Seats only ever hold kinds from the deck.
  assert.ok(items.states.every(s=>s.held===null || arenaDeck.includes(s.held)))
})

test('blastScale scales every radius',()=>{
  const radii=(scale:number)=>{
    const found:Partial<Record<ItemKind,number>>={}
    for(const kind of ['bazooka','homing','mine','shockwave'] as const){
      const cars=kind==='shockwave' ? [car(0,0),car(3,0)] : kind==='mine' ? [car(0,0),car(0,-22)] : [car(0,0),car(0,-20)]
      const items=armed(kind,cars,{blastScale:scale})
      const [blast]=blasts(fire(items,cars,4))
      assert.ok(blast,kind+' bursts')
      found[kind]=blast.radius
    }
    return found
  }
  for(const scale of [1,.5,.25]) for(const [kind,radius] of Object.entries(radii(scale)))
    assert.equal(radius,blastRadius(kind as ItemKind,scale),kind+' at '+scale)
  // The reach of a blast shrinks with its drawn radius.
  const reach=(scale:number)=>{
    const cars=[car(0,0),car(7,0)]
    return hits(fire(armed('shockwave',cars,{blastScale:scale}),cars,1)).map(h=>h.strength)
  }
  assert.deepEqual(reach(1),[hitStrength.bounce])
  assert.deepEqual(reach(.5),[])
})

test('the gatling pelts the car in its cone and spins it at 8, or 12 for an assisted target',()=>{
  const burst=(target:DeckCar, shooterAssisted=false)=>{
    const cars=[car(0,0,{assisted:shooterAssisted}),target]
    return hits(fire(armed('gatling',cars),cars,2)).map(h=>h.strength)
  }
  const wobble=hitStrength.wobble, spin=hitStrength.spin
  assert.deepEqual(burst(car(0,-20)),[...Array(7).fill(wobble),spin])
  assert.deepEqual(burst(car(0,-20,{assisted:true})),[...Array(11).fill(wobble),spin])
  // 3 m off the muzzle line at 20 m: outside 1.4 + 0.04 gap, inside 2.2 + 0.05 gap.
  assert.equal(burst(car(3,-20)).length,0)
  assert.ok(burst(car(3,-20),true).length>0)
  assert.equal(burst(car(0,-40)).length,0,'beyond 35 m')
})

test('a guard blocks one blast and soaks eight pelts before it pops',()=>{
  // Seat 0 attacks, seat 1 raises its guard: find a seed that deals both.
  const dealt=(attack:ItemKind, cars:DeckCar[])=>{
    for(let seed=1;seed<200;seed++){
      const items=new DeckItems({seats:2,seed,deck:[attack,'shield']})
      items.place(cars.map(c=>({x:c.x,z:c.z,drop:'ground' as const,respawn:60})))
      sim(items,{cars:()=>cars,seconds:revealTime+.1})
      if(items.states[0].held===attack && items.states[1].held==='shield') return items
    }
    throw new Error('no seed deals '+attack+' and a guard')
  }
  const blastCars=[car(0,0),car(4,0)]
  const blasted=dealt('shockwave',blastCars)
  let start=clock.get(blasted)!
  const blastLog=sim(blasted,{cars:()=>blastCars,seconds:1,use:(seat,t)=>at(start+(seat ? 0 : .1))(t)})
  assert.equal(blasts(blastLog).length,1)
  assert.equal(hits(blastLog).length,0,'the guard takes the blast')
  assert.equal(blasted.states[1].shield,0,'and is spent')

  const peltCars=[car(0,0),car(0,-20)]
  const pelted=dealt('gatling',peltCars)
  start=clock.get(pelted)!
  const peltLog=sim(pelted,{cars:()=>peltCars,seconds:2,use:(seat,t)=>at(start+(seat ? 0 : .1))(t)})
  // Twelve ticks: eight soaked, the guard pops, four land.
  assert.deepEqual(hits(peltLog).map(h=>h.strength),Array(4).fill(hitStrength.wobble))
  assert.equal(pelted.states[1].shield,0)
})

test('only the three host events reach the mode, and the same seed and inputs give the same events',()=>{
  const a=busyRound(42), b=busyRound(42), c=busyRound(43)
  for(const {e} of a.log){
    assert.ok(['blast','shot','carHit'].includes(e.type))
    assert.ok(arenaDeck.includes(e.kind))
    for(const value of Object.values(e)) if(typeof value==='number') assert.ok(Number.isFinite(value))
    if(e.type==='carHit') assert.ok(e.strength>0 && e.strength<=1)
  }
  assert.deepEqual(JSON.stringify(a.log),JSON.stringify(b.log))
  assert.notDeepEqual(JSON.stringify(a.log),JSON.stringify(c.log))
  // reset() replays the round from its seed.
  a.items.reset(); clock.set(a.items,0)
  assert.deepEqual(JSON.stringify(sim(a.items,busyRun())),JSON.stringify(b.log))
})

test('the deck runs only kinds that need no track or leader',()=>{
  assert.deepEqual(arenaDeck,['bazooka','homing','gatling','mine','shockwave','shield','turbo'])
  for(const kind of ['ride','firework','balebomb','wave','jet'] as const)
    assert.throws(()=>new DeckItems({seats:2,seed:1,deck:[...arenaDeck,kind]}),new RegExp(kind))
})

test('deck items stay pure: no three.js, DOM, clock or Math.random',()=>{
  const source=readFileSync(new URL('../src/deck-items.ts',import.meta.url),'utf8')
  const imports=[...source.matchAll(/from '([^']+)'/g)].map(m=>m[1]).sort()
  assert.deepEqual(imports,['./item-core','./item-reveal'])
  for(const banned of [/Math\.random/,/Date\b/,/performance\./,/\bdocument\b/,/\bwindow\b/,/requestAnimationFrame/])
    assert.doesNotMatch(source,banned)
})

// Six bots circling one way, 20 degrees apart, past six pickups.
function busyRun():Run {
  return {
    seconds:30,
    cars:t=>Array.from({length:6},(_,i)=>{
      const angle=t*.5+i*20*Math.PI/180+(i%2)*.02*Math.sin(t*3)
      // Counter-clockwise seen from above: heading is the tangent.
      const x=30*Math.cos(angle), z=-30*Math.sin(angle)
      return car(x,z,{bot:true,speed:15,yaw:-angle})
    }),
    rank:seat=>1+(seat+2)%6,
  }
}
function busyRound(seed:number) {
  const items=new DeckItems({seats:6,seed,deck:arenaDeck})
  items.place(Array.from({length:6},(_,i)=>{
    const angle=i*Math.PI/3
    return {x:30*Math.cos(angle),z:-30*Math.sin(angle),drop:i%2 ? 'air' : 'ground',respawn:3+i} as const
  }))
  let rolling=0
  const log=sim(items,{...busyRun(),each:(_t,fresh)=>{
    for(const {e} of fresh) if(e.type==='shot' && items.states[e.owner].rolling>0) rolling++
  }})
  return {items,log,rolling}
}
