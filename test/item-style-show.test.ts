import { test } from 'node:test'
import assert from 'node:assert/strict'
import { InstancedMesh, Group } from 'three'
import { itemLessons } from '../src/hud-style'
import { StyleFx } from '../src/item-style-show'
import { readProfile } from '../src/profile'
import { makePocket, SeatItems } from '../src/item-rack'
import { panniers } from '../src/item-models'
import { styleTag } from '../src/item-style'

test('a saved profile teaches each gesture three times, independent of language or session',()=>{
  const p=readProfile(null)
  let saves=0
  const teach=itemLessons(p,()=>saves++)
  assert.equal(teach('slide'),true)
  for(let i=0;i<4;i++)assert.equal(teach('glove'),i<3)
  const restored=itemLessons(readProfile(JSON.stringify(p)),()=>saves++)
  assert.equal(restored('glove'),false)
  for(let i=0;i<3;i++)assert.equal(restored('slide'),i<2)
  assert.equal(saves,6)
  assert.equal(readProfile('{"itemHints":16384}').itemHints,undefined)
})

test('a banked bike tows on a real chain, wears six wake marks, and catches with a whole glove over a ring on the gravel',()=>{
  const fx=new StyleFx(1), car=new Group(), leader=new Group(), state=new SeatItems()
  car.rotation.z=.43
  leader.position.z=-15
  state.rack.push(makePocket('bazooka'))
  state.trail=true
  state.sog=.8
  fx.car(car,panniers,state,leader,undefined,.4,[],0,1)
  const pool=(name:string)=>fx.root.getObjectByName(name) as InstancedMesh
  const links=pool('Tow chain'), marks=pool('Wake streaks'), ring=pool('Catch ring on the gravel')
  assert.equal(links.count,8)
  assert.ok(marks.count>=6)
  assert.ok(links.instanceMatrix.array.every(Number.isFinite))
  fx.begin()
  state.trail=false
  fx.car(car,panniers,state,undefined,{ready:false,eta:1.2},.2,[],0,1)
  const amber=ring.instanceMatrix.array[0]
  assert.ok(ring.count===1 && ring.instanceMatrix.array[13]<.2,'it lies on the road')
  fx.begin()
  fx.car(car,panniers,state,undefined,{ready:true,eta:.25},.2,[{kind:'style',tags:styleTag.catch,id:1,racer:0,item:'homing',age:.1,distance:100,lateral:0}],0,1)
  assert.equal(ring.count,1)
  assert.ok(ring.instanceMatrix.array[0]<amber,'the ring closes as the shot approaches')
  assert.deepEqual([pool('Catching glove').count,pool('Catching glove fingers').count],[1,5])
  fx.begin();fx.end(false)
  assert.equal(fx.root.visible,false)
})

test('the mine hangs beyond the bumper, with a visible length of chain before the chase lens',()=>{
  const fx=new StyleFx(1), car=new Group(), state=new SeatItems()
  const fit={height:1.467,z:.533,halfSpan:.64,tail:[0,.39,2.57] as [number,number,number]}
  state.rack.push(makePocket('mine'))
  state.trail=true
  for(const steer of [-1,0,1]){
    fx.begin()
    fx.car(car,fit,state,undefined,undefined,steer,[],0,2.3)
    const mine=fx.root.getObjectByName('Hitch mine · Horned mine') as InstancedMesh
    assert.equal(mine.count,1)
    const [,h,tail]=fit.tail, pose=mine.instanceMatrix.array
    assert.ok(pose[13]>h && pose[14]>.8+tail && pose[14]<3.8)
    const links=fx.root.getObjectByName('Tow chain') as InstancedMesh
    assert.equal(links.count,8)
    // From the tow eye to the mine without a gap longer than a link.
    for(let i=1;i<8;i++)assert.ok(links.instanceMatrix.array[16*i+14]-links.instanceMatrix.array[16*i-2]<.25)
    assert.ok(links.instanceMatrix.array[14]>tail && links.instanceMatrix.array[16*7+14]<pose[14])
  }
})
