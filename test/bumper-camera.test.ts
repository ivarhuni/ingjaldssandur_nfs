import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Mesh, PerspectiveCamera, Quaternion, Raycaster, SpotLight, Vector2, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { Chase } from '../src/chase'
import { DescentCamera } from '../src/descent-camera'
import { Race } from '../src/race'
import { makeJumpPose, sampleJump } from '../src/race-jumps'
import { road624 } from '../src/road-624'
import { Stage } from '../src/stage'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import { makeVehicle } from '../src/vehicle'

const hals = racingTracks.find(t=>t.id==='hals')!
const brekka = racingTracks.find(t=>t.id==='brekka')!
const bike = cars.find(c=>c.id==='motorbike')!
const wagon = cars.find(c=>c.id==='legacy01')!

// Exercise the real camera and chassis transforms without a WebGL context.
function rig(race:Race) {
  const p={camera:2,motion:false,quality:'performance'}
  const vehicles=race.racers.map(({car})=>car===wagon ? makeVehicle(car,makeTune(car)) : ({
    root:new Group(), update(){},
    lamps:{frame:new Group(),front:[0,.8,-1],rear:[0,.8,1],halfWidth:.9,emission:new Vector3()},
  }))
  const idle={update(){}}
  const stage:Stage=Object.assign(Object.create(Stage.prototype),{
    p,vehicles,view:new PerspectiveCamera(68,4/3,.11,6500),chase:new Chase(),
    beams:[new SpotLight(),new SpotLight()],descentCamera:new DescentCamera(),
    driving:makeTrackFrame(),rival:makeTrackFrame(),cameraLane:makeTrackFrame(),
    ahead:makeTrackFrame(),here:new Vector3(),aim:new Vector3(),jump:makeJumpPose(),
    road:new Group(),world:new Group(),stunts:idle,vapour:idle,spray:idle,sky:idle,
    shadows:{follow(){}},obstructing:[],renderView(){},
  })
  race.countdown=0
  function draw(distance:number,camera=2) {
    race.player.distance=distance
    p.camera=camera
    stage.drawRace(race,1/60)
    return stage.view.position.clone()
  }
  return {draw,vehicles,view:stage.view,stage}
}

test('the motorcycle bumper stays behind the wagon at the Háls seed 61 contact',()=>{
  const race=new Race(hals,bike,makeTune(bike),false,'rookie',0,true,[wagon])
  // Freeze the measured encounter so a later change in AI pacing cannot skip it.
  Object.assign(race.player,{lateral:4.964,speed:31})
  Object.assign(race.racers[1],{distance:2053.536,lateral:5.005,speed:31})
  const {draw,vehicles,view}=rig(race)
  const eye=draw(2050.019)
  const rear=vehicles[1].root
  assert.ok(rear.worldToLocal(eye.clone()).z>race.racers[1].halfLength+.3)
  assert.ok(rear.visible && !vehicles[0].root.visible)
  // The rider must see both the wagon below and the road beyond its wing.
  const body:Mesh[]=[]
  rear.updateMatrixWorld(true)
  rear.traverseVisible(part=>{ if(part instanceof Mesh) body.push(part) })
  view.updateMatrixWorld(true)
  const ray=new Raycaster(eye,new Vector3(),view.near,7)
  ray.setFromCamera(new Vector2(0,-.45),view)
  assert.ok(ray.intersectObjects(body,false).length>0)
  ray.setFromCamera(new Vector2(0,0),view)
  assert.equal(ray.intersectObjects(body,false).length,0)
  for(const ahead of [20,29]){
    const {position,right}=hals.at(race.player.distance+ahead)
    ray.set(eye,position.addScaledVector(right,race.player.lateral).sub(eye).normalize())
    assert.equal(ray.intersectObjects(body,false).length,0,'road at +'+ahead+' m')
  }
  draw(2050.019,0)
  assert.ok(vehicles[0].root.visible)
  assert.deepEqual(draw(2050.019),eye)
})

test('the rider rises with the short launch arm and keeps the eye level on landing',()=>{
  for(const car of [bike,cars[0]]){
    const race=new Race(brekka,car,makeTune(car),false,'club',1)
    const {draw,vehicles}=rig(race)
    race.player.lateral=0
    const rider=car===bike
    const reach=rider ? race.player.halfLength-.5 : 1.73
    const road=brekka.at(400)
    const height=draw(400).y-road.position.y-road.forward.y*reach
    for(const distance of [440,496]){
      const pose=makeJumpPose(),frame=brekka.at(distance)
      sampleJump(brekka,distance,0,pose,frame)
      assert.ok(distance===440 ? pose.pitch>0 : pose.pitch<0)
      const eye=frame.position.addScaledVector(frame.forward,reach)
      eye.y+=pose.lift+height+(rider ? Math.max(0,pose.pitch)*1.6*reach/1.73 : 1.6*pose.pitch)
      assert.ok(eye.distanceTo(draw(distance))<1e-8)
    }
    assert.deepEqual(draw(1089),draw(1089,0))
    assert.ok(vehicles[0].root.visible)
  }
})

test('ordinary bumpers and the 624 descent keep their original eye',()=>{
  for(const car of cars){
    const track=car===bike?road624:hals
    const race=new Race(track,car,makeTune(car),false,'club',1)
    const {draw}=rig(race)
    const {position,forward,right}=track.at(100)
    position.addScaledVector(right,race.player.lateral).addScaledVector(forward,1.73)
    position.y+=1.2
    assert.ok(position.distanceTo(draw(100))<1e-8,car.id)
  }
})

test('the driver sees a ring from its side with a level horizon, and has the seat back below it',()=>{
  const race=new Race(brekka,cars[0],makeTune(cars[0]),false,'club',1)
  const {draw,view,stage}=rig(race), eye=new Vector3(5,999,5)
  let shown=false
  const room={show(on:boolean){ shown=on },rise(){},update(){},shine(){},reflect(){},jolt(){},reset(){},
    place(cam:PerspectiveCamera){ cam.position.copy(eye); cam.quaternion.copy(new Quaternion()) }}
  Object.assign(stage,{cockpits:[room]})
  const right=new Vector3()
  let rings=0, changes=0
  for(let distance=960;distance<1230;distance+=3) {
    const before=shown
    const seen=draw(distance,3).equals(eye)
    assert.equal(seen,shown,'the cabin is drawn when somebody sits in it, at '+distance)
    if(distance>960 && seen!==before) changes++
    if(seen) continue
    rings++
    assert.ok(Math.abs(right.set(1,0,0).applyQuaternion(view.quaternion).y)<.02,'the horizon tilts at '+distance)
  }
  assert.equal(changes,2,'out once, and back in once')
  assert.ok(rings>40 && rings<80,'the ring takes '+rings+' of 90 pictures')
  // The very view the other cameras have there.
  assert.deepEqual(draw(1089,3),draw(1089,0))
  assert.ok(!shown)
  assert.deepEqual(draw(400,3),eye)
  assert.ok(shown)
})
