import test from 'node:test'
import assert from 'node:assert/strict'
import { LampBook, dressStage, lampKey, lampOrder } from '../src/saga-car'
import { sagaChapters, sagaEvents, tenthPage, type SagaMission } from '../src/saga-chapters'
import { ValleyJournal } from '../src/story-journal'

function memory() {
  const values=new Map<string,string>()
  return {getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value)}}
}

test('a jewel per mission, in the order earned, through the four garage beats',()=>{
  const book=new LampBook(memory)
  const counts:number[]=[],beats:SagaMission[]=[]
  for(const {missions,place} of sagaChapters) {
    // The last drive finishes the tenth page of the book as well.
    for(const id of place==='bridge'?[...missions,tenthPage]:missions) {
      const before=book.stage
      if(!book.light(id))continue
      if(before!==book.stage)beats.push(book.lamps.at(-1)!)
      assert.equal(book.light(id),false)
    }
    counts.push(book.lamps.length)
  }
  assert.deepEqual(counts,[1,4,8,12,14,17,17,21,23,24])
  assert.deepEqual(beats,['rake','plane','feed','rally'])
  assert.equal(dressStage(24),4)
  assert.equal(new Set(lampOrder).size,24)
})

test('order survives a restart of the year, old stamps fill the gaps, no race can pay twice',()=>{
  const slot=memory(),book=new LampBook(()=>slot)
  slot.setItem(lampKey,JSON.stringify(['sled','sled',null,7,'bogus','show','sheep']))
  book.restore(new Set(['rake','rally','sled','mow','cup-1']))
  assert.deepEqual(book.lamps,['sled','sheep','mow','rake','rally'])
  for(const id of sagaEvents)assert.equal(book.light(id),false)
  const journal=new ValleyJournal(['plane','year','sled'],()=>slot,id=>book.light(id))
  journal.visit('plane')
  journal.finish('year')
  assert.equal(book.lamps.length,5)
  journal.finish('plane',0)
  journal.finish('plane',4)
  assert.equal(book.stage,1)
  const next=new LampBook(()=>slot)
  next.restore(new Set())
  assert.deepEqual(next.lamps,['sled','sheep','mow','rake','rally','plane'])
})

test('bad or denied local storage still gives the family all their lights',()=>{
  for(const store of [()=>{throw Error('denied')},()=>({getItem:()=>'{',setItem:()=>{throw Error('full')}})]) {
    const book=new LampBook(store)
    book.restore(new Set(lampOrder.slice(0,-1)))
    assert.equal(book.stage,3)
    assert.ok(book.light('rally'))
    assert.deepEqual(book.lamps,lampOrder)
  }
})
