import assert from 'node:assert/strict'
import test from 'node:test'
import type { FieldContext } from '../src/field'
import { flightCue, flightPanel, flightSymbol, horizonTransform, liftKeys } from '../src/flight-hud'
import { keyName, readKeyboardLayout } from '../src/input'
import { setLanguage } from '../src/i18n'
import { miniDocument, shownText } from './mini-dom'
import { digitsIn } from './visible-text'
import { FlightPlay } from '../src/flight-play'
import { flightRoute, type FlightAction } from '../src/flight-routes'
import { heliCues } from '../src/flight-heli-cues'
import type { SpokenLine } from '../src/flight-voice'

test('aircraft ask for one press and acknowledge a queued or running job without requesting another',()=>{
  const job={goal:{action:'lift'},canAct:true,queued:false,progress:0} as const
  assert.equal(flightCue({...job,canAct:false}),'fly')
  assert.equal(flightCue(job),'press')
  assert.equal(flightCue({...job,queued:true}),'armed')
  assert.equal(flightCue({...job,canAct:false,queued:true}),'armed')
  assert.equal(flightCue({...job,queued:true,progress:.5}),'busy')
  assert.equal(flightCue({...job,canAct:false,progress:.03}),'busy')
  assert.equal(flightCue({...job,goal:{action:'land'},canAct:false}),'land')
})

test('following only the on-screen prompts reaches every job and lands all three aircraft',()=>{
  for(const id of ['heli','plane','haywing'] as const) {
    const play=new FlightPlay(id,()=>0,false)
    while(play.phase==='intro')play.advance()
    const pressed=new Map<number,number>()
    for(let i=0;i<9000 && play.phase==='drive';i++) {
      const cue=flightCue(play)
      if(cue==='press') {
        assert.ok(play.interact)
        // Only the helicopter's winch asks again: one press per counted pull.
        const asks=(pressed.get(play.target)??0)+1
        assert.ok(asks<=(id==='heli' && play.goal.action==='lift'?3:1),id+' requested another press for '+play.goal.action)
        pressed.set(play.target,asks)
      }
      play.update(.1,{
        steer:0,throttle:cue==='fly'||cue==='armed'?1:0,item:cue==='press',
        brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false,
      })
    }
    assert.equal(play.phase,'outro',id+' stopped at '+play.goal.action)
    assert.equal(pressed.size,play.total)
    assert.equal(play.jobs,play.total)
    assert.ok(play.landed)
  }
})

test('a right bank tilts the horizon left, climbing moves it down and steep pitch stays inside the bezel',()=>{
  assert.equal(horizonTransform(0,0),'rotate(0 32 32) translate(0 0)')
  assert.equal(horizonTransform(.25,Math.PI/6),'rotate(-30 32 32) translate(0 11)')
  assert.equal(horizonTransform(-.25,-Math.PI/6),'rotate(30 32 32) translate(0 -11)')
  assert.match(horizonTransform(Math.PI/2,0),/translate\(0 23\)$/)
  assert.match(horizonTransform(-Math.PI/2,0),/translate\(0 -23\)$/)
})

test('all routes have a matching picture at each mark, including distinct loading and unloading pictures',()=>{
  const artwork=new Map<FlightAction,string>()
  for(const id of ['heli','plane','haywing'] as const) {
    for(const goal of flightRoute(id,()=>1)) {
      const drawing=flightSymbol(goal.action)
      assert.match(drawing,/^<svg viewBox="0 0 64 64"/)
      assert.match(drawing,/aria-hidden="true"/)
      assert.doesNotMatch(drawing,/undefined|NaN/)
      artwork.set(goal.action,drawing)
    }
  }
  assert.notEqual(artwork.get('lift'),artwork.get('deliver'))
  assert.equal(artwork.get('land'),artwork.get('approach'))
  assert.equal(new Set(artwork.values()).size,artwork.size-1)
})

test('every flight shows jobs, distance, height and speed as rows, never digits',t=>{
  for(const lang of ['is','en'] as const) for(const id of ['heli','plane','haywing'] as const) {
    setLanguage(lang)
    const body=miniDocument(t)
    const ctx={hud:body,hint:(key:string)=>key==='item'?'V':'W'} as unknown as FieldContext
    const play=new FlightPlay(id,()=>0,false)
    const panel=flightPanel(ctx,play,()=>'Enter',()=>{})
    const seen=new Set<string>()
    let rungs=0
    const look=()=>{
      panel.update()
      for(const text of shownText(body))seen.add(text)
      rungs=Math.max(rungs,body.querySelectorAll('[data-high] i.got').length)
    }
    while(play.phase==='intro'){look();play.advance()}
    for(let i=0;i<9000 && play.phase==='drive';i++) {
      look()
      const cue=flightCue(play)
      play.update(.1,{steer:0,throttle:cue==='fly'||cue==='armed'?1:0,item:cue==='press',
        brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false})
    }
    assert.equal(play.phase,'outro')
    look()
    assert.ok(rungs>=2,id+' climbs at least two rungs')
    assert.ok(seen.has(lang==='is'?'Hæð':'Height'))
    assert.deepEqual(digitsIn([...seen]),[],lang+' '+id)
  }
})

test('height keys read as keys: no slash separator to mistake for a key, and readable codes without a layout map',async ()=>{
  await readKeyboardLayout({})
  assert.equal(liftKeys('E','Q'),'E ↑  Q ↓')
  assert.equal(liftKeys(keyName('Quote'),keyName('Slash')),"' ↑  / ↓")
  assert.equal(liftKeys('Stick ↑','Stick ↓'),'Stick ↕')
})

