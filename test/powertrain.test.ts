import test from 'node:test'
import assert from 'node:assert/strict'
import { engineSpec } from '../src/audio'
import { cars, isTractor, makeTune } from '../src/cars'
import { strikePCM, type Material } from '../src/material-audio'
import { EventCursor, RaceFoley } from '../src/racing-foley'
import { Race } from '../src/race'
import { racingTracks, tracks } from '../src/tracks'
import { itemTime } from '../src/race-items'
import { Induction } from '../src/induction'
import { EngineDriver } from '../src/engine-driver'
import { engineLoop } from '../src/engine-loops'
import type { Car, Drive } from '../src/types'
import type { ItemEvent } from '../src/race-items'

test('the offline fallback precomputes seamless, distinct stereo loops from the engine', () => {
  for (const id of ['cx30','massey','motorbike','sled'] as const) {
    const layers=[]
    for(const input of [0,.25,.5,.75,1]) {
      const {rate,size,channels:[left,right]}=engineLoop(id,input)
      assert.equal(left.length,size)
      assert.ok(size/rate>.5)
      assert.notDeepEqual(left,right)
      assert.ok(left.every(Number.isFinite) && right.every(Number.isFinite))
      for (const pcm of [left,right]) {
        let diff=0
        for(let i=1;i<size;i++) diff=Math.max(diff,Math.abs(pcm[i]-pcm[i-1]))
        assert.ok(Math.abs(pcm[0]-pcm[size-1])<=diff,`${id} loop seam`)
        assert.ok(pcm.some(v=>Math.abs(v)>.02),id+' '+input)
      }
      layers.push(left[0])
    }
    assert.equal(new Set(layers).size,5)
  }
})

test('impact materials have different envelopes, two quiet endpoints and unclipped peaks', () => {
  const materials:Material[]=['cog','rail','lever','tyre','panel','timber','hay','exhaust']
  const lengths=new Set<number>()
  for(const kind of materials) {
    const pcm=strikePCM(kind)
    lengths.add(pcm.length)
    assert.ok(pcm[0]===0 && pcm.at(-1)===0,kind)
    const peak=pcm.reduce((k,x)=>Math.max(k,Math.abs(x)),0)
    assert.ok(peak>.15 && peak<1,kind)
    assert.deepEqual(pcm,strikePCM(kind))
  }
  assert.equal(lengths.size, materials.length)
})

test('repeated network snapshots never replay an old cue, and a new race can reuse its IDs', () => {
  const event = (id:number, age=0):ItemEvent => ({
    id, age, kind:'warning', item:'bale', racer:0, distance:35, lateral:-1,
  })
  const cursor=new EventCursor()
  assert.ok(cursor.take(event(1)))
  assert.equal(cursor.take(event(1,.19)), false)
  assert.equal(cursor.take(event(3,.6)), false)
  assert.equal(cursor.take(event(2)), false)
  assert.equal(cursor.take(event(3)), false)
  assert.ok(cursor.take(event(4)))
  assert.ok(new EventCursor().take(event(1)))
})

