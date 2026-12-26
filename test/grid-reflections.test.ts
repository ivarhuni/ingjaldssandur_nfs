import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix3, MeshStandardMaterial, Object3D, ShaderLib, Uniform, Vector3, type WebGLRenderer } from 'three'
import { gridHeader, gridReflections, gridUniforms } from '../src/grid-reflections'
import { gateLift } from '../src/grid-signals'
import { clearFinish } from '../src/plough-road'
import { road624 } from '../src/road-624'
import { gateHalfSpan, roadSurface } from '../src/road-surface'
import { tracks } from '../src/tracks'
import type { Track } from '../src/types'

function checkFrame(track: Track, station: number, frame: Matrix3) {
  const {position,right} = track.at(station)
  const axis = (i:number) => new Vector3().setFromMatrix3Column(frame,i)
  const origin = axis(2), across = axis(0), forward = axis(1)
  assert.ok(origin.distanceTo(position)<1e-8)
  assert.ok(across.distanceTo(right)<1e-8)
  assert.equal(forward.y,0)
  assert.ok(Math.abs(across.dot(forward))<1e-8)
  // A lens on the approach face of either upright, as placed by road.ts.
  for (const sign of [-1,1]) {
    const side = sign * gateHalfSpan(track)
    const lens = position.clone().addScaledVector(right,side)
    lens.x -= right.z * .728
    lens.z += right.x * .728
    lens.y += 1.82
    const local=lens.sub(origin)
    assert.ok(Math.abs(local.dot(across)-side)<1e-8)
    assert.ok(Math.abs(local.dot(forward)+.728)<1e-8)
  }
}

test('gate reflections follow the plumb frame at the lap seam and both distinct Road 624 stations',()=>{
  for(const track of tracks) {
    const grid=gridUniforms(track)
    checkFrame(track,0,grid.startFrame.value)
    assert.equal(grid.finishFrame,undefined)
    assert.equal(grid.pilotFrame,undefined)
    assert.equal(grid.gridAge.value,2)
  }
  const stage=gridUniforms(road624)
  checkFrame(road624,2.5,stage.startFrame.value)
  assert.ok(stage.finishFrame)
  checkFrame(road624,road624.length,stage.finishFrame.value)
  assert.ok(stage.pilotFrame)
  const pilot=road624.at(14.5)
  const origin=pilot.position.addScaledVector(pilot.right,road624.width/2 + 1.81)
  const centre=new Vector3().setFromMatrix3Column(stage.pilotFrame.value,2)
  assert.ok(centre.distanceTo(origin)<1e-8)
})

test('when the finish arch is away nothing of it lies on the road, and it comes back with the arch',()=>{
  const {value}=gridUniforms(road624).finishFrame!, {position}=road624.at(road624.length)
  const far=()=>new Vector3().setFromMatrix3Column(value,2).distanceTo(position)
  const restore=clearFinish(new Object3D(),road624)
  assert.ok(far()>1e4)
  restore()
  checkFrame(road624,road624.length,value)
})

test('dry and wet gate reflections reuse the countdown clock and existing aggregate samples',()=>{
  const count=new Uniform(3), age=new Uniform(.11)
  for(const track of [tracks.find(t=>t.id==='airport')!,road624]) {
    for(const rain of [undefined,new Uniform(0)]) {
      const {material,geometry}=roadSurface(track,count,rain?'rain':'aurora',undefined,rain,age)
      const shader={...ShaderLib.standard, uniforms:{}} as Parameters<MeshStandardMaterial['onBeforeCompile']>[0]
      material.onBeforeCompile(shader,{} as WebGLRenderer)
      assert.equal(shader.uniforms.signalCount,count)
      assert.equal(shader.uniforms.gridAge,age)
      assert.equal(shader.uniforms.rainTime,rain)
      assert.equal(Boolean(shader.uniforms.finishFrame),track===road624)
      assert.equal(Boolean(shader.uniforms.pilotFrame),track===road624)
      assert.ok(shader.fragmentShader.includes(gridReflections))
      assert.ok(shader.fragmentShader.includes(`const float lift = ${gateLift};`))
      assert.doesNotMatch(gridHeader+gridReflections,/\b(?:sampler\w+|texture\w*|for|while)\s*\(/)
      geometry.dispose()
      material.map?.dispose()
      material.dispose()
    }
  }
})
