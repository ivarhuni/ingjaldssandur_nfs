import assert from 'node:assert/strict'
import test from 'node:test'
import { cars } from '../src/cars'
import { Cup, cupKey, splitCupKey } from '../src/cup'
import { cupRoutes } from '../src/cup-routes'
import { writeCupSave } from '../src/cup-saves'
import { setLanguage } from '../src/i18n'
import { plateStyles, type PlateStyle } from '../src/plates'
import { readProfile } from '../src/profile'
import { createProgression, progressKey } from '../src/progression'
import { storyBook } from '../src/story-book'

function family(data=new Map<string,string>()) {
  const notices:{styles:PlateStyle[],stamps:number,saved:boolean}[]=[]
  let writable=true, writes=0
  const store={
    getItem:(key:string)=>data.get(key)??null,
    setItem(key:string,value:string) {
      assert.equal(key,progressKey)
      if(!writable) throw new Error('Storage full')
      writes++
      data.set(key,value)
    },
  }
  const book=createProgression(()=>store,(styles,stamps,saved)=>notices.push({styles,stamps,saved}))
  return {...book,data,notices,write:(value:boolean)=>writable=value,get writes(){return writes},
    styles:()=>plateStyles.filter(id=>book.plateReward(id).unlocked)}
}

const free=['classic','rally','sunset']
test('a child can collect every plate with story alone, once per distinct chapter',()=>{
  const first=family()
  assert.deepEqual(first.styles(),free)
  assert.equal(first.plateCollection(),'3/7 styles')
  for(const invalid of [NaN,-1,.5,storyBook.length+1]) first.awardStory(invalid)
  for(const count of [1,1,0,2,3,3,4]) first.awardStory(count)
  assert.equal(first.notices.length,0,'no present lies over the buttons of a story page')
  assert.deepEqual(first.styles(),[...free,'aurora','glacier','turbo'])
  assert.equal(first.writes,4)
  assert.match(first.plateReward('champion').hint,/4\/5/)
  const later=family(first.data)
  later.restoreProgress(readProfile(null),2)
  later.awardStory(4)
  assert.equal(later.writes,0)
  assert.equal(later.notices.length,0)
  later.awardStory(5)
  later.awardStory(5)
  later.awardStory(storyBook.length)
  assert.equal(later.notices.length,0)
  assert.deepEqual(family(first.data).styles(),plateStyles)
})

test('a race puts its plate in the workshop, and no present lies over the board',()=>{
  const session=family()
  for(const id of ['brekka','saebol','airport']) session.awardFinish(id,false,true)
  assert.deepEqual(session.styles(),[...free,'aurora','glacier','turbo'])
  assert.equal(session.writes,3)
  assert.equal(session.notices.length,0)
})

test('track, Cup retry, handoff and reload all share one stamp for the same location',()=>{
  const session=family()
  for(const id of ['roam','unknown','constructor','__proto__']) session.awardFinish(id,true)
  assert.equal(session.writes,0)
  for(const id of ['brekka','brekka','saebol','airport']) session.awardFinish(id)
  assert.deepEqual(session.styles(),[...free,'aurora','glacier','turbo'])
  session.awardFinish('airport',true)
  session.awardFinish('airport',true)
  assert.deepEqual(session.notices.at(-1),{styles:['champion'],stamps:3,saved:true})
  assert.equal(session.writes,4)
  const replay=family(session.data)
  assert.deepEqual(replay.styles(),plateStyles)
  replay.awardFinish('brekka')
  replay.awardFinish('airport',true)
  assert.equal(replay.notices.length,0)
  assert.equal(replay.writes,0)
})

test('five last-place finishes on current or archived circuits earn the set without a Cup or story',()=>{
  for(const [courseVersion,place] of [[2,24],[3,12],[4,12],[5,12]]) {
    const results=Object.fromEntries(['brekka','saebol','astun','hals','airport'].map(id=>
      [id,{car:'cx30',place,time:185,wins:0}]))
    const session=family()
    session.restoreProgress(readProfile(JSON.stringify({courseVersion,assistedResults:results})))
    assert.deepEqual(session.styles(),plateStyles)
    assert.equal(session.notices.length,0)
    assert.deepEqual(family(session.data).styles(),plateStyles)
  }
})

test('a current Cup checkpoint only grants stamps for its recorded rounds',()=>{
  const cup=new Cup(cars[0])
  const track=cup.raceTrack
  const racers=[cup.player,...cup.rivals].map((car,i)=>({car,distance:track.laps*track.length,finished:200-i}))
  cup.record({track,player:racers[0],racers})
  const checkpoint=cup.serialize()
  assert.ok(checkpoint)
  const session=family(new Map([[cupKey,checkpoint]]))
  session.restoreProgress(readProfile(null))
  assert.deepEqual(session.styles(),[...free,'aurora'])
  session.awardFinish(track.id)
  assert.equal(session.notices.length,0)
  assert.equal(session.writes,1)
})

test('a split-screen Cup checkpoint restores the stamps of its finished rounds',()=>{
  const cup=new Cup(cars[0],undefined,'rookie',false,cars[1])
  const track=cup.raceTrack
  const racers=[cup.player,...cup.rivals].map((car,i)=>({car,distance:track.laps*track.length,finished:200-i}))
  cup.record({track,player:racers[0],racers})
  const checkpoint=cup.serialize()
  assert.ok(checkpoint)
  assert.equal(Cup.restore(checkpoint,'rookie',true)?.round,2)
  const session=family(new Map([[splitCupKey,checkpoint]]))
  session.restoreProgress(readProfile(null))
  assert.deepEqual(session.styles(),[...free,'aurora'])
  assert.equal(session.notices.length,0)
})

