import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { makeRoadMachine } from '../src/roadworks-machines'
import { roadMachines } from '../src/roadworks-play'

type Model=ReturnType<typeof makeRoadMachine>
function part(m:Model,name:string) {
  const n=m.root.getObjectByName(name)
  assert.ok(n,name)
  return n
}
const world=(n:T.Object3D)=>n.getWorldPosition(new T.Vector3())
function bounds(n:T.Object3D) {
  n.updateWorldMatrix(true,false)
  return new T.Box3().setFromObject(n,true)
}

test('six roadwork rigs keep detailed glazed cabs, beacons and bounded moving assemblies',()=>{
  assert.equal(new Set(roadMachines.map(j=>j.kind)).size,6)
  for(const {kind} of roadMachines) {
    const m=makeRoadMachine(kind)
    const beacon=part(m,'Rotating amber beacon') as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>
    const glass=part(m,'Polarised cab windows')
    assert.ok(bounds(glass).max.y>2.9)
    const initial=beacon.material.color.clone()
    m.update(.2,0,0,0,1,{active:true})
    assert.notEqual(initial.g,beacon.material.color.g)
    let count=0,triangles=0
    m.root.traverse(node=>{
      if(!(node instanceof T.Mesh))return
      count++
      triangles+=(node.geometry.index?.count??node.geometry.attributes.position.count)/3*
        (node instanceof T.InstancedMesh?node.count:1)
    })
    // Two printed plates are added in desktop and browser builds. The
    // wheeled excavator's outrigger legs are one more instanced draw.
    // Half of what a modelled car has close up; the bolts, hoses and hinges are welded into the moving assemblies.
    assert.ok(count<=27 && triangles<145000,kind+' '+count+' / '+triangles)
    for(let i=0;i<=20;i++){
      m.update(.05,3,.29,i/20,1-i/20)
      m.root.updateMatrixWorld(true)
      m.root.traverse(node=>assert.ok(node.matrixWorld.elements.every(Number.isFinite)))
      const box=bounds(m.root)
      assert.ok(box.min.y>-.03 && box.min.y<.04,kind+' y='+box.min.y)
    }
  }
})

test('excavators scoop at the marked station, retract, swing, unload then clear the gravel',()=>{
  for(const kind of ['tracked','wheeled'] as const) {
    const m=makeRoadMachine(kind)
    const bucket=part(m,'Bucket'),soil=part(m,'Excavated soil')
    const home=world(bucket)
    assert.equal(soil.visible,false)
    m.update(.1,0,0,.25)
    assert.ok(bounds(bucket).min.y<.07)
    assert.ok(Math.abs(bounds(bucket).min.z+roadMachines[0].ahead)<.26)
    m.update(.1,0,0,.51)
    assert.ok(world(bucket).z>-3.5 && soil.visible)
    const lip=new T.Vector3(0,-.765,.93)
    assert.ok(bucket.localToWorld(lip.clone()).y>world(bucket).y-.25)
    m.update(.1,0,0,.81)
    assert.ok(world(bucket).x>3.5 && !soil.visible)
    assert.ok(bucket.localToWorld(lip.clone()).y<world(bucket).y-.85)
    m.update(.1,0,0,1)
    assert.ok(world(bucket).distanceTo(home)<1e-5)
  }
})

test('the tracked bucket seats rigid stones behind the teeth and releases them through the spray',()=>{
  const m=makeRoadMachine('tracked')
  const load=part(m,'Excavated soil') as T.Mesh
  const stone=new T.Box3().setFromBufferAttribute(load.geometry.getAttribute('position') as T.BufferAttribute)
  const seat=()=>{
    load.updateMatrix()
    return stone.clone().applyMatrix4(load.matrix)
  }
  for(const work of [.29,.4,.475,.51,.63,.67,.6799]) {
    m.update(0,0,0,work)
    assert.ok(load.visible)
    assert.deepEqual(load.scale.toArray(),[1,1,1])
    const {min,max}=seat()
    assert.ok(min.x>-.487 && max.x<.487)
    assert.ok(min.y>-.61 && max.y>0)
    assert.ok(min.z>0 && max.z<.93)
  }
  assert.equal(load.geometry.index?.count,180)
  for(const [work,left] of [[.68,3],[.7199,3],[.72,2],[.7599,2],[.76,1],[.7999,1],[.8,0]]) {
    m.update(0,0,0,work)
    assert.equal(load.visible,left>0)
    assert.deepEqual(load.geometry.drawRange,{start:0,count:left*60})
    assert.deepEqual(load.scale.toArray(),[1,1,1])
  }
  for(const work of [1,0,.28]) {
    m.update(0,0,0,work)
    assert.equal(load.visible,false)
  }
  const mud=makeRoadMachine('wheeled')
  mud.update(0,0,0,.68)
  const soil=part(mud,'Excavated soil')
  assert.ok(soil.visible && soil.scale.y>0 && soil.scale.y<1)
})

