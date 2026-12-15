import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, isTractor, makeTune } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import { GridDetail } from '../src/grid-detail'
import { Race } from '../src/race'
import { racingTracks } from '../src/tracks'

const tractors=cars.filter(isTractor)
const grid=()=>new GridDetail(new Race(racingTracks[0],cars[0],makeTune(cars[0]),false,'pro'))
test.afterEach(()=>activateGraphics({quality:'low'}))

function read(root:T.Group) {
  const mesh=root.getObjectByName('Distant rival')
  assert.ok(mesh instanceof T.Mesh && mesh.material instanceof T.MeshStandardMaterial)
  const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<T.Material['onBeforeCompile']>[0]
  mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer)
  return {mesh,shader,u:shader.uniforms}
}

test('each distant Massey keeps four round rims, isolated from guards and lamps in one draw',()=>{
  activateGraphics({quality:'high'})
  const detail=grid()
  for(const [seat,car] of tractors.entries()) {
    const {mesh,shader,u}=read(detail.rival(car,seat+1).root)
    const {position,uv,lamp}=mesh.geometry.attributes
    const hubs=u.tractorHubs.value
    assert.equal(mesh.geometry.groups.length,0)
    assert.equal(lamp.itemSize,1)
    assert.ok(shader.fragmentShader.includes('signalKind > -1.5 && signalKind < -.5'))
    const fixed=new Set(), moving=new Set(), accents=new Set()
    for(let j=0;j<position.count;j++) {
      const tag=lamp.getX(j)
      if(tag!==-2 && tag!==-3) continue
      const [radius,z]=tag===-2 ? [hubs.x,hubs.y] : [hubs.z,hubs.w]
      const measured=Math.hypot(position.getY(j)-radius,position.getZ(j)-z)/radius
      assert.ok(Math.abs(measured-Math.abs(uv.getY(j)))<1e-5,car.id)
      assert.ok(uv.getX(j)<0)
      const side=Math.sign(position.getX(j))
      if(uv.getX(j)>-.8) accents.add(tag+'/'+side)
      const ring=uv.getY(j)
      if(ring<0 && Math.abs(ring+(tag===-2 && u.tractorSplit.value ? .74 : .47))<.001)
        fixed.add(tag+'/'+side)
      if(ring>.15 && ring<.39) moving.add(tag+'/'+side)
    }
    assert.equal(fixed.size,4,car.id)
    assert.equal(moving.size,4,car.id)
    assert.equal(accents.size,4,car.id)
    const index=mesh.geometry.index!
    for(let i=0;i<index.count;i+=3) {
      const a=index.getX(i)
      if(lamp.getX(a)>-1.5) continue
      for(const k of [1,2]) {
        const b=index.getX(i+k)
        assert.equal(lamp.getX(a),lamp.getX(b))
        assert.equal(uv.getY(a)>0,uv.getY(b)>0,'no shearing across the rolled lip')
      }
    }
  }
})

test('two seats share geometry but retain independent axle angles through pause and retry',()=>{
  activateGraphics({quality:'high'})
  const detail=grid()
  const a=detail.rival(tractors[0],1), b=detail.rival(tractors[0],2)
  const {mesh,u}=read(a.root), other=read(b.root)
  assert.equal(mesh.geometry,other.mesh.geometry)
  const knuckle=a.root.getObjectByName('Steering knuckle')!
  assert.equal(u.tractorSteering.value,knuckle.matrix)
  assert.notEqual(u.tractorSteering.value,other.u.tractorSteering.value)
  a.root.getObjectByName('Racing detail')!.visible=false
  a.update(.1,11,.8,false,false,true,.035)
  a.root.updateMatrixWorld()
  const steering=u.tractorSteering.value as T.Matrix4
  assert.ok(Math.abs(steering.elements[8])>.2)
  assert.equal(other.u.tractorSteering.value.elements[8],0)
  // The distant shader reconstructs all four offsets from this one knuckle.
  const pivot=new T.Vector3().setFromMatrixPosition(steering)
  const travel=(pivot.y-u.tractorHubs.value.x)*Math.sign(pivot.x*pivot.z)
  assert.ok(Math.abs(travel-.035)<1e-6)
  for(const name of ['Steering knuckle','Rear spindle']) {
    const radius=name==='Steering knuckle' ? u.tractorHubs.value.x : u.tractorHubs.value.z
    for(const {position:p} of a.root.getObjectsByProperty('name',name))
      assert.ok(Math.abs(p.y-radius-Math.sign(p.x*p.z)*travel)<1e-6)
  }
  for(const [key,r] of [['tractorRear',u.tractorHubs.value.z],['tractorFront',u.tractorHubs.value.x]] as const) {
    const roll=u[key].value
    assert.ok(Math.abs(roll.x-Math.cos(-1.1/r))<1e-6)
    assert.ok(Math.abs(roll.y-Math.sin(-1.1/r))<1e-6)
    assert.equal(roll.z,11/r)
    assert.deepEqual(other.u[key].value.toArray(),[1,0,0])
    const before=roll.clone()
    a.update(0,11,0,false,false,true)
    assert.deepEqual(roll,before)
  }
  a.resetMotion!()
  a.update(0,0,0,false,false)
  a.root.updateMatrixWorld()
  assert.equal(Math.abs(steering.elements[8]),0)
  assert.equal(steering.elements[13],u.tractorHubs.value.x)
  for(const key of ['tractorFront','tractorRear']) assert.deepEqual(u[key].value.toArray(),[1,0,0])
})

