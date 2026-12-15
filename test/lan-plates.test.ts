import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { DriverDraft, readDriver } from '../src/drivers'
import { applyDriverPlate, plateNames, plateStyle, setPlateSeed } from '../src/plates'

// Exercise the same room conversion and mesh callbacks as both LAN modes without a browser.
registerHooks({
  resolve:(specifier,context,next)=>specifier.endsWith('.css') ?
    {url:new URL(specifier,context.parentURL).href,shortCircuit:true} : next(specifier,context),
  load:(url,context,next)=>url.endsWith('.css') ? {format:'module',source:'',shortCircuit:true} : next(url,context),
})
const { Match, withLanPlate } = await import('../src/lan')

function match(mode:'arena'|'circuit', slot:number, plates:(string|undefined)[]) {
  const players=plates.map((plate,slot)=>({slot,name:'Driver '+(slot+1),car:'cx30' as const,plate}))
  return new Match({type:'start',mode,slot,round:1,players,trackId:'brekka',invite:''})
}
const face=()=>[plateNames.cx30,plateStyle('cx30')]

test('host and guest keep typed family lettering while only the local car wears Sunset',t=>{
  t.after(()=>setPlateSeed(0))
  for(const label of ['Mummi Bróðir','Jói á Brekku','Sandur 12']) {
    const draft=new DriverDraft(readDriver(null))
    assert.ok(draft.write(label))
    draft.card.style='sunset'
    const card=readDriver(JSON.stringify(draft.card))
    applyDriverPlate('cx30',card.plate,card.style)
    for(const mode of ['arena','circuit'] as const) for(const slot of [0,1]) {
      const link=match(mode,slot,[plateNames.cx30,plateNames.cx30])
      assert.deepEqual(link.players.map(p=>p.plate),[label,label])
      assert.deepEqual(withLanPlate(link,1-slot,'cx30',face),[label,'classic'])
      assert.deepEqual(withLanPlate(link,slot,'cx30',face),[label,'sunset'])
      assert.deepEqual(face(),[label,'sunset'])
    }
  }
})

test('missing or invalid plates use the current cast and a failed rival build restores the driver',t=>{
  t.after(()=>setPlateSeed(0))
  applyDriverPlate('cx30','Sandur 12','sunset')
  const link=match('arena',1,['<b>',undefined,'Bettý'])
  assert.deepEqual(link.players.map(p=>p.plate),[undefined,undefined,'Bettý'])
  assert.deepEqual(withLanPlate(link,0,'cx30',face),['Sandur 12','classic'])
  assert.deepEqual(withLanPlate(link,1,'cx30',face),['Sandur 12','sunset'])
  assert.throws(()=>withLanPlate(link,2,'cx30',()=>{
    assert.deepEqual(face(),['Bettý','classic'])
    throw new Error('mesh failure')
  }),/mesh failure/)
  assert.deepEqual(face(),['Sandur 12','sunset'])
  const bot=plateNames.volvo
  assert.equal(withLanPlate(link,3,'volvo',()=>plateNames.volvo),bot)
})
