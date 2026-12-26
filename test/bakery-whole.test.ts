// All of it from the basin to the bite, with the real batter: a minute of arithmetic.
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
  let t=0,won=-1
  Object.assign((game.kit as unknown as {house:object}).house,{won:()=>{won=t}})
  for(;t<300&&game.phase!=='outro';t+=dt) {
    const {id}=game.station
    if(seen.at(-1)!==id)seen.push(id)
    game.kit.frame(dt,{...still,throttle})
    game.update(dt,{...still,throttle})
  }
  assert.equal(ended,1)
  assert.ok(won>0&&t-won>1.7&&t-won<=2,'the win is written with her bite, '+(t-won).toFixed(1)+' s before the end')
  assert.deepEqual(seen,[...parts])
  game.dispose()
  return {t,calls,said}
}

test('whoever only holds the pedal has fried, dressed and served them in under two minutes, and it sounds like frying',()=>{
  const {t,calls,said}=whole(1)
  assert.ok(t<100,'took '+t.toFixed(0)+' s')
  // Two eggs, enamel on wood and iron, batter in hot butter, lummur that land, and one bite: nothing else has a sound.
  assert.deepEqual([...calls.keys()].sort(),['chomp','clink','crack','sizz','slap'])
  assert.equal(calls.get('chomp'),1);assert.equal(calls.get('crack'),2)
  // There is no film without a theatre, so its line, lummur-open, is not heard here.
  assert.deepEqual(said,['lummur-pour','lummur-butter','lummur-turn','lummur-toss','lummur-top','lummur-give'])
})

test('nobody touches anything: the hands do it, and no line is heard more than twice',()=>{
  const {t,said}=whole(0)
  assert.ok(t<170,'took '+t.toFixed(0)+' s')
  assert.equal(said[0],'lummur-pour')
  for(const id of said)assert.ok(said.filter(s=>s===id).length<=2,id)
})
