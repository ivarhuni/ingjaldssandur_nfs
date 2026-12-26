import assert from 'node:assert/strict'
import test from 'node:test'
import { completedRungs } from '../src/kappalisti'
import { neonPlaces, type NeonPlace } from '../src/neon-save'
import { SagaBook } from '../src/saga-beats'
import { LampBook, lampKey, lampOrder } from '../src/saga-car'
import { isMission, sagaPath, tenthPage, type SagaEvent, type SagaStep } from '../src/saga-chapters'
import { atlasIds } from '../src/story-atlas'
import { storyBook } from '../src/story-book'
import { finishPage, readStoryJournal, storyKey } from '../src/story-play'

// The rally left the trail in 1.6.1. Whoever stood somewhere in the tenth
// chapter with the older game goes on from there, and nothing is asked twice.
const visits=atlasIds.filter(id=>id!=='year'),nine=neonPlaces.slice(0,9)
const pages=storyBook.map(c=>c.id).filter(id=>id!=='rally')
const early:SagaEvent[]=['rung-8','rung-7','rung-6','rung-5','cup-1','cup-2','show','cup-3','rung-4','chase','trap-a','trap-b','rung-3']
interface Save {completed?:string[],checkpoint?:{step:number,target:number,game?:true},events?:SagaEvent[],lit?:readonly NeonPlace[]}
function family({completed=pages,checkpoint,events=[],lit=nine}:Save) {
  const data=new Map([[storyKey,JSON.stringify({completed,active:checkpoint?{id:'rally',...checkpoint}:null,
    checkpoints:checkpoint?{rally:{id:'rally',...checkpoint}}:{}})],['sandur.story.events.v1',JSON.stringify([...early,...events])]])
  const store={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{data.set(key,value)}}
  const book=new SagaBook(()=>store),lights=[...lit],lamps=new LampBook(()=>store)
  const path=()=>sagaPath(readStoryJournal(store).completed,visits,lights,book.completed)
  lamps.restore(path().done)
  return {store,lamps,path,
    /** What main.ts does behind a drive of the last chapter. */
    drive(id:SagaEvent) {
      book.finish(id)
      if(id!=='road-624')return
      lights.push('bridge')
      finishPage(tenthPage,store)
      lamps.light(tenthPage)
    }}
}
function goOn(save:Save) {
  const home=family(save),walked:SagaStep[]=[]
  for(let next=home.path().next;next;next=home.path().next) {
    walked.push(next)
    assert.ok(walked.length<4,'stuck at '+walked.join(' '))
    home.drive(next as SagaEvent)
  }
  const {completed,checkpoints,active}=readStoryJournal(home.store)
  assert.ok(home.path().states.every(s=>s==='lit'))
  assert.equal(completed.filter(id=>id==='rally').length,1)
  assert.equal(completed.length,10)
  assert.deepEqual([checkpoints,active],[{},null])
  assert.equal(home.lamps.lamps.length,lampOrder.length)
  assert.equal(JSON.parse(home.store.getItem(lampKey)!).length,24)
  return walked
}

test('the tenth chapter goes on from every place an older save can stand in',()=>{
  assert.deepEqual(goOn({}),['neon-cup','road-624'],'nothing of it played')
  assert.deepEqual(goOn({checkpoint:{step:0,target:0,game:true}}),['neon-cup','road-624'],'at the flag game')
  assert.deepEqual(goOn({checkpoint:{step:0,target:4}}),['neon-cup','road-624'],'between two gates of the rally')
  assert.deepEqual(goOn({completed:[...pages,'rally']}),['neon-cup','road-624'],'the rally done and the cup not')
  assert.deepEqual(goOn({completed:[...pages,'rally'],events:['neon-cup']}),['road-624'],'one drive left')
  assert.deepEqual(goOn({checkpoint:{step:1,target:0},events:['neon-cup']}),['road-624'],'the cup won from an even older order')
})

// In the Christmas release the round-up moved behind the helicopter, and the show in the harbour left the story.
const chapterSave=(lit:number,done:readonly string[])=>{
  const store={getItem:(key:string)=>key==='sandur.story.events.v1'?JSON.stringify(done):null,setItem(){}}
  const book=new SagaBook(()=>store),places=[...neonPlaces.slice(0,lit)],stamps=[...done]
  const path=()=>sagaPath(pages,stamps,places,book.completed),walked:string[]=[]
  for(let step=path();step.current===lit&&step.next;step=path()) {
    walked.push(step.next)
    if(isMission(step.next))stamps.push(step.next)
    else book.finish(step.next)
    assert.ok(walked.length<8,'stuck at '+walked.join(' '))
  }
  assert.equal(path().lever,neonPlaces[lit],'the lever waits')
  return walked
}
const before=[...early.slice(0,8),'roadworks','quad','six','birds','fishing','plane','kubb','bakery']
test('whoever stands in the middle of the sixth chapter goes on, and plays nothing twice',()=>{
  assert.deepEqual(chapterSave(5,before),['rung-4','haywing','heli','shepherd'],'at its beginning')
  assert.deepEqual(chapterSave(5,[...before,'shepherd']),['rung-4','haywing','heli'],'the round-up was the first step')
  assert.deepEqual(chapterSave(5,[...before,'shepherd','rung-4']),['haywing','heli'])
  assert.deepEqual(chapterSave(5,[...before,'shepherd','rung-4','haywing']),['heli'],'only the helicopter left')
  assert.deepEqual(chapterSave(5,[...before,'shepherd','rung-4','haywing','heli']),[],'only the lever left')
})
test('whoever stood before the show in the harbour goes on to the last race of the cup',()=>{
  const cup=before.filter(id=>id!=='cup-3')
  assert.deepEqual(chapterSave(4,cup),['cup-3'],'the show was played')
  assert.deepEqual(chapterSave(4,cup.filter(id=>id!=='show')),['cup-3'],'the show was next')
})
test('the final keeps no place inside a round, so an older save starts it anew or has it behind it',()=>{
  assert.equal(family({}).path().next,'neon-cup')
  assert.equal(family({events:['neon-cup']}).path().next,'road-624')
})

test('a family that has the whole valley lit keeps it lit, with all its lamps',()=>{
  const home=family({completed:[...pages,'rally'],events:['neon-cup','road-624'],lit:neonPlaces})
  const {next,lever,current,done}=home.path()
  assert.deepEqual([next,lever,current],[undefined,undefined,undefined])
  assert.ok(done.has('rally'))
  assert.equal(home.lamps.lamps.length,24)
})

test('with the last race won on the list before its turn only the bridge is left, and it still finishes the page',()=>{
  assert.ok(completedRungs({1:{won:true}} as never).includes('road-624'))
  const {path}=family({events:['neon-cup','road-624']})
  assert.equal(path().next,undefined)
  assert.equal(path().lever,'bridge')
})