function cueRig(id:Car['id']='cx30',live?:Race) {
  const car=cars.find(c=>c.id===id)!
  const race=live??new Race(tracks.find(t=>t.id==='brekka')!,car,makeTune(car),false,'club')
  if(!live){race.countdown=0;race.time=1}
  const out={} as AudioNode, heard:AudioNode[]=[]
  const notes:{pitch:number,pan:number}[]=[], duck:number[]=[], impacts:Material[]=[]
  const sides:number[]=[], musicDucks:number[]=[], layered:{kind:string,intensity:number}[]=[]
  const envelope:{value:number,at:number}[]=[]
  const bed={
    cancelAndHoldAtTime(t:number) {
      while (envelope.length && envelope.at(-1)!.at>=t) envelope.pop()
    },
    setTargetAtTime(value:number,at:number) { envelope.push({value,at}) },
  } as unknown as AudioParam
  const clips:string[]=[], flame:number[]=[], calls:{clip:string,pan:number,rate:number}[]=[]
  const foley=new RaceFoley({
    valley:{play(to,_t,clip,_gain,pan=0,rate=1) { heard.push(to); calls.push({clip,pan,rate}) }},
    drive:{
      play(to,_t,clip) { heard.push(to); clips.push(clip) },
      hold:()=>({level(value) { if(value!==(flame.at(-1)??0)) flame.push(value) }, pitch() {}, stop() {}}),
    },
    glass:{} as PeriodicWave, reed:{} as PeriodicWave,
    hits:{play(_out,_t,kind,_gain,pan=0) {impacts.push(kind); sides.push(pan)}},
    duck:t=>duck.push(t),
    duckMusic:(_t,depth)=>musicDucks.push(depth),
    burst() {},
    note(to,_t,_voice,pitch,_duration,_level,pan=0) { heard.push(to); notes.push({pitch,pan}) },
  },out,race,true,false,false,bed,engineSpec(id),(_t,kind,intensity)=>layered.push({kind,intensity}))
  const emit=(at:number,kind:ItemEvent['kind'],extras:Partial<ItemEvent>={})=>{
    race.items.events.push({id:race.items.events.length+1,racer:0,item:'bale',kind,
      distance:race.player.distance,lateral:race.player.lateral,age:0,...extras})
    foley.update(at,1/60)
  }
  return {race,foley,notes,impacts,sides,envelope,duck,musicDucks,layered,emit,out,heard,clips,flame,calls}
}

test('the bar is struck three times, the horn blows at green, and the last lap has the bell',()=>{
  const {race,foley,calls,notes}=cueRig()
  race.time=0
  for(let t=0;t<4.2;t+=1/30) {
    race.countdown=Math.max(0,3.99-t)
    if(t>=3.99) race.time=t-3.99
    foley.update(t,1/30)
  }
  assert.deepEqual(calls.map(c=>c.clip).slice(-4),['count','count','count','go'])
  assert.ok(calls.at(-2)!.rate>calls.at(-3)!.rate)
  calls.length=0
  for(let lap=1;lap<race.track.laps;lap++) {race.lapTimes.push(60); foley.update(10+lap,1/60); foley.update(10.1+lap,1/60)}
  assert.deepEqual(calls.map(c=>c.clip),[...Array(race.track.laps-2).fill('lap'),'bell'])
  assert.equal(notes.length,0)
})

test('a drift tap overlapping a ramp jump cannot double either axle contact',()=>{
  const {race,foley,impacts,notes}=cueRig()
  race.hop=.4
  foley.update(1,1/60,true)
  foley.update(1.1,1/60)
  race.hop=0
  foley.update(1.2,1/60)
  assert.deepEqual([impacts,notes],[[],[]])
  race.hop=.5
  foley.update(2,1/60)
  race.hop=0
  foley.update(2.2,1/60)
  assert.deepEqual(impacts,['lever','tyre','tyre','lever'])
})

test('a successful pad hop sounds one rising pair across repeated frames, then rearms',()=>{
  const {race,foley,notes}=cueRig()
  const flash=(t:number,value:number)=>{
    race.padHop!.flash=value
    foley.update(t,1/60)
  }
  flash(1,0)
  flash(2,1)
  flash(2.11,.84)
  flash(2.41,.31)
  assert.deepEqual(notes.map(n=>n.pitch),[587.33,784])
  flash(3,0)
  flash(5,.87)
  assert.deepEqual(notes.map(n=>n.pitch),[587.33,784,587.33,784])
})

test('a pickup right after a hit keeps the deeper dip and lets the engine back once', () => {
  const {emit,envelope}=cueRig('motorbike')
  emit(1,'hit')
  const initial=envelope[0].value
  emit(1.15,'pickup')
  assert.ok(initial<.5)
  assert.equal(envelope.at(-2)?.value,initial)
  assert.equal(envelope.at(-1)?.value,1)
  assert.ok(envelope.at(-1)!.at>1.33)
})

