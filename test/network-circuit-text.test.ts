import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isIcelandic, setLanguage } from '../src/i18n'
import { connectionMessage, driverName, gapText, placing } from '../src/network-circuit-text'

const initial=isIcelandic()?'is':'en'

test('LAN labels can switch between Icelandic and English without reloading',()=>{
  setLanguage('is')
  assert.equal(placing(3),'3. sæti')
  assert.equal(driverName('Host',0),'Gestgjafi')
  assert.equal(driverName('Driver 3',2),'Ökumaður 3')
  assert.equal(driverName('Driver 9',8),'Ökumaður 9')
  assert.equal(driverName('Driver 10',9),'Ökumaður 10')
  assert.equal(driverName('Driver 12',11),'Ökumaður 12')
  assert.equal(driverName('Driver 12',3),'Driver 12')
  assert.equal(driverName('Driver 13',2),'Driver 13')
  assert.equal(driverName('Ástún',2),'Ástún')
  assert.equal(gapText('Ástún',2,8,true,false),'2. sæti · Ástún · 8 m á undan')
  assert.equal(gapText('Hraun',2,12,false,false),'2. sæti · Hraun · 12 m á eftir')
  assert.equal(gapText('Hraun',1,7,true,true),'1. sæti · Hraun · Í mark')
  try {
    setLanguage('en')
    assert.equal(placing(3),'P3')
    assert.equal(driverName('Driver 3',2),'Driver 3')
    assert.equal(gapText('Ástún',2,8,true,false),'P2 · Ástún · 8 m ahead')
    assert.equal(gapText('Hraun',2,12,false,false),'P2 · Hraun · 12 m behind')
    assert.equal(gapText('Hraun',1,7,true,true),'P1 · Hraun · Finished')
  } finally { setLanguage(initial) }
})

test('connection failures are presented in the receiving driver’s language',()=>{
  const samples = [
    ['Lost connection to the host.','Tengingin við gestgjafann rofnaði.'],
    ['The host closed the room.','Gestgjafinn lokaði herberginu.'],
    ['Check the room code with the host.','Athugaðu kóðann hjá gestgjafanum.'],
    ['Loading took too long. Rejoin in the next round.','Hleðslan tók of langan tíma. Prófaðu aftur í næstu keppni.'],
    ['Could not share race data. Please host a new room.','Ekki tókst að senda keppnisgögn. Stofnaðu nýjan leik.'],
    ['This room has eight drivers already.','Það er fullt. Átta ökumenn eru þegar skráðir.'],
    ['This room has twelve drivers already.','Það er fullt. Tólf ökumenn eru þegar skráðir.'],
    ['Unexpected message','Tengingin rofnaði. Reyndu aftur.'],
  ]
  try {
    setLanguage('en')
    for(const [wire] of samples) assert.equal(connectionMessage(wire),wire)
    setLanguage('is')
    for(const [wire,expected] of samples) assert.equal(connectionMessage(wire),expected)
  } finally { setLanguage(initial) }
})
