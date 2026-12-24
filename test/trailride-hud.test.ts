import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import test from 'node:test'
import {cars,makeTune} from '../src/cars'
import type {FieldContext} from '../src/field'
import {setLanguage} from '../src/i18n'
import {storyVoiceClips} from '../src/story-voices'
import {Trailride} from '../src/trailride'
import {TrailDrive} from '../src/trailride-drive'
import {trailPanel} from '../src/trailride-hud'
import {miniDocument,shownText} from './mini-dom'
import {digitsIn} from './visible-text'

registerHooks({load:(url,context,next)=>url.endsWith('.css')?{format:'module',source:'',shortCircuit:true}:next(url,context)})
const {hostIndex}=await import('../src/saga')
const gas={throttle:1,brake:0,steer:0,boost:false,clutch:0,shiftDown:false,shiftUp:false,
  handbrake:false,reset:false,item:false}
const bike=cars.find(c=>c.id==='motorbike')!

test('a whole trail ride shows its name, its pictures and one key, and no other word',t=>{
  for(const lang of ['is','en'] as const) for(const kind of ['quad','six','sled'] as const) {
    setLanguage(lang)
    const body=miniDocument(t)
    const play=new TrailDrive(kind,bike,makeTune(bike),false,{getItem:()=>null,setItem(){}})
    const ctx={hud:body,hint:()=>'W'} as unknown as FieldContext
    const panel=trailPanel(ctx,play)
    const key=()=>body.querySelector('.trail-key')! as unknown as HTMLElement
    panel.update(0)
    assert.equal(body.querySelectorAll('button').length,0)
    play.advance()
    let shown=0
    for(let i=0;i<9000 && play.phase==='drive';i++){
      panel.update(.05)
      if(!key().hidden)shown+=.05
      assert.deepEqual(digitsIn(shownText(body)),[],lang+' '+kind)
      play.update(.05,gas)
    }
    assert.equal(play.phase,'outro',kind)
    assert.ok(shown>1.9&&shown<4,kind+' showed its key for '+shown+' s')
    panel.update(.05)
    assert.equal(key().hidden,true)
    // A child who cannot read is not left with a line nobody says.
    if(kind==='quad')assert.equal((body.querySelector('.trail-ride')! as unknown as HTMLElement).dataset.spoken,
      storyVoiceClips['host-quad-outro-1']?undefined:'')
    panel.dispose()
  }
  setLanguage('en')
})

test('the key comes back after six seconds of standing on the open way, not at a stop',t=>{
  const body=miniDocument(t)
  const play=new TrailDrive('six',bike,makeTune(bike),false,{getItem:()=>null,setItem(){}})
  const panel=trailPanel({hud:body,hint:()=>'W'} as unknown as FieldContext,play)
  const key=body.querySelector('.trail-key')! as unknown as HTMLElement
  play.advance()
  for(let i=0;i<120;i++){play.update(.05,gas);panel.update(.05)}
  assert.equal(key.hidden,true)
  play.run.speed=0
  for(let i=0;i<118;i++)panel.update(.05)
  assert.equal(key.hidden,true)
  for(let i=0;i<4;i++)panel.update(.05)
  assert.equal(key.hidden,false)
  Object.assign(play.run,{x:play.goal.x+3,z:play.goal.z})
  panel.update(.05)
  assert.equal(key.hidden,true)
})

test('with no key at all the W stands there from the first second, and a hand presses it while the quad drives itself',t=>{
  const body=miniDocument(t)
  const play=new TrailDrive('quad',bike,makeTune(bike),false,{getItem:()=>null,setItem(){}})
  const panel=trailPanel({hud:body,hint:()=>'W'} as unknown as FieldContext,play)
  const key=body.querySelector('.trail-key')! as unknown as HTMLElement
  let hand=0
  for(let i=0;i<60*20;i++){
    play.update(.05,{...gas,throttle:0});panel.update(.05)
    assert.equal(key.hidden,false,'at '+i*.05)
    assert.equal((key.dataset.hand===''),play.idle>20)
    if((key.dataset.hand===''))hand++
  }
  assert.ok(hand>300&&play.run.speed>4)
  for(let i=0;i<60;i++){play.update(.05,gas);panel.update(.05)}
  assert.equal(key.hidden,true)
  assert.equal((key.dataset.hand===''),false)
})

