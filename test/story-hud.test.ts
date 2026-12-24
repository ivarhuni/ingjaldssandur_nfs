import assert from 'node:assert/strict'
import test from 'node:test'
import { setLanguage } from '../src/i18n'
import { storyBook, storyCast, type StoryPerson } from '../src/story-book'
import { cars, makeTune } from '../src/cars'
import { road624 } from '../src/road-624'
import { RoamDrive } from '../src/roam-drive'
import {
  chapterCover, pageSnapshot, storyDirection, storyDistance, storyHudMarkup, storyHudWords, storyPicker, storyPrompt,
  storyResult, storySpeed, StoryHud,
} from '../src/story-hud'
import { StoryPlay, readStoryJournal } from '../src/story-play'
import { storyPortrait } from '../src/story-portraits'
import { terrainFor } from '../src/terrain-height'
import type { Drive } from '../src/types'
import { digitsIn, visibleText } from './visible-text'
import type { FieldContext } from '../src/field'
import { miniDocument, shownText } from './mini-dom'
import { readFileSync } from 'node:fs'
import { storyCall } from '../src/handset'
import { hornAnswer } from '../src/story-horn'
import { plateSeconds, storyVoiceId } from '../src/story-voice'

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
          assert.equal(storyPrompt(play),'throttle')
          play.distance=goal.radius
          const handoff=['stack','sort','deliver'].includes(goal.action)
          assert.equal(storyPrompt(play),handoff?null:'throttle')
          play.progress=.25
          if(handoff)play.distance=goal.radius+1
          assert.equal(storyPrompt(play),handoff?null:'throttle')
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

// R6: things, not digits, in anything the child looks at. Numbers stay in
// assistive text.
const shown=digitsIn
const hint=(action:string)=>({item:'V',throttle:'W',reset:'R'})[action]

test('the drive HUD keeps every number in assistive text',()=>{
  const html=storyHudMarkup()
  assert.deepEqual(digitsIn(visibleText(html)),[])
  for(const node of ['<b data-distance class="hud-assistive">','<small class="story-speed hud-assistive"><strong></strong> km/h</small>',
    '<b data-tally class="hud-assistive"'])
    assert.ok(html.includes(node),node)
  for(const metres of [0,.4,3,14.9,15,39,40,89,90,179,180,2400]) {
    const {pips,label}=storyDistance(metres)
    assert.ok(pips>=0 && pips<=5)
    assert.match(label,/^\d+ m$/)
    assert.ok(pips>=storyDistance(Math.max(0,metres-1)).pips,'pips never grow as the stop nears')
  }
  assert.equal(storyDistance(0).pips,0)
  assert.equal(storyDistance(2400).pips,5)
  assert.equal(storySpeed(0),'0')
  assert.equal(storySpeed(-3),'R 11')
  assert.equal(storySpeed(12),'43')
})

test('the chapter book shows ten stickers and no digit',()=>{
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    for(const done of [0,3,10]) {
      const completed=storyBook.slice(0,done).map(c=>c.id)
      const html=storyPicker(Math.min(done,9),completed,{[storyBook[4].id]:{step:1}})
      const texts=visibleText(html)
      assert.ok(texts.includes(storyBook[0].title))
      assert.deepEqual(digitsIn(texts),[],lang+' '+done)
      const stickers=html.match(/<span class="story-stickers"[^>]*>([\s\S]*?)<\/span>\n/)![1]
      assert.equal(stickers.match(/<i/g)?.length,10)
      assert.equal(stickers.match(/class="got"/g)?.length??0,done)
      assert.ok(html.includes(done+' / '+storyBook.length),'the count stays for screen readers')
    }
    for(const [i,chapter] of storyBook.entries()) {
      assert.deepEqual(digitsIn(visibleText(storyResult(i))),[])
      assert.ok(storyResult(i).includes(lang==='is'?(i+1)+'. kafla lokið':'Chapter '+(i+1)+' complete'))
      assert.deepEqual(digitsIn(visibleText(chapterCover(chapter.id))),[])
    }
    assert.deepEqual(digitsIn(visibleText(pageSnapshot('feed','Matur',4,9))),[])
    assert.equal(pageSnapshot('feed','Matur',4,9).match(/class="inked"/g)?.length,4)
  }
})

