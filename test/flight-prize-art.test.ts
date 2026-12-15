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
  const camera=new T.PerspectiveCamera(59,16/9,.11,6500)
  const art=new FlightPrizeArt(track,camera)
  const [pins,trails]=art.root.children
  assert.ok(pins instanceof T.InstancedMesh && trails instanceof T.Mesh)
  const marks=flightPrizes(track)
  race.player.speed=32
  race.player.lateral=0
  race.player.distance=marks[0].distance-40
  return {race,art,pins,trails,marks,camera}
}

test('eleven distinct three-dimensional pins sit on the actual flight arc, clear of the road',()=>{
  const designs=new Set<string>()
  for(const track of racingTracks){
    const {race,art,pins,trails,marks}=scene(track)
    assert.equal(art.update(race,false),0)
    assert.ok(art.root.visible)
    assert.equal(pins.count,5)
    assert.equal(trails.visible,false)
    const {position,color}=pins.geometry.attributes
    assert.ok(position.count<1200 && position.count===color.count)
    assert.ok(position.array.every(Number.isFinite) && color.array.every(Number.isFinite))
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
    assert.ok(trails.visible)
  }
  assert.equal(designs.size,11)
  assert.equal(new FlightPrizeArt(tracks[0],new T.PerspectiveCamera()).root.children.length,0)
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

test('a three-pin fan and a larger five-pin finale follow the car, freeze on pause and vanish on retry',()=>{
  for(const centre of [true,false]){
    const {race,art,pins,trails,marks}=scene()
    const {player}=race
    player.lateral=centre?0:marks[0].lateral
    const sizes:number[]=[]
    for(;player.distance<=marks[4].distance+1;player.distance++,race.time+=1/player.speed){
      if(!art.update(race,true))continue
      assert.ok(trails.visible)
      const {position}=trails.geometry.attributes
      const n=trails.geometry.drawRange.count
      assert.ok(n<=position.count)
      const frozen=position.array.slice(0,n*3)
      assert.ok(frozen.every(Number.isFinite))
      assert.equal(art.update(race,true),0)
      assert.deepEqual(position.array.slice(0,n*3),frozen)
      sizes.push(n)
    }
    assert.equal(sizes.length,centre?3:5)
    assert.ok(sizes[2]>sizes[0])
    if(!centre)assert.ok(sizes[4]>sizes[2])
    assert.equal(pins.count,centre?3:5)
    assert.equal(art.showingTally,true)
    race.time+=1
    art.update(race,true)
    assert.equal(trails.visible,false)
    art.reset()
    assert.equal(art.chain.count,0)
    assert.equal(art.root.visible,false)
    const version=pins.instanceMatrix.version
    player.distance=0
    art.update(race,true)
    assert.equal(pins.instanceMatrix.version,version)
    player.distance=marks[0].distance-40
    art.update(race,false)
    assert.equal(pins.count,5)
    assert.equal(trails.visible,false)
  }
})

test('reduced motion keeps a still award in chase and bumper views, with no idle animation',()=>{
  for(const bumper of [false,true]){
    const {race,art,pins,trails,marks}=scene(racingTracks[0],cars.find(c=>c.id==='massey')!)
    race.player.lateral=marks[0].lateral
    for(;race.player.distance<=marks[4].distance+1;race.player.distance++,race.time+=1/32){
      art.update(race,false,bumper)
      assert.ok(pins.count<=pins.instanceMatrix.count)
    }
    art.update(race,false,bumper)
    assert.equal(art.chain.count,5)
    assert.equal(pins.count,5)
    assert.ok(trails.visible)
    const before=pins.instanceMatrix.array.slice(),stars=trails.geometry.attributes.position.array.slice()
    race.time+=.2
    art.update(race,false,bumper)
    assert.deepEqual(pins.instanceMatrix.array,before)
    assert.deepEqual(trails.geometry.attributes.position.array,stars)
    race.time+=1
    art.update(race,false,bumper)
    assert.ok(!pins.visible && !trails.visible)
  }
})

test('the last station counts only earned pins in a short arc clear of the turn cue',()=>{
  const matrix=new T.Matrix4(),point=new T.Vector3()
  for(const track of racingTracks)for(const expected of [0,3,5]){
    const {race,art,pins,camera,marks}=scene(track)
    const player=race.player
    player.lateral=expected===5?marks[0].lateral:expected===3?0:track.width
    const last=marks[4].distance
    for(;player.distance<last;player.distance+=2,race.time+=2/32){
      art.update(race,true)
      assert.equal(art.showingTally,false)
    }
    art.update(race,true)
    race.time+=.25
    for(const aspect of [1.6,16/9,21/9]){
      camera.aspect=aspect
      camera.fov=aspect===1.6?59:68
      camera.position.set(-300,48,-1240)
      camera.rotation.set(-.3,.84,.11)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      assert.equal(art.update(race,true),0)
      assert.equal(art.showingTally,expected>0)
      assert.equal(pins.count,expected)
      let previous=-1
      for(let i=0;i<pins.count;i++){
        pins.getMatrixAt(i,matrix)
        point.setFromMatrixPosition(matrix).project(camera)
        assert.ok(point.y>.54 && point.y<.69 && Math.abs(point.x)<.14)
        assert.ok(point.x>previous && Math.abs(point.z)<1)
        previous=point.x
      }
    }
    race.time+=.7
    art.update(race,true)
    assert.ok(!art.showingTally && !pins.visible)
    player.distance=last-1
    art.update(race,true)
    player.distance=last+1
    assert.equal(art.update(race,true),0)
    assert.equal(art.showingTally,false)
    art.reset()
    assert.equal(art.showingTally,false)
  }
})
