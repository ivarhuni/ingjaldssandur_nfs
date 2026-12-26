import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { sceneLines } from '../src/cutscene'
import { films } from '../src/cutscenes'
import { isIcelandic, setLanguage } from '../src/i18n'
import { boardArt, rivalName } from '../src/kappalisti-board'
import { rivalReel } from '../src/kappakort'
import { readLadder } from '../src/kappalisti'
import { installSagaSteps, sagaChapters } from '../src/saga-chapters'
import { sagaDrives } from '../src/saga-beats'
import { storyVoiceClips } from '../src/story-voices'

// The ghost of the story is called Brekkuskotta, in both languages (owner, 25 December 2026). She is a she. "Draugur"
// is only what somebody may say of ghosts in general, and what one's own earlier lap is called in a time trial.

const general=new Set(['s06-open-2','s06-mid-6','s06-mid-7'])

test('nobody in the story calls her the ghost any more, spoken or written',t=>{
  const was=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(was))
  for(const [id,{text}] of Object.entries(storyVoiceClips))
    if(!general.has(id))assert.doesNotMatch(text,/draug/i,id)
  for(const {scene} of Object.values(films)) {
    const words=[scene.title,...scene.shots.flatMap(s=>s.card?[s.card]:[]),...sceneLines(scene).filter(l=>!general.has(l.cue))]
    for(const {is,en} of words)assert.doesNotMatch(is+' / '+en,/draug|ghost/i,scene.id)
  }
  installSagaSteps(sagaDrives)
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    assert.equal(rivalName(1),'Brekkuskotta')
    assert.match(boardArt(readLadder()),/>Brekkuskotta</)
    assert.equal(rivalReel('outline').films[0].scene.title[lang],'Brekkuskotta')
    assert.deepEqual(sagaChapters.filter(c=>/Brekkuskotta/.test(c.title)).map(c=>c.place),['airstrip','alfadalur'])
    for(const c of sagaChapters)assert.doesNotMatch(c.title,/draug|ghost/i)
    for(const id of ['chase','road-624'] as const) {
      const drive=sagaDrives[id]
      assert.ok(drive&&drive!=='duel')
      assert.match(drive.errand(),/Brekkuskott[au]/)
    }
  }
})

test('she is a she, from the list to the last drive',()=>{
  const said=(id:string)=>storyVoiceClips[id].text
  assert.match(said('s02-open-3'),/Brekkuskotta.*henni/)
  assert.match(said('vaktin-mummi-2'),/hún/)
  assert.match(said('s07-open-8'),/henni/)
  assert.match(said('s07-play-4'),/^Hún/)
  assert.match(said('s10-pipur-1'),/ein eftir.*hana/)
  // The joke of the whole hunt: her name said all along where she was from.
  assert.match(said('s07-hver-ertu-1'),/Brekkuskotta/)
  assert.match(said('s07-hver-ertu-2'),/Kolla á Brekku að ýlfra/)
})
