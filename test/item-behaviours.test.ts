import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { cars } from '../src/cars'
import { activeFraction, ItemBehaviours, itemBehaviours, keepShot, spendShot, type ItemBehaviour, type ItemHost } from '../src/item-behaviours'
import { deckFor, exposedSeat, itemHint as weaponHint, itemName as weaponName, poseFor } from '../src/item-core'
import { circuitDeck, legacyBehaviours, standIns } from '../src/item-legacy'
import { mountFor } from '../src/item-mounts'
import { drawnIcon as powerIcon } from '../src/hud-item-art'
import { readPowers, samplePowers, showPowers, validPowers, type PowerFrame } from '../src/network-powers'
import { itemHint, itemKinds, itemName, practiceItemKinds, rackTime, RaceItems, reelKinds, type ItemKind, type ItemShot } from '../src/race-items'
import { racingTracks, tracks } from '../src/tracks'
import type { Drive } from '../src/types'
import { onRoster, onTodaysDeck } from './item-roster'

const dt=1/120
const go:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}
const press:Drive={...go,item:true}
const driver=(distance=160,lateral=0)=>({distance,lateral,speed:36,finished:null})
const brekka=racingTracks.find(t=>t.id==='brekka')!
const hooks=['use','step','collide','forecast','bot','validShot'] as const
// The seat internals a weapon cannot reach either; tests set them directly.
const choices=(items:RaceItems)=>(items as unknown as {choices:{delay:number,baleRest:number,spacing:number}[]}).choices

function weapon(kind:ItemKind, entry:Partial<ItemBehaviour>={}):ItemBehaviour {
  return {kind, replaces:[], shots:[], aimBack:false, guard:false,
    use:()=>{}, step:()=>keepShot, collide:()=>{}, forecast:()=>-1, bot:()=>false, validShot:()=>true, ...entry}
}
// Exactly these weapons, whatever slices the roster holds.
const registered=<T>(entries:ItemBehaviour[], run:()=>T)=>itemBehaviours.withWeapons(entries,run)
const shot=(kind:string,owner:number,distance:number,extra:Partial<ItemShot>={}):ItemShot=>
  ({kind,owner,target:-1,distance,lateral:0,speed:0,sideSpeed:0,life:5,...extra})

test('the registry refuses a missing hook, a second entry, a shared or unnamed shot and bad seat fields',()=>{
  const registry=new ItemBehaviours(legacyBehaviours)
  for(const hook of hooks){
    const entry:Partial<ItemBehaviour>=weapon('bazooka')
    delete entry[hook]
    assert.throws(()=>registry.add(entry as ItemBehaviour),new RegExp('no '+hook+' hook'))
  }
  assert.throws(()=>registry.add(weapon('bazooka',{tick:1 as never})),/tick is not a hook/)
  assert.throws(()=>registry.add(weapon('bazooka',{replaces:['rocket' as never]})),/replaces unknown rocket/)
  assert.throws(()=>registry.add(weapon('bazooka',{shots:['rocket']})),/must be named bazooka\.<name>/)
  // A legacy shot kind stays the legacy prize's, on every deck.
  assert.throws(()=>registry.add(weapon('balebomb',{shots:['bale']})),/must be named/)
  assert.throws(()=>registry.add(weapon('bazooka',{charges:9})),/charges/)
  assert.throws(()=>registry.add(weapon('bazooka',{duration:0})),/duration/)
  registry.add(weapon('bazooka',{shots:['bazooka.rocket']}))
  assert.throws(()=>registry.add(weapon('bazooka')),/already registered/)
  assert.throws(()=>registry.add(weapon('homing',{shots:['bazooka.rocket']})),/must be named/)
  assert.throws(()=>registry.add(weapon('bale' as ItemKind),'legacy'),/already registered/)
})

test('a shot kind is unique across the legacy and weapon tables',()=>{
  const registry=new ItemBehaviours([])
  // A legacy entry cannot claim a weapon's shot either.
  registry.add(weapon('bazooka',{shots:['bazooka.rocket']}))
  assert.throws(()=>registry.add({...weapon('magnet' as ItemKind),shots:['bazooka.rocket']},'legacy'),/both launch bazooka\.rocket/)
})

