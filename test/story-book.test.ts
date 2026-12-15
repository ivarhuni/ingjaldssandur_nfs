import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, isTractor } from '../src/cars'
import { isIcelandic, setLanguage } from '../src/i18n'
import { storyBook, storyCast, storyTitle, type StoryChapter, type StoryId } from '../src/story-book'
import { storyRoute } from '../src/story-play'

const chapter=(id:StoryId)=>storyBook.find(c=>c.id===id)!
const lines=(c:StoryChapter)=>[...c.intro,...c.steps.map(s=>s.line),...c.outro]

test('the log follows one year from calling Kolla to the family finish',()=>{
  assert.deepEqual(storyBook.map(c=>c.id),
    ['sheep','mow','rake','bale','wrap','rubbish','feed','bonfire','snowmobile','rally'])
  assert.deepEqual(storyBook.filter(c=>c.winter).map(c=>c.id),['feed','bonfire','snowmobile'])
  assert.equal(chapter('bonfire').light,'aurora')
  for(const c of storyBook) {
    const car=cars.find(v=>v.id===c.car)
    assert.ok(car,c.id)
    if(['mow','rake','bale','wrap','feed'].includes(c.id))assert.ok(isTractor(car),c.id)
    assert.ok(c.steps.length>=2 && c.steps.length===storyRoute(c.id).length,c.id)
    for(const scene of [c.intro,c.outro])assert.ok(scene.length===1 || scene.length===2,c.id)
  }
  assert.equal(storyBook.reduce((count,c)=>count+c.steps.length,0),21)
})

test('Jói and Aron are silent in every scene and job, with all eleven neighbours and relatives speaking',()=>{
  const heroes=new Set(['aron','joi'])
  assert.equal(storyCast.aron.name,'Aron Máni')
  assert.equal(storyCast.joi.name,'Jói Afi')
  const supporting=Object.keys(storyCast).filter(id=>!heroes.has(id))
  assert.equal(supporting.length,11)
  const voices=new Set<string>()
  for(const c of storyBook)for(const {speaker} of lines(c)) {
    assert.ok(!heroes.has(speaker),c.id+' · '+speaker)
    voices.add(speaker)
  }
  assert.deepEqual(voices,new Set(supporting))
})

test('Aron is invited to help in every chapter and starts the race that answers the opening question',t=>{
  const previous=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(previous))
  for(const language of ['is','en'] as const) {
    setLanguage(language)
    const is=language==='is'
    for(const c of storyBook)assert.ok(lines(c).some(l=>l.text.includes('Aron')),c.id)
    assert.match(chapter('sheep').intro[0].text,is?/Aron Máni.*markið\?/:/Aron Máni.*finish line\?/)
    const finale=chapter('rally')
    assert.ok(finale.intro.some(l=>l.text.includes(is?'Aron Máni, þú ræsir':'Aron Máni, you start')))
    assert.match(finale.outro[0].text,is?/Þar sem allir bíða/:/Where everyone’s waiting/)
    assert.match(finale.outro.at(-1)!.text,is?/Jói.*ykkur tvo/:/Jói.*two of you/)
  }
})

test('switching language updates every reading on the same chapter and keeps names and save ids',t=>{
  const previous=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(previous))
  const cast=Object.values(storyCast)
  const ids=()=>[...cast.map(p=>p.name),...storyBook.map(c=>c.id),...storyBook.flatMap(lines).map(l=>l.speaker)]
  const copy=()=>[storyTitle(),...cast.map(p=>p.role),...storyBook.flatMap(c=>
    [c.title,c.reward,...c.steps.map(s=>s.label),...lines(c).map(l=>l.text)])]
  setLanguage('is')
  const original=ids(),is=copy()
  assert.equal(storyTitle(),'Hringurinn okkar')
  setLanguage('en')
  assert.equal(storyTitle(),'Our Lap')
  assert.deepEqual(ids(),original)
  copy().forEach((text,i)=>assert.notEqual(text,is[i],text))
  setLanguage('is')
  assert.deepEqual(copy(),is)
})

test('chapter list, prompts and speech stay short, complete and distinct in both languages',t=>{
  const previous=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(previous))
  function check(text:string,limit:number) {
    assert.ok(text.length>0 && text.length<=limit,text)
    assert.equal(text,text.trim())
    assert.doesNotMatch(text,/main character|aðalpersóna|aðalsöguhetja|[\r\n<>]/iu)
  }
  for(const language of ['is','en'] as const) {
    setLanguage(language)
    for(const {name,role} of Object.values(storyCast)) {
      check(name,20)
      check(role,60)
    }
    assert.equal(new Set(storyBook.map(c=>c.reward)).size,storyBook.length)
    assert.equal(new Set(storyBook.map(c=>c.title)).size,storyBook.length)
    for(const c of storyBook) {
      check(c.title,22)
      check(c.reward,22)
      for(const s of c.steps)check(s.label,40)
      for(const l of lines(c))check(l.text,80)
    }
  }
})

test('the two Mummis, great-grandparents and adult bonfire stay unambiguous',t=>{
  const previous=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(previous))
  const {brodir,sigurvins,kristjan,arelia}=storyCast
  assert.equal(brodir.name,'Mummi')
  assert.equal(sigurvins.name,'Mummi Sigurvins')
  const rubbish=chapter('rubbish').steps[1].line
  const fire=chapter('bonfire')
  assert.equal(rubbish.speaker,'betty')
  assert.equal(fire.intro[1].speaker,'arelia')
  setLanguage('is')
  assert.match(brodir.role,/Guðmundur.*bróðir Jóa/)
  assert.match(sigurvins.role,/vinur Jóa/i)
  assert.match(kristjan.role,/langafi/)
  assert.match(arelia.role,/langamma/)
  assert.match(rubbish.text,/gáminn/)
  assert.match(fire.intro[1].text,/hreint timbur.*fullorðna fólkið/i)
  assert.match(fire.steps.at(-1)!.line.text,/langt frá eldinum/)
  setLanguage('en')
  assert.match(brodir.role,/Guðmundur.*brother/)
  assert.match(sigurvins.role,/friend/)
  assert.match(kristjan.role,/great-grandpa/)
  assert.match(arelia.role,/great-grandma/)
  assert.match(rubbish.text,/skip/)
  assert.match(fire.intro[1].text,/clean wood.*grown-ups/i)
  assert.match(fire.steps.at(-1)!.line.text,/well back from the fire/)
})