test('in the split glass a prize rings on its own side only, once, and a shot on its way for neither',()=>{
  for(const target of [0,1]){
    const first=new Race(racingTracks[0],cars[0],makeTune(cars[0]),false,'club',0,false,cars.slice(1,12))
    const second=first.addLocalDriver(makeTune(cars[1]))
    first.countdown=second.countdown=0
    first.time=second.time=1
    const top=cueRig(first.player.car.id,first)
    first.items.states[target].warning=1
    top.emit(1,'warning',{racer:target,lateral:6})
    assert.deepEqual([top.duck,top.notes],[[],[]])
    top.emit(1.5,'pickup',{racer:target})
    top.foley.update(1.52,1/60)
    assert.equal(top.notes.length,target?0:2)
  }
})

test('the shared bell excludes AI, network rivals and protected split drivers',()=>{
  const {race,emit,duck}=cueRig()
  race.items.states[1].warning=1
  emit(1,'warning',{racer:1})
  race.bindNetworkItems(race.items,0)
  emit(2,'warning',{racer:1})
  assert.deepEqual(duck,[])

  const first=new Race(racingTracks[0],cars[0],makeTune(cars[0]),false,'club',0,false,cars.slice(1,12))
  const second=first.addLocalDriver(makeTune(cars[1]))
  first.countdown=second.countdown=0
  first.time=second.time=1
  const top=cueRig(first.player.car.id,first)
  first.items.states[2].warning=1
  top.emit(1,'warning',{racer:2})
  second.items.player.warning=1
  second.items.player.shield=.2
  top.emit(2,'warning',{racer:1})
  second.items.player.shield=0
  second.items.player.immune=.2
  top.emit(3,'warning',{racer:1})
  second.items.player.immune=0
  top.emit(4,'pickup',{racer:1})
  assert.deepEqual(top.duck,[])
  assert.deepEqual(top.notes,[])
})

// A shot on its way is shown on the road. A sound that warns and warns again
// was half of what made the races a siren.
test('a shot on its way makes no sound, however long it flies', () => {
  const {race,emit,duck,foley,notes,impacts}=cueRig()
  const shot={owner:1,target:0,kind:'bale' as const,distance:0,lateral:1,speed:12,sideSpeed:0,life:.7}
  race.items.shots.push(shot)
  race.items.player.warning=.6
  emit(1,'warning',{age:.58})
  foley.update(1.1,1/60)
  emit(2,'warning',{age:.1,item:'tyre'})
  assert.deepEqual([duck,notes,impacts],[[],[],[]])
})

test('the local throw gets feedback even when a distant collision between two rivals is inaudible', () => {
  const {emit,impacts,notes}=cueRig()
  emit(1,'hit',{racer:2,owner:1,distance:240})
  assert.deepEqual(impacts,[])
  emit(2,'hit',{racer:2,owner:0,distance:240})
  assert.deepEqual(impacts,['cog'])
  assert.ok(notes[1].pitch>notes[0].pitch)
  emit(3,'block',{racer:2,owner:0,distance:240})
  assert.deepEqual(impacts,['cog','rail'])
  assert.ok(notes[3].pitch<notes[2].pitch)
})

test('missing the pedal clicks once and stays quiet while corner help waits',()=>{
  const {race,foley,impacts}=cueRig()
  race.driftExit={stage:'catch',tier:1,fill:1}
  foley.update(1,1/60)
  foley.update(1.1,1/60)
  race.driftExit={stage:'banked',tier:1,fill:1}
  foley.update(1.2,1/60)
  foley.update(1.3,1/60)
  assert.deepEqual(impacts,['lever'])
})

