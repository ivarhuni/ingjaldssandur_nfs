import assert from 'node:assert/strict'
import test from 'node:test'
import type { FieldContext } from '../src/field'
import { setLanguage } from '../src/i18n'
import { Scoreboard } from '../src/kubb'
import { KubbMatch, kubbTeams } from '../src/kubb-match'
import { miniDocument, shownText } from './mini-dom'
import { digitsIn } from './visible-text'

test('the page is written to when the phase changes, not once a frame',t=>{
  const body=miniDocument(t),match=new KubbMatch(false,{getItem:()=>null,setItem(){}}),board=new Scoreboard({hud:body,hint:()=>'W'} as unknown as FieldContext)
  const root=body.querySelector('.kubb-hud')!,{attributes}=root,set=attributes.set.bind(attributes)
  let writes=0
  attributes.set=(key,value)=>{if(key==='data-phase')writes++;return set(key,value)}
  for(let i=0;i<60;i++)board.update(match,1/60,false)
  assert.equal(writes,1)
  match.advance()
  for(let i=0;i<60;i++)board.update(match,1/60,false)
  assert.equal(writes,2)
  board.dispose()
})

test('the Kubb glass holds the title, three crowns and one key, and never a digit',t=>{
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    const body=miniDocument(t)
    const ctx={hud:body,hint:()=>'W'} as unknown as FieldContext
    const match=new KubbMatch(false,{getItem:()=>null,setItem(){}})
    const board=new Scoreboard(ctx)
    const seen=new Set<string>()
    const look=()=>{
      board.update(match,1/60,false)
      for(const text of shownText(body))seen.add(text)
      assert.equal(body.querySelectorAll('.glass-mark').length,kubbTeams.length)
      assert.equal(body.querySelectorAll('button').length,0)
    }
    for(let round=0;round<3;round++) {
      look()
      assert.equal(body.querySelectorAll('.glass-mark[data-done]').length,round)
      match.advance()
      for(let i=0;i<3000 && match.phase==='drive';i++) {
        look()
        match.update(1/60,{throttle:1})
      }
      look()
      assert.equal(match.result,'win')
      assert.equal(body.querySelectorAll('.glass-mark[data-done]').length,round+1)
    }
    assert.ok(match.complete)
    assert.ok(seen.has(lang==='is'?'Kubbmótið':'Kubb Cup') && seen.has('W'))
    assert.deepEqual(digitsIn([...seen]),[],lang)
    board.dispose()
  }
})
