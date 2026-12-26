import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Soundtrack } from '../src/audio'
import { isIcelandic, setLanguage } from '../src/i18n'
import type { FieldContext } from '../src/field'
import { lines as fishingLines } from '../src/fishing-words'
import { MissionHost } from '../src/mission-host'
import { plateWords, SagaPlate } from '../src/saga-plate'
import { sagaBeats } from '../src/saga-beats'
import { storyCast, type StorySpeaker } from '../src/story-book'
import { storyVoiceClips } from '../src/story-voices'
import { miniDocument, shownText } from './mini-dom'

test('every line the story says into a mission stands on the glass with name, face and the words of its recording',t=>{
  const previous=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(previous))
  setLanguage('is')
  const body=miniDocument(t),plate=new SagaPlate(()=>body as unknown as HTMLElement)
  for(const id of Object.keys(plateWords)) {
    const clip=storyVoiceClips[id]
    assert.ok(clip,id+' has no recording')
    plate.open(id)
    const seen=shownText(body)
    assert.ok(seen.includes(clip.text)&&seen.includes(storyCast[clip.speaker as StorySpeaker].name),id+': '+seen)
    assert.equal(body.querySelectorAll('.glass-plate [data-face] > span:not(.handset) > svg').length,1,id)
    assert.equal(body.querySelectorAll('.glass-plate').length,1,'one plate at a time')
    for(let left=clip.duration;left>0;left-=.1)plate.frame(.1)
    assert.ok(plate.showing,id+' leaves before it is said')
    // A pause takes it off the glass and not out of the time it has.
    plate.frame(9,true)
    assert.ok(plate.showing)
    plate.frame(.6)
    assert.ok(!plate.showing&&!body.querySelectorAll('.glass-plate').some(one=>!one.hidden))
  }
  // A beat that only says a line needs the plate: whatever runs more than that shows its own words.
  for(const {cue} of sagaBeats)if(cue&&!['s05-mid-3','s09-mid-4'].includes(cue))assert.ok(plateWords[cue],cue+' is heard and nobody sees who speaks')
})

test('with the sound off the words come all the same, one after the other and never over somebody else',()=>{
  for(const master of [.8,0]) {
    const sound=new Soundtrack(),seen:string[]=[],played:string[]=[]
    const tape={pending:false,enable(){},clear(){},play(id:string){played.push(id)}}
    Object.assign(sound,{beatVoice:tape,scene:'race',master})
    for(const id of ['s02-mid-2','s09-mid-5'])sound.sagaCue(id,true,0,()=>seen.push(id))
    sound.sagaCue('of the kit')
    sound.sagaFrame(.1,false)
    assert.deepEqual(seen,[],'another plate still stands there')
    sound.sagaFrame(.1)
    assert.deepEqual(seen,['s02-mid-2'])
    tape.pending=true
    for(let i=0;i<20;i++)sound.sagaFrame(.1)
    assert.deepEqual(seen,['s02-mid-2'],'the first one is still being said')
    tape.pending=false
    for(let i=0;i<40;i++)sound.sagaFrame(.1)
    assert.deepEqual(seen,['s02-mid-2','s09-mid-5'])
    assert.equal(played.length,master?3:0)
  }
})

test('Halli, whom nobody has met, asks for fish with his name over his words; at the fire he needs it no longer',t=>{
  const body=miniDocument(t),host=new MissionHost(body as unknown as HTMLElement,{say(){}} as unknown as FieldContext)
  host.words(fishingLines)
  const named=(id:string)=>{host.say(id);for(let i=0;i<200&&host.speaking!==id;i++)host.frame(.1);return !body.querySelector('.glass-plate b')!.hidden}
  assert.ok(named('fishing-start'))
  assert.ok(shownText(body).includes('Halli í Hrauni'))
  assert.ok(!named('fishing-pan'))
  host.dispose()
})