test('every HUD state of every chapter shows no digit',()=>{
  const land=terrainFor(road624)
  const pedal:Drive={throttle:1,steer:0,brake:0,handbrake:false,reset:false,
    clutch:0,boost:false,shiftUp:false,shiftDown:false}
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    for(const chapter of storyBook) for(const coop of [false,true]) {
      const car=cars.find(c=>c.id===chapter.car)!
      const run=new RoamDrive(land,car,makeTune(car))
      const story=new StoryPlay(chapter,false,()=>{},{getItem:()=>null,setItem:()=>{}})
      story.place(run)
      const seen=new Set<string>()
      const look=()=>{
        const words=storyHudWords(story,hint)
        for(const text of Object.values(words))if(text)seen.add(text)
      }
      for(let i=0;story.phase==='intro' && i<40;i++){look();story.advance()}
      for(let i=0;story.phase==='drive' && i<120*60;i++) {
        look()
        run.update(1/60,story.controls(1/60,run,pedal))
        story.update(1/60,run,pedal)
      }
      assert.equal(story.phase,'outro',chapter.id)
      for(let i=0;story.phase==='outro' && i<40;i++){look();story.advance()}
      assert.deepEqual(shown([...seen]),[],lang+' '+chapter.id+(coop?' pair':''))
    }
  }
})

test('the rendered drive HUD shows no digit in any chapter, page or ending, alone or in a pair',t=>{
  const land=terrainFor(road624)
  const pedal:Drive={throttle:1,steer:0,brake:0,handbrake:false,reset:false,
    clutch:0,boost:false,shiftUp:false,shiftDown:false}
  // Every chapter alone and in a pair in Icelandic, alone in English.
  let allPages=0
  const runs=[...storyBook.flatMap(c=>[[c,'is',false],[c,'is',true]] as const),...storyBook.map(c=>[c,'en',false] as const)]
  for(const [chapter,lang,coop] of runs) {
    setLanguage(lang)
    const body=miniDocument(t)
    const ctx={hud:body,hint,motion:false,driverHero:()=>'aron'} as unknown as FieldContext
    const car=cars.find(c=>c.id===chapter.car)!
    const run=new RoamDrive(land,car,makeTune(car))
    const story=new StoryPlay(chapter,false,()=>{},{getItem:()=>null,setItem:()=>{}})
    story.place(run)
    const hud=new StoryHud(ctx)
    const seen=new Set<string>(),near=new Set<string>()
    let pages=0,tick=0,state=''
    // Read the screen every fourth tick and whenever the story moves on.
    const look=()=>{
      hud.update(story,run.speed,coop)
      const now=[story.phase,story.step,story.target,!!story.game,story.spark>0,story.canHelp,story.helped].join()
      if(tick++%4 && now===state)return
      state=now
      for(const text of shownText(body))seen.add(text)
      near.add(body.querySelector('[data-near]')!.innerHTML)
      if(story.game) {
        pages++
        // One player keeps the key he drove here with. A helper has a key of their own.
        assert.equal(body.querySelector('[data-help]')!.textContent,hint(coop?'item':'throttle'))
      }
    }
    for(let i=0;story.phase==='intro' && i<40;i++){look();story.advance()}
    for(let i=0;story.phase==='drive' && i<120*60;i++) {
      look()
      const input={...pedal,helper:coop,item:coop && story.canHelp}
      run.update(1/60,story.controls(1/60,run,input))
      story.update(1/60,run,input)
    }
    assert.equal(story.phase,'outro',chapter.id)
    for(let i=0;story.phase==='outro' && i<40;i++){look();story.advance()}
    const label=lang+' '+chapter.id+(coop?' pair':'')
    assert.ok(seen.has(chapter.title),label)
    assert.ok(near.size>=2,label+': the distance pips change')
    allPages+=pages
    assert.deepEqual(shown([...seen]),[],label)
    hud.dispose()
  }
  assert.ok(allPages>0,'the pass reaches the pages')
})

test('on the move a line is the radio strip alone, with no key, button or horn beside it',t=>{
  setLanguage('is')
  const body=miniDocument(t)
  const ctx={hud:body,hint,motion:false,driverHero:()=>'aron'} as unknown as FieldContext
  const hud=new StoryHud(ctx)
  const story=new StoryPlay(storyBook[0],false,()=>{},{getItem:()=>null,setItem:()=>{}})
  hud.update(story,0)
  assert.equal(body.querySelector('.story-hud')!.dataset.phase,'intro','a parked line keeps the wide panel')
  story.phase='drive'
  story.step=1
  for(const coop of [false,true]) {
    hud.update(story,0,coop)
    assert.equal(body.querySelector('.story-hud')!.dataset.phase,'drive')
    const words=shownText(body)
    assert.ok(words.includes(story.line.text))
    for(const word of words)assert.doesNotMatch(word,/^R$|Flauta|Enter|Áfram|Komið|Haltu inni/)
  }
  hud.dispose()
})