test('today\'s eleven prizes run behind the seam with their own rules',()=>onTodaysDeck(()=>{
  for(const kind of itemKinds)for(const legacyDeck of [false,true]){
    const entry=itemBehaviours.get(kind,legacyDeck)!
    assert.equal(entry.kind,kind)
    assert.equal(entry.aimBack,kind==='bale' || kind==='tyre' || kind==='parcel')
    assert.equal(entry.guard,kind==='shield' || kind==='wool' || kind==='spring')
  }
  for(const kind of ['bale','tyre','oil','parcel'])assert.equal(itemBehaviours.forShot(kind)?.kind,kind)
  // No weapon registered: every circuit deals today's deck from today's tables.
  assert.equal(itemBehaviours.armed,false)
  for(const t of racingTracks)assert.deepEqual(new RaceItems(t,[driver()]).availableKinds,circuitDeck(t.id))
}))

// Drives one car along the course, emptying its slot after every prize.
function draws(items:RaceItems, racer:{distance:number,lateral:number}, metres:number) {
  const kinds:ItemKind[]=[]
  let seen=0
  const end=racer.distance+metres
  for(let d=racer.distance;d<end;d+=.3){
    racer.distance=d
    const ahead=items.gates.find(g=>g.kind==='crate' && g.distance>d % brekka.length)
    if(ahead)racer.lateral=ahead.lateral
    items.step(dt,go)
    for(const e of items.events)if(e.id>seen){
      seen=e.id
      if(e.kind==='pickup' && e.racer===0){
        kinds.push(items.states[0].held!)
        items.states[0].held=null
        items.states[0].rolling=0
      }
    }
  }
  return kinds
}

test('one registered weapon switches circuits to the v2 draw, with stand-ins for the rest',()=>{
  const bazooka=weapon('bazooka',{replaces:['tyre'],shots:['bazooka.rocket']})
  registered([bazooka],()=>{
    assert.equal(itemBehaviours.armed,true)
    const circuit=new RaceItems(brekka,[driver()])
    // Each column deals its weapon or today's stand-in; gatling, ride and
    // firework deal nothing until registered.
    const expected=[...new Set(deckFor('brekka').map(column=>column==='bazooka' ? 'bazooka' : standIns[column]).filter(k=>k!==null))]
    assert.deepEqual(circuit.availableKinds as readonly string[],expected)
    for(const absent of ['tyre','gatling','ride','firework','magnet','spring'])
      assert.ok(!(circuit.availableKinds as readonly string[]).includes(absent),absent)
    assert.deepEqual(reelKinds(circuit.availableKinds,undefined,0).filter(k=>k==='bazooka'),['bazooka'])
    const racer=driver(0)
    const got=draws(new RaceItems(brekka,[racer]),racer,brekka.length*3)
    assert.ok(got.length>20,String(got.length))
    for(const kind of got)assert.ok(circuit.availableKinds.includes(kind),kind)
    assert.ok(got.includes('bazooka'))
    // The Training Ground and scenic roads keep today's deck.
    const training=new RaceItems(brekka,[driver()],'club',true,false,undefined,[{distance:500,prize:'tyre'}])
    assert.deepEqual(training.availableKinds,practiceItemKinds)
    for(const scenic of tracks)assert.deepEqual(new RaceItems(scenic,[driver()]).availableKinds,practiceItemKinds)
    // The wire follows the deck.
    const rocket=shot('bazooka.rocket',0,10,{speed:60})
    assert.ok(itemBehaviours.validShot(rocket,circuit.availableKinds))
    assert.ok(!itemBehaviours.validShot({...rocket,kind:'tyre'},circuit.availableKinds))
    assert.ok(itemBehaviours.validShot({...rocket,kind:'tyre'},training.availableKinds))
    assert.ok(!itemBehaviours.validShot({...rocket,kind:'unknown'},circuit.availableKinds))
  })
  registered([bazooka,weapon('gatling',{shots:['gatling.ball']})],()=>{
    assert.ok(new RaceItems(brekka,[driver()]).availableKinds.includes('gatling'))
  })
  onTodaysDeck(()=>assert.deepEqual(new RaceItems(brekka,[driver()]).availableKinds,circuitDeck('brekka')))
})

