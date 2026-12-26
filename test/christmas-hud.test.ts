import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { ChristmasDrive } from '../src/christmas-drive'
import { ChristmasHud, christmasResult } from '../src/christmas-hud'
import type { FieldContext } from '../src/field'
import { setLanguage } from '../src/i18n'
import { road624 } from '../src/road-624'
import { RoamDrive } from '../src/roam-drive'
import { terrainFor } from '../src/terrain-height'
import { miniDocument, shownText } from './mini-dom'

test('the glass has a strip and one key, a speaker only for a few seconds, and never a button',t=>{
  setLanguage('is')
  const body=miniDocument(t)
  const play=new ChristmasDrive(false,undefined,{getItem:()=>null,setItem(){}})
  const mazda=cars.find(c=>c.id==='cx30')!
  const run=new RoamDrive(terrainFor(road624),mazda,makeTune(mazda))
  play.place(run)
  const hud=new ChristmasHud({hud:body,hint:()=>'W'} as unknown as FieldContext)
  const gas={throttle:1,steer:0,brake:0,handbrake:false,reset:false,clutch:0,boost:false,shiftUp:false,shiftDown:false}
  const root=body.querySelector('.christmas-hud')! as unknown as HTMLElement
  const key=body.querySelector('.glass-key')! as unknown as HTMLElement
  const seconds:Record<string,number>={}
  const plate=body.querySelector('.glass-plate')!
  let shown=0,spoken=0,quiet=0
  hud.update(play,0)
  for(let i=0;i<9000 && play.phase!=='done';i++) {
    assert.equal(body.querySelectorAll('button').length,0)
    run.update(.05,play.controls(.05,run,gas))
    if(play.phase==='game')run.speed=0
    play.update(.05,run,gas)
    hud.update(play,run.speed,1,.05)
    const phase=root.dataset.phase!
    seconds[phase]=(seconds[phase]??0)+.05
    // The plate goes with the voice, and it never stands there without words.
    if(!plate.hidden) {assert.ok(shownText(plate).length);spoken+=.05}
    else if(phase==='intro'||phase==='call')quiet+=.05
    // A bulb of the strip for every farm that is lit.
    if(phase!=='done')assert.equal(body.querySelectorAll('.glass-mark[data-done]').length,play.lit)
    if(!key.hidden)shown+=.05
  }
  assert.equal(play.phase,'done')
  assert.ok(Math.abs(seconds.call-15)<.5,'three calls of five seconds, not '+seconds.call)
  // Four seconds and five, for lines of two and a half to three and a half.
  assert.ok(quiet>3&&spoken<30,'quiet for '+quiet+' s, a plate for '+spoken+' s')
  assert.ok(shown>1.9&&shown<4,'the key for '+shown+' s')
  hud.dispose()
  setLanguage('en')
})

test('nobody drives: the key stands there with the hand on the road and at the house, and his own press takes it away',t=>{
  const body=miniDocument(t),play=new ChristmasDrive(false,undefined,{getItem:()=>null,setItem(){}}),mazda=cars.find(c=>c.id==='cx30')!
  const run=new RoamDrive(terrainFor(road624),mazda,makeTune(mazda))
  play.place(run)
  const hud=new ChristmasHud({hud:body,hint:()=>'W'} as unknown as FieldContext),none={throttle:0,steer:0,brake:0,handbrake:false,reset:false,clutch:0,boost:false,shiftUp:false,shiftDown:false}
  const key=body.querySelector('.glass-key')! as unknown as HTMLElement
  const frame=(input=none)=>{run.update(.05,play.controls(.05,run,input));if(play.phase==='game')run.speed=0;play.update(.05,run,input);hud.update(play,run.speed,input.throttle,.05)}
  const seen:Record<string,number>={}
  let fast=0,open=0
  for(let i=0;i<9000&&play.lit<2;i++) {
    frame()
    open=(play.phase==='drive'||play.phase==='game')&&!(play.arrival>0)?open+.05:0
    if(open<6.2)continue
    assert.ok(!key.hidden&&key.dataset.hand==='',play.phase+' after '+i*.05)
    seen[play.phase]=(seen[play.phase]??0)+.05
    fast=Math.max(fast,run.speed)
  }
  assert.ok(seen.drive>30&&seen.game>2&&fast>4,'it drove by itself '+JSON.stringify(seen))
  while(play.phase!=='drive'||play.arrival>0)frame()
  for(let i=0;i<500&&key.hidden;i++)frame()
  frame({...none,throttle:1})
  assert.ok(key.hidden)
})

test('the snow globe is awarded for the four lights and a replay always stays available',()=>{
  setLanguage('is')
  const html=christmasResult(400,false)
  assert.ok(html.includes('christmas-globe'))
  assert.ok(html.includes('<b>400</b> stig'))
  assert.doesNotMatch(html,/christmas-motion|undefined|NaN|aukastj/)
  assert.deepEqual(Array.from(html.matchAll(/data-act="([^"]+)"/g),m=>m[1]),['christmas-again','story-menu','home'])
  setLanguage('en')
})