// Þyrlubjörgun's pictures (spec heli 12): a press with the job's picture, the
// real key and a tapping hand; the pedal held otherwise; three pips on the winch.
test('the heli prompt pictures each job with the real key and a hand, and the helper\'s key for the tool in a pair',t=>{
  setLanguage('is')
  for(const coop of [false,true]) {
    const body=miniDocument(t)
    // StoryControls.label: without a seat a pair names the helper's key for the tool.
    const hint=(key:string,seat?:'driver'|'helper')=>key==='item'?coop&&seat!=='driver'?'J':'V':key==='throttle'?'W':'R'
    const ctx={hud:body,hint} as unknown as FieldContext
    const play=new FlightPlay('heli',()=>0,false)
    const panel=flightPanel(ctx,play,()=>'Enter',()=>{})
    const root=body.querySelector('.flight-hud')!
    const key=()=>body.querySelector('.flight-prompt kbd')!.textContent
    panel.update()
    assert.equal(root.getAttribute('data-prompt'),'hold','the intro shows the pedal held')
    assert.equal(key(),'W')
    while(play.phase==='intro')play.advance()
    const asks=new Map<number,number>(),actions=new Set<string>()
    let pips=0
    for(let i=0;i<9000 && play.phase==='drive';i++) {
      panel.update()
      const cue=flightCue(play)
      if(cue==='press') {
        assert.equal(root.getAttribute('data-prompt'),'press',play.goal.action)
        assert.equal(key(),coop?'J':'V')
        assert.match(body.querySelector('.flight-prompt [data-picture]')!.innerHTML,/^<svg/)
        asks.set(play.target,(asks.get(play.target)??0)+1)
        actions.add(play.goal.action)
      }
      if(cue==='fly') {
        assert.notEqual(root.getAttribute('data-prompt'),'press')
        if(root.getAttribute('data-prompt')==='hold')assert.equal(key(),'W')
      }
      if(play.goal.action==='lift')pips=Math.max(pips,Number(root.getAttribute('data-pips')))
      else assert.equal(root.getAttribute('data-pips'),'-1')
      play.update(.1,{steer:0,throttle:cue==='fly'||cue==='armed'?1:0,item:cue==='press',
        brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false})
    }
    assert.equal(play.phase,'outro')
    assert.deepEqual([...actions].sort(),['deliver','lift','search','touchdown'])
    // A press before each of the three winch pulls, one for every other job.
    for(const [target,count] of asks)assert.equal(count,play.goals[target].action==='lift'?3:1,play.goals[target].action)
    assert.equal(pips,3)
    panel.update()
    assert.equal(root.getAttribute('data-prompt'),'none')
  }
})

test('the heli\'s three slots fill at jobs 3, 6 and 7, and the lamb\'s is a question mark until the call',t=>{
  setLanguage('is')
  const body=miniDocument(t)
  const ctx={hud:body,hint:(key:string)=>key==='item'?'V':'W'} as unknown as FieldContext
  const play=new FlightPlay('heli',()=>0,false)
  const panel=flightPanel(ctx,play,()=>'Enter',()=>{})
  const root=body.querySelector('.flight-hud')!
  const slots=body.querySelectorAll('.flight-slots [data-slot]')
  assert.deepEqual(slots.map(s=>s.getAttribute('data-slot')),['wheel','lamb','pad'])
  assert.equal(slots[0].getAttribute('aria-hidden'),null)
  assert.equal(body.querySelector('.flight-slots')!.getAttribute('aria-hidden'),'true')
  assert.ok(body.querySelector('.flight-jobs[role=progressbar]'),'the progress bar stays for assistive technology')
  while(play.phase==='intro')play.advance()
  const filled:number[]=[]
  let called=-1
  const look=()=>{
    panel.update()
    slots.forEach((slot,i)=>{if(slot.hasAttribute('data-done') && filled[i]===undefined)filled[i]=play.jobs})
    if(root.hasAttribute('data-called') && called<0)called=play.jobs
  }
  for(let i=0;i<9000 && play.phase==='drive';i++) {
    look()
    const cue=flightCue(play)
    play.update(.1,{steer:0,throttle:cue==='fly'||cue==='armed'?1:0,item:cue==='press',
      brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false})
  }
  look()
  assert.deepEqual(filled,[3,6,7])
  assert.equal(called,3,'the lamb\'s slot turns from a question mark with Árelía\'s call')
})

test('the heli radio card shows the speaker, the walkie-talkie and the line while it plays, then goes',t=>{
  setLanguage('is')
  const body=miniDocument(t)
  const ctx={hud:body,hint:(key:string)=>key==='item'?'V':'W'} as unknown as FieldContext
  const play=new FlightPlay('heli',()=>0,false)
  const voice:{line?:SpokenLine}={}
  const panel=flightPanel(ctx,play,()=>'Enter',()=>{},voice)
  while(play.phase==='intro')play.advance()
  const root=body.querySelector('.flight-hud')!
  panel.update()
  assert.equal(root.hasAttribute('data-radio'),false)
  const index=heliCues.findIndex(c=>c.id==='heli-lamp')
  voice.line={row:index,cue:heliCues[index],age:0,length:2.5}
  panel.update()
  assert.equal(root.hasAttribute('data-radio'),true)
  assert.equal(body.querySelector('[data-words]')!.textContent,heliCues[index].is)
  assert.ok(body.querySelector('[data-face]')!.innerHTML.includes('handset'))
  voice.line=undefined
  panel.update()
  assert.equal(root.hasAttribute('data-radio'),false)
})