test('a drawn weapon gets its charges and its drawn hook at the pickup',()=>{
  const drawn:number[]=[]
  registered([weapon('bazooka',{shots:['bazooka.rocket'],charges:3,spacing:.25,drawn:(_,index)=>{drawn.push(index)}})],()=>{
    const racer=driver(0)
    const items=new RaceItems(brekka,[racer])
    let charges=-1
    for(let d=0;d<brekka.length*4 && charges<0;d+=.3){
      racer.distance=d
      const ahead=items.gates.find(g=>g.kind==='crate' && g.distance>d % brekka.length)
      if(ahead)racer.lateral=ahead.lateral
      items.step(dt,go)
      if(items.states[0].held==='bazooka')charges=items.states[0].charges
      else if(items.states[0].held){items.states[0].held=null;items.states[0].rolling=0}
    }
    assert.equal(charges,3)
    assert.deepEqual(drawn,[0])
  })
})

test('charges stay held and fire no closer than the spacing',()=>{
  const fired:number[]=[]
  let time=0
  registered([weapon('bazooka',{shots:['bazooka.rocket'],charges:3,spacing:.25,use:()=>{fired.push(time)}})],()=>{
    const items=new RaceItems(brekka,[driver(160),driver(900)])
    Object.assign(items.states[0],{held:'bazooka',charges:3})
    for(let i=0;i<240;i++){time=i*dt;items.step(dt,i%2 ? go : press)}
    assert.equal(fired.length,3)
    for(let i=1;i<fired.length;i++)assert.ok(fired[i]-fired[i-1]>=.25-1e-9,String(fired))
    assert.equal(items.states[0].held,null)
    assert.equal(items.states[0].charges,0)
  })
})

test('a duration keeps the item active on one wired timer while its tick runs',()=>{
  let ticks=0
  registered([weapon('turbo',{duration:2,tick:(_,index)=>{if(index===0)ticks++}})],()=>{
    const items=new RaceItems(brekka,[driver(160),driver(900)])
    items.states[0].held='turbo'
    items.step(dt,press)
    assert.equal(items.states[0].active,'turbo')
    assert.equal(items.states[0].activeLeft,2)
    for(let i=0;i<120;i++)items.step(dt,go)
    assert.ok(Math.abs(activeFraction('turbo',items.states[0])-.5)<.01)
    assert.equal(ticks,120)
    const frame=readPowers(items)
    assert.equal(frame.states[0].activeLeft,1)
    assert.ok(validPowers(frame,2,items.gates,items.availableKinds))
    assert.ok(!validPowers({...frame,states:[{...frame.states[0],activeLeft:-1},frame.states[1]]},2,items.gates,items.availableKinds))
    const guest=new RaceItems(brekka,[driver(160),driver(900)])
    showPowers(guest,frame,[0,1])
    assert.equal(guest.states[0].activeLeft,1)
    for(let i=0;i<121;i++)items.step(dt,go)
    assert.equal(items.states[0].active,null)
    assert.ok(ticks>=240 && ticks<=241,String(ticks))
  })
})

test('a weapon bot waits out the pickup delay and the assisted cool-off',()=>{
  registered([weapon('bazooka',{shots:['bazooka.rocket'],bot:()=>true})],()=>{
    const items=new RaceItems(brekka,[driver(190),driver(160),driver(400)])
    choices(items)[1].delay=1
    items.states[1].held='bazooka'
    items.step(dt,go)
    assert.equal(items.states[1].held,'bazooka')
    for(let i=0;i<121;i++)items.step(dt,go)
    assert.equal(items.states[1].held,null)
    // A rival breathes between two items. Let that wait run out.
    for(let i=0;i<241;i++)items.step(dt,go)
    // The local driver just ahead is still recovering from a hit.
    items.states[1].held='bazooka'
    choices(items)[0].baleRest=5
    items.step(dt,go)
    assert.equal(items.states[1].held,'bazooka')
    choices(items)[0].baleRest=0
    items.step(dt,go)
    assert.equal(items.states[1].held,null)
  })
})

test('every shot steps once a tick while hooks launch and remove shots',()=>{
  const steps=new Map<ItemShot,number>()
  let victim:ItemShot|undefined
  registered([weapon('bazooka',{shots:['bazooka.rocket'],
    step:(host,s)=>{
      steps.set(s,(steps.get(s) ?? 0)+1)
      if(s===host.shots[20])return 1
      if(s===host.shots[25] && victim)host.remove(victim)
      return keepShot
    },
    collide:(host,s)=>{host.launch(shot('bazooka.rocket',s.owner,s.distance+50))},
  })],()=>{
    const items=new RaceItems(brekka,[driver(160),driver(900)])
    for(let i=0;i<32;i++)(items.shots as ItemShot[]).push(shot('bazooka.rocket',0,200+i))
    victim=items.shots[3]
    const before=[...items.shots]
    items.step(dt,go)
    for(const s of before)assert.equal(steps.get(s),s===victim ? undefined : 1)
    assert.ok(!items.shots.includes(victim) && !items.shots.includes(before[20]))
    assert.equal(items.shots.length,31)
    assert.equal(items.shots.at(-1)?.distance,270)
  })
})

