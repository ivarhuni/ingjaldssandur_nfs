import assert from 'node:assert/strict'
import test from 'node:test'
import { atlasIds } from '../src/story-atlas'
import { ValleyJournal } from '../src/story-journal'

test('a trip survives relaunch without borrowing a stamp from another activity or an unfinished chapter',()=>{
  let slot:string|null=null
  const reopen=()=>new ValleyJournal(atlasIds,()=>({getItem:()=>slot,setItem:(_,data)=>{slot=data}}))
  const trip=reopen()
  trip.visit('six')
  assert.equal(reopen().last,'six')
  assert.deepEqual(reopen().stamps(9),[])
  trip.finish('six',19.6)
  trip.finish('six',8)
  trip.finish('year')
  assert.equal(JSON.parse(slot!).records.six,20)
  assert.deepEqual(reopen().stamps(9),['six'])
  assert.deepEqual(reopen().stamps(10),['year','six'])
  for(const id of atlasIds)trip.finish(id)
  assert.deepEqual(reopen().stamps(10),atlasIds)
})

test('the card that was played last is there after a new start, whichever kind it was',()=>{
  let slot:string|null=null
  const reopen=()=>new ValleyJournal(atlasIds,()=>({getItem:()=>slot,setItem:(_,data)=>{slot=data}}))
  assert.equal(reopen().card,undefined)
  // The order the places and the missions were played in cannot be read out of their two books. The card says it.
  for(const card of ['atlas-bakery','mission-kastalinn','story-2','atlas-bakery']) {
    const trip=reopen()
    if(card.startsWith('atlas-'))trip.visit('bakery')
    trip.played(card)
    trip.finish('fishing')
    assert.equal(reopen().card,card)
  }
  assert.equal(new ValleyJournal(atlasIds,()=>({getItem:()=>'{"last":"six","card":7}',setItem:()=>{}})).card,undefined)
})

test('broken, foreign or disabled saves never prevent a family from playing',()=>{
  for(const raw of ['{','null',JSON.stringify({last:'bogus',records:{year:1,birds:-1,quad:'yes',outside:1}})]) {
    const trip=new ValleyJournal(atlasIds,()=>({getItem:()=>raw,setItem:()=>{}}))
    assert.equal(trip.last,'year')
    assert.deepEqual(trip.stamps(0),[])
  }
  const trip=new ValleyJournal(atlasIds,()=>{throw new Error('storage denied')})
  trip.visit('fishing')
  trip.finish('fishing')
  assert.deepEqual(trip.stamps(0),['fishing'])
})