test('lighter model and shader choices leave the original tractor bake intact',()=>{
  for(const graphics of [{model:'medium'},{shader:'low'}] as const) {
    activateGraphics({quality:'high',graphics})
    const {mesh,u}=read(grid().rival(tractors[0],1).root)
    assert.equal(u.tractorHubs,undefined)
    assert.ok(mesh.geometry.attributes.lamp.array.every((v:number)=>v>=-1))
  }
})

test('High Masseys share lamp glass, follow chassis pitch and keep the driver visor separate',()=>{
  activateGraphics({quality:'high'})
  const detail=grid()
  for(const [i,car] of tractors.entries()) {
    const model=detail.rival(car,i+1)
    const {mesh,shader,u}=read(model.root)
    const tail=model.root.getObjectByName('Brake lights')
    assert.ok(tail instanceof T.Mesh)
    assert.equal(u.rivalBody.value,model.lamps.frame.matrix)
    assert.equal(u.rivalLens.value,tail.material.map)
    assert.equal(u.rivalBrake.value,tail.material.color)
    assert.equal(shader.defines?.FIELD_TRACTOR,1)
    assert.equal(shader.uniforms.rivalLights.value,model.lamps.emission)
    const {normal,position,color,uv,lamp}=mesh.geometry.attributes
    for(const attr of [normal,uv,lamp,color]) {
      assert.equal(attr.count,position.count)
      assert.ok(attr.array.every(Number.isFinite))
    }
    const glass=new T.Color(0x15263d)
    let lenses=0,visor=0
    for(let j=0;j<position.count;j++) {
      if(lamp.getX(j)===4) {
        assert.ok(uv.getX(j)>=0)
        assert.equal(color.getX(j),1)
        lenses++
      }
      if(Math.abs(color.getX(j)-glass.r)<1e-6 &&
        Math.abs(color.getY(j)-glass.g)<1e-6) visor++
    }
    assert.ok(lenses>0,car.id)
    if(model.root.getObjectByName('Driver and steering wheel')) assert.ok(visor>0,car.id)
    const before=u.rivalBrake.value.g
    model.update(.1,30,.7,true,false)
    assert.ok(u.rivalBrake.value.g>before)
    model.resetMotion!()
    assert.equal(u.rivalBrake.value.g,before)
  }
})

test('a distant sidewall keeps the stamp seam and uses its own tyre ink',()=>{
  activateGraphics({quality:'high'})
  const detail=grid()
  for(const [i,car] of tractors.entries()) {
    const model=detail.rival(car,i+1)
    const rear=model.root.getObjectByName('Rear spindle')!
    const tyre=rear.getObjectByName('Tire')
    assert.ok(tyre instanceof T.Mesh)
    const {mesh,u}=read(model.root)
    assert.equal(u.sidewall.value,tyre.material.map)
    const {uv,lamp}=mesh.geometry.attributes
    const index=mesh.geometry.index!
    let printed=0
    for(let j=0;j<index.count;j+=3) {
      const a=index.getX(j)
      if(lamp.getX(a)!==-3 || uv.getX(a)>=-3.4) continue
      for(const b of [index.getX(j+1),index.getX(j+2)]) {
        assert.ok(Math.abs(uv.getX(a)-uv.getX(b))<.03,'preserve the duplicate seam')
        assert.ok(uv.getY(b)<0)
      }
      printed++
    }
    assert.ok(printed>0,car.id)
  }
})
