import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import type { FieldContext } from '../src/field'
import { miniDocument } from './mini-dom'
import { RoamDiscoveries, roamFindName, roamFinds } from '../src/roam-discoveries'
import type { RoamDrive } from '../src/roam-drive'
import type { RoamRides } from '../src/roam-rides'

// The panel imports stylesheets through Vite. Observe its animation triggers in Node.
registerHooks({
  resolve:(specifier,context,next)=>specifier.endsWith('.css') ?
    {url:new URL(specifier,context.parentURL).href,shortCircuit:true} : next(specifier,context),
  load:(url,context,next)=>url.endsWith('.css') ? {format:'module',source:'',shortCircuit:true} : next(url,context),
})
const {roamPanel}=await import('../src/roam-panel')

test('a treasure shows its picture and its name for three seconds, and its slot fills when the keepsake lands',t=>{
  const treasure=roamFinds.find(f=>f.kind==='treasure')!
  for(const motion of [false,true]) {
    const body=miniDocument(t)
    Object.assign(document,{createElementNS:(_:string,tag:string)=>document.createElement(tag)})
    const discoveries=new RoamDiscoveries(()=>({getItem:()=>null,setItem(){}}))
    const ctx={hud:body,motion,hint:(key:string)=>key==='item'?'V':'W'} as unknown as FieldContext
    const ride={offer:undefined,nearby:undefined} as {offer?:string,nearby?:{id:string}}
    const panel=roamPanel(ctx,ride as unknown as RoamRides,discoveries)
    const run={x:treasure.x,z:treasure.z,speed:12,recovered:false} as RoamDrive
    const prize=body.querySelector('.roam-prize')!,filled=()=>body.querySelectorAll('.roam-collection [data-found]').length
    const key=()=>body.querySelector('.glass-key:not([hidden]) kbd')?.textContent
    panel.update(.1,run,discoveries.update(.1,run),false,true)
    assert.equal(prize.hasAttribute('hidden')||(prize as unknown as {hidden:boolean}).hidden,false)
    assert.equal(prize.textContent!.trim(),roamFindName(treasure))
    assert.equal(filled(),motion?0:1)
    for(let i=0;i<16;i++)panel.update(.1,run,undefined,false,true)
    assert.equal(filled(),1)
    for(let i=0;i<16;i++)panel.update(.1,run,undefined,false,true)
    assert.equal((prize as unknown as {hidden:boolean}).hidden,true)
    // W is gone once it rolls. V comes with a ride beside it, and not at sea.
    assert.equal(key(),undefined)
    run.speed=0;ride.offer='quad';ride.nearby={id:'quad'}
    panel.update(.1,run)
    assert.equal(key(),'V')
    panel.update(.1,run,undefined,true)
    assert.equal(key(),undefined)
    panel.dispose()
  }
})
