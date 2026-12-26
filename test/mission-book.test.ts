import test from 'node:test'
import assert from 'node:assert/strict'
import { MissionBook } from '../src/missions/save'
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
test('Node finds no cards, so a test imports the one it is about',()=>{
  assert.deepEqual(missionCards,[])
  assert.equal(missionById('dam'),undefined)
})
