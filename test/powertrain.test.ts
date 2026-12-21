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
  const musicDucks:number[]=[], layered:{kind:string,intensity:number}[]=[]
  const envelope:{value:number,at:number}[]=[]
  const bed={
    cancelAndHoldAtTime(t:number) {
      while (envelope.length && envelope.at(-1)!.at>=t) envelope.pop()
    },
    setTargetAtTime(value:number,at:number) { envelope.push({value,at}) },
  } as unknown as AudioParam
  const foley=new RaceFoley({
    glass:{} as PeriodicWave, reed:{} as PeriodicWave,
    hits:{play(_out,_t,kind) {impacts.push(kind)}},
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
  return {race,foley,notes,impacts,envelope,duck,musicDucks,layered,emit,out,heard}
}

test('Brekka rings once per newly filled peg, with a distinct pitch for each side',()=>{
  const car=cars.find(c=>c.id==='cx30')!
  const race=new Race(racingTracks.find(t=>t.id==='brekka')!,car,makeTune(car),false,'rookie')
  race.countdown=0
  race.time=1
  const {foley,notes}=cueRig(car.id,race)
  const bell=race.bell!
  const frame=(t:number)=>foley.update(t,1/12)
  Object.assign(bell,{side:1,result:'miss'})
  frame(1)
  assert.equal(notes.length,0)
  Object.assign(bell,{lap:1,result:'caught',mask:2,resultAge:.075})
  frame(2)
  frame(2.01)
  assert.equal(notes.length,3)
  assert.ok(notes.every(n=>n.pan>0))
  const rebuilt=cueRig(car.id,race)
  rebuilt.foley.update(2.02,1/60)
  assert.equal(rebuilt.notes.length,0)
  Object.assign(bell,{lap:2,side:-1,mask:3})
  frame(3)
  assert.equal(notes.length,6)
  assert.ok(notes[3].pitch<notes[0].pitch && notes.slice(3).every(n=>n.pan<0))
  // A late audio update may see the new peg after the catch has passed.
  bell.resultAge=.5
  rebuilt.foley.update(3.5,1/60)
  assert.equal(rebuilt.notes.length,0)
  bell.result='repeat'
  frame(3.6)
  assert.equal(notes.length,6)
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
  assert.deepEqual(notes.map(n=>n.pitch),[784,1318.51])
  flash(3,0)
  flash(5,.87)
  assert.deepEqual(notes.map(n=>n.pitch),[784,1318.51,784,1318.51])
})

test('overlapping pickup extends a warning dip without muting the score twice', () => {
  const {race,emit,envelope,duck,notes}=cueRig('motorbike')
  race.items.shots.push({owner:1,target:0,kind:'bale',distance:0,lateral:race.player.lateral+2,
    speed:12,sideSpeed:0,life:1})
  emit(1,'warning')
  assert.ok(notes.length && notes.every(n=>n.pan>0))
  const initial=envelope[0].value
  emit(1.15,'pickup')
  assert.deepEqual(duck,[1])
  assert.ok(initial<.5)
  assert.equal(envelope.at(-2)?.value,initial)
  assert.deepEqual(envelope.at(-1),{value:1,at:1.15+itemTime.rolling})
})

test('a local split warning rings on the right side and a fourth lower for seat two and survives the audio handover once',()=>{
  for(const target of [0,1]){
    const first=new Race(racingTracks[0],cars[0],makeTune(cars[0]),false,'club',0,false,cars.slice(1,12))
    const second=first.addLocalDriver(makeTune(cars[1]))
    first.countdown=second.countdown=0
    first.time=second.time=1
    const top=cueRig(first.player.car.id,first)
    const warn=(t:number,racer:number)=>{
      first.items.states[racer].warning=1
      top.emit(t,'warning',{racer,lateral:6})
    }
    warn(1,target)
    assert.deepEqual(top.duck,[1])
    warn(1.01,target)
    assert.deepEqual(top.duck,[1])
    const pitch = target ? 2 ** (-5/12) : 1, pan = target ? .35 : -.35
    assert.deepEqual(top.notes.filter(n=>n.pitch===987.77*pitch || n.pitch===739.99*pitch),
      [{pitch:987.77*pitch,pan},{pitch:739.99*pitch,pan}])
    warn(1.02,1-target)
    assert.deepEqual(top.duck,[1,1.02],'a warning on one seat must not block the other seat')
    // The new mix sees the same IDs with the racers swapped.
    first.player.finished=1.36
    second.items.events.push(...first.items.events.map(e=>({...e,racer:1-e.racer})))
    const bottom=cueRig(second.player.car.id,second)
    bottom.foley.update(1.36,1/60)
    bottom.emit(1.38,'warning')
    assert.deepEqual(bottom.duck,[])
    bottom.emit(1.43,'warning')
    assert.deepEqual(bottom.duck,[1.43])
    bottom.emit(2,'warning',{racer:1})
    assert.deepEqual(bottom.duck,[1.43])
    // A rebuilt bus must not replay the same warning after the cooldown.
    const rebuilt=cueRig(second.player.car.id,second)
    rebuilt.foley.update(2.1,1/60)
    assert.deepEqual(rebuilt.duck,[])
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

test('a delayed warning is still heard once when a live shot is approaching the local driver', () => {
  const {race,emit,duck,foley}=cueRig()
  const shot={owner:1,target:0,kind:'bale' as const,distance:0,lateral:1,speed:12,sideSpeed:0,life:.7}
  race.items.shots.push(shot)
  race.items.player.warning=.6
  emit(1,'warning',{age:.58})
  foley.update(1.1,1/60)
  assert.deepEqual(duck,[1])
  emit(2,'warning',{age:.6,item:'tyre'})
  emit(3,'warning',{age:itemTime.warning})
  shot.target=2
  emit(4,'warning',{age:.35})
  shot.target=0
  shot.life=0
  emit(5,'warning',{age:.42})
  shot.life=.4
  race.items.player.warning=0
  emit(6,'warning',{age:.42})
  race.items.player.warning=.3
  race.items.shots.length=0
  emit(7,'warning',{age:.42})
  assert.deepEqual(duck,[1])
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
  const {race,foley,notes,impacts}=cueRig()
  for(const tier of [1,2,3] as const) {
    race.driftTier=tier
    foley.update(tier,1/60)
    foley.update(tier+.1,1/60)
  }
  assert.deepEqual(notes.filter((_,index)=>index%2===0).map(n=>n.pitch),[659.25,880,1174.66])
  race.miniTurbo=1
  race.miniTurboTier=3
  race.player.boost=true
  foley.update(4,1/60)
  foley.update(4.1,1/60)
  assert.deepEqual(impacts,['cog','cog','cog','lever'])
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
    const {race,foley,notes,impacts,envelope}=cueRig()
    race.impactKind=kind
    race.impactSide=-1
    race.impact=.7
    foley.update(1,1/60)
    const count=impacts.length
    assert.ok(count>0 && impacts.every(sample=>sample===material))
    assert.ok(notes.some(note=>note.pan<0))
    assert.ok(envelope[0].value<1)
    assert.equal(envelope.at(-1)!.value,1)
    foley.update(1.2,1/60)
    assert.equal(impacts.length,count)
    race.impact=0
    foley.update(1.3,1/60)
    race.impactKind='steel'
    race.impactSide=1
    race.impact=.7
    const before=notes.length
    foley.update(1.4,1/60)
    assert.equal(impacts.at(-1),'rail')
    assert.ok(notes.slice(before).some(note=>note.pan>0))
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
    assert.deepEqual(notes.map(n=>n.pitch),[462])
    assert.deepEqual(duck,[])
    assert.deepEqual(envelope,[])
    race.player.boost=true
    frame(hz)
    assert.ok(foley.bottleOpen)
    race.player.boost=false
    for(let i=hz+1;i<hz*2;i++)frame(i)
    assert.deepEqual(impacts,['lever','lever'])
    assert.equal(notes.filter(n=>n.pitch===462).length,1)
    race.boostRequested=false
    frame(hz*2)
    race.boostRequested=true
    for(let i=hz*2+1;i<hz*3;i++)frame(i)
    assert.equal(notes.filter(n=>n.pitch===462).length,2)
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

test('magnet cogs accelerate to centre, away from the descending warning bell', () => {
  const {emit,impacts,notes}=cueRig()
  emit(1,'warning')
  const alert=notes.map(n=>n.pitch)
  assert.deepEqual(impacts,['rail','rail','lever'])
  impacts.length=notes.length=0
  emit(2,'use',{item:'magnet'})
  assert.equal(impacts.filter(x=>x==='cog').length,4)
  assert.equal(notes.length,4)
  notes.forEach(({pitch,pan},i)=>{
    assert(!alert.includes(pitch))
    if(i) {
      assert(pitch>notes[i-1].pitch)
      assert(Math.abs(pan)<Math.abs(notes[i-1].pan))
    }
  })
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

test('the reel ticks once per icon from the shared maths, and the reveal stamps a sting by tier',()=>{
  const {emit,notes,musicDucks,impacts}=cueRig()
  emit(1,'pickup')
  const ticks=notes.filter(n=>n.pitch>=370 && n.pitch<800)
  assert.equal(ticks.length,10)
  assert.ok(notes.some(n=>n.pitch===196),'a riser under the spin')
  assert.deepEqual(musicDucks,[3])
  // No confirmation before the reveal event.
  assert.ok(!notes.some(n=>n.pitch===1046.5))
  const before=notes.length
  emit(2.5,'reveal',{item:'turbo'})
  const common=notes.slice(before).map(n=>n.pitch)
  assert.ok([523.25,659.25,783.99,1046.5].every(hz=>common.includes(hz)) && !common.includes(1568),'a major chord')
  assert.ok(impacts.filter(k=>k==='lever').length>=2,'a ka-chunk after the sting')
  const rare=notes.length
  emit(4,'reveal',{item:'wave'})
  assert.ok(notes.slice(rare).some(n=>n.pitch===1568),'a rare prize adds a shimmer')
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

test('a hot launch sounds higher than a plain one, with a chirp of its own',()=>{
  const shot=(heat?:1|2|3)=>{
    const {emit,notes}=cueRig()
    emit(1,'use',{item:'bazooka',...heat ? {heat} : {}})
    return notes.map(n=>n.pitch)
  }
  const plain=shot(), hot=shot(1)
  assert.ok(plain.length)
  for(const pitch of plain)assert.ok(hot.some(p=>Math.abs(p-pitch*2**(1/6))<.01),String(pitch))
  assert.ok(hot.includes(1180) && !plain.includes(1180))
})
