import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Bakery } from '../src/bakery'
import { table } from '../src/bakery-room'
import { range } from '../src/bakery-range'
import { plateAt } from '../src/bakery-top'
import type { FieldContext } from '../src/field'
import type { Drive } from '../src/types'

// What stands where in the picture, measured without drawing it.

const still:Drive={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,reset:false,item:false,shiftUp:false,shiftDown:false}
const dt=1/30
function bake() {
  const eye=new T.Vector3(),ahead=new T.Vector3(),wide=new T.Vector3(),tall=new T.Vector3(),at=new T.Vector3()
  let half=1
  const draw=(from:T.Vector3,to:T.Vector3,fov:number)=>{eye.copy(from);ahead.copy(to).sub(from).normalize();wide.crossVectors(ahead,new T.Vector3(0,1,0)).normalize();tall.crossVectors(wide,ahead);half=Math.tan(fov*Math.PI/360)}
  const ctx={root:new T.Group(),hud:undefined,track:{lat:66.05,lon:-23.7},ground:()=>0,draw,sceneCue(){},say(){},end(){}} as unknown as FieldContext
  const game=new Bakery(ctx,false,()=>'')
  /** How far down a place of the room is in the picture: 0 is its upper edge, 1 the lower one. */
  const down=(x:number,y:number,z:number)=>{game.k.world(x,y,z,at).sub(eye);return .5-.5*at.dot(tall)/(at.dot(ahead)*half)}
  /** And how far to the right: 0 is its left edge, 1 the right one, 16 by 9. */
  const over=(x:number,y:number,z:number)=>{game.k.world(x,y,z,at).sub(eye);return .5+.5*at.dot(wide)/(at.dot(ahead)*half*16/9)}
  return {game,down,over}
}
function play(game:Bakery,seconds:number,hand:Partial<Drive>,until?:()=>boolean,each?:()=>void) { for(let t=0;t<seconds&&!until?.();t+=dt){game.kit.frame(dt,{...still,...hand});game.update(dt,{...still,...hand});each?.()} }
/** The key's sign: its upper edge, a share of the picture's height. */
const sign=588/720
/** The top of Gummi's cap. */
const cap=1.785

test('the sign of the key lies below the work, and all of Gummi is in the picture at the table',()=>{
  const {game,down,over}=bake(),{k}=game
  game.skipTo('mix');play(game,3,{})
  assert.ok(down(table.x,table.top,table.z+.16)<sign,'the basin stands behind the sign')
  assert.ok(down(k.gummi.stand.x,cap,k.gummi.stand.z)>0,'his cap is cut')
  game.skipTo('top');play(game,12,{},()=>game.top.phase==='choose');play(game,1,{})
  assert.equal(game.top.phase,'choose')
  for(let i=0;i<3;i++) {
    const [x,z]=plateAt(i),edge=down(x,table.top,z+.15)
    assert.ok(edge<sign,'a plate goes down to '+(720*edge).toFixed(0)+' of 720')
    assert.ok(over(x-.15,table.top,z)>.02&&over(x+.15,table.top,z)<.98,'a plate is cut')
  }
  // The middle one stands above the sign too when it is offered.
  play(game,.1,{throttle:1});play(game,5,{},()=>game.top.phase==='choose'&&game.top.tops.length===1);play(game,1,{})
  const {position:{x,z}}=game.top.root.getObjectsByProperty('name','Plate')[1],edge=down(x,table.top,z+.15)
  assert.ok(z>plateAt(1)[1]+.05);assert.ok(edge<sign,'the offered plate goes down to '+(720*edge).toFixed(0)+' of 720')
  assert.ok(down(k.gummi.stand.x,cap,k.gummi.stand.z)>0,'his cap is cut')
})

test('whatever flies stays in the picture, and what fries lies above the sign',()=>{
  const {game,down,over}=bake(),{fry}=game
  game.skipTo('fry')
  let high=1,low=0
  play(game,60,{throttle:1},()=>game.station.id!=='fry',()=>{
    for(const c of fry.batch.list)if(c.root.visible) {
      const {x,y,z}=c.root.position,d=down(x,y+.05,z);high=Math.min(high,d);low=Math.max(low,down(x,y,z+.09))
      if(fry.act)assert.ok(over(x-.09,y,z)>.02&&over(x+.09,y,z)<.98,'a lumma leaves the picture during '+fry.act)
    }
  })
  assert.ok(high>.02,'the highest one comes up to '+(720*high).toFixed(0)+' of 720')
  assert.ok(low<sign,'the lowest one lies at '+(720*low).toFixed(0)+' of 720')
  assert.ok(down(1.65,range.top,-2.0)<sign)
})

test('at the table it is said while they wave, and nobody talks over the bite',()=>{
  const {game}=bake()
  game.skipTo('top')
  let said=-1,t=0
  play(game,90,{throttle:1},()=>game.station.id==='feast')
  play(game,9,{},()=>game.feast.bites>0,()=>{t+=dt;if(said<0&&game.kit.host.speaking==='lummur-give')said=t})
  assert.ok(said>=0&&said<1.6,'it is said after '+said.toFixed(1)+' s')
  assert.equal(game.kit.host.speaking,undefined,'he still talks when she bites')
})
