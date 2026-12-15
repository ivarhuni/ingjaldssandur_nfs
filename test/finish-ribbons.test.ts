import test from 'node:test'
import assert from 'node:assert/strict'
import type { BufferAttribute } from 'three'
import { finishRibbons } from '../src/finish-ribbons'
import { gateHalfSpan } from '../src/road-surface'
import { racingTracks } from '../src/tracks'

test('lap ribbons grow into a finish burst, rewind exactly, and do no buffer work between laps',()=>{
  for(const track of racingTracks) {
    const {mesh,update}=finishRibbons(track,gateHalfSpan(track))
    const {geometry}=mesh
    const buffer=geometry.getAttribute('position') as BufferAttribute
    update(-17,true)
    assert.equal(mesh.visible,false)
    let previous=0
    for(let lap=1;lap<=3;lap++) {
      update(lap*track.length-26,true)
      assert.ok(mesh.visible)
      assert.ok(geometry.drawRange.count>previous)
      previous=geometry.drawRange.count
      const frozen=buffer.array.slice()
      assert.ok(frozen.every(Number.isFinite))
      update(lap*track.length-10,true)
      assert.notDeepEqual(buffer.array,frozen)
      update(lap*track.length-26,true)
      assert.deepEqual(buffer.array,frozen)
      const version=buffer.version
      update(lap*track.length-26,false)
      assert.equal(mesh.visible,false)
      update(lap*track.length+40,true)
      assert.equal(mesh.visible,false)
      assert.equal(buffer.version,version)
    }
  }
})
