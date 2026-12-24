import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, Raycaster, Vector3 } from 'three'
import { airstrip } from '../src/airstrip'
import { makeRaceLoops, steelRings } from '../src/race-loop-art'
import { aimRaceLoop, applyRaceLoop, inRaceLoop, loopHalfWidth } from '../src/race-loops'
import { raceStunts } from '../src/race-stunts'
import { terrainFor } from '../src/terrain-height'
import { racingTracks, tracks } from '../src/tracks'
import type { Track } from '../src/types'

const loops = racingTracks.flatMap(track => raceStunts(track).loops.map(loop => ({track,...loop})))

function sample(track:Track, d:number, lane:number) {
  const frame = track.at(d)
  assert.ok(applyRaceLoop(track,d,frame,lane))
  const {position,forward,right} = frame
  const up = right.clone().cross(forward)
  assert.ok(Math.abs(up.length()-1)<1e-9)
  assert.ok(Math.abs(forward.dot(right))<1e-9)
  const here = position.addScaledVector(right,lane)
  return {here,up,forward,right}
}

test('a loop is confined to the family layout and both seams keep the original road pose',()=>{
  assert.ok(loops.some(({track})=>track.id==='airport'))
  for (const {track,start,end} of loops) {
    const original = tracks.find(t=>t.id===track.id)!
    assert.equal(makeRaceLoops(original).children.length,0)
    assert.equal(inRaceLoop(original,(start+end)/2),false)
    for (const d of [start-1,start,end,end+1]) {
      const frame = track.at(d), before = track.at(d)
      const eye = frame.position.clone().addScaledVector(frame.forward,-7)
      const aim = before.position.clone().addScaledVector(before.forward,12)
      const saved = [eye.clone(),aim.clone()]
      const on = d===start || d===end
      assert.equal(applyRaceLoop(track,d,frame,6),on)
      assert.deepEqual(frame,before)
      assert.equal(aimRaceLoop(track,d,frame.position,eye,aim),on)
      assert.deepEqual([eye,aim],saved)
      assert.equal(inRaceLoop(track,d+2*track.length),on)
    }
  }
})

test('all three lines turn through vertical, invert, then descend without a discontinuity',()=>{
  for (const {track,start,end} of loops) {
    const middle = (start+end)/2, base = track.at(middle)
    const edge = track.id==='airport' ? airstrip.width/2 : track.width/2+1.19
    assert.ok(loopHalfWidth(track)>edge+1)
    for (const lane of [-edge+.42,0,edge-.42]) {
      const crown=sample(track,middle,lane)
      assert.ok(crown.up.y < -.94)
      assert.ok(crown.forward.dot(base.forward)<-.85)
      assert.ok(crown.here.y>base.position.y+40)
      for (const lap of [-1,1,2]) {
        const other=sample(track,middle+lap*track.length,lane)
        assert.ok(other.here.distanceTo(crown.here)<1e-8 && other.up.distanceTo(crown.up)<1e-8)
      }
      let last=sample(track,start,lane), climbed=false, descended=false
      for (let d=start+.25;d<=end;d+=.25) {
        const frame=sample(track,d,lane)
        const travel=frame.here.clone().sub(last.here)
        assert.ok(travel.length()>.17 && travel.length()<.6)
        assert.ok(last.forward.angleTo(frame.forward)<.04)
        assert.ok(frame.forward.angleTo(travel)<.025)
        assert.ok(last.right.dot(frame.right)>.999)
        if (d<middle && frame.forward.y>.9) climbed=true
        if (d>middle && frame.forward.y<-.9) descended=true
        last=frame
      }
      assert.ok(climbed && descended)
    }
  }
})

test('the welded deck supports both shoulders and leaves a clear level-camera sightline',()=>{
  const ray=new Raycaster()
  // The great places build their own decks: test/great-places.test.ts.
  for (const {track,start,end} of loops) if (steelRings(track).some(ring=>ring.start===start)) {
    const group=makeRaceLoops(track)
    assert.equal(group.children.length,1)
    const mesh=group.children[0]
    assert.ok(mesh instanceof Mesh)
    mesh.material.side=DoubleSide
    const land=terrainFor(track)
    const limit=loopHalfWidth(track)-1.75
    for (const lane of [-limit,0,limit]) {
      for (const t of [.06,.18,.31,.4,.5,.61,.69,.72,.74,.75,.76,.78,.9,.97]) {
        const d=start+t*(end-start)
        const {here,up}=sample(track,d,lane), road=track.at(d)
        const eye=here.clone().addScaledVector(road.forward,-7)
        eye.y+=2.68
        const aim=here.clone().addScaledVector(road.forward,12)
        assert.ok(aimRaceLoop(track,d,here,eye,aim))
        assert.ok(Math.abs(aim.sub(eye).normalize().y)<.6)
        assert.ok(eye.y>land.height(eye.x,eye.z)+1)
        assert.ok(here.y>land.height(here.x,here.z))
        const sight=here.clone().addScaledVector(up,.85).sub(eye)
        ray.far=sight.length()
        ray.set(eye,sight.normalize())
        assert.equal(ray.intersectObject(mesh).length,0,`${track.id} camera blocked at ${d}, lane ${lane}`)
        ray.far=1.5
        ray.set(here.clone().addScaledVector(up,1),up.negate())
        const hit=ray.intersectObject(mesh)[0]
        assert.ok(hit && Math.abs(hit.distance-1)<.02,`${track.id} contact at ${d}, lane ${lane}`)
      }
    }
    if (track.id==='airport') {
      // High quality inflatable marker below the approach deck.
      const {x,z}=land.runway.at(531,-airstrip.width/2-3.7)
      ray.set(new Vector3(x,land.height(x,z),z),new Vector3(0,1,0))
      ray.far=6.2
      assert.equal(ray.intersectObject(mesh).length,0)
    }
    mesh.geometry.dispose()
    mesh.material.dispose()
  }
})
