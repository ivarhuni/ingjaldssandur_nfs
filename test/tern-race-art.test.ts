import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { TernRaceArt } from '../src/tern-race-art'
import { cars } from '../src/cars'
import { TernRace, type TernPose } from '../src/tern-race'
import { racingTracks } from '../src/tracks'

const track=racingTracks.find(t=>t.id==='villingadalur')!
const glide:TernPose={lap:0,visible:true,station:1270,lateral:-16,altitude:7.5,lateralSlope:0,
  altitudeSlope:0,boost:false,exit:0,result:undefined,replaying:false,elapsed:0}

function setup(){
  const scene=new T.Scene(),art=new TernRaceArt(scene,track)
  const part=(name:string)=>art.root.getObjectByName(name) as T.Mesh
  const bird=part('Arctic tern')
  const wings=()=>Array.from(bird.geometry.getAttribute('position').array)
  return {art,part,bird,wings}
}

test('the tern follows the tangent of its own sweep, climb and flyaway',()=>{
  const {art,bird}=setup()
  for(const [station,lateral,altitude,lateralSlope,altitudeSlope] of [
    [1198,-33,7.5,.53,0],[1270,-16,7.5,0,0],[1400,-16,9.5,0,.1],[1685,-26,17,-40/70,38/70]
  ]){
    const pose=Object.freeze({...glide,station,lateral,altitude,lateralSlope,altitudeSlope})
    art.update(station-60,1,pose,false)
    const place=(delta:number)=>{
      const {position,right}=track.at(station+delta)
      position.addScaledVector(right,lateral+delta*lateralSlope)
      position.y+=altitude+delta*altitudeSlope
      return position
    }
    assert.ok(bird.position.distanceTo(place(0))<1e-8)
    const beak=new T.Vector3(0,0,-1).applyQuaternion(bird.quaternion)
    const tangent=place(.5).sub(place(-.5)).normalize()
    assert.ok(beak.dot(tangent)>.999)
  }
})

test('pause freezes the wing folds, reduced motion keeps the flight without flutter or gold ribbons',()=>{
  const {art,bird,wings}=setup()
  art.update(1180,0,glide,true)
  const count=bird.geometry.drawRange.count,start=wings()
  const boost={...glide,replaying:true,boost:true}
  art.update(1180,.2,boost,true)
  const raised=wings()
  assert.notDeepEqual(raised,start)
  assert.ok(bird.geometry.drawRange.count>count)
  const pos=bird.geometry.getAttribute('position')
  for(const side of [-1,1]){
    let spread=0
    for(let i=count;i<pos.count;i++)if(pos.getY(i)<-1)spread=Math.max(spread,side*pos.getX(i))
    assert.ok(spread>3)
  }
  art.update(1180,.2,boost,true)
  assert.deepEqual(wings(),raised)
  art.update(1180,.3,boost,false)
  assert.deepEqual(wings(),start)
  assert.equal(bird.geometry.drawRange.count,count)
  const before=bird.position.clone()
  art.update(1200,.8,{...boost,station:1290},false)
  assert.ok(bird.position.distanceTo(before)>18)
  assert.deepEqual(wings(),start)
})

test('the full wingspan clears the chequered posts through a complete wingbeat',()=>{
  const {art,bird,part}=setup()
  const {right,position}=track.at(1650)
  const lateral=(p:T.Vector3)=>p.sub(position).dot(right)
  const post=part('Chequered posts').geometry.getAttribute('position')
  let outer=Infinity
  for(let i=0;i<post.count;i++)outer=Math.min(outer,lateral(new T.Vector3().fromBufferAttribute(post,i)))
  let tip=-Infinity
  const v=new T.Vector3()
  for(let frame=0;frame<=120;frame++){
    art.update(1625,frame/120,{...glide,station:1650,boost:true},true)
    bird.updateMatrixWorld()
    const pos=bird.geometry.getAttribute('position')
    for(let i=0;i<pos.count;i++)tip=Math.max(tip,lateral(v.fromBufferAttribute(pos,i).applyMatrix4(bird.matrixWorld)))
  }
  assert.ok(tip<outer && tip>-13)
})

test('only the winner gets a feather and no installation remains in replay or after teardown',()=>{
  const {art,part}=setup()
  const car=part('Gold feather · driver'),tern=part('Gold feather · tern')
  for(const result of [undefined,'player','tern'] as const){
    art.update(1651,10,{...glide,visible:false,result},false)
    assert.equal(car.visible,result==='player')
    assert.equal(tern.visible,result==='tern')
    assert.equal(part('Arctic tern').visible,false)
    assert.ok(part('Windsock').visible)
  }
  art.update(1651,10,undefined,true)
  assert.equal(art.root.visible,false)
  art.update(-30,0,{...glide,visible:false},true)
  assert.equal(art.root.visible,false)
  let released=0
  const materials=new Set<T.Material>()
  for(const mesh of art.root.children as T.Mesh[]){
    materials.add(mesh.material as T.Material)
    mesh.geometry.addEventListener('dispose',()=>released++)
  }
  assert.equal(materials.size,1)
  art.dispose()
  assert.equal(released,art.root.children.length)
  assert.equal(art.root.parent,null)
})

test('an interrupted flight climbs away without a winner, while a timeout lights the tern',()=>{
  for(const interruption of [true,false]){
    const {art,bird,part}=setup()
    const race=new TernRace(track.length)
    const player={car:cars[0],distance:1179.9,lateral:0,speed:29,yaw:0,steer:0,brake:false,boost:false,finished:null}
    let height=0
    for(let i=0;i<2000;i++){
      const before=player.distance
      player.distance+=i===720 && interruption ? -.1 : 28/120
      race.step(before,player,1/120)
      art.update(player.distance,i/120,race,false)
      if(i===719)height=bird.position.y
      if(i===780 && interruption)assert.ok(bird.visible && bird.position.y>height)
    }
    assert.equal(bird.visible,false)
    assert.equal(part('Gold feather · driver').visible,false)
    assert.equal(part('Gold feather · tern').visible,!interruption)
  }
})