test('the speaker leaves the road half a second after the line, and stands through a conversation',t=>{
  setLanguage('is')
  const body=miniDocument(t)
  const hud=new StoryHud({hud:body,hint,motion:false} as unknown as FieldContext)
  const story=new StoryPlay(storyBook.find(c=>c.id==='rally')!,false,()=>{},{getItem:()=>null,setItem:()=>{}})
  const plate=()=>!body.querySelector('.story-voice')!.hidden
  hud.update(story,0)
  story.clock=60
  hud.update(story,0)
  assert(plate(),'the opening conversation')
  story.phase='drive'
  story.step=1
  story.clock=70
  hud.update(story,0)
  assert(plate())
  const last=plateSeconds(storyVoiceId(story))
  assert(last>1 && last<12)
  story.clock=70+last-.1
  hud.update(story,0)
  assert(plate())
  story.clock=70+last+.1
  hud.update(story,0)
  assert(!plate())
  story.phase='outro'
  story.lineIndex=-1
  hud.update(story,0)
  assert(!plate(),'not again while the car rolls to rest')
  story.lineIndex=0
  hud.update(story,0)
  assert(plate())
  hud.dispose()
})

test('the seat keys are told exactly when a press answers the radio',t=>{
  setLanguage('is')
  const body=miniDocument(t)
  const ctx={hud:body,hint:()=>'R',motion:false,driverHero:()=>'aron'} as unknown as FieldContext
  const hud=new StoryHud(ctx)
  let calls=0
  for(const chapter of storyBook) for(const step of chapter.steps.keys()) {
    const story=new StoryPlay(chapter,false,()=>{},{getItem:()=>null,setItem:()=>{}})
    story.phase='drive'
    story.step=step
    if(story.game)continue
    if(storyCall(story))calls++
    for(const transmitting of [false,true]) for(const carried of [false,true]) {
      body.toggleAttribute('data-transmitting',transmitting)
      story.carried=carried
      hud.update(story,0)
      // What main.ts's field loop sounds for a press at this moment.
      const sound=hornAnswer(story.phase,'car',transmitting || story.calling)
      const label=chapter.id+' '+step+(transmitting?' transmitting':'')+(carried?' carried':'')
      assert.equal(body.hasAttribute('data-kvitta-radio'),sound==='radio',label)
    }
  }
  assert.ok(calls>10,'call lines show the horn once the clip has ended')
  const parked=new StoryPlay(storyBook[0],false,()=>{},{getItem:()=>null,setItem:()=>{}})
  body.toggleAttribute('data-transmitting',false)
  hud.update(parked,0)
  assert.ok(body.hasAttribute('data-kvitta-radio'),'a parked line is answered over the radio')
  hud.dispose()
  assert.equal(body.hasAttribute('data-kvitta-radio'),false)
})

test('a plate without a line is not drawn, on the road or at the end',()=>{
  const css=readFileSync(new URL('../src/story.css',import.meta.url),'utf8')
  assert.match(css,/^\.story-hud\[data-phase\] \.story-page \.story-voice\[hidden\] \{display:none\}$/m)
})

test('the radio strip caption reads at 4.5 to 1 over any picture',()=>{
  const css=readFileSync(new URL('../src/story.css',import.meta.url),'utf8')
  const root=readFileSync(new URL('../src/style.css',import.meta.url),'utf8')
  const colour=(source:string,name:string)=>source.match(new RegExp('--'+name+':(#[0-9a-f]{6,8})'))![1]
  const rgba=(hex:string)=>[1,3,5,7].map(i=>i<hex.length?parseInt(hex.slice(i,i+2),16)/255:1)
  const over=(top:string,below:number[])=>{
    const [r,g,b,a]=rgba(top)
    return [r,g,b].map((c,i)=>c*a+below[i]*(1-a))
  }
  const luminance=(rgb:number[])=>{
    const [r,g,b]=rgb.map(c=>c<=.03928?c/12.92:((c+.055)/1.055)**2.4)
    return .2126*r+.7152*g+.0722*b
  }
  const contrast=(a:number[],b:number[])=>{
    const [hi,lo]=[luminance(a),luminance(b)].sort((x,y)=>y-x)
    return (hi+.05)/(lo+.05)
  }
  const ink=colour(css,'ink'),ice=rgba(colour(root,'ice'))
  for(const picture of [[1,1,1],[0,0,0],[1,1,0],[.4,.8,.9]]) {
    const strip=over(ink,picture)
    assert.ok(contrast([1,1,1],strip)>=4.5,'caption')
    assert.ok(contrast(ice,strip)>=4.5,'speaker name')
  }
})