test('shots carry the host serial id on the wire and guests sample by id',()=>{
  let sampled=0
  registered([weapon('bazooka',{shots:['bazooka.rocket'],
    use:(host,index)=>{host.launch(shot('bazooka.rocket',index,host.racers[index].distance+3,{speed:70}))},
    step:(_,s,step)=>{s.distance+=s.speed*step;return keepShot},
    sample:(s,a,b,mix)=>{sampled++;s.distance=a.distance+(b.distance-a.distance)*mix},
  })],()=>{
    const items=new RaceItems(brekka,[driver(160),driver(900)])
    items.states[0].held='bazooka'
    items.step(dt,press)
    items.states[0].held='bazooka'
    for(let t=0;t<=rackTime.gap;t+=dt)items.step(dt,go)
    items.step(dt,press)
    const [first,second]=items.shots
    assert.ok(first.id! >0 && second.id===first.id!+1)
    const frame=readPowers(items)
    assert.deepEqual(frame.shots.map(s=>s.id),[first.id,second.id])
    assert.ok(validPowers(frame,2,items.gates,items.availableKinds))
    for(const id of [0,-1,1.5])
      assert.ok(!validPowers({...frame,shots:[{...frame.shots[0],id}]},2,items.gates,items.availableKinds),String(id))
    const guest=new RaceItems(brekka,[driver(160),driver(900)])
    showPowers(guest,frame,[0,1])
    samplePowers(guest,frame,frame,1/24,.5)
    assert.equal(sampled,2)
  })
  // Today's shots too: two tyres of one owner and the same expiry stay apart.
  const items=new RaceItems(brekka,[driver(160),driver(900)])
  const tyre=(id:number,distance:number)=>shot('tyre',0,distance,{id,speed:40,life:2})
  ;(items.shots as ItemShot[]).push(tyre(1,0),tyre(2,0))
  const older={shots:[tyre(2,200),tyre(1,100)]} as PowerFrame
  const newer={shots:[tyre(1,110),tyre(2,210)],events:[]} as unknown as PowerFrame
  for(const s of older.shots)s.life+=1/24
  samplePowers(items,older,newer,1/24,.5)
  assert.deepEqual(items.shots.map(s=>s.distance),[105,205])
})

test('a registered weapon fires, steps, strikes and forecasts through its hooks',()=>{
  const calls:string[]=[]
  const rocket=weapon('bazooka',{shots:['bazooka.rocket'],
    use:(host,index)=>{
      calls.push('use '+index)
      const d=host.racers[index]
      host.launch(shot('bazooka.rocket',index,d.distance+2.4,{lateral:d.lateral,speed:80,life:3}))
    },
    step:(host,s,step)=>{
      s.distance+=s.speed*step
      for(let j=0;j<host.racers.length;j++)
        if(j!==s.owner && host.live(j) && Math.abs(host.racers[j].distance-s.distance)<2)return j
      return keepShot
    },
    collide:(host,s,racer)=>{calls.push('hit '+racer);host.strike(racer,s,'spin')},
    forecast:(host,index)=>host.next(index,100),
    bot:(_,index)=>{calls.push('bot '+index);return true},
  })
  registered([rocket],()=>{
    const items=new RaceItems(brekka,[driver(160),driver(190)])
    items.states[0].held='bazooka'
    assert.equal(items.targetRacer,1)
    items.step(dt,press)
    assert.deepEqual(calls,['use 0'])
    assert.equal(items.shots[0]?.kind,'bazooka.rocket')
    assert.ok(items.events.some(e=>e.kind==='use' && e.item==='bazooka'))
    for(let i=0;i<120 && items.shots.length;i++)items.step(dt,go)
    assert.deepEqual(calls,['use 0','hit 1'])
    const hit=items.events.find(e=>e.kind==='hit')!
    assert.equal(hit.item,'bazooka')
    assert.equal(hit.reaction,'spin')
    assert.equal(items.states[1].reaction?.kind,'spin')
    // A bot seat asks the weapon when to fire.
    items.states[1].held='bazooka'
    items.step(dt,go)
    assert.deepEqual(calls.slice(2),['bot 1','use 1'])
  })
})

