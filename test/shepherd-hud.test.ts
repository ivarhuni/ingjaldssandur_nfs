import assert from 'node:assert/strict'
import test from 'node:test'
import type { FieldContext } from '../src/field'
import { setLanguage } from '../src/i18n'
import { shepherdPanel } from '../src/shepherd-panel'
import { flockSize, ShepherdPlay } from '../src/shepherd-play'
import type { Drive } from '../src/types'
import { miniDocument, shownText } from './mini-dom'
import { digitsIn } from './visible-text'

const throttle:Drive={steer:0,throttle:1,brake:0,handbrake:false,reset:false,
  clutch:0,boost:false,shiftUp:false,shiftDown:false}

test('the drone round-up shows flocks, sheep home, distance, height and speed without a digit',t=>{
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    const body=miniDocument(t)
    const ctx={hud:body,hint:(key:string)=>key==='item'?'V':'W'} as unknown as FieldContext
    const play=new ShepherdPlay(false,{getItem:()=>null,setItem:()=>{}})
    const panel=shepherdPanel(ctx,play,()=>{},()=>'Enter')
    const seen=new Set<string>(),home=new Set<number>(),rungs=new Set<number>()
    const look=()=>{
      panel.update()
      for(const text of shownText(body))seen.add(text)
      home.add(body.querySelectorAll('[data-safe] i.got').length)
      rungs.add(body.querySelectorAll('[data-high] i.got').length)
    }
    look()
    play.advance()
    for(let i=0;i<1200 && play.phase==='drive';i++){look();play.update(.1,throttle)}
    assert.equal(play.phase,'outro')
    look()
    assert.ok(home.has(flockSize),'all nine dots light')
    assert.ok(rungs.size>=2,'the height rungs move')
    assert.ok(seen.has(lang==='is'?'Hópur':'Flock'))
    assert.deepEqual(digitsIn([...seen]),[],lang)
    panel.dispose()
  }
})