test('each unlocked drift tier is heard once, followed by a single mini turbo release', () => {
  const {race,foley,notes,impacts,clips}=cueRig()
  for(const tier of [1,2,3] as const) {
    race.driftTier=tier
    foley.update(tier,1/60)
    foley.update(tier+.1,1/60)
  }
  assert.deepEqual(clips.filter(c=>c.startsWith('spark')),['spark1','spark2','spark3'])
  race.miniTurbo=1
  race.miniTurboTier=3
  race.player.boost=true
  foley.update(4,1/60)
  foley.update(4.1,1/60)
  assert.deepEqual(impacts,['lever','lever','lever','lever'])
})

test('the bottle blows once, burns while it pushes and goes out with one bang, however the pedal is trimmed', () => {
  for (const fps of [30,60,120]) {
    const {race,foley,clips,flame,musicDucks}=cueRig()
    race.player.speed=40
    // The assist closes the valve for a frame now and then.
    for(let i=0;i<fps;i++) {
      race.player.boost=i%5!==2
      foley.update(i/fps,1/fps)
    }
    assert.deepEqual(clips,['ignite'],fps+' fps')
    assert.ok(flame.at(-1)!>.45 || flame.at(-2)!>.45)
    // The bang, and after .7 seconds of gas the first step.
    assert.equal(musicDucks.length,2)
    race.player.boost=false
    for(let i=fps;i<2*fps;i++) foley.update(i/fps,1/fps)
    assert.deepEqual(clips,['ignite','flameout'])
    assert.equal(flame.at(-1),0)
  }
})

test('a pad and a burst burn softer than the bottle, and each tier launches with its own strip', () => {
  const push=(set:(race:Race)=>void) => {
    const {race,foley,clips,flame}=cueRig()
    race.player.speed=40
    race.player.boost=true
    set(race)
    foley.update(1,1/60)
    return {clips,flame:flame.at(-1)!}
  }
  const bottle=push(()=>{}), pad=push(race=>{race.items.player.pad=.5})
  assert.ok(pad.flame<bottle.flame && pad.flame>0)
  assert.deepEqual(pad.clips,[])
  for(const tier of [1,2,3]) {
    const burst=push(race=>{race.miniTurbo=.5;race.miniTurboTier=tier})
    assert.deepEqual(burst.clips,['launch'+tier])
    assert.ok(burst.flame<bottle.flame && burst.flame>0)
  }
})

test('assisted throttle trimming cannot ratchet the nitro valve and diesel compressor on and off', () => {
  for (const id of ['cx30','massey','motorbike'] as const) for(const fps of [30,60,120]) {
    const {race,foley,impacts}=cueRig(id)
    const intake=Induction.for(race)
    race.player.speed=42
    race.rpm=6150
    let kicks=0,vents=0
    const frame=(i:number,boost:boolean,throttle:number)=>{
      race.player.boost=boost
      race.throttle=throttle
      foley.update(i/fps,1/fps)
      intake?.update(race,1/fps,foley.bottleOpen)
      if(intake?.kick) kicks++
      if(intake?.vent) vents++
      assert.equal(race.player.boost,boost)
    }
    for(let i=0;i<2*fps;i++) frame(i,i%3!==1,i%3===1?.21:1)
    assert.equal(foley.bottleOpen,true)
    assert.deepEqual(impacts,['lever'])
    assert.equal(kicks,intake?1:0)
    assert.equal(vents,0)
    for(let i=2*fps;i<3*fps;i++) frame(i,false,1)
    assert.equal(foley.bottleOpen,false)
    assert.equal(vents,intake?1:0)
    frame(3*fps,true,1)
    assert.deepEqual(impacts,['lever','lever'])
    assert.equal(kicks,intake?2:0)
  }
})

