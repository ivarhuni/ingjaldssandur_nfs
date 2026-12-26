import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MissionBook } from '../src/missions/save'
import { readKept, tellBook, writeKept } from '../src/missions/grafa/kept'
import { missionCards, missionById } from '../src/missions'

const slot=()=>{
  const kept=new Map<string,string>()
  return {getItem:(k:string)=>kept.get(k)??null,setItem:(k:string,v:string)=>{kept.set(k,v)}}
}
test('a finished mission keeps its best score and starts from the top again',()=>{
  const store=slot(),book=new MissionBook(()=>store)
  book.visit('dam');book.reach('dam',3)
  assert.equal(new MissionBook(()=>store).part('dam'),3)
  assert.equal(book.finish('dam',420),true)
  assert.equal(book.finish('dam',300),false)
  const again=new MissionBook(()=>store)
  assert.deepEqual([again.done('dam'),again.best('dam'),again.part('dam'),again.last],[true,420,0,'dam'])
})
test('a broken or missing save is a first visit',()=>{
  for(const text of [null,'{','{"rows":{"dam":{"best":-1,"part":"x"}}}']) {
    const book=new MissionBook(()=>({getItem:()=>text,setItem(){throw new Error('full')}}))
    assert.equal(book.done('dam'),false)
    assert.equal(book.finish('dam',Number.NaN),true)
    assert.equal(book.best('dam'),0)
  }
})
test('a damaged part beyond the last one begins at the beginning, and the best score stays',()=>{
  const store=slot()
  store.setItem('sandur.missions.v1','{"rows":{"wash":{"part":8,"best":3}}}')
  const book=new MissionBook(()=>store)
  assert.deepEqual([book.part('wash',5),book.best('wash')],[0,3])
  book.reach('wash',5)
  assert.equal(book.part('wash',5),5)
})
test('a win that found no room is written when the card comes',()=>{
  const store=slot(), put=store.setItem, book=new MissionBook(()=>store)
  store.setItem=()=>{throw new DOMException('full','QuotaExceededError')}
  assert.equal(book.finish('dam',420),true)
  assert.equal(new MissionBook(()=>store).done('dam'),false)
  let writes=0
  store.setItem=(k,v)=>{writes++;put(k,v)}
  book.retry();book.retry()
  assert.equal(new MissionBook(()=>store).best('dam'),420)
  assert.equal(writes,1)
  // The card that comes asks both books, whichever way it comes.
  assert.match(readFileSync(new URL('../src/main.ts',import.meta.url),'utf8'),/\n  missionBook\.retry\(\)\n  journey\.retry\(\)\n  if\(kit\?\.winning\)/)
})
test('the book hears from the digger that it was finished, and the loads of a new round stay',()=>{
  const store=slot(), book=new MissionBook(()=>store)
  writeKept({loads:2,done:false},store)
  tellBook(book,store)
  assert.equal(book.done('grafa'),false)
  writeKept({loads:1,done:true},store)
  tellBook(book,store)
  assert.equal(new MissionBook(()=>store).best('grafa'),3)
  assert.deepEqual(readKept(store),{loads:1,done:true})
  book.finish('grafa',5)
  tellBook(book,store)
  assert.equal(book.best('grafa'),5)
  assert.match(readFileSync(new URL('../src/main.ts',import.meta.url),'utf8'),/function shelfState\(\)[^]{0,300}\n  tellBook\(missionBook\)\n/)
})
test('Node finds no cards, so a test imports the one it is about',()=>{
  assert.deepEqual(missionCards,[])
  assert.equal(missionById('dam'),undefined)
})
