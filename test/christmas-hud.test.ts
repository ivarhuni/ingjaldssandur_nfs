import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { ChristmasDrive } from '../src/christmas-drive'
import { ChristmasHud, christmasEntry, christmasResult } from '../src/christmas-hud'
import type { FieldContext } from '../src/field'
import { setLanguage } from '../src/i18n'
import { road624 } from '../src/road-624'
import { RoamDrive } from '../src/roam-drive'
import { terrainFor } from '../src/terrain-height'
import { storyPicker } from '../src/story-hud'
import { storyBook, storyCast } from '../src/story-book'
import { miniDocument } from './mini-dom'

test('the winter episode stays one step above chapter one at every level of progress',()=>{
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    for(const done of [[],storyBook.map(c=>c.id)]) {
      const html=storyPicker(0,done,null,false)
      const buttons=Array.from(html.matchAll(/data-act="([^"]+)"/g),m=>m[1])
      assert.deepEqual(buttons,['christmas',...storyBook.map((_,i)=>'story-'+i),'garage'])
      assert.ok(html.includes(lang==='is'?'Jólaljós':'Christmas Lights'))
      assert.ok(html.includes(done.length+' / '+storyBook.length))
      assert.doesNotMatch(html,/christmas-motion/)
    }
  }
  assert.match(christmasEntry(true),/christmas-motion/)
})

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
  const key=body.querySelector('.trail-key')! as unknown as HTMLElement
  const seconds:Record<string,number>={}
  const name=body.querySelector('[data-name]')! as unknown as HTMLElement
  const css=readFileSync(new URL('../src/christmas.css',import.meta.url),'utf8')
  const bare=css.match(/\.christmas-hud:is\((.+)\) \.story-voice \{display:none\}/)![1]
  let shown=0
  hud.update(play,0)
  for(let i=0;i<9000 && play.phase!=='done';i++) {
    assert.equal(body.querySelectorAll('button').length,0)
    run.update(.05,play.controls(.05,run,gas))
    if(play.phase==='game')run.speed=0
    play.update(.05,run,gas)
    hud.update(play,run.speed,1,.05)
    const phase=root.dataset.phase!
    seconds[phase]=(seconds[phase]??0)+.05
    // The plate goes with the call, and it never stands there without words.
    if(phase==='drive'||phase==='game')assert.ok(bare.includes(`[data-phase=${phase}]`),'the plate stands in '+phase)
    else if(phase!=='done')assert.equal(name.textContent,storyCast[play.line.speaker].name)
    if(!key.hidden)shown+=.05
  }
  assert.equal(play.phase,'done')
  assert.ok(Math.abs(seconds.call-15)<.5,'three calls of five seconds, not '+seconds.call)
  assert.ok(shown>1.9&&shown<4,'the key for '+shown+' s')
  hud.dispose()
  setLanguage('en')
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