test('a manual shift cuts the engine until the clutch actually engages, including Toggi', () => {
  for (const id of ['cx30','toggi','massey'] as const) for (const clutch of [0,1]) {
    const car = cars.find(c => c.id === id)!
    const race = new Race(tracks.find(t => t.id === 'airport')!,car,makeTune(car),true,'club',1)
    race.countdown = 0
    race.player.speed = 10
    const {foley,impacts} = cueRig(id,race)
    const intake = Induction.for(race), engine = new EngineDriver(race)
    const dt = 1/120
    for (let frame=0;frame<40;frame++) {
      race.step(dt,{steer:0, throttle:1, brake:0, clutch:frame === 0 ? clutch : 0,
        handbrake:false, boost:false, shiftDown:false, shiftUp:frame === 0, reset:false})
      foley.update(frame*dt,dt)
      intake?.update(race,dt)
      engine.update(race,dt,intake?.cut ?? foley.cut,false)
      assert.equal(engine.cut, Number(frame*dt < (clutch ? .055 : .26)), id+' frame '+frame)
      if (frame === (clutch ? 7 : 32)) assert.equal(engine.pedal,1.15,id+' catches')
    }
    assert.equal(impacts.filter(hit => hit === 'lever').length, intake ? 0 : 1, id)
  }
})

test('live automatic upshifts cut then restore power and the boosted engine vents once on lift', () => {
  for (const car of cars.filter(isTractor)) {
    const airfield=tracks.find(t=>t.id==='airport')!
    const {race,foley,impacts}=cueRig(car.id,new Race(airfield,car,makeTune(car),false,'club',1))
    const intake = Induction.for(race)!
    const input: Drive = {steer:0, throttle:1, brake:0, clutch:0, handbrake:false, boost:false,
      shiftDown:false, shiftUp:false, reset:false}
    let shifts = 0, kicks = 0, vents = 0
    for (let i = 0; i < 1200; i++) {
      input.boost = i >= 600 && i < 1000
      input.throttle = i < 1000 ? 1 : 0
      race.step(1 / 120, input)
      if (i % 2 === 0) continue
      // Delivery pauses during a shift. The held valve, as in the live mix,
      // still opens and vents only once for the entire press.
      foley.update(i / 120, 1 / 60)
      intake.update(race, 1 / 60, foley.bottleOpen)
      if (intake.shift > 0) {
        shifts++
        assert.equal(intake.cut, 1)
      }
      if (intake.kick) kicks++
      if (intake.vent) vents++
      assert.ok(Number.isFinite(intake.pressure) && intake.pressure >= 0 && intake.pressure <= 1)
    }
    assert.ok(shifts >= 4, car.id)
    assert.equal(impacts.filter(hit=>hit==='lever').length,1,car.id)
    assert.equal(kicks, 1)
    assert.equal(vents, 1)
    assert.equal(intake.cut, 0)
  }
})

test('long assist interruptions leave one audible attack per press and stop airflow during the gaps', () => {
  for (const id of ['cx30','massey','motorbike'] as const) {
    const {race,foley,impacts}=cueRig(id)
    const intake=Induction.for(race)
    let kicks=0
    race.player.speed=43
    race.rpm=5400
    race.throttle=1
    for(let n=0;n<240;n++) {
      race.boostRequested=n<145 || n>=180
      race.player.boost=race.boostRequested && n>=9 && (n<48 || n>=112)
      foley.update(n/60,1/60)
      intake?.update(race,1/60,foley.bottleOpen)
      if (intake?.kick) kicks++
      if(n===100) {
        assert.ok(foley.bottleOpen)
        assert.equal(foley.flowing,false)
      }
    }
    assert.deepEqual(impacts,['lever','lever'])
    assert.equal(kicks,intake?2:0)
  }
})