test('the second seat has the bell and its own key, and loses the key once it has rung',t=>{
  const body=miniDocument(t)
  const play=new TrailDrive('quad',bike,makeTune(bike),false,{getItem:()=>null,setItem(){}})
  let pair=true
  const ctx={hud:body,hint:(_:string,seat?:string)=>seat==='helper'?'M':'W',second:()=>pair?{steer:0,throttle:0,brake:0}:undefined} as unknown as FieldContext
  const panel=trailPanel(ctx,play)
  const [own,mate]=[...body.querySelectorAll('.trail-key')] as unknown as HTMLElement[]
  panel.update(.05)
  assert.deepEqual([own.textContent,own.hidden,own.dataset.seat],['W',false,'driver'])
  assert.equal(mate.hidden,true,'before the ride begins the same button only leaves the opening')
  play.advance()
  panel.update(.05)
  assert.deepEqual([mate.textContent,mate.hidden],['M',false])
  assert.ok(mate.querySelector('svg'),'a picture of what it does')
  panel.update(.05,true)
  assert.equal(mate.hidden,true)
  for(let i=0;i<100;i++)panel.update(.05)
  assert.equal(mate.hidden,true)
  for(let i=0;i<30;i++)panel.update(.05)
  assert.equal(mate.hidden,false)
  pair=false
  panel.update(.05)
  assert.equal(mate.hidden,true)
  assert.equal(own.dataset.seat,undefined)
})

test('the words of the welcome stay until they have been spoken, also when he drives off at once',t=>{
  const body=miniDocument(t),store={getItem:()=>null,setItem(){}}
  const ride=new TrailDrive('quad',bike,makeTune(bike),false,store)
  const panel=trailPanel({hud:body,hint:()=>'W'} as unknown as FieldContext,ride)
  const root=body.querySelector('.trail-ride')! as unknown as HTMLElement
  const line=body.querySelector('.story-words p')! as unknown as HTMLElement
  let gone=0
  for(let i=1;i<=200&&!gone;i++){
    ride.update(.05,gas);panel.update(.05)
    assert.ok(line.textContent!.length>20)
    if(root.dataset.spoken==='')gone=i*.05
  }
  assert.equal(ride.phase,'drive')
  assert.ok(gone>5&&gone<5.5,'the words went after '+gone+' s')
  panel.dispose()
})

test('in the story Kristján sends the sled for the radio, from the map for the stars, and says what is written',t=>{
  t.after(()=>setLanguage('en'))
  setLanguage('is')
  const texts=[false,true].map(onTrail=>{
    const body=miniDocument(t),play=new TrailDrive('sled',bike,makeTune(bike),false,{getItem:()=>null,setItem(){}})
    const panel=trailPanel({hud:body,hint:()=>'W',onTrail} as unknown as FieldContext,play)
    panel.update(0)
    const text=(body.querySelector('.story-words p')! as unknown as HTMLElement).textContent
    const host=Object.create(Trailride.prototype,{kind:{value:'sled'},ctx:{value:{onTrail}},play:{value:play}}) as Trailride
    assert.equal(text,storyVoiceClips['host-sled-'+(hostIndex(host)+1)].text)
    play.phase='outro'
    assert.equal(hostIndex(host),0)
    panel.dispose()
    return text
  })
  assert.notEqual(texts[0],texts[1])
})

test('a ride that is taken up again has no welcome',t=>{
  const body=miniDocument(t),kept={getItem:()=>JSON.stringify({target:2,score:2,best:0}),setItem(){}}
  const panel=trailPanel({hud:body,hint:()=>'W'} as unknown as FieldContext,new TrailDrive('quad',bike,makeTune(bike),true,kept))
  panel.update(0)
  assert.equal((body.querySelector('.trail-ride')! as unknown as HTMLElement).dataset.spoken,'')
})
