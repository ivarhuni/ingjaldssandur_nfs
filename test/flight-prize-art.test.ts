import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { FlightPrizeArt } from '../src/flight-prize-art'
import { flightPrizes } from '../src/flight-prizes'
import { Race } from '../src/race'
import { makeJumpPose, sampleJump } from '../src/race-jumps'
import { racingTracks, tracks } from '../src/tracks'

function scene(track=racingTracks[0],car=cars[0]){
  const race=new Race(track,car,makeTune(car),false,'rookie',1,true)
  const art=new FlightPrizeArt(track)
  const [pins]=art.root.children
  assert.ok(pins instanceof T.InstancedMesh)
  const marks=flightPrizes(track)
  race.player.speed=32
  race.player.lateral=0
  race.player.distance=marks[0].distance-40
  return {race,art,pins,marks}
}

test('eleven distinct three-dimensional pins sit on the actual flight arc, clear of the road',()=>{
  const designs=new Set<string>()
  for(const track of racingTracks){
    const {race,art,pins,marks}=scene(track)
    assert.equal(art.update(race,false),0)
    assert.ok(art.root.visible)
    assert.equal(pins.count,5)
    const {position,paint}=pins.geometry.attributes
    assert.ok(position.count<15000 && position.count===paint.count)
    assert.ok(position.array.every(Number.isFinite) && paint.array.every(Number.isFinite))
    pins.geometry.computeBoundingBox()
    const box=pins.geometry.boundingBox!
    assert.ok(box.max.z-box.min.z>.3)
    designs.add(position.array.join(','))
    for(let i=0;i<marks.length;i++){
      const matrix=new T.Matrix4()
      pins.getMatrixAt(i,matrix)
      const {distance,lateral}=marks[i],pose=makeJumpPose()
      sampleJump(track,distance,32,pose)
      assert.ok(pose.airborne)
      const {position,right}=track.at(distance)
      position.addScaledVector(right,lateral)
      position.y+=pose.lift
      const offset=new T.Vector3().setFromMatrixPosition(matrix).sub(position)
      assert.ok(Math.hypot(offset.x,offset.z)<.001)
      assert.ok(offset.y>2 && offset.y<3)
    }
    const before=pins.instanceMatrix.array.slice()
    race.time+=1
    art.update(race,false)
    assert.deepEqual(pins.instanceMatrix.array,before)
    art.update(race,true)
    assert.notDeepEqual(pins.instanceMatrix.array,before)
  }
  assert.equal(designs.size,11)
  assert.equal(new FlightPrizeArt(tracks[0]).root.children.length,0)
})

test('only a qualifying takeoff pulls an outside pin towards the car, without popping at the lip',()=>{
  for(const qualifying of [true,false]){
    const {race,art,pins,marks}=scene()
    const first=marks[0]
    const {position,right}=race.track.at(first.distance)
    race.player.lateral=qualifying ? Math.sign(first.lateral)*2.5 : 0
    function offset(gap:number) {
      race.player.distance=first.distance-gap
      art.update(race,true)
      const m=new T.Matrix4()
      pins.getMatrixAt(0,m)
      return new T.Vector3().setFromMatrixPosition(m).sub(position).dot(right)
    }
    const before=offset(10),after=offset(8)
    assert.ok(Math.abs(before-after)<.001)
    const near=offset(3)
    if(qualifying)assert.ok(Math.abs(near-race.player.lateral)<1)
    else assert.ok(Math.abs(near-first.lateral)<.001)
  }
})

test('a collected pin meets an offset car with or without idle animation',()=>{
  for(const motion of [false,true]){
    const {race,art,pins,marks}=scene()
    const pin=marks[1],{position,right}=race.track.at(pin.distance)
    race.player.lateral=Math.sign(marks[0].lateral)*3.5
    for(let d=pin.distance-40;d<pin.distance;d+=2){
      race.player.distance=d
      art.update(race,motion)
    }
    assert.equal(art.chain.count,1)
    const transform=new T.Matrix4()
    pins.getMatrixAt(0,transform)
    const lane=new T.Vector3().setFromMatrixPosition(transform).sub(position).dot(right)
    assert.ok(Math.abs(lane-race.player.lateral)<.1)
    race.player.distance=pin.distance
    assert.equal(art.update(race,motion),1)
    assert.equal(art.chain.count,2)
  }
})

test('a pin that is taken is gone, and nothing glitters round the car or stays in front of the lens',()=>{
  for(const centre of [true,false])for(const motion of [true,false]){
    const {race,art,pins,marks}=scene(), {player}=race
    player.lateral=centre?0:marks[0].lateral
    let taken=0
    for(;player.distance<=marks[4].distance+1;player.distance++,race.time+=1/player.speed){
      taken+=art.update(race,motion)
      const at=player.distance
      assert.ok(pins.count<=marks.filter((mark,i)=>mark.distance>at && !(art.chain.mask & 1<<i)).length)
    }
    assert.equal(taken,centre?3:5)
    assert.ok(!pins.visible)
    assert.equal(art.root.children.length,1)
    art.reset()
    assert.equal(art.chain.count,0)
    assert.equal(art.root.visible,false)
    player.distance=marks[0].distance-40
    art.update(race,motion)
    assert.equal(pins.count,5)
  }
})