test('a sustained scrape plays once and a new contact uses the right material and side', () => {
  for(const [kind,material] of [['car','panel'],['steel','rail'],['fence','timber']] as const) {
    const {race,foley,notes,impacts,sides,envelope}=cueRig()
    race.impactKind=kind
    race.impactSide=-1
    race.impact=.7
    foley.update(1,1/60)
    const count=impacts.length
    assert.ok(count>1 && impacts.every(sample=>sample===material || sample==='lever'))
    assert.ok(sides[0]<0)
    assert.equal(notes.length,0,'a crash has no tone in it')
    assert.ok(envelope[0].value<1)
    assert.equal(envelope.at(-1)!.value,1)
    foley.update(1.2,1/60)
    assert.equal(impacts.length,count)
    race.impact=0
    foley.update(1.3,1/60)
    race.impactKind='steel'
    race.impactSide=1
    race.impact=.7
    const before=sides.length
    foley.update(1.4,1/60)
    assert.equal(impacts.at(-1),'rail')
    assert.ok(sides[before]>0)
  }
})

test('a delayed bottle press gets one dry detent and no false charge or music duck', () => {
  for (const id of ['cx30','massey','motorbike'] as const) for(const hz of [30,60,120]) {
    const {race,foley,impacts,notes,duck,envelope}=cueRig(id)
    // Stay below the free-flying stone tick threshold on a clear lane.
    race.player.speed=7
    race.nitro=.8
    race.boostRequested=true
    const frame=(i:number)=>foley.update(i/hz,1/hz)
    for(let i=0;i<hz;i++) {
      frame(i)
      assert.equal(foley.bottleOpen,false)
      assert.equal(foley.flowing,false)
      assert.equal(impacts.length,(i+1)/hz>=.19?1:0)
    }
    assert.deepEqual(notes,[],'a dry click has no note')
    assert.deepEqual(duck,[])
    assert.deepEqual(envelope,[])
    race.player.boost=true
    frame(hz)
    assert.ok(foley.bottleOpen)
    race.player.boost=false
    for(let i=hz+1;i<hz*2;i++)frame(i)
    assert.deepEqual(impacts,['lever','lever'])
    race.boostRequested=false
    frame(hz*2)
    race.boostRequested=true
    for(let i=hz*2+1;i<hz*3;i++)frame(i)
    assert.equal(impacts.length,3,'and one more for the next press')
  }
})

test('countdown, empty bottle and a nonmanual boost do not queue a pending sound', () => {
  for (const reason of ['countdown','pad','turbo','mini','empty','finish','released']) {
    const {race,foley,notes}=cueRig()
    race.boostRequested=reason!=='released'
    race.nitro=reason==='empty'?0:.98
    if(reason==='countdown')race.countdown=1
    if(reason==='finish')race.player.finished=125
    if(reason==='pad'||reason==='turbo')race.items.player[reason]=.5
    if(reason==='mini')race.miniTurbo=.5
    for(let i=0;i<40;i++)foley.update(i/60,1/60)
    assert.equal(notes.some(n=>n.pitch===462),false,reason)
    assert.equal(foley.bottleOpen,false,reason)
  }
})

test('magnet cogs accelerate to centre without a rising note', () => {
  const {emit,impacts,notes}=cueRig()
  emit(2,'use',{item:'magnet'})
  assert.equal(impacts.filter(x=>x==='cog').length,4)
  assert.equal(notes.length,0)
})

test('entering tall grass brushes once, suppresses flying gravel and rearms off the verge', () => {
  const {race,foley,impacts,notes}=cueRig()
  race.player.speed=40
  for(let i=0;i<90;i++){
    race.grass=i%2?.22:.99
    foley.update(i/60,1/60)
  }
  assert.deepEqual(impacts,['hay'])
  assert.equal(notes.length,0)
  race.grass=0
  foley.update(2,1/60)
  race.grass=.9
  foley.update(2.1,1/60)
  assert.deepEqual(impacts,['hay','hay'])
})

test('the CX-3, Lancer and two Legacy motors have different firing rates at high load', () => {
  const ids=['cx3','lancer','legacy01','legacy03'] as const
  const rates=ids.map(id=>engineSpec(id).rate).sort()
  for(let i=1;i<rates.length;i++)assert(rates[i]/rates[i-1]>1.045)
})

