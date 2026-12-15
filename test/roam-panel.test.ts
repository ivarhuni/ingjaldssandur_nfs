import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import type { FieldContext } from '../src/field'
import { RoamDiscoveries, roamFinds } from '../src/roam-discoveries'
import type { RoamDrive } from '../src/roam-drive'
import type { RoamRides } from '../src/roam-rides'

// The panel imports stylesheets through Vite. Observe its animation triggers in Node.
registerHooks({
  resolve:(specifier,context,next)=>specifier.endsWith('.css') ?
    {url:new URL(specifier,context.parentURL).href,shortCircuit:true} : next(specifier,context),
  load:(url,context,next)=>url.endsWith('.css') ? {format:'module',source:'',shortCircuit:true} : next(url,context),
})
const {roamPanel}=await import('../src/roam-panel')

test('Motion off awards a treasure without sliding the prize or spinning its slot',t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'document',original)
    else Reflect.deleteProperty(globalThis,'document')
  })
  const treasure=roamFinds.find(f=>f.kind==='treasure')!
  for(const motion of [false,true,undefined]) {
    let slides=0,spins=0,found=0
    const prize={hidden:true,animate(){slides++}}
    const hud={
      appendChild(){},
      querySelector:(s:string)=>s==='.roam-prize'?prize:{style:{}},
      setAttribute(){},
    }
    const document={createElement:()=>hud,createElementNS:()=>({
      setAttribute(){},hasAttribute:()=>false,
      toggleAttribute(name:string,on:boolean){if(name==='data-found' && on)found++},
      classList:{add(name:string){if(name==='just-found')spins++}},
    })}
    Object.defineProperty(globalThis,'document',{configurable:true,value:document})
    const discoveries=new RoamDiscoveries(()=>({getItem:()=>null,setItem(){}}))
    const ctx={hud,car:{model:'CX-30'},motion} as unknown as FieldContext
    const panel=roamPanel(ctx,{ride:'car'} as RoamRides,discoveries)
    const run={x:treasure.x,z:treasure.z,nitro:0,speed:0,recovered:false} as RoamDrive
    panel.update(.1,run,discoveries.update(.1,run))
    assert.equal(prize.hidden,false)
    assert.equal(found,1)
    assert.deepEqual([slides,spins],motion===false?[0,0]:[1,1])
  }
})
