import assert from 'node:assert/strict'
import test from 'node:test'
import { DriverDraft, driverById, readDriver } from '../src/drivers'
import { setLanguage } from '../src/i18n'
import { storyPortrait } from '../src/story-portraits'
import { StorySeatMemory, changeStorySeats, initialStorySeats, storySeatSave, storySetup } from '../src/story-seats'

test('only Jói and Aron take seats, with P1 driving and the other helping in co-op',()=>{
  const seats=initialStorySeats(driverById('joi'))
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    changeStorySeats(seats,'story-solo')
    changeStorySeats(seats,'story-joi')
    const solo=storySetup(seats,false)
    assert.deepEqual(Array.from(solo.matchAll(/data-act="([^"]+)"/g),match=>match[1]),
      ['story-solo','story-pair','story-joi','story-aron','story-plate','story-continue'])
    assert.ok(solo.includes(storyPortrait('joi')))
    assert.ok(solo.includes(storyPortrait('aron')))
    assert.ok(solo.includes(lang==='is'?'1 leikmaður':'1 player'))
    assert.ok(solo.includes(lang==='is'?'Kort af Sandinum':'Valley map'))
    assert.doesNotMatch(solo,/P2|seats-motion|story-voice|data-words/)
    assert.match(solo,/Jói Afi · P1/)
    assert.equal(changeStorySeats(seats,'story-pair'),true)
    assert.equal(changeStorySeats(seats,'story-aron'),true)
    const pair=storySetup(seats,true)
    assert.match(pair,/seats-motion/)
    assert.ok(pair.includes(lang==='is'?'Aron Máni · P1 · Keyrir':'Aron Máni · P1 · Drives'))
    assert.ok(pair.includes(lang==='is'?'Jói Afi · P2 · Hjálpar':'Jói Afi · P2 · Helps'))
    assert.match(pair,/data-act="story-pair" aria-pressed="true"/)
    assert.match(pair,/data-act="story-aron" aria-pressed="true"/)
    assert.equal(seats.plate,'Aron Máni')
    assert.equal(changeStorySeats(seats,'story-continue'),false)
  }
})

test('story seats reject bad storage and keep keyboard lettering through a seat change',()=>{
  for(const saved of [undefined,null,[],5,{first:'mundi',players:3,plate:'<img src=x>'}]) {
    const seats=initialStorySeats({id:'aron',plate:'<svg>'},saved)
    assert.equal(seats.first,'aron')
    assert.equal(seats.plate,'Aron Máni')
    assert.equal(seats.players,1)
    assert.doesNotMatch(storySetup(seats,false),/<img src=x>/)
  }
  const seats=initialStorySeats({id:'siggi',plate:'Sæból 624'},{first:'aron',players:2,plate:'Áin 5'})
  assert.equal(seats.first,'aron')
  assert.equal(seats.players,2)
  assert.equal(seats.plate,'Áin 5')
  changeStorySeats(seats,'story-joi')
  assert.equal(seats.plate,'Áin 5')
  changeStorySeats(seats,'story-plate')
  changeStorySeats(seats,'story-plate',-1)
  assert.equal(seats.plate,'Áin 5')
  changeStorySeats(seats,'story-plate',-1)
  assert.equal(seats.plate,'Sæból 624')
})

test('plate arrows visit every family inscription and return to the exact personal spelling',()=>{
  for(const plate of ['Aron Máni','Ívar 624','ÞAUM']) {
    const seats=initialStorySeats({id:'aron',plate})
    const options=new DriverDraft({id:seats.first,plate}).options
    const seen=new Set<string>()
    for(let i=0;i<options.length;i++) {
      seen.add(seats.plate)
      changeStorySeats(seats,'story-plate')
    }
    assert.deepEqual(seen,new Set(options))
    assert.equal(seats.plate,plate)
    changeStorySeats(seats,'story-plate',-1)
    assert.notEqual(seats.plate,plate)
    changeStorySeats(seats,'story-plate',1)
    assert.equal(seats.plate,plate)
  }
})

