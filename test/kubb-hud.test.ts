import assert from 'node:assert/strict'
import test from 'node:test'
import type { FieldContext } from '../src/field'
import { setLanguage } from '../src/i18n'
import { Scoreboard } from '../src/kubb'
import { KubbMatch, kubbTeams, throwsPerTurn } from '../src/kubb-match'
import { miniDocument, shownText } from './mini-dom'
import { digitsIn } from './visible-text'

test('the Kubb board shows matches as crowns and throws as batons, never digits',t=>{
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    const body=miniDocument(t)
    const ctx={hud:body,hint:(key:string)=>key==='item'?'V':'W',driverHero:()=>'aron'} as unknown as FieldContext
    const store=new Map<string,string>()
    const match=new KubbMatch(false,{getItem:k=>store.get(k)??null,setItem:(k,v)=>{store.set(k,v)}})
    const board=new Scoreboard(ctx,()=>{},()=>'Enter')
    const seen=new Set<string>()
    const look=()=>{
      board.update(match)
      for(const text of shownText(body))seen.add(text)
      assert.equal(body.querySelectorAll('[data-matches] i').length,kubbTeams.length)
      assert.equal(body.querySelectorAll('[data-left] em i').length,throwsPerTurn)
    }
    for(const result of ['win','win','loss','win']) {
      look()
      match.advance()
      let misses=result==='loss'?2:0
      for(let i=0;i<3000 && match.phase==='drive';i++) {
        look()
        const item=match.ready && match.onTarget===(misses<=0)
        if(item)misses--
        match.update(1/60,{steer:0,throttle:0,item})
      }
      look()
      assert.equal(match.result,result)
    }
    assert.ok(match.complete && match.best>0)
    look()
    assert.match(body.querySelector('[data-trophy] b')!.textContent,/\d/,'the best score stays for screen readers')
    assert.ok(seen.has(lang==='is'?'Kubbmótið':'Kubb Cup') && seen.has(lang==='is'?'Kast':'Throw'))
    assert.deepEqual(digitsIn([...seen]),[],lang)
    board.dispose()
  }
})
