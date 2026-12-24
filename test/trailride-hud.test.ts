import assert from 'node:assert/strict'
import test from 'node:test'
import {cars,makeTune} from '../src/cars'
import type {FieldContext} from '../src/field'
import {setLanguage} from '../src/i18n'
import {TrailDrive} from '../src/trailride-drive'
import {trailPanel} from '../src/trailride-hud'
import {miniDocument,shownText} from './mini-dom'
import {digitsIn} from './visible-text'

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
