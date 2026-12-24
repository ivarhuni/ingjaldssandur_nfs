// The whole bread from the basin to the bite, with the real dough: a minute of arithmetic.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Bakery } from '../src/bakery'
import type { FieldContext } from '../src/field'
import type { Drive } from '../src/types'
import type { BakerySound } from '../src/bakery-sound'
import { parts, type Part } from '../src/bakery-station'

const still:Drive={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,reset:false,item:false,shiftUp:false,shiftDown:false}
const dt=1/30
function whole(throttle:number) {
  const calls=new Map<string,number>(),said:string[]=[],seen:Part[]=[]
  const sound=new Proxy({} as BakerySound,{get:(_t,name:string)=>name==='frame'?()=>{}:()=>{calls.set(name,(calls.get(name)??0)+1)}})
  let ended=0
  const ctx={root:new T.Group(),hud:undefined,track:{lat:66.05,lon:-23.7},ground:(x:number,z:number)=>.02*x+.3*Math.sin(x*.05)*Math.cos(z*.04),
    draw(){},kitchen:()=>sound,sceneCue:(name:string)=>{calls.set('cue '+name,1)},say:(id:string)=>{said.push(id)},end:()=>{ended++}} as unknown as FieldContext
  const game=new Bakery(ctx,false,()=>'')
  let t=0
  for(;t<300&&game.phase!=='outro';t+=dt) {
    const {id}=game.station
    if(seen.at(-1)!==id)seen.push(id)
    game.kit.frame(dt,{...still,throttle})
    game.update(dt,{...still,throttle})
  }
  assert.equal(ended,1)
  assert.deepEqual(seen,[...parts])
  game.dispose()
  return {t,calls,said}
}

test('whoever only holds the pedal bakes the whole bread in under three minutes, one part after the other, and it sounds like bread',()=>{
  const {t,calls,said}=whole(1)
  assert.ok(t<170,'took '+t.toFixed(0)+' s')
  // Dough on wood, two eggs, one lid, the bellows and one bite: nothing else has a sound.
  assert.deepEqual([...calls.keys()].sort(),['chomp','clink','crack','puff','slap'])
  assert.equal(calls.get('chomp'),1);assert.equal(calls.get('crack'),2);assert.equal(calls.get('clink'),1)
  // There is no film without a theatre, so its line, bread-open, is not heard here.
  assert.deepEqual(said,['host-bakery-pour-go','host-bakery-knead-go','host-bakery-rise-go','bread-mould','bread-blow','host-bakery-ding','bread-give'])
})

test('nobody touches anything: the hands do it, and no line is heard more than twice',()=>{
  const {t,said}=whole(0)
  assert.ok(t<260,'took '+t.toFixed(0)+' s')
  assert.equal(said[0],'host-bakery-pour-go')
  for(const id of said)assert.ok(said.filter(s=>s===id).length<=2,id)
})
