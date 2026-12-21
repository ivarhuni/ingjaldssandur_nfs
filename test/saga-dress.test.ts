import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { makeVehicle } from '../src/vehicle'
import { dressSagaCar, stageDress } from '../src/saga-dress'
import { lampOrder, sagaCar, type DressStage } from '../src/saga-car'
import { lampSets } from '../src/saga-lamps'

const car=cars.find(c=>c.id==='cx30')!
const make=()=>makeVehicle(car,makeTune(car))
const lamps=(root:T.Group)=>root.getObjectByName('Sögubíllinn · 24 lamps and sill repeaters') as T.Mesh<T.BufferGeometry,T.ShaderMaterial>

test('the cinematic car accepts a scrubbed clock, lamp count and blackout without saving',()=>{
  const pairs=lampSets.flatMap(([,ids])=>[...ids])
  assert.deepEqual(pairs.sort(),[...lampOrder].sort())
  for(const stage of [0,1,2,3,4] as DressStage[]) {
    const model=make(),before=structuredClone(model.axles)
    const kit=stageDress(model,stage)
    assert.equal(kit.root.parent,model.lamps.frame)
    assert.equal(kit.root.visible,stage>0)
    assert.equal(kit.anchors.length,24)
    assert.equal(new Set(kit.anchors.map(v=>v.toArray().join(','))).size,24)
    assert.ok(kit.anchors[0].y-kit.anchors[12].y>=.15)
    const lenses=lamps(kit.root)
    const uniforms=lenses.material.uniforms
    assert.equal(uniforms.count.value,stage*6)
    assert.equal(lenses.geometry.index!.count,24*3*6)
    kit.frame(2.5,.75,8)
    assert.equal(uniforms.time.value,2.5)
    assert.equal(uniforms.power.value,.75)
    assert.equal(uniforms.count.value,8)
    const hoops=model.root.getObjectsByProperty('name','Sögubíllinn · rim light')
    assert.equal(hoops.length,stage>=3?4:0)
    kit.frame(1,0,0)
    assert.equal(kit.root.visible,false)
    assert.equal(hoops.some(m=>m.visible),false)
    kit.frame(.15)
    assert.equal(uniforms.time.value,.15)
    assert.deepEqual(model.axles,before)
    assert.equal(sagaCar.lamps.length,0)
  }
})

test('a twilight car gets its last lamp on the very next update, keeping brakes and steering',()=>{
  const model=make()
  assert.equal(dressSagaCar(car,model),undefined)
  for(const id of lampOrder.slice(0,-1))sagaCar.light(id)
  const other=cars.find(c=>c.id==='lancer')!
  assert.equal(dressSagaCar(other,makeVehicle(other,makeTune(other))),undefined)
  const full=dressSagaCar(car,model,'rally')!
  const old=model.lamps.frame.getObjectByName('Sögubíllinn · 3') as T.Group
  assert.equal(full.root.visible,false)
  assert.equal(old.visible,true)
  assert.equal(lamps(old).material.uniforms.count.value,23)
  model.update(.25,8,.5,false,true)
  assert.equal(model.lamps.boosting,true)
  assert.equal(full.root.visible,false)
  sagaCar.light('rally')
  model.update(1/60,5,-.32,true,false)
  assert.equal(model.lamps.brake,true)
  assert.equal(model.lamps.boosting,false)
  assert.equal(old.visible,false)
  assert.equal(full.root.visible,true)
  assert.equal(lamps(full.root).material.uniforms.count.value,24)
  assert.equal(model.root.getObjectsByProperty('name','Sögubíllinn · rim light').filter(m=>m.visible).length,4)
  model.resetMotion?.()
  assert.equal(model.lamps.brake,false)
})

test('the aurora follows the driven curve for twelve metres, expires and never spans a reset',()=>{
  const model=make(),kit=stageDress(model,4)
  const tail=model.root.getObjectByName('Sögubíllinn · boost ribbon') as T.Mesh<T.BufferGeometry>
  model.lamps.boosting=true
  for(let i=0;i<=32;i++) {
    model.root.position.set(2*Math.sin(i*.12),0,-i*.55)
    model.root.rotation.y=.31*Math.sin(i*.12)
    kit.frame(i/60)
  }
  assert.ok(tail.visible)
  const {geometry}=tail,n=geometry.drawRange.count/12
  assert.ok(n>4 && n<=30)
  const coords=geometry.getAttribute('uv'),p=geometry.getAttribute('position')
  assert.equal(coords.getX(n*4),1)
  assert.ok(Math.abs(p.getX(n*4)-p.getX(0))>1)
  kit.frame(.1)
  assert.equal(tail.visible,false)
  model.root.position.z-=2
  kit.frame(.15)
  assert.equal(tail.visible,true)
  model.root.position.x+=38
  kit.frame(.17)
  assert.equal(tail.visible,false)
  model.lamps.boosting=false
  for(let i=1;i<=12;i++)kit.frame(.17+i*.05)
  assert.equal(tail.visible,false)
})

test('the wiper and every spoiler leave all 24 lamps visible from the chase seat',()=>{
  for(const spoiler of ['blade','gt','lip',undefined] as const) {
    const tune={...makeTune(car),wing:!!spoiler,spoiler:spoiler??'blade' as const}
    const model=makeVehicle(car,tune)
    const kit=stageDress(model,4)
    const meshes:T.Mesh[]=[]
    model.root.updateMatrixWorld(true)
    model.root.traverse(node=>{
      if(node instanceof T.Mesh && !node.material.transparent)meshes.push(node)
    })
    const direction=new T.Vector3(),ray=new T.Raycaster()
    for(const eye of [new T.Vector3(0,1.65,6.9),new T.Vector3(.3,3.08,7.24)]) {
      for(const [slot,anchor] of kit.anchors.entries()) {
        ray.set(eye,direction.subVectors(anchor,eye).normalize())
        ray.far=eye.distanceTo(anchor)-.001
        const hit=ray.intersectObjects(meshes,false)[0]
        assert.equal(hit?.object.name,undefined,spoiler+' hides lamp '+(slot+1)+' behind '+hit?.object.name)
      }
    }
  }
})
