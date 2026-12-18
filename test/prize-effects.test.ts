import assert from 'node:assert/strict'
import test from 'node:test'
import { InstancedMesh, Matrix4, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { activateGraphics, tiers } from '../src/graphics'
import { Race } from '../src/race'
import { baleTime, itemTime, oilFootprint, parcelTime } from '../src/race-items'
import { TrackPowers } from '../src/track-powers'
import { racingTracks } from '../src/tracks'
import { onTodaysDeck } from './item-roster'

const track=racingTracks[0],car=cars[0]
function setup(){
  const race=new Race(track,car,makeTune(car),false,'pro',0)
  Object.assign(race.player,{distance:21,lateral:0,yaw:0,speed:42})
  const fx=new TrackPowers(track,'aurora',true)
  const pool=(name:string)=>fx.root.getObjectByName(name) as InstancedMesh
  const marks=pool('Glints and ground effects'),chips=pool('Stubble and sparks')
  const parcels=pool('Wrapped parcels')
  const kinds=()=>Array.from({length:marks.count},(_,i)=>marks.geometry.getAttribute('detail').getX(i))
  return {race,fx,pool,marks,chips,parcels,kinds}
}
function pose(pool:InstancedMesh,i=0){
  const m=new Matrix4()
  pool.getMatrixAt(i,m)
  return m
}

test('a full parcel batch shares the tool program and clears when shots expire',t=>{
  t.after(()=>activateGraphics({quality:'low'}))
  for(const quality of tiers){
    activateGraphics({quality})
    const {race,fx,pool,parcels}=setup()
    const g=parcels.geometry
    assert.equal(parcels.material,pool('Loose wheels').material)
    assert.equal(!!g.getAttribute('surface'),quality==='high')
    assert(g.getAttribute('position').count/3<1100)
    g.computeBoundingBox()
    assert(Math.abs(g.boundingBox!.min.y)<.01 && g.boundingBox!.max.y>1.5)
    for(let i=0;i<32;i++)race.items.shots.push({kind:'parcel',owner:1,target:-1,
      distance:33+i*2,lateral:0,speed:0,sideSpeed:0,life:4})
    fx.update(race,race,true)
    assert.equal(parcels.count,32)
    race.items.shots.length=0
    fx.update(race,race,true)
    assert(!parcels.visible)
  }
})

test('a gift settles and warns across its full width only after arming, even with motion off',()=>{
  const {race,fx,parcels,kinds,marks}=setup()
  const shot={kind:'parcel' as const,owner:1,target:-1,distance:75,lateral:0,speed:90,sideSpeed:0,
    life:parcelTime.life-parcelTime.cast/2}
  race.items.shots.push(shot)
  const road=track.at(shot.distance)
  const height=()=>{
    fx.update(race,race,false)
    return new Vector3().setFromMatrixPosition(pose(parcels)).sub(road.position).y
  }
  assert(height()>2.4 && !kinds().includes(10))
  shot.speed=0
  shot.life=parcelTime.life-parcelTime.cast
  assert(height()<.04 && kinds().includes(24))
  const width=new Vector3().setFromMatrixScale(pose(marks,kinds().indexOf(10))).x
  assert(Math.abs(width-oilFootprint.halfWidth)<.001)
  shot.life=parcelTime.life-parcelTime.prime/2
  assert(height()>.38 && !kinds().includes(24))
  shot.life-=parcelTime.prime
  assert(height()<.04 && kinds().includes(24))
  shot.owner=race.items.playerIndex
  fx.update(race,race,false)
  assert(!kinds().includes(24) && !kinds().includes(10))
  race.items.shots.length=0
  race.items.events.push({kind:'hit',item:'parcel',racer:0,id:1,age:.21,distance:21,lateral:0})
  fx.update(race,race,false,false,true)
  assert.equal(kinds().at(-1),24)
})

test('rear-fired tools trail chips away from their direction of travel',()=>{
  for(const kind of ['bale','tyre'] as const)for(const sign of [-1,1]){
    const {race,fx,chips}=setup()
    race.items.shots.push({kind,owner:1,target:-1,distance:54,lateral:0,
      speed:sign*32,sideSpeed:0,life:baleTime.life-1})
    fx.update(race,race,true)
    const road=track.at(54)
    assert(chips.count>0)
    for(let i=0;i<chips.count;i++){
      const offset=new Vector3().setFromMatrixPosition(pose(chips,i)).sub(road.position)
      assert(sign*offset.dot(road.forward)<-.71)
    }
  }
})

test('each new boost keeps its own still silhouette in chase and bumper views',()=>onTodaysDeck(()=>{
  for(const [item,stamp] of [['spring',26],['wool',25],['wave',27],['jet',28]] as const){
    const {race,fx,kinds,marks,chips}=setup()
    race.items.player.held=item
    race.items.stepAll(1/120,[{item:true}])
    assert.equal(race.items.turboDuration,itemTime[item])
    for(const bumper of [false,true]){
      fx.update(race,race,false,false,bumper)
      const ids=kinds()
      assert(ids.filter(k=>k===stamp).length>=2)
      const poseA=pose(marks,ids.indexOf(stamp))
      const road=track.at(race.player.distance)
      const offset=new Vector3().setFromMatrixPosition(poseA).sub(road.position)
      assert(bumper?offset.dot(road.forward)>3:offset.dot(road.forward)<-1)
      race.time+=.17
      fx.update(race,race,false,false,bumper)
      assert.deepEqual(pose(marks,ids.indexOf(stamp)),poseA)
      assert.equal(chips.count,0)
      fx.update(race,race,true,false,bumper)
      assert(!pose(marks,kinds().indexOf(stamp)).equals(poseA))
    }
    race.items.player.turbo=0
    fx.update(race,race,true)
    assert(!kinds().includes(stamp))
  }
}))

test('a shorter escape cue can play over a running turbo without changing its remaining time',()=>{
  const {race,fx,kinds}=setup()
  const s=race.items.player
  s.turbo=2
  s.held='spring'
  race.items.stepAll(1/120,[{item:true}])
  const before=s.turbo
  assert(before>itemTime.spring)
  fx.update(race,race,false)
  assert(kinds().includes(26))
  race.items.events.length=0
  fx.update(race,race,false)
  assert(!kinds().includes(26))
  assert.equal(s.turbo,before)
})
