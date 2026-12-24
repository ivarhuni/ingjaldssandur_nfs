import assert from 'node:assert/strict'
import test from 'node:test'
import type { FieldContext } from '../src/field'
import { setLanguage } from '../src/i18n'
import { Scoreboard } from '../src/kubb'
import { KubbMatch, kubbTeams } from '../src/kubb-match'
import { KeySign } from '../src/visit-glass'
import { miniDocument, shownText } from './mini-dom'
import { digitsIn } from './visible-text'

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
      assert.equal(body.querySelectorAll('[data-matches] i').length,kubbTeams.length)
      assert.equal(body.querySelectorAll('button').length,0)
    }
    for(let round=0;round<3;round++) {
      look()
      assert.equal(body.querySelectorAll('[data-matches] .won').length,round)
      match.advance()
      for(let i=0;i<3000 && match.phase==='drive';i++) {
        look()
        match.update(1/60,{throttle:1})
      }
      look()
      assert.equal(match.result,'win')
      assert.equal(body.querySelectorAll('[data-matches] .won').length,round+1)
    }
    assert.ok(match.complete)
    assert.ok(seen.has(lang==='is'?'Kubbmótið':'Kubb Cup') && seen.has('W'))
    assert.deepEqual(digitsIn([...seen]),[],lang)
    board.dispose()
  }
})

test('the key stands from the first second until it was used, and comes back after six idle seconds',()=>{
  const sign=new KeySign()
  const run=(seconds:number,open=true,act=false,learnt=false)=>{for(let i=0;i<seconds*20;i++)sign.frame(.05,open,act,learnt)}
  run(1)
  assert.deepEqual([sign.shown,sign.wobbles],[true,1])
  run(6)
  assert.equal(sign.wobbles,2,'it wobbles once more when nothing happens')
  sign.frame(.05,true,true,true)
  run(5)
  assert.equal(sign.shown,false)
  run(2,false)
  assert.equal(sign.shown,false,'the neighbours throw')
  run(1.2)
  assert.deepEqual([sign.shown,sign.wobbles],[true,3])
})
