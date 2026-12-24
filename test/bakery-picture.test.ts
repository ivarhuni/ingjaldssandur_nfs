import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Bakery } from '../src/bakery'
import { mouth, table } from '../src/bakery-room'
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
  return {game,down}
}
function play(game:Bakery,seconds:number,hand:Partial<Drive>,until?:()=>boolean,each?:()=>void) { for(let t=0;t<seconds&&!until?.();t+=dt){game.kit.frame(dt,{...still,...hand});game.update(dt,{...still,...hand});each?.()} }
/** The key's sign: its upper edge, a share of the picture's height. */
const sign=588/720
/** The top of Gummi's cap. */
const cap=1.785

test('the sign of the key lies below the work, and all of Gummi is in the picture',()=>{
  const {game,down}=bake(),{k}=game
  game.skipTo('knead')
  // One blow, so that the dough lies where it is kneaded, and then nobody does anything.
  play(game,6,{throttle:1},()=>game.knead.blows>0)
  play(game,2.5,{})
  let low=0;const {x,n,d}=k.dough
  for(let i=0;i<n;i++)low=Math.max(low,down(x[3*i],Math.max(table.top,x[3*i+1]-.5*d),x[3*i+2]+.5*d))
  assert.ok(low<sign+.012,'the dough goes down to '+(720*low).toFixed(0)+' of 720')
  assert.ok(down(k.gummi.stand.x,cap,k.gummi.stand.z)>0,'his cap is cut')
  game.skipTo('shape')
  play(game,8,{},()=>game.shape.phase==='choose');play(game,1,{})
  assert.equal(game.shape.phase,'choose')
  const edge=down(0,table.top+.01,-.01)
  assert.ok(edge<sign,'the slate goes down to '+(720*edge).toFixed(0)+' of 720')
  assert.ok(down(k.gummi.stand.x,cap,k.gummi.stand.z)>0,'his cap is cut')
})

test('on its way into the pot the dough stays below the window sill, and the pot never runs into it',()=>{
  const {game,down}=bake(),{k,rise}=game
  game.skipTo('knead')
  play(game,60,{throttle:1},()=>game.station.id==='rise')
  let high=1,into=9
  play(game,5,{throttle:1},()=>rise.phase!=='in',()=>{
    const {x,n}=k.dough,far=rise.pot.position.x
    let top=0,low=9
    for(let i=0;i<n;i++){const a=3*i;top=Math.max(top,x[a+1]);if(Math.abs(Math.hypot(x[a]-far,x[a+2]-rise.pot.position.z)-.205)<.02)low=Math.min(low,x[a+1])}
    high=Math.min(high,down(k.dough.centre[0],top+.01,k.dough.centre[2]));into=Math.min(into,low-table.top-.20)
  })
  const sill=down(-.8,1.10,-1.72)
  assert.ok(high>sill-.02,'the dough comes up to '+(720*high).toFixed(0)+', the sill lies at '+(720*sill).toFixed(0))
  assert.ok(into>-.01,'the dough hangs '+(-into).toFixed(3)+' m below the rim where the rim is')
})

test('the three breads lie on the board of the peel, which goes through the mouth of the oven',()=>{
  const {game}=bake(),{oven,shape}=game,box=new T.Box3()
  game.skipTo('oven')
  let over=0,seen=0
  play(game,60,{throttle:1},()=>game.station.id!=='oven',()=>{
    const peel=game.k.house.getObjectByName('Oven · peel')!
    // While it goes in empty, or comes out empty, nothing lies on it.
    const {t}=oven as unknown as {t:number}
    if(!peel.parent!.visible||oven.phase==='bake'||oven.phase==='in'&&t>1.45||oven.phase==='out'&&t<.5)return
    seen++
    for(const l of shape.loaves) {
      l.root.updateWorldMatrix(true,true)
      const {x,z}=l.root.position,at=peel.parent!.position
      box.setFromObject(l.mesh)
      over=Math.max(over,Math.abs(z-at.z)+.10-.34,at.x-.46-(x-.06),x+.06-(at.x+.04))
    }
  })
  assert.ok(seen>60&&over<=0,'a bread lies '+over.toFixed(2)+' m beside the board')
  assert.ok(.34<mouth.half,'the board is broader than the mouth')
})

test('at the table it is said while they wave, and nobody talks over the bite',()=>{
  const {game}=bake()
  game.skipTo('oven')
  let said=-1,t=0
  play(game,90,{throttle:1},()=>game.station.id==='feast')
  play(game,9,{},()=>game.feast.bites>0,()=>{t+=dt;if(said<0&&/share|give/.test(game.kit.host.speaking??''))said=t})
  assert.ok(said>=0&&said<1.6,'it is said after '+said.toFixed(1)+' s')
  assert.equal(game.kit.host.speaking,undefined,'he still talks when she bites')
})