test('only the off-road hauler articulates, both rear hinges stay put as the tailboard opens',()=>{
  for(const kind of ['hauler','truck'] as const) {
    const m=makeRoadMachine(kind)
    const bed=part(m,'Tip body'),gate=part(m,'Drop gate'),cargo=part(m,kind==='hauler'?'Stone cargo':'Gravel cargo')
    const joint=m.root.getObjectByName('Articulation joint')
    assert.equal(!!joint,kind==='hauler')
    m.update(.02,3,.45,0)
    const hinge=world(bed)
    if(joint)assert.ok(joint.rotation.y>.1)
    m.update(.05,0,.45,.56,.5)
    assert.ok(bed.rotation.x>.89 && gate.rotation.x<-1.4)
    assert.ok(world(bed).distanceTo(hinge)<1e-5 && cargo.scale.y===.5)
    m.update(.1,0,0,1,0)
    assert.ok(!cargo.visible && gate.rotation.x===0 && bed.rotation.x===0)
  }
})

test('the blade lowers and the roller drum turns with travel rather than animation time',()=>{
  const d=makeRoadMachine('dozer'),r=makeRoadMachine('roller')
  const blade=part(d,'Curved blade and wear strip'),drum=part(r,'Drum')
  const home=bounds(blade).min.y
  d.update(.1,2,0,.5)
  d.root.updateMatrixWorld(true)
  assert.ok(home-bounds(blade).min.y>.3)
  r.update(.2,4,0,.5)
  const theta=drum.rotation.x
  assert.ok(theta<-.8)
  r.update(.23,0,0,.8)
  assert.equal(theta,drum.rotation.x)
  r.update(.2,-4,0,1)
  assert.ok(Math.abs(drum.rotation.x)<1e-6)
})

test('steering after stopping a long pass cannot teleport the crawler shoes',()=>{
  const m=makeRoadMachine('tracked')
  const belt=part(m,'Crawler shoes') as T.InstancedMesh
  m.update(.1,24,-.95,.26)
  const before=belt.instanceMatrix.array.slice()
  m.update(.1,0,.85,.29)
  assert.deepEqual(belt.instanceMatrix.array,before)
  m.update(.1,-4,.85,.29)
  assert.notDeepEqual(belt.instanceMatrix.array,before)
})
test('T11: outriggers plant and lift, the drum shakes, the slam and bed lock exist, the glass is clear',()=>{
  const w=makeRoadMachine('wheeled')
  const legs=part(w,'Outrigger legs') as T.InstancedMesh
  const lowest=()=>{
    w.root.updateMatrixWorld(true)
    const pos=legs.geometry.getAttribute('position'),m=new T.Matrix4(),v=new T.Vector3()
    let low=Infinity
    for(let i=0;i<legs.count;i++) {
      legs.getMatrixAt(i,m)
      m.premultiply(legs.matrixWorld)
      for(let k=0;k<pos.count;k++)low=Math.min(low,v.fromBufferAttribute(pos,k).applyMatrix4(m).y)
    }
    return low
  }
  w.update(.1,0,0,0,1,{legs:1})
  assert.ok(Math.abs(lowest())<.04,'pads on the ground '+lowest())
  w.update(.1,0,0,0,1,{legs:0})
  assert.ok(lowest()>=.2,'pads clear by 0.2 m '+lowest())
  const r=makeRoadMachine('roller')
  const drum=part(r,'Drum')
  let low=Infinity,high=-Infinity
  for(let i=0;i<40;i++){r.update(1/120,0,0,0,1,{shake:1});drum.updateWorldMatrix(true,false);const y=world(drum).y;low=Math.min(low,y);high=Math.max(high,y)}
  assert.ok(high-low>=.02,'drum moves '+(high-low))
  const t=makeRoadMachine('tracked')
  const bucket=part(t,'Bucket')
  t.update(0,0,0,0,1,{slam:.3})
  const up=world(bucket).y
  t.update(0,0,0,0,1,{slam:.44})
  assert.ok(world(bucket).y<up-.5,'the slam drops the bucket')
  const truck=makeRoadMachine('truck')
  truck.update(0,0,0,0,1,{tilt:1})
  assert.ok(part(truck,'Tip body').rotation.x>.89,'the bed locks at full tilt')
  for(const {kind} of roadMachines) {
    const m=makeRoadMachine(kind)
    const glass=part(m,'Polarised cab windows') as T.Mesh
    const material=glass.material as T.Material
    assert.ok(material.transparent&&material.opacity<.6,kind)
    assert.ok(m.cab&&m.cab.width>.6,kind+' has a cab for the crew')
  }
})
