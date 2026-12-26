import test from 'node:test'
import assert from 'node:assert/strict'
import { cars, isTractor } from '../src/cars'
import { circuitWon, liveryColors, readProfile, record, clock, palette } from '../src/profile'
import { racingTracks, tracks as extended } from '../src/tracks'
import { FinishReplay } from '../src/replay'
import { Race } from '../src/race'

test('fresh saves start with a dark metallic red 2025 CX-30 at Brekka',()=>{
  for(const raw of [null,'not json','{}','null','["anything"]']) {
    const p = readProfile(raw)
    assert.equal(p.car,'cx30')
    assert.equal(cars[0].year,2025)
    assert.equal(p.track,'brekka')
    assert.equal(p.light,'aurora')
    assert.equal(p.tunes.cx30.paint,'#ac0922')
    assert.deepEqual(new Set(Object.keys(p.tunes)),new Set(cars.map(car=>car.id)))
  }
})
test('the Lancer starts peach beige and only migrates the former factory yellow once',()=>{
  const yellow='#f7cc39'
  const peach='#efc8b2'
  assert.equal(readProfile(null).tunes.lancer.paint,peach)
  const load=(paint:string)=>readProfile(JSON.stringify({car:'lancer',tunes:{
    lancer:{paint,accent:'#1a2027',kit:'rally'},volvo:{paint:yellow}
  }}))
  const p=load(yellow)
  assert.equal(p.tunes.lancer.paint,peach)
  assert.equal(p.tunes.lancer.accent,'#1a2027')
  assert.equal(p.tunes.lancer.kit,'rally')
  assert.equal(p.tunes.volvo.paint,yellow)
  assert.equal(load('#475cdf').tunes.lancer.paint,'#475cdf')
  assert.equal(readProfile(JSON.stringify(p)).tunes.lancer.paint,peach)
  p.tunes.lancer.paint=yellow
  assert.equal(readProfile(JSON.stringify(p)).tunes.lancer.paint,yellow)
})
test('per-car tuning survives restart but the five Massey body colours stay red',()=>{
  const p=readProfile(null)
  p.car='massey-max'
  p.light='day'
  p.track='airport'
  for(const c of cars) {
    Object.assign(p.tunes[c.id],{paint:palette[0],accent:palette[4],neon:false,wing:false,kit:'rally'})
  }
  const q=readProfile(JSON.stringify(p))
  assert.equal(q.light,'day')
  assert.equal(q.track,'airport')
  assert.equal(q.car,'massey-max')
  assert.equal(cars.filter(isTractor).length,5)
  for(const c of cars) {
    assert.deepEqual(q.tunes[c.id],{...p.tunes[c.id],paint:isTractor(c)?c.paint:palette[0],accent:isTractor(c)?c.accent:palette[4]})
    if(isTractor(c)) {
      const [red,green,blue]=c.paint.slice(1).match(/../g)!.map(x=>parseInt(x,16))
      assert.ok(red>160 && green<50 && blue<50)
    }
  }
})
test('Massey trims stay red or neutral on reload, with independent Free Roam lighting',()=>{
  for(const car of cars.filter(isTractor)) {
    const p=readProfile(null)
    assert.equal(p.roamLight,'day')
    p.roamLight='sunset'
    assert.deepEqual(liveryColors(car),[car.accent,'#dc122b','#f7f8f9','#1a2027'])
    for(const accent of liveryColors(car)) {
      p.tunes[car.id].accent=accent
      const saved=readProfile(JSON.stringify(p))
      assert.equal(saved.tunes[car.id].accent,accent)
      assert.equal(saved.tunes[car.id].paint,car.paint)
      assert.equal(saved.roamLight,'sunset')
      assert.equal(saved.light,'aurora')
    }
  }
})

test('a race starts outside the car, and two players have a camera of their own',()=>{
  const fresh=readProfile(null)
  assert.deepEqual([fresh.camera,fresh.pairCamera],[0,0])
  // A save from before kept whatever the camera button was left on.
  const old=readProfile(JSON.stringify({camera:3}))
  assert.deepEqual([old.camera,old.pairCamera],[0,0])
  // A driver's seat chosen since then stays, and does not follow into a two-player race.
  old.camera=3
  const alone=readProfile(JSON.stringify(old))
  assert.deepEqual([alone.camera,alone.pairCamera],[3,0])
  alone.pairCamera=1
  const both=readProfile(JSON.stringify(alone))
  assert.deepEqual([both.camera,both.pairCamera],[3,1])
  assert.equal(readProfile(JSON.stringify({pairCamera:9})).pairCamera,0)
})

