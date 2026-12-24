import { Vector3 } from 'three'
import { makeStoryActors } from '../src/story-actors'
import { fieldRadio } from '../src/field-radio'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { handset, hostCall, storyCall } from '../src/handset'
import { isIcelandic, setLanguage } from '../src/i18n'
import { shepherdWords } from '../src/shepherd-words'
import { storyBook, type StoryId } from '../src/story-book'
import { StoryPlay } from '../src/story-play'

const chapter=(id:StoryId)=>storyBook.find(c=>c.id===id)!

test('the bridge receives Bettý from Sæból, then Gauja starts the rally in person', () => {
  const play=new StoryPlay(chapter('rally'),false)
  assert.equal(play.line.speaker,'betty')
  assert(storyCall(play))
  play.advance()
  assert.equal(play.line.speaker,'gauja')
  assert(!storyCall(play))
  play.advance()
  assert(play.game)
  assert.equal(play.phase,'drive')
  assert.equal(play.cue.phase,'intro')
  assert(!storyCall(play))
  assert(play.replayPage())
  assert(!storyCall(play))
})

test('driving calls leave the guitar handoff and reunions local', () => {
  for(const chapter of storyBook) {
    chapter.steps.forEach((_,index)=>{
      // Nobody speaks in the step in which Kolla eats from his hand: Una's call before it stays.
      if(chapter.id==='feed' && index===2)return
      assert.equal(storyCall({chapter,cue:{phase:'drive',index}}),chapter.id!=='bonfire'||index===0)
    })
    chapter.outro.forEach((_,index)=>assert(!storyCall({chapter,cue:{phase:'outro',index}})))
    chapter.intro.forEach((_,index)=>assert.equal(storyCall({chapter,cue:{phase:'intro',index}}),chapter.id==='rally' && index===0))
  }
})

test('wood delivery and cocoa are local greetings, silent until the car arrives',()=>{
  const play=new StoryPlay(chapter('bonfire'),false)
  play.phase='drive'
  play.step=1
  play.distance=play.goal.radius+1
  assert(play.quietLeg)
  play.distance=play.goal.radius
  assert(!play.quietLeg)
  assert(!storyCall(play))
  assert.equal(play.line.speaker,'sigurvins')
  play.step=2
  assert(play.quietLeg)
  play.phase='outro'
  play.lineIndex=-1
  assert(!play.quietLeg)
  assert.equal(play.line.speaker,'arelia')
  assert.deepEqual(play.cue,{phase:'drive',index:2})
  assert(!storyCall(play))
})

test('Kristján calls the sled and the round-up, Gauja calls from Hraun and Adda Langamma calls from across the valley', () => {
  assert(hostCall('sled','intro',0))
  assert(!hostCall('sled','outro',0))
  assert(hostCall('shepherd','intro',0))
  assert(Object.values(shepherdWords).every(line=>line.radio),'nobody sees him out there')
  assert(!hostCall('quad','intro',0))
  assert(!hostCall('christmas','intro',1))
  assert(hostCall('christmas','intro',2))
  assert(hostCall('christmas','drive',0))
  assert(!hostCall('christmas','game',0))
  assert(!hostCall('christmas','finale',0))
  assert(!hostCall('christmas','finale',2))
  // The road crew stand on the road themselves.
  assert(!hostCall('roadworks','drive',0))
  assert(!hostCall('kubb','intro',2))
})

test('only remote portraits carry the localized receiver', t => {
  const prior=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(prior))
  assert.equal(handset(false),'')
  setLanguage('is')
  assert.match(handset(true),/aria-label="Talstöð"/)
  setLanguage('en')
  assert.match(handset(true),/aria-label="Walkie-talkie"/)
})

test('Jói lifts the physical receiver to listen and puts it away for the reunion', () => {
  const prop=fieldRadio()
  const actors=makeStoryActors(prop)
  assert.equal(actors.aron.getObjectByName('Talstöð'),undefined)
  assert.equal(prop.parent?.name,'Hand')
  const height=()=>prop.getWorldPosition(new Vector3()).y
  actors.pose(1.6,false,true,1)
  assert(prop.visible && height()>1.3 && height()<1.58)
  actors.pose(1.6,false,true,0)
  assert(height()<1.1)
  actors.pose(1.6,true,true)
  assert(!prop.visible)
})
