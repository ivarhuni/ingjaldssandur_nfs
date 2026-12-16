import assert from 'node:assert/strict'
import test from 'node:test'
import type { FieldContext } from '../src/field'
import { setLanguage } from '../src/i18n'
import { roadworksSummary, WorkBoard } from '../src/roadworks-board'
import { RoadworksPlay } from '../src/roadworks-play'
import { workLanes, workStations } from '../src/roadworks-site'
import { miniDocument, shownText } from './mini-dom'
import { digitsIn } from './visible-text'

const layout={stations:workStations,lanes:workLanes}
const drive={throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}

test('the road crew board counts machines and spots with pictures, never digits',t=>{
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    const body=miniDocument(t)
    const ctx={hud:body,hint:(key:string)=>key==='item'?'V':'W'} as unknown as FieldContext
    const play=new RoadworksPlay(layout,false,{getItem:()=>null,setItem:()=>{}})
    const board=new WorkBoard(ctx,()=>{},()=>'Enter')
    const seen=new Set<string>(),steps=new Set<string>()
    const look=()=>{
      board.update(play)
      for(const text of shownText(body))seen.add(text)
      steps.add(body.querySelector('[data-step]')!.textContent)
      const jobs=body.querySelectorAll('[data-jobs] i')
      assert.equal(jobs.length,6)
      assert.equal(body.querySelectorAll('[data-jobs] i.past').length,play.step)
    }
    while(play.phase==='intro'){look();play.advance()}
    for(let i=0;i<155*30 && play.phase==='drive';i++){look();play.update(1/30,{...drive,item:i%20===0})}
    assert.equal(play.phase,'outro')
    look()
    assert.ok([...seen].some(text=>text===(lang==='is'?'Haltu inni og aktu':'Hold to drive')))
    assert.deepEqual(digitsIn([...seen]),[],lang)
    assert.equal(steps.size,6,'the machine number stays for screen readers')
    board.dispose()
    assert.equal(body.children.length,0)
  }
})

test('the finish card shows helper stars as stars',()=>{
  setLanguage('is')
  assert.equal(roadworksSummary(0),'Vegur 624 er opinn á ný!')
  assert.equal(roadworksSummary(0b10110),'Vegur 624 er opinn á ný!\nHjálparstjörnur ★★★')
  setLanguage('en')
  assert.equal(roadworksSummary((1<<18)-1),'Road 624 is open again!\nHelper stars '+'★'.repeat(18))
  assert.deepEqual(digitsIn([roadworksSummary((1<<18)-1)]),[])
})
