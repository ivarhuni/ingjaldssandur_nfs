import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { boomFor, boomsRound, longestView, lookout, nameStand, RoamLookout, seaward, type LookCar, type LookLand } from '../src/roam-lookout'
import { roamStart } from '../src/roam-drive'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'

const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
const flat:LookLand={ground:()=>0}
const dt=1/60
// As free roam does it (roam.ts).
function chase({x,z,yaw,h}:LookCar,land=flat) {
  const s=Math.sin(yaw),c=-Math.cos(yaw),ex=x-8.2*s,ez=z-8.2*c
  return {eye:new Vector3(ex,Math.max(land.ground(ex,ez)+2.6,h+3.47),ez),target:new Vector3(x+6*s,h+.84,z+6*c)}
}
function play(land:LookLand,car:LookCar,seconds:number,subject?:number,look=new RoamLookout(land),each?:(eye:Vector3,target:Vector3)=>void) {
  const {eye,target}=chase(car,land)
  look.update(dt,true,0,car,subject,eye.clone(),target.clone(),58)
  let e=eye,t=target,share=0
  for(let i=0;i<seconds*60;i++) {
    e=eye.clone();t=target.clone()
    look.update(dt,false,0,car,subject,e,t,58)
    share=look.share
    each?.(e,t)
  }
  return {look,eye:e,target:t,share}
}

test('the lens waits two and a half seconds, rises in three and stands still on what is worth seeing',()=>{
  const car={x:0,z:0,yaw:1,h:0}
  assert.equal(play(flat,car,lookout.wait-.1).share,0)
  const up=play(flat,car,lookout.wait+lookout.rise+.1,1.4)
  assert.equal(up.share,1)
  assert.ok(Math.abs(up.eye.y-7)<1e-6&&Math.abs(Math.hypot(up.eye.x,up.eye.z)-12)<1e-4)
  // From the farthest side it has turned round in time, never faster than 25 degrees a second, and then it is still.
  let last:number|undefined,fastest=0,moved=0,n=0
  const long=play(flat,car,16,1-Math.PI+.01,undefined,(e,t)=>{
    const way=Math.atan2(t.x-e.x,e.z-t.z)
    if(last!==undefined)fastest=Math.max(fastest,Math.abs(wrap(way-last))/dt)
    if(++n>15*60)moved+=Math.abs(wrap(way-last!))
    last=way
  })
  assert.ok(fastest<=25*Math.PI/180+1e-6,String(fastest))
  assert.ok(moved<1e-4,String(moved))
  assert.ok(Math.abs(wrap(Math.atan2(long.target.x-long.eye.x,long.eye.z-long.target.z)-(1-Math.PI)))<.03)
})

test('any key brings the lens back behind the car in six tenths of a second, without a jump',()=>{
  const car={x:0,z:0,yaw:0,h:0},{look}=play(flat,car,14,2.8),home=chase(car)
  let from=new Vector3(),share=1,t=0,most=0
  for(;share>0;t+=dt) {
    const eye=home.eye.clone(),target=home.target.clone()
    look.update(dt,true,0,car,2.8,eye,target,58)
    share=look.share
    if(t)most=Math.max(most,from.distanceTo(eye))
    from=eye
  }
  assert.ok(t<=lookout.back+2*dt,String(t))
  assert.ok(from.distanceTo(home.eye)<1e-6&&most<2.2,String(most))
})

test('whoever has touched nothing yet sees his car and his key',()=>{
  const look=new RoamLookout(flat),car={x:0,z:0,yaw:0,h:0},{eye,target}=chase(car)
  for(let i=0;i<600;i++) {
    assert.equal(look.update(dt,false,0,car,undefined,eye,target,58,8),58)
    assert.equal(look.share,0)
  }
})

test('the boom is shortened by a bank and by a house',()=>{
  const car={x:0,z:0,yaw:0,h:0}
  assert.equal(boomFor({ground:(_x,z)=>z>8?6:0},car,0,7),6)
  assert.equal(boomFor({ground:()=>0,shut:(_x,z)=>z>11},car,0,7),9)
  const round=boomsRound({ground:()=>0,shut:(x,z)=>Math.hypot(x,z-10)<2},car,7)
  for(let i=0;i<72;i++)assert.ok(round[i]<=boomFor({ground:()=>0,shut:(x,z)=>Math.hypot(x,z-10)<2},car,i*Math.PI/36,7)+1e-5)
})

test('all over the valley the lens has air under it and enters no house, and the longest view is not a mountainside',()=>{
  const land=terrainFor(road624),valley:LookLand={ground:land.height,shut:land.inYard}
  const places=[{...roamStart},...Array.from({length:40},(_,i)=>{const {x,z}=road624.at(i*220).position;return {x,z}})]
  for(const {x,z} of places) {
    const car={x,z,yaw:x,h:land.height(x,z)}
    play(valley,car,9,undefined,undefined,eye=>{
      assert.ok(eye.y>=land.height(eye.x,eye.z)+2.59,'air under the lens at '+x+' '+z)
    })
    const {eye}=play(valley,car,14)
    assert.ok(!land.inYard(eye.x,eye.z),'out of the houses at '+x+' '+z)
    const way=longestView(valley,car),rise=(land.height(x+600*Math.sin(way),z-600*Math.cos(way))-car.h)/600
    assert.ok(rise<.16,'an open view at '+x+' '+z+': '+rise)
  }
  // On the shore it is the sea.
  const shore={x:-600,z:-2500,yaw:2,h:land.height(-600,-2500)}
  assert.ok(Math.abs(wrap(longestView(valley,shore)-seaward))<1.6)
})

test('a place somebody has named gives its own eye point, for as long as it is there',()=>{
  const gone=nameStand({x:50,z:50,radius:4,eye:{x:52,y:9,z:51},towards:.5}),car={x:51,z:50,yaw:0,h:0}
  const {eye,target}=play(flat,car,12)
  assert.ok(eye.distanceTo(new Vector3(52,9,51))<1e-6)
  assert.ok(Math.abs(wrap(Math.atan2(target.x-eye.x,eye.z-target.z)-.5))<.02)
  gone()
  assert.ok(play(flat,car,12).eye.y<7.01)
})