test('a weapon strike takes its own pose, aggregates pelts and lets a guard soak or block',()=>{
  let blocks=0
  registered([
    weapon('mine',{shots:['mine.mine'],
      step:(host,s)=>Math.abs(host.racers[1].distance-s.distance)<3 ? 1 : keepShot,
      collide:(host,s,racer)=>host.strike(racer,s,'flip')}),
    weapon('gatling',{shots:['gatling.ball'],
      step:(host,s)=>Math.abs(host.racers[1].distance-s.distance)<3 ? 1 : keepShot,
      collide:(host,s,racer)=>host.strike(racer,s,'bounce',{count:4,reward:false,soak:true})}),
    weapon('shield',{guard:true,duration:5,block:(_host,_index,s)=>{blocks++;return s.kind==='mine.mine'}}),
  ],()=>{
    const flip=new RaceItems(brekka,[driver(160),driver(190)])
    ;(flip.shots as ItemShot[]).push(shot('mine.mine',0,190))
    flip.step(dt,go)
    assert.equal(flip.states[1].reaction?.pose,'endOver','on a circuit it is a flight')
    assert.notEqual(poseFor('mine','flip',false),poseFor('bazooka','flip',false))
    // Four pelts are one hit event, and the attacker earns no pass boost.
    const pelts=new RaceItems(brekka,[driver(160),driver(190)])
    ;(pelts.shots as ItemShot[]).push(shot('gatling.ball',0,190))
    pelts.step(dt,go)
    const hit=pelts.events.find(e=>e.kind==='hit')!
    assert.equal(hit.count,4)
    assert.equal(hit.item,'gatling')
    assert.equal(pelts.states[0].turbo,0)
    // A soaked pelt leaves the guard up.
    const soaked=new RaceItems(brekka,[driver(160),driver(190)])
    soaked.states[1].shield=3
    ;(soaked.shots as ItemShot[]).push(shot('gatling.ball',0,190))
    soaked.step(dt,go)
    assert.equal(soaked.events.find(e=>e.kind==='block')?.count,4)
    assert.ok(soaked.states[1].shield>2.9)
    // The guarding seat's own item takes the block over.
    const guarded=new RaceItems(brekka,[driver(160),driver(190)])
    Object.assign(guarded.states[1],{active:'shield',activeLeft:5})
    ;(guarded.shots as ItemShot[]).push(shot('mine.mine',0,190))
    guarded.step(dt,go)
    assert.equal(blocks,1)
    assert.equal(guarded.states[1].reaction,null)
    assert.ok(!guarded.events.some(e=>e.kind==='hit' || e.kind==='block'))
  })
})

// Every event the seam's own services produce must reach a LAN guest: a
// rejected event drops the whole host frame for as long as it lives.
test('every event shape the seam produces passes the guest validator',()=>{
  const pelt=(owner:number,distance:number)=>shot('gatling.ball',owner,distance)
  registered([weapon('gatling',{shots:['gatling.ball']}),weapon('mine',{shots:['mine.mine']})],()=>{
    const shapes:[string,(items:RaceItems,host:ItemHost)=>void][]=[
      ['hit with a count',(_,host)=>host.strike(1,pelt(0,190),'bounce',{count:4,reward:false})],
      ['soaked pelts on a guard',(items,host)=>{items.states[1].shield=3;host.strike(1,pelt(0,190),'bounce',{count:4,reward:false,soak:true})}],
      ['pelts on an immune car',(items,host)=>{items.states[1].immune=1;host.strike(1,pelt(0,190),'bounce',{count:4})}],
      ['pelts past the cap',(_,host)=>host.strike(1,pelt(0,190),'spin',{count:13})],
      ['a blast with a radius',(_,host)=>{host.event('blast',1,'mine',190,0).radius=5}],
      ['a blast with an owner',(_,host)=>{host.event('blast',1,'mine',190,0,0).radius=5}],
      ['a blast without a radius',(_,host)=>{host.event('blast',1,'mine',190,0,0)}],
      ['a blast past the wire radius',(_,host)=>{host.event('blast',1,'mine',190,0,0).radius=25}],
      ['a use',(_,host)=>{host.event('use',0,'gatling')}],
      ['a launch and its warning',(_,host)=>{const s=pelt(0,170);host.launch(s);host.alert(s,1)}],
    ]
    for(const [label,make] of shapes){
      const items=new RaceItems(brekka,[driver(160),driver(190)])
      make(items,(items as unknown as {host:ItemHost}).host)
      assert.ok(items.events.length>0,label)
      const frame=readPowers(items)
      assert.ok(validPowers(frame,2,items.gates,items.availableKinds),label+': '+JSON.stringify(frame.events))
      // The guest shows what the host shows.
      const guest=new RaceItems(brekka,[driver(160),driver(190)])
      showPowers(guest,frame,[0,1])
      assert.deepEqual(guest.events.map(e=>[e.kind,e.count,e.owner]),items.events.map(e=>[e.kind,e.count,e.owner]),label)
    }
  })
})

