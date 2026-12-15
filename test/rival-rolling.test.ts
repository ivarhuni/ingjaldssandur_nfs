import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, isTractor, makeTune } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import { GridDetail } from '../src/grid-detail'
import { Race } from '../src/race'
import { roadRim, shutterSpeed } from '../src/road-rims'
import { racingTracks } from '../src/tracks'
import { makeVehicle } from '../src/vehicle'

const grid=()=>new GridDetail(new Race(racingTracks[0],cars[0],makeTune(cars[0]),false,'pro'))
const roads=cars.filter(c=>!isTractor(c) && c.id!=='motorbike')
test.afterEach(()=>activateGraphics({quality:'low'}))

function read(root:T.Group,name='Distant rival') {
  const mesh=root.getObjectByName(name)
  assert.ok(mesh instanceof T.Mesh && mesh.material instanceof T.MeshStandardMaterial)
  const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<T.Material['onBeforeCompile']>[0]
  mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer)
  return {mesh,shader,u:shader.uniforms}
}

test('distant spokes turn about each real axle without stretching the barrel or carrying the caliper',()=>{
  activateGraphics({quality:'high'})
  const gridDetail=grid()
  for(const [seat,car] of roads.entries()) {
    const model=gridDetail.rival(car,seat+1)
    const {mesh,shader,u}=read(model.root)
    const {position,uv,lamp,color}=mesh.geometry.attributes
    const index=mesh.geometry.index
    const rim=roadRim(car.id)!
    assert.equal(mesh.geometry.groups.length,0)
    assert.equal(u.rivalMetal.value,rim.metal)
    assert.equal(u.rivalHub.value.x,model.axles.radius)
    assert.equal(u.rivalHub.value.z,rim.seat)
    assert.equal(u.rivalHub.value.w,rim.profile.z)
    assert.ok(shader.vertexShader.includes('roll*uv'))
    assert.ok(shader.fragmentShader.includes('surfaceFinish.z>2.5 && surfaceFinish.z<3.5'))
    assert.equal(shader.fragmentShader.split('#include <color_fragment>').length,2)
    assert.equal(shader.fragmentShader.split('#include <opaque_fragment>').length,2)
    const axles=new Set<string>()
    let brakes=0
    for(let j=0;j<position.count;j++) {
      const x=position.getX(j),y=position.getY(j),z=position.getZ(j)
      const axle=z<0?model.axles.front:model.axles.rear
      if(lamp.getW(j)===5) {
        assert.ok(lamp.getX(j)>=8)
        // A 90° roll in the shader must preserve the radius about the
        // actual wheel centre on both sides and both axles.
        const r=model.axles.radius, a=uv.getX(j), b=uv.getY(j)
        const movedY=y+(-b-a)*r, movedZ=z+(a-b)*r
        assert.ok(Math.abs(movedY-r+b*r)<1e-6 && Math.abs(movedZ-axle-a*r)<1e-6)
        axles.add(Math.sign(x)+'/'+axle)
      }
      if(Math.abs(color.getX(j)-.84)<1e-6 && Math.abs(color.getY(j)-.178)<1e-6 && Math.abs(color.getZ(j)-.011)<1e-6) {
        assert.equal(lamp.getW(j),0)
        assert.equal(lamp.getX(j),9)
        assert.ok((z-axle)*axle<0)
        brakes++
      }
    }
    assert.equal(brakes,24,car.id)
    assert.equal(axles.size,4,car.id)
    for(let j=0;j<index.count;j+=3) {
      const finish=lamp.getW(index.getX(j))
      assert.ok(finish===lamp.getW(index.getX(j+1)) && finish===lamp.getW(index.getX(j+2)),car.id)
    }
  }
})

test('distant wheel exposure follows its own near wheel through launch, LOD switches, pause, reverse and retry',()=>{
  activateGraphics({quality:'high'})
  const detail=grid(), model=cars[0]
  const player=makeVehicle(model,makeTune(model)), a=detail.rival(model,1), b=detail.rival(model,2)
  const {mesh,u}=read(a.root), twin=read(b.root), near=read(a.root,'Wheel and hub')
  assert.equal(mesh.geometry,twin.mesh.geometry)
  assert.notEqual(u.rivalSpin,twin.u.rivalSpin)
  assert.notEqual(u.rivalPhase,twin.u.rivalPhase)
  assert.equal(u.rivalPhase,near.u.rimPhase)
  assert.equal(u.rivalRoll,near.u.brakeFrame)
  assert.equal(u.rivalBody.value,a.lamps.frame.matrix)
  assert.notEqual(u.rivalBody.value,twin.u.rivalBody.value)
  assert.notEqual(u.rivalStop.value,twin.u.rivalStop.value)
  const cold=u.rivalStop.value.r
  assert.equal(u.rivalSpin.value,0)
  const dt=1/120
  const sweep=shutterSpeed/u.rivalMetal.value.w
  const partial=(2+sweep)/2
  a.update(dt,partial*a.axles.radius,0,false,false)
  assert.ok(Math.abs(u.rivalRoll.value.y-Math.sin(-partial*dt))<1e-8)
  assert.ok(Math.abs(T.MathUtils.smoothstep(u.rivalSpin.value,2,sweep)-.5)<1e-8)
  const phase=u.rivalPhase.value
  a.root.position.z=30
  detail.follow([player,a,b])
  assert.ok(mesh.visible)
  a.update(dt,42,0,true,false)
  assert.ok(u.rivalSpin.value>sweep)
  assert.equal(u.rivalRoll.value.x,1)
  assert.equal(u.rivalRoll.value.y,0)
  assert.ok(u.rivalStop.value.r>cold && twin.u.rivalStop.value.r===cold && u.rivalRoll.value.w>0)
  assert.ok(Math.abs(u.rivalPhase.value-phase-8*Math.PI*dt)<1e-8)
  const fast=u.rivalPhase.value
  a.update(0,42,0,true,false)
  assert.equal(u.rivalPhase.value,fast)
  a.update(dt,-42,0,false,false)
  assert.ok(Math.abs(u.rivalPhase.value-phase)<1e-8)
  a.root.position.z=3
  detail.follow([player,a,b])
  assert.ok(!mesh.visible)
  assert.equal(twin.u.rivalSpin.value,0)
  assert.equal(twin.u.rivalPhase.value,0)
  a.resetMotion!()
  assert.equal(u.rivalPhase.value,0)
  assert.equal(u.rivalSpin.value,0)
  assert.equal(u.rivalRoll.value.w,0)
})

test('the lightweight pack, tractors and bike keep their original shader path',()=>{
  for(const quality of ['high','medium','low'] as const) {
    activateGraphics({quality})
    const detail=grid()
    for(const car of quality==='high'?cars.filter(c=>!roads.includes(c)):[roads[0]]) {
      const {shader,u}=read(detail.rival(car,1).root)
      assert.equal(u.rivalSpin,undefined)
      assert.ok(!shader.vertexShader.includes('rivalRoll'))
    }
  }
})