test('invalid values fall back independently',()=>{
  const p=readProfile(JSON.stringify({camera:8,light:'flash',music:-1,master:1.2,car:'abc',manual:'yes',
    results:{foo:{place:1,car:'other',time:-1,wins:10}},tunes:{cx30:{neon:false,kit:'xxx',paint:'invalid'}}}))
  assert.deepEqual(p.results,{})
  assert.equal(p.manual,false)
  assert.equal(p.camera,0)
  assert.equal(p.light,'aurora')
  assert.equal(p.tunes.cx30.kit,'street')
  assert.equal(p.tunes.cx30.neon,false)
  assert.equal(p.tunes.cx30.paint,cars[0].paint)
  assert.equal(p.music,0)
  assert.equal(p.master,1)
})
test('fastest time and best position persist independently for each course',()=>{
  const p=readProfile(null)
  assert.ok(record(p,racingTracks[0],cars[1],4,116))
  assert.ok(!record(p,racingTracks[0],cars[2],1,120))
  assert.ok(record(p,racingTracks[0],cars[0],2,100))
  assert.ok(record(p,racingTracks[4],cars[6],1,110))
  const q=readProfile(JSON.stringify(p))
  assert.deepEqual(q.results.brekka,{time:100,place:1,car:'cx30',wins:1})
  assert.deepEqual(q.results.vonarland,{time:110,place:1,car:'cx3',wins:1})
  assert.equal(clock(59.9999),'1:00.000')
  assert.equal(clock(632.8881),'10:32.888')
  assert.equal(clock(),'—')
})
test('Quick race stores 12th place independently, rejects out-of-field finishes and requires the current course',()=>{
  const p=readProfile(null)
  assert.equal(p.courseVersion,5)
  record(p,racingTracks[0],cars[0],12,130,false)
  record(p,racingTracks[0],cars[0],11,128,true)
  const resumed=readProfile(JSON.stringify(p))
  assert.equal(resumed.results.brekka.place,12)
  assert.equal(resumed.assistedResults.brekka.place,11)
  assert.equal(resumed.placementGrids.results.brekka,12)
  assert.equal(resumed.placementGrids.assistedResults.brekka,12)
  record(resumed,racingTracks[0],cars[1],9,131,false)
  const best={place:9,time:130,car:'cx30',wins:0}
  assert.deepEqual(resumed.results.brekka,best)
  for (const place of [0,4.5,13,24]) {
    assert.equal(record(resumed,racingTracks[0],cars[0],place,10),false)
    assert.deepEqual(resumed.results.brekka,best)
    const invalid={...resumed,results:{brekka:{...best,place}}}
    assert.deepEqual(readProfile(JSON.stringify(invalid)).results,{})
  }
  assert.equal(record(resumed,extended[0],cars[1],1,10),false)
  assert.equal(record(resumed,{...racingTracks[0],laps:1},cars[1],1,10),false)
  assert.equal(record(resumed,{...racingTracks[0],length:2000},cars[1],1,10),false)
  assert.deepEqual(resumed.results.brekka,best)
})
test('original and extended times, placings and trophies survive a fresh 12-car record and two reloads',()=>{
  const won={place:1,time:118,car:'volvo',wins:3}
  const fourth={place:4,time:128,car:'cx30',wins:0}
  const last={place:24,time:412,car:'lancer',wins:0}
  const original={...won,time:90}
  const p=readProfile(JSON.stringify({
    courseVersion:2, results:{brekka:won,astun:fourth,airport:last}, assistedResults:{brekka:fourth,saebol:last},
    shortCircuits:{results:{brekka:original},assistedResults:{airport:original}},
    placementGrids:{results:{brekka:24},assistedResults:{brekka:4}},
  }))
  assert.deepEqual(p.results,{})
  assert.deepEqual(p.assistedResults,{})
  assert.equal(record(p,racingTracks[0],cars[0],12,131),true)
  assert.deepEqual(p.results.brekka,{place:12,time:131,car:'cx30',wins:0})
  assert.ok(circuitWon(p,'brekka'))
  assert.ok(!circuitWon(p,'brekka',true))
  assert.ok(circuitWon(p,'airport',true))
  const resumed=readProfile(JSON.stringify(p))
  assert.deepEqual(resumed.longCircuits,{
    results:{brekka:won,astun:fourth,airport:last}, assistedResults:{brekka:fourth,saebol:last},
    placementGrids:{results:{brekka:24,astun:4,airport:24},assistedResults:{brekka:4,saebol:24}},
  })
  assert.deepEqual(resumed.shortCircuits,{results:{brekka:original},assistedResults:{airport:original}})
  assert.equal(record(resumed,racingTracks[0],cars[1],9,140,true),true)
  assert.equal(record(resumed,racingTracks[0],cars[0],1,135),false)
  const latest=readProfile(JSON.stringify(resumed))
  assert.deepEqual(latest.assistedResults.brekka,{place:9,time:140,car:'volvo',wins:0})
  assert.deepEqual(latest.results.brekka,{place:1,time:131,car:'cx30',wins:1})
  assert.deepEqual(latest.shortCircuits,p.shortCircuits)
  assert.deepEqual(latest.longCircuits,p.longCircuits)
})
test('lengthening all eleven circuits archives both boards and keeps the rest of the profile',()=>{
  const won={place:1,time:175,car:'volvo',wins:3}, last={place:12,time:188,car:'cx30',wins:0}
  const results=Object.fromEntries(racingTracks.map(t=>[t.id,won]))
  const assistedResults=Object.fromEntries(racingTracks.map(t=>[t.id,last]))
  const grids=Object.fromEntries(racingTracks.map(t=>[t.id,12]))
  const trial={cx30:{kit:'street',splits:[61000,122000,180000]}}
  const p=readProfile(JSON.stringify({
    courseVersion:3, results, assistedResults:{...assistedResults,bad:{...last,place:13}},
    track:'airport',car:'volvo',light:'rain',assist:true,level:'pro',tunes:{volvo:{kit:'turbo'}},
    stageBests:trial,assistedStageBests:trial,
    longCircuits:{results:{brekka:{...last,place:24}}},shortCircuits:{assistedResults:{airport:won}},
  }))
  assert.deepEqual(p.results,{})
  assert.deepEqual(p.assistedResults,{})
  assert.deepEqual(p.placementGrids,{results:{},assistedResults:{}})
  assert.deepEqual(p.familyCircuits,{results,assistedResults,placementGrids:{results:grids,assistedResults:grids}})
  for(const track of racingTracks) {
    assert.ok(circuitWon(p,track.id,false))
    assert.equal(circuitWon(p,track.id,true),track.id==='airport')
    assert.equal(record(p,track,cars[0],11,390,false),true)
    assert.equal(record(p,track,cars[1],3,370,true),true)
  }
  const saved=readProfile(JSON.stringify(readProfile(JSON.stringify(p))))
  assert.deepEqual(saved.familyCircuits,p.familyCircuits)
  assert.equal(saved.longCircuits?.results.brekka.place,24)
  assert.deepEqual(saved.shortCircuits?.assistedResults.airport,won)
  assert.deepEqual(saved.results.brekka,{place:11,time:390,car:'cx30',wins:0})
  assert.deepEqual(saved.assistedResults.brekka,{place:3,time:370,car:cars[1].id,wins:0})
  assert.ok(circuitWon(saved,'brekka',false))
  assert.equal(circuitWon(saved,'brekka',true),false)
  assert.deepEqual([saved.track,saved.car,saved.light,saved.assist,saved.level,saved.tunes.volvo.kit],
    ['airport','volvo','rain',true,'pro','turbo'])
  assert.deepEqual(saved.stageBests,trial)
  assert.deepEqual(saved.assistedStageBests,trial)
})
test('a 24-car win on the extended layout still counts even without earlier trophies',()=>{
  const win={place:1,time:370,car:'volvo',wins:1}
  const p=readProfile(JSON.stringify({courseVersion:2,assistedResults:{brekka:win},
    placementGrids:{assistedResults:{brekka:24}}}))
  assert.ok(circuitWon(p,'brekka',true))
  assert.ok(!circuitWon(p,'brekka',false))
  assert.deepEqual(p.assistedResults,{})
  assert.deepEqual(readProfile(JSON.stringify(p)).longCircuits?.assistedResults.brekka,win)
})
test('replay keeps only the final straight and interpolates through the wrap without changing the race',()=>{
  const race=new Race(racingTracks[0],cars[0],readProfile(null).tunes.cx30,false,'club')
  const clip=new FinishReplay()
  assert.equal(clip.sample(0),undefined)
  const finish=race.track.length*race.track.laps
  race.countdown=0
  for(let i=0;i<=1321;i++) {
    race.time=i/120
    race.player.distance=finish-((1321-i)/120)*50
    if(i===1321) race.player.finished=race.time
    clip.record(race)
    if(i===250) assert.equal(clip.frames,0)
  }
  assert.equal(clip.frames,121)
  assert.ok(clip.duration>=3.96 && clip.duration<=4)
  const pose=clip.sample(clip.duration-1.025)!
  assert.equal(pose.racers[0],pose.player)
  assert.ok(Math.abs(pose.player.distance-(finish-51.25))<1e-6)
  assert.equal(clip.sample(clip.duration+1)!.player.finished,race.player.finished)
  clip.sample(0)!.player.distance=0
  assert.equal(race.player.distance,finish)
  assert.ok(clip.sample(-1)!.player.distance>0)
})

test('circuits and the descent keep independent skies across game sessions',()=>{
  for(const light of ['aurora','day','sunset','rain']) {
    const circuit = readProfile(JSON.stringify({light,trialLight:'rain'}))
    const trial = readProfile(JSON.stringify({light:'rain',trialLight:light}))
    assert.deepEqual([circuit.light,circuit.trialLight],[light,'rain'])
    assert.deepEqual([trial.light,trial.trialLight],['rain',light])
  }
  const legacy=readProfile('{"light":"day"}')
  assert.deepEqual([legacy.light,legacy.trialLight],['day','sunset'])
})

// Design section 6, test 14: the split layout rides in the existing profile key.
test('14: two players split side by side by default; each layout round-trips; junk and old saves read side by side',()=>{
  assert.equal(readProfile(null).split,'side')
  assert.equal(readProfile('{"camera":1}').split,'side')
  for(const split of ['side','stack','dynamic'] as const)
    assert.equal(readProfile(JSON.stringify({...readProfile(null),split})).split,split)
  for(const split of ['top',3,null,{},'Side'])assert.equal(readProfile(JSON.stringify({split})).split,'side')
})
