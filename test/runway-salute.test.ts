import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { raceFestival } from '../src/race-festival'
import { racingTracks } from '../src/tracks'
import { RunwayFormation, wingLine } from '../src/runway-formation'
import { RunwaySalute } from '../src/runway-salute'

const track = racingTracks.find(t=>t.id==='airport')!

function approach(side:number) {
  const run = new RunwayFormation(track.length)
  for(let d=0;d<=294;d++) run.step(d,side*wingLine(d))
  return run
}

test('the flypast lowers the chosen wing, lights its paint and leaves the launch lane',()=>{
  for(const side of [-1,1,0]) {
    const fair=raceFestival(track,'day',()=>0)!
    const plane=fair.root.getObjectByName('Banking turn')!
    const body=plane.getObjectByName('Double wings and streaming ribbons') as T.Mesh
    const paint=body.material as T.MeshLambertMaterial
    const shader={...T.ShaderLib.lambert,uniforms:{}} as T.WebGLProgramParametersWithUniforms
    paint.onBeforeCompile(shader,{} as T.WebGLRenderer)
    const glow=shader.uniforms.wingSweep.value as T.Vector2
    const run=approach(side)
    fair.update(0,268,run)
    assert.ok(new T.Vector3(1,0,0).applyQuaternion(plane.quaternion).z<-.98)
    assert.equal(glow.x,0)
    fair.update(1,309,run)
    assert.equal(glow.x,side)
    const tip=new T.Vector3(0,0,side||1).applyQuaternion(plane.quaternion)
    if(side)assert.ok(tip.y<-.32)
    else assert.ok(Math.abs(tip.y)<.1)
    const paused=plane.quaternion.clone(),at=plane.position.clone()
    fair.update(1,309,run)
    assert.ok(plane.quaternion.equals(paused))
    assert.deepEqual(plane.position,at)
    fair.update(3,411,run)
    assert.ok((side||1)*plane.position.x>30)
    assert.ok(plane.position.y>at.y)
    assert.ok(new T.Vector3(1,0,0).applyQuaternion(plane.quaternion).x*(side||1)>.99)
    assert.equal(glow.x,0)
    fair.update(4,1600,run)
    assert.equal(plane.visible,false)
    // A live-to-replay switch must recover the original ambient pose.
    fair.update(1,309)
    const ambient=raceFestival(track,'day',()=>0)!
    ambient.update(1,309)
    const expected=ambient.root.getObjectByName('Banking turn')!
    assert.equal(plane.visible,true)
    assert.deepEqual(plane.position,expected.position)
    assert.ok(plane.quaternion.equals(expected.quaternion))
  }
})

test('a stopped car sees the plane fly away, a lap seam is smooth, and retry rewinds',()=>{
  const plane=new T.Group(), pass=new RunwaySalute(plane,track.length)
  const run=approach(1)
  pass.fly(0,-17,run)
  const grid=plane.position.clone()
  pass.fly(1,-17,run)
  assert.ok(plane.position.z<grid.z)
  pass.fly(2,225,run)
  pass.fly(9,225,run)
  assert.ok(plane.rotation.y<Math.PI/2)
  run.salute=-1
  pass.fly(9.1,294,run)
  assert.ok(plane.rotation.y<Math.PI/2,'late driver cannot flip the departure')
  pass.fly(22,1600,run)
  pass.fly(47,track.length-870,run)
  pass.fly(60,track.length-.2,run)
  const before=plane.position.clone()
  pass.fly(60.01,.2,run)
  assert.ok(plane.visible)
  assert.ok(plane.position.distanceTo(before)<.2)
  pass.reset()
  pass.fly(0,-17,run)
  assert.deepEqual(plane.position,grid)
  assert.equal(pass.sweep.x,0)
})
