import assert from 'node:assert/strict'
import { test } from 'node:test'
import { InstancedMesh, Matrix4 } from 'three'
import { routeSamples } from '../src/atlas'
import { extraRoom } from '../src/open-verges'
import { cars, makeTune } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import { openGround } from '../src/open-contact'
import { withOpenSides } from '../src/open-track'
import { Race } from '../src/race'
import { road624 } from '../src/road-624'
import { landAt, sameCourse, terrainFor } from '../src/terrain-height'
import { TrackPowers } from '../src/track-powers'
import { racingTracks, tracks } from '../src/tracks'

test('every racing circuit is open by itself and keeps one closed copy',()=>{
  for(const track of racingTracks){
    const closed=withOpenSides(track,false)
    assert.equal(track.openSides,true)
    assert.equal(withOpenSides(track,true),track)
    assert.notEqual(closed,track)
    assert.equal(closed.openSides,undefined)
    assert.equal(withOpenSides(track,false),closed)
    assert.equal(withOpenSides(closed,true),track)
    assert.equal(withOpenSides(closed,false),closed)
    assert.equal(closed.at,track.at)
    assert.equal(sameCourse(closed,track),false)
    assert.equal(sameCourse(track,{...track,laps:1}),true)
  }
  for(const field of [...tracks,road624])assert.equal(withOpenSides(field,true),field)
})

test('the room and the tyres use the right valley after changing the same map',()=>{
  const wide=racingTracks[0],track=withOpenSides(wide,false)
  const ordinary=terrainFor(track),open=terrainFor(wide)
  assert.notEqual(ordinary,open)
  assert.equal(landAt(track)===ordinary,true)
  assert.equal(landAt(wide)===open,true)
  assert.equal(landAt({...track,laps:1})===ordinary,true)
  assert.equal(landAt({...wide,laps:1})===open,true)
})

test('a shield follows the field grade beyond the shoulder',()=>{
  const track=withOpenSides(racingTracks[0],true)
  const car=cars[0],race=new Race(track,car,makeTune(car),false,'rookie')
  const fx=new TrackPowers(track,'day')
  race.countdown=0
  race.items.player.shield=4
  const lateral=track.width*.5+7
  race.player.lateral=lateral
  const shield=fx.root.getObjectByName('Blue guard')
  assert.ok(shield instanceof InstancedMesh)
  const pose=new Matrix4()
  let seen=0
  for(let d=40;d<300;d+=15){
    race.player.distance=d
    fx.update(race,race,true)
    assert.equal(shield.count,1)
    shield.getMatrixAt(0,pose)
    const {position:p,right}=track.at(d)
    const ground=openGround(track,d,lateral,p.x+right.x*lateral,p.z+right.z*lateral,p.y)
    if(Math.abs(ground-p.y)>.05)seen++
    assert.ok(Math.abs(pose.elements[13]-ground-.58*pose.elements[5]/1.22)<.001,'shield at '+d)
  }
  assert.ok(seen>=3)
})

test('the lap inset follows the field on the correct side and preserves mapped roads',()=>{
  for(const track of racingTracks){
    const base=routeSamples(withOpenSides(track,false)), open=routeSamples(track)
    assert.equal(base.length,open.length)
    assert.ok(base.every(p=>!p.verge))
    for(const [i,p] of open.entries()){
      const d=i*track.length/(open.length-1)
      assert.equal(p.solid,base[i].solid)
      assert.equal(p.x,base[i].x)
      assert.equal(p.z,base[i].z)
      const {right}=track.at(d)
      assert.deepEqual(p.verge,{x:right.x,z:right.z,left:extraRoom(track,d,-1),right:extraRoom(track,d,1)})
    }
    assert.ok(open.some(p=>p.verge!.left>8))
    assert.ok(open.some(p=>p.verge!.right>8))
  }
})

test('the torn grass of a High field replaces the old strips, dry and wet, and item mud stays visible',t=>{
  t.after(()=>activateGraphics({quality:'low'}))
  const track=withOpenSides(racingTracks[0],true)
  const car=cars[0],race=new Race(track,car,makeTune(car),false,'club')
  race.countdown=0
  race.time=3.76
  race.grass=1
  Object.assign(race.player,{speed:34,distance:100,lateral:track.width*.5+7})
  function strips(light:'day'|'rain',winter=false){
    const fx=new TrackPowers(track,light,winter)
    const chips=fx.root.getObjectByName('Stubble and sparks')
    assert.ok(chips instanceof InstancedMesh)
    return (mud:number)=>{
      race.items.player.slow=mud
      fx.update(race,race,true)
      return chips.count
    }
  }
  activateGraphics({quality:'high'})
  const dry=strips('day')
  const clean=dry(0)
  assert.equal(clean,0)
  assert.ok(dry(1)>clean)
  assert.ok(strips('day',true)(0)>clean)
  // Grass that stands is torn by the wheels in rain as well (src/grass-clippings.ts); only winter and Low keep the strips.
  assert.equal(strips('rain')(0),clean)
  activateGraphics({quality:'low'})
  assert.ok(strips('day')(0)>clean)
})