test('the original family plate migrates in either seat while custom lettering and the passenger survive',()=>{
  const seats=initialStorySeats({id:'joi',plate:'Jói á Brekku'},{players:2,first:'aron',plate:'Jói á Brekku'})
  assert.equal(seats.players,2)
  assert.equal(seats.first,'aron')
  assert.equal(seats.plate,'Jói Afi')
  assert.equal(seats.savedPlate,'Jói Afi')
  assert.equal(initialStorySeats({id:'joi',plate:'JÓI Á BREKKU'}).plate,'JÓI Á BREKKU')
  assert.equal(initialStorySeats(driverById('joi'),{plate:'Brekka 03'}).plate,'Brekka 03')
})

test('a new story pairs Aron with Jói and restores explicit seats independent of the plate',()=>{
  const seats=initialStorySeats(readDriver(null))
  assert.equal(seats.first,'aron')
  assert.equal(seats.plate,'Aron Máni')
  changeStorySeats(seats,'story-pair')
  const pair=storySetup(seats,false)
  assert.match(pair,/Aron Máni · P1/)
  assert.match(pair,/Jói Afi · P2/)
  assert.equal(initialStorySeats({id:'joi',plate:'Aron Máni'}).first,'joi')
  assert.equal(initialStorySeats({id:'aron',plate:'Jói Afi'}).first,'aron')
  for(const id of ['eyrun','logi'] as const) {
    const driver=driverById(id)
    const first=initialStorySeats(driver)
    assert.equal(first.first,'aron')
    assert.equal(first.plate,driver.plate)
  }
  changeStorySeats(seats,'story-joi')
  const saved=JSON.parse(JSON.stringify(storySeatSave(seats)))
  assert.deepEqual(saved,{first:'joi',players:2,plate:'Jói Afi'})
  assert.equal(initialStorySeats(readDriver(null),saved).first,'joi')
})

test('story plates migrate retired presets without losing explicitly typed matching text on reload',()=>{
  for(const [plate,replacement] of [['Mummi Bróðir','Mummi'],['Jói á Brekku','Jói Afi']]) {
    const driver=new DriverDraft(readDriver(null))
    assert.ok(driver.write(plate))
    const entered=initialStorySeats(driver.card)
    assert.equal(entered.plate,plate)
    const saved=JSON.parse(JSON.stringify(storySeatSave(entered)))
    assert.equal(saved.custom,true)
    assert.equal(initialStorySeats(readDriver(null),saved).plate,plate)
    assert.equal(initialStorySeats(driver.card,{plate}).plate,replacement)
    assert.equal(initialStorySeats(driver.card,{plate,custom:'true'}).plate,replacement)
  }
})

test('failed seat saves remember only confirmed choices until the next successful write',()=>{
  let blocked=true
  let saved=JSON.stringify({first:'aron',players:1})
  const memory=new StorySeatMemory(()=>({
    getItem:()=>saved,
    setItem:(_key:string,text:string)=>{if(blocked)throw Error('quota');saved=text},
  }))
  const driver=driverById('aron')
  const seats=memory.read(driver)
  changeStorySeats(seats,'story-pair')
  changeStorySeats(seats,'story-joi')
  seats.plate='Jói á Brekku'
  memory.confirm(seats)
  changeStorySeats(seats,'story-solo')
  changeStorySeats(seats,'story-aron')
  const restored=memory.read(driver)
  assert.equal(restored.players,2)
  assert.equal(restored.first,'joi')
  assert.equal(restored.plate,'Jói á Brekku')
  blocked=false
  memory.confirm(restored)
  assert.equal(JSON.parse(saved).players,2)
  saved=JSON.stringify({first:'aron',players:1})
  assert.equal(memory.read(driver).first,'aron')
  assert.equal(memory.read(driver).players,1)
})