test('archived split-screen Cup checkpoints restore their finished rounds too',()=>{
  // Two split Cups each finish a round; the second archives the first under its route slot.
  const data=new Map<string,string>()
  const saves={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{data.set(key,value)},
    removeItem:(key:string)=>{data.delete(key)}}
  for(const id of ['fair','bridge']) {
    const cup=new Cup(cars[0],cupRoutes.find(route=>route.id===id)!.tracks,'rookie',false,cars[1])
    const track=cup.raceTrack
    const racers=[cup.player,...cup.rivals].map((car,i)=>({car,distance:track.laps*track.length,finished:200-i}))
    cup.record({track,player:racers[0],racers})
    writeCupSave(saves,cup,cup.checkpoint()!)
  }
  assert.deepEqual([...data.keys()].sort(),[splitCupKey,splitCupKey+'.fair'])
  const session=family(data)
  session.restoreProgress(readProfile(null))
  assert.deepEqual(session.styles(),[...free,'aurora','glacier'])
  assert.equal(session.notices.length,0)
})

test('the descent, Drift and Karmageddon have shortcuts and never require a win',()=>{
  for(const [id,special] of [['road-624','glacier'],['drift','turbo'],['arena','turbo']]) {
    const book=family()
    book.awardFinish(id)
    book.awardFinish(id)
    assert.deepEqual(book.notices,[{styles:['aurora',special],stamps:1,saved:true}])
    assert.deepEqual(family(book.data).styles(),[...free,'aurora',special])
  }
  const book=family()
  book.awardFinish('circuit')
  book.awardFinish('circuit')
  book.awardFinish('arena')
  book.awardStory(3)
  assert.deepEqual(book.styles(),plateStyles)
  assert.equal(book.writes,3)
})

test('migration combines distinct assisted, archived, trial, in-progress Cup and story results silently',()=>{
  const result={time:121,place:4,car:'cx30',wins:0}
  const p=readProfile(JSON.stringify({
    courseVersion:2, results:{brekka:result,removed:result}, assistedResults:{brekka:result},
    shortCircuits:{assistedResults:{astun:result}}, assistedStageBests:{cx30:{kit:'street',splits:[10,20,30]}},
  }))
  const original=JSON.stringify(p)
  const field=['cx30','volvo','massey','cx3']
  const checkpoint=JSON.stringify({version:1,route:['brekka','hals','airport'],field,retries:2,results:[field,field]})
  const book=family(new Map([[cupKey,checkpoint]]))
  book.restoreProgress(p)
  assert.match(book.plateReward('champion').hint,/4\/5/)
  book.restoreProgress(p,1)
  book.restoreProgress(p,1)
  assert.equal(book.writes,2)
  assert.deepEqual(book.styles(),plateStyles)
  assert.equal(book.notices.length,0)
  assert.equal(JSON.stringify(p),original)
  assert.equal(book.data.get(cupKey),checkpoint)
})

test('invalid or unreadable data cannot grant unknown styles or discard valid stamps',()=>{
  for(const raw of ['{','[]','null','false','{"finishes":"drift","chapters":1000,"cup":"yes"}']) {
    const book=family(new Map([[progressKey,raw]]))
    assert.deepEqual(book.styles(),free)
    assert.equal(book.plateReward('__proto__').unlocked,false)
    book.awardStory(1)
    assert.deepEqual(family(book.data).styles(),[...free,'aurora'])
  }
  const saved=JSON.stringify({finishes:['brekka','brekka','roam',null,3,{}],chapters:'2'})
  assert.deepEqual(family(new Map([[progressKey,saved]])).styles(),[...free,'aurora'])
  const privateBook=createProgression(()=>{throw new Error('Storage denied')},
    (styles,stamps,saved)=>assert.deepEqual([styles,stamps,saved],[['aurora'],1,false]))
  privateBook.awardStory(1)
  assert.ok(privateBook.plateReward('aurora').unlocked)
})

test('a repeat retries a failed write silently and another open copy merges existing progress',()=>{
  const left=family(), right=family(left.data)
  left.write(false)
  left.awardFinish('brekka')
  assert.deepEqual(left.notices,[{styles:['aurora'],stamps:1,saved:false}])
  left.write(true)
  left.awardFinish('brekka')
  assert.equal(left.writes,1)
  assert.equal(left.notices.length,1)
  right.awardFinish('hraun')
  assert.deepEqual(right.notices,[{styles:['glacier'],stamps:2,saved:true}])
  left.awardStory(1)
  assert.deepEqual(family(left.data).styles(),[...free,'aurora','glacier','turbo'])
})

test('style names and hints switch languages without translating any saved ID',t=>{
  t.after(()=>setLanguage('en'))
  const book=family()
  book.awardStory(1)
  const saved=book.data.get(progressKey)
  assert.equal(book.plateReward('aurora').title,'Aurora')
  assert.match(book.plateReward('glacier').hint,/Road 624/)
  setLanguage('is')
  assert.equal(book.plateReward('aurora').title,'Norðurljós')
  assert.match(book.plateReward('glacier').hint,/vegur 624/)
  assert.equal(book.plateCollection(),'4/7 útlit')
  assert.equal(book.data.get(progressKey),saved)
})

test('an outro interrupted before the award is recovered in silence',()=>{
  const session=family()
  session.restoreProgress(readProfile(null),1)
  assert.deepEqual(session.styles(),[...free,'aurora'])
  const next=family(session.data)
  next.restoreProgress(readProfile(null),1)
  next.awardStory(1)
  assert.equal(next.writes,0)
  assert.equal(session.notices.length+next.notices.length,0)
})
