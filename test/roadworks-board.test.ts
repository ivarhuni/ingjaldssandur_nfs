import assert from 'node:assert/strict'
import test from 'node:test'
import type { FieldContext } from '../src/field'
import { setLanguage } from '../src/i18n'
import { roadworksResult, WorkBoard } from '../src/roadworks-board'
import { RoadworksPlay } from '../src/roadworks-play'
import { CueDirector } from '../src/roadworks-voice'
import { miniDocument, shownText } from './mini-dom'
import { digitsIn, visibleText } from './visible-text'

const store=()=>{const m=new Map<string,string>();return {getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v)}}}
const drive={throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}

test('T10: pictures and the seat glyph, never digits; the toast speaks during the drive',t=>{
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    const body=miniDocument(t)
    const glyph=lang==='is'?'Ⓧ':'X'
    const ctx={hud:body,hint:(key:string)=>key==='item'?glyph:'RT'} as unknown as FieldContext
    const play=new RoadworksPlay(false,store())
    const voice=new CueDirector(()=>true)
    voice.open()
    const board=new WorkBoard(ctx)
    const seen=new Set<string>(),states=new Set<string>(),names=new Set<string>()
    let toast=0,toolKey=0
    for(let i=0;i<30*600&&play.phase==='drive';i++) {
      const input=board.controls({...drive,item:i%20===0})
      play.update(1/30,{throttle:input.throttle,steer:0,press:input.press,held:input.held,kvitta:i%40===0})
      for(const e of play.events)voice.hear(e,play)
      voice.update(1/30,play.work>0&&play.work<1,play.wants!=='none')
      board.update(play,voice)
      for(const text of shownText(body))seen.add(text)
      const root=body.querySelector('.roadworks')!
      assert.equal(root.dataset.phase,play.phase)
      assert.ok(root.dataset.beat)
      states.add(root.dataset.state!)
      names.add(body.querySelector('.rw-board b')!.textContent)
      assert.equal(body.querySelectorAll('[data-jobs] i').length,6)
      const tool=body.querySelector('[data-tool]')!
      if(!tool.hidden&&tool.querySelector('kbd')!.textContent===glyph)toolKey++
      if(voice.cue) {
        const voiceBox=body.querySelector('.rw-voice')!
        assert.equal(voiceBox.hasAttribute('data-quiet'),false)
        assert.equal(body.querySelector('.rw-voice b')!.textContent.length>0,true)
        assert.equal(body.querySelector('.rw-voice p')!.textContent,voice.cue.text)
        toast++
      }
      if(play.finale?.stickers===6)assert.equal(body.querySelectorAll('.rw-stickers i').length,6)
    }
    assert.equal(play.phase,'done')
    assert.ok(states.has('working')&&states.has('success'),[...states].join())
    assert.equal(names.size,6)
    assert.ok(toast>100,'the toast shows while lines play')
    assert.ok(toolKey>100,'the tool prompt shows the seat glyph')
    assert.deepEqual(digitsIn([...seen]),[],lang)
    board.dispose()
    assert.equal(body.children.length,0)
  }
})

test('the result card shows six stickers, gold where earned, and no digits but the road',()=>{
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    const html=roadworksResult(0b101011)
    assert.equal(html.match(/<li class="(gold)?">/g)?.length,6)
    assert.equal(html.match(/<li class="gold">/g)?.length,4)
    assert.ok(html.includes('rw-slot'),'room for the machine this road unlocks')
    for(const act of ['story-menu','story-retry','home'])assert.ok(html.includes('data-act="'+act+'"'))
    assert.deepEqual(digitsIn(visibleText(html)),[])
    assert.ok(!/★|stjörn|star/i.test(html))
  }
})