test('a hard crash ducks the music by its force and a glancing touch leaves it', () => {
  const {race,foley,impacts,musicDucks,layered}=cueRig()
  race.impact=.07
  foley.update(1,1/60)
  assert.ok(impacts.length>0,'the glancing touch still sounds')
  assert.equal(musicDucks.length,0)
  assert.equal(layered.length,0)
  race.impact=.97
  foley.update(1.5,1/60)
  assert.equal(musicDucks.length,1)
  assert.ok(Math.abs(musicDucks[0]-5*Math.sqrt(.97))<1e-9)
  assert.equal(layered.length,1)
  assert.equal(layered[0].kind,'crash')
  assert.ok(layered[0].intensity>.9,'a full-force car crash takes the heavy recipe')
})

test('a side tap has body noise but reserves the heavy recipe for high energy', () => {
  const {race,foley,impacts,layered}=cueRig()
  race.impactKind='car'
  race.impact=.5
  foley.update(1,1/60)
  assert.ok(impacts.includes('panel'))
  assert.ok(layered[0].intensity > .1 && layered[0].intensity < .55)
})

test('an item hit keeps its own cue and never borrows the layered crash', () => {
  const {emit,impacts,layered}=cueRig()
  emit(1,'hit',{item:'tyre'})
  emit(2,'hit',{item:'bale'})
  assert.ok(impacts.includes('tyre') && impacts.includes('hay'))
  assert.equal(layered.length,0)
})

test('a prize is two soft notes rising a fourth, and the reveal is a thump without a tune',()=>{
  const {emit,notes,impacts}=cueRig()
  emit(1,'pickup')
  assert.deepEqual(notes.map(n=>n.pitch),[587.33,784])
  for(const item of ['turbo','wave'] as const){
    const before=notes.length, knocks=impacts.length
    emit(item==='turbo'?2.5:4,'reveal',{item})
    assert.ok(notes.slice(before).every(n=>n.pitch<250),'no chord over the engine')
    assert.ok(impacts.slice(knocks).filter(k=>k==='lever').length>=1,'a ka-chunk')
  }
})

test('the second driver hears pads, mud, contacts and their throw on the right without a second crash',()=>{
  const first=new Race(racingTracks[0],cars[0],makeTune(cars[0]),false,'club',0,false,cars.slice(1,12))
  const second=first.addLocalDriver(makeTune(cars[1]))
  first.countdown=second.countdown=0
  first.time=second.time=1
  const top=cueRig(first.player.car.id,first), bottom=cueRig(second.player.car.id,second)
  top.foley.partner=bottom.foley
  second.player.distance=500
  for(const [i,kind] of (['pad','mud','hit','block'] as const).entries()) {
    top.heard.length=0
    top.emit(i+1,kind,{racer:kind==='block' ? 2 : 1,owner:kind==='block' ? 1 : 2,distance:kind==='block' ? 600 : 500})
    assert.ok(top.heard.length>0 && top.heard.every(gate=>gate===bottom.out),kind)
    assert.ok(bottom.envelope.some(e=>e.at===i+1 && e.value<1),'seat two must duck its own motor')
    assert.equal(top.foley.softenTyresUntil,i+1+.22)
    assert.equal(bottom.foley.softenTyresUntil,i+1+.22)
    if(kind==='hit') {
      second.impact=.9
      bottom.foley.update(i+1,1/60)
      assert.equal(bottom.layered.length,0)
    }
  }
})

test('a hot launch is heavier than a plain one, never a chirp',()=>{
  const shot=(heat?:1|2|3)=>{
    const {emit,notes}=cueRig()
    emit(1,'use',{item:'bazooka',...heat ? {heat} : {}})
    return notes.map(n=>n.pitch)
  }
  const plain=shot()
  assert.ok(plain.length)
  for(const heat of [1,2,3] as const){
    const hot=shot(heat)
    assert.ok(hot.length>plain.length)
    assert.ok(hot.every(p=>p<250),hot.join())
  }
})
