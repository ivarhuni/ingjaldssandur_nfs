import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { onAirfieldRoad } from '../src/airfield-fields'
import { cars, makeTune } from '../src/cars'
import type { FieldContext } from '../src/field'
import { road624 } from '../src/road-624'
import { makeRoamAnimals } from '../src/roam-animals'
import { RoamDrive } from '../src/roam-drive'
import { terrainFor } from '../src/terrain-height'

const zones=[
  {id:'brekka',x:76,z:2},{id:'hraun',x:109,z:684},
  {id:'astun',x:-637,z:-1309},{id:'saebol',x:-866,z:-2476},
]
const land=terrainFor(road624)
function sample() {
  const root=new T.Group()
  const car=cars.find(c=>c.id==='cx30')!
  const run=new RoamDrive(land,car,makeTune(car))
  const ctx={root,light:'day',ground:land.height,car,track:road624} as FieldContext
  const animals=makeRoamAnimals(ctx,zones)
  function batch(name:string) {
    const mesh=root.getObjectByName('Free Roam · '+name)
    assert.ok(mesh instanceof T.InstancedMesh)
    return mesh
  }
  return {root,run,animals,sheep:batch('ewes and lambs'),shade:batch('hoof shadows'),birds:batch('coastal gulls')}
}

test('one shared family grazes near the farms, with a smaller black lamb and grounded shadows',()=>{
  const {root,run,animals,sheep,shade,birds}=sample()
  assert.equal(root.children.length,3)
  assert.equal(sheep.count,7)
  const coat=sheep.geometry.getAttribute('coat')
  for(const site of zones.slice(0,3)) {
    run.x=site.x
    run.z=site.z
    animals.update(0,run)
    assert.ok(sheep.visible && shade.visible && !birds.visible)
    let lambs=0
    for(let i=0;i<sheep.count;i++) {
      const pose=new T.Matrix4()
      sheep.getMatrixAt(i,pose)
      const p=new T.Vector3().setFromMatrixPosition(pose)
      assert.ok(sheep.boundingSphere!.containsPoint(p))
      assert.ok(Math.abs(p.y-land.height(p.x,p.z))<.001)
      assert.ok(Math.hypot(p.x-run.x,p.z-run.z)<42)
      if(coat.getZ(i)) {
        assert.ok(pose.elements[5]<.8)
        lambs++
      }
      shade.getMatrixAt(i,pose)
      assert.ok(Math.abs(pose.elements[13]-p.y-.037)<.001)
    }
    assert.equal(lambs,1)
  }
  const version=sheep.instanceMatrix.version
  run.x=run.z=1200
  animals.update(1/60,run)
  assert.ok(!root.children.some(child=>child.visible))
  assert.equal(sheep.instanceMatrix.version,version)
})

test('ewes lead the lambs aside on a direct approach, even in reverse, and regroup when clear',()=>{
  const {run,animals,sheep}=sample()
  const stride=sheep.geometry.getAttribute('stride')
  for(const [x,z] of [[94,-13],[101,712],[-660,-1336]]) {
    for(const speed of [28,-7,105]) {
      let trotted=false
      run.speed=speed
      run.yaw=Math.sign(speed)*Math.PI/2
      run.z=z
      run.recovered=true
      let last=Infinity
      for(let d=-150;d<60;d+=Math.abs(speed)/60) {
        run.x=x+d
        animals.update(1/60,run)
        run.recovered=false
        assert.ok(sheep.visible)
        const poses=sheep.instanceMatrix.array
        const first=poses[14]
        if(Number.isFinite(last))assert.ok(Math.abs(first-last)<.25)
        last=first
        for(let i=0;i<sheep.count;i++) {
          const u=poses[i*16+12],v=poses[i*16+14]
          if(stride.getY(i)>.75)trotted=true
          assert.ok(Math.hypot(u-run.x,v-run.z)>6.75)
          assert.ok(Math.hypot(u-x,v-z)<18.3)
          assert.ok(!land.wet(u,v) && !land.inYard(u,v) && !onAirfieldRoad(land.runway,u,v))
        }
      }
      assert.ok(trotted)
      run.speed=0
      for(let i=0;i<360;i++)animals.update(1/20,run)
      assert.ok(Math.abs(sheep.instanceMatrix.array[14]-z)<4)
    }
  }
})

test('the coastal flock banks and gains height as the car arrives, without a separate wing draw',()=>{
  const {run,animals,sheep,birds}=sample()
  run.x=-866
  run.z=-2400
  animals.update(0,run)
  assert.ok(!sheep.visible && birds.visible && birds.count>4)
  const wing=birds.geometry.getAttribute('flight')
  const high=birds.instanceMatrix.array[13],begin=wing.getY(0)
  run.z=-2476
  for(let frame=0;frame<180;frame++) {
    animals.update(1/60,run)
    for(let i=0;i<birds.count;i++) {
      const a=birds.instanceMatrix.array,j=i*16
      assert.ok(a[j+13]>land.height(a[j+12],a[j+14])+5)
      assert.ok(Math.abs(Math.hypot(wing.getX(i),wing.getY(i))-1)<1e-5)
    }
  }
  assert.ok(birds.instanceMatrix.array[13]>high+3)
  assert.notEqual(wing.getY(0),begin)
  assert.equal(birds.children.length,0)
})
