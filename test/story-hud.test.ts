import assert from 'node:assert/strict'
import test from 'node:test'
import { setLanguage } from '../src/i18n'
import { storyBook, storyCast, type StoryPerson } from '../src/story-book'
import { storyDirection, storyPicker, storyPrompt, storyResult, storySuccess } from '../src/story-hud'
import { StoryPlay, readStoryJournal } from '../src/story-play'
import { storyPortrait } from '../src/story-portraits'

test('all thirteen story portraits have distinct artwork, including the four story-only faces',()=>{
  const people=Object.keys(storyCast) as StoryPerson[]
  const portraits=people.map(storyPortrait)
  assert.equal(new Set(portraits).size,people.length)
  for(const drawing of portraits) {
    assert.match(drawing,/^<svg .*viewBox="0 0 240 240"/)
    assert.match(drawing,/aria-hidden="true"/)
    assert.doesNotMatch(drawing,/undefined|NaN/)
  }
})

function actions(html:string) {
  return Array.from(html.matchAll(/data-act="([^"]+)"/g),m=>m[1])
}

test('every picture takes one press to play, with completed, current and fresh chapters available',()=>{
  const completed=storyBook.slice(0,3).map(c=>c.id)
  const selected=3, active={id:storyBook[selected].id,step:1,target:0}
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    const html=storyPicker(selected,completed,{[active.id]:active})
    assert.deepEqual(actions(html),['christmas',...storyBook.map((_,i)=>'story-'+i),'garage'])
    assert.doesNotMatch(html,/disabled|undefined|NaN/)
    assert.ok(html.includes('3 / '+storyBook.length))
    assert.ok(html.includes(lang==='is'?'Hlaða á Brekku':'Barn at Brekka'))
    assert.ok(html.includes(lang==='is'?'Halda áfram':'Continue'))
    assert.ok(html.includes(storyBook[selected].steps[1].label))
    for(const [i,chapter] of storyBook.entries()) {
      assert.ok(html.includes(chapter.title))
      if(i<3)assert.ok(html.includes(chapter.reward))
    }
    assert.equal(html.match(/story-choice selected/g)?.length,1)
    assert.ok(html.includes('data-act="story-3" class="story-choice selected"'))
    assert.doesNotMatch(storyPicker(0,[],null),/Halda áfram|Continue/)
  }
})

test('the souvenir names and actions follow the chosen language and last chapter',()=>{
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    for(const [i,chapter] of storyBook.entries()) {
      const html=storyResult(i)
      const buttons=['story-retry','story-menu','home']
      if(i+1<storyBook.length)buttons.unshift('story-next')
      assert.deepEqual(actions(html),buttons)
      assert.ok(html.includes(chapter.title))
      assert.ok(html.includes(chapter.reward))
      assert.ok(html.includes(lang==='is'?'Minjagripur':'Souvenir'))
      assert.doesNotMatch(html,/undefined|NaN/)
    }
  }
})

test('driver keeps the pedal through rolling pickups and waits only at automatic handoffs',()=>{
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    for(const chapter of storyBook) {
      const play=new StoryPlay(chapter,false)
      play.phase='drive'
      for(const [step,goals] of play.route.entries()) {
        play.step=step
        for(const [target,goal] of goals.entries()) {
          play.target=target
          play.progress=0
          play.distance=goal.radius+.01
          assert.equal(storyPrompt(play).key,'throttle')
          play.distance=goal.radius
          const prompt=storyPrompt(play)
          const handoff=['stack','sort','deliver'].includes(goal.action)
          assert.equal(prompt.key,handoff?null:'throttle')
          if(handoff) {
            const labels={
              stack:['Rúllurnar fara í stafla!','The bales are stacking up!'],
              sort:['Pokarnir fara í gáminn!','The bags are going in the bin!'],
              deliver:['Fullorðna fólkið tekur við!','The grown-ups take it from here!'],
            }
            assert.equal(prompt.label,labels[goal.action as keyof typeof labels][Number(lang==='en')])
            play.progress=.25
            play.distance=goal.radius+1
            assert.deepEqual(storyPrompt(play),prompt)
          } else if(play.pickup) {
            play.progress=.25
            assert.deepEqual(storyPrompt(play),{key:'throttle',label:lang==='is'?'Svona já!':'That’s it!'})
          }
        }
      }
    }
  }
})

test('the arrow and spoken turn use the same relative bearing in either language',()=>{
  setLanguage('is')
  assert.deepEqual(storyDirection(0),{degrees:0,direction:'Beint áfram'})
  assert.deepEqual(storyDirection(Math.PI/2),{degrees:90,direction:'Til hægri'})
  assert.deepEqual(storyDirection(-Math.PI/2),{degrees:-90,direction:'Til vinstri'})
  assert.equal(storyDirection(Math.PI).direction,'Snúðu við')
  setLanguage('en')
  assert.equal(storyDirection(-Math.PI).direction,'Turn around')
  assert.equal(storyDirection(.002).direction,'Ahead')
  assert.equal(storyDirection(.6).direction,'Right')
  assert.equal(storyDirection(-.6).direction,'Left')
})

test('success lasts for the full reward window and only boosted gates promise boost',()=>{
  const play=new StoryPlay(storyBook.find(chapter=>chapter.id==='snowmobile')!,false)
  play.phase='drive'
  play.target=2
  setLanguage('is')
  assert.equal(storySuccess(play),'')
  play.spark=1
  assert.equal(storySuccess(play),'Markmið 2 · Nitró!')
  play.spark=.02
  setLanguage('en')
  assert.equal(storySuccess(play),'Goal 2 · Boost!')
  const sheep=new StoryPlay(storyBook[0],false)
  sheep.phase='drive'
  sheep.step=1
  sheep.spark=1
  assert.equal(storySuccess(sheep),'Goal 3')
  sheep.helped=true
  assert.equal(storySuccess(sheep),'Goal 3')
  assert.equal(storySuccess(sheep,true),'Goal 3 · Teamwork!')
  setLanguage('is')
  assert.equal(storySuccess(sheep),'Markmið 3')
  assert.equal(storySuccess(sheep,true),'Markmið 3 · Samvinna!')
  sheep.spark=0
  assert.equal(storySuccess(sheep),'')
})

test('each chapter advertises the checkpoint it will resume, even on a replay',()=>{
  const [one,two]=storyBook
  const saved=JSON.stringify({completed:[one.id],
    checkpoints:{[one.id]:{id:one.id,step:1,target:0}},
    active:{id:two.id,step:1,target:0}})
  const journal=readStoryJournal({getItem:()=>saved,setItem:()=>{}})
  assert.equal(journal.active?.id,two.id)
  for(const lang of ['en','is'] as const) {
    setLanguage(lang)
    const html=storyPicker(1,journal.completed,journal.checkpoints)
    const resume=lang==='is'?'Halda áfram':'Continue'
    for(const chapter of [one,two]){
      const label=chapter.steps[1].label
      assert.ok(html.includes(chapter.title+' · '+resume+' · '+label))
      assert.ok(html.includes('<span>'+label+'</span>'))
    }
    assert.equal(html.match(/story-choice selected/g)?.length,1)
    assert.ok(html.includes('data-act="story-1" class="story-choice selected"'))
  }
})