test('host services: boost, guard, roll, per-race memory and the cool-off',()=>{
  const seen:unknown[]=[]
  registered([weapon('turbo',{use:(host,index)=>{
    host.boost(index,3)
    host.guard(index,2)
    seen.push(host.roll(),host.memory('turbo',()=>({uses:0})),host.coolingOff(index))
  }})],()=>{
    const run=()=>{
      const items=new RaceItems(brekka,[driver(160),driver(900)])
      items.states[0].held='turbo'
      items.step(dt,press)
      return items
    }
    const a=run()
    assert.ok(a.states[0].turbo>2.99)
    assert.equal(a.turboDuration,3)
    assert.equal(a.states[0].shield,2)
    run()
    // Seeded rolls repeat per race; memory is per race.
    assert.equal(seen[0],seen[3])
    assert.ok((seen[0] as number)>=0 && (seen[0] as number)<1)
    assert.notEqual(seen[1],seen[4])
    assert.equal(seen[2],false)
  })
  assert.equal(spendShot,-2)
})

test('a kind both rosters name is the weapon on circuits and today\'s prize in Training',()=>{
  const art='<circle cx="50" cy="50" r="9"/>'
  const before=onTodaysDeck(()=>[itemHint('wave'),itemHint('wave',true),powerIcon('wave'),powerIcon('wave',true)])
  onRoster([],[{kind:'wave',icon:art,color:0x123456}],()=>{
    // A show alone changes nothing.
    assert.equal(powerIcon('wave'),before[2])
    registered([weapon('wave',{replaces:['wave']})],()=>{
      assert.equal(itemName('wave'),weaponName('wave'))
      assert.equal(itemHint('wave'),weaponHint('wave'))
      assert.notEqual(itemHint('wave'),before[0])
      assert.equal(itemHint('wave',true),before[1])
      assert.ok(powerIcon('wave').includes(art))
      assert.equal(powerIcon('wave',true),before[3])
    })
  })
})

// Weapon and show modules load before RaceItems and TrackPowers exist.
test('the seam and every roster module import only types from the race and the scene',()=>{
  const shared=/from '\.\/(race-items|track-powers|item-behaviours|item-show)'/
  const roster=(path:string)=>readFileSync(new URL('../src/'+path,import.meta.url),'utf8')
    .split('---- The roster')[1].split('\n').filter(line=>!line.trimStart().startsWith('//'))
    .join('\n').match(/from '\.\/[\w-]+'/g)?.map(m=>m.slice(8,-1)+'.ts') ?? []
  const modules=['item-seam.ts','item-legacy.ts',...roster('item-behaviours.ts'),...roster('item-show.ts')]
  for(const path of modules){
    for(const line of readFileSync(new URL('../src/'+path,import.meta.url),'utf8').split('\n'))
      if(shared.test(line))assert.match(line,/^import type |^export type /,path+': '+line)
  }
})

test('every vehicle has a mount anchor from its body box',()=>{
  for(const car of cars){
    const fit=mountFor(car.id)
    for(const value of [fit.height,fit.z,fit.halfSpan,...fit.tail])assert.ok(Number.isFinite(value),car.id)
    assert.ok(fit.height>.2 && fit.height<3.5,car.id)
    assert.ok(fit.halfSpan>.3 && fit.halfSpan<1.3,car.id)
    // The hitch sits behind the body.
    assert.ok(fit.tail[2]>1,car.id)
    assert.equal(!!fit.rider,exposedSeat(car.id) && !car.id.startsWith('massey'),car.id)
    assert.equal(mountFor(car.id),fit)
  }
})
