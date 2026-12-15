import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { makeRoamTreasures } from '../src/roam-treasures'
import { Shadows } from '../src/shadows'

const zones=['brekka','hraun','alfadalur','vonarland','astun','airport','saebol']
function setup(motion=true,restored=false){
  const root=new T.Group(), run={x:0,z:10,yaw:0,recovered:false}
  const finds=zones.map((zone,i)=>({kind:'treasure',zone,x:0,z:-400*i}))
  const found=new Set(restored?finds:[])
  const props=makeRoamTreasures({root,ground:(x,z)=>4+x*.02-z*.01,light:'aurora',motion},
    finds,{available:f=>!found.has(f)})
  Shadows.prepare(root)
  const batch=(s:string)=>root.getObjectByName(s) as T.InstancedMesh
  return {root,run,finds,found,batch,step:(dt=0)=>props.update(dt,run)}
}
function pose(mesh:T.InstancedMesh){
  const m=new T.Matrix4()
  mesh.getMatrixAt(0,m)
  return m
}

test('every chest has a hinged lid and unveils the matching keepsake just once',()=>{
  const {root,finds,found,batch,step,run}=setup()
  const base=batch('Painted coffer'),lid=batch('Hooped lid'),stars=batch('Folded stars')
  const extent=new T.Box3().setFromBufferAttribute(lid.geometry.getAttribute('position') as T.BufferAttribute)
  assert(extent.min.x>=-1.7 && extent.max.x<=1.7 && extent.max.y<1.1)
  root.traverse(node=>{
    assert(!(node instanceof T.Light))
    if(node instanceof T.Mesh){
      assert(!node.castShadow && node.geometry.attributes.position.array.every(Number.isFinite))
    }
  })
  for(const f of finds){
    run.z=f.z+10
    step()
    assert.equal(base.count,1)
    assert.equal(lid.count,1)
    assert.equal(stars.count,1)
    const hinge=pose(lid)
    const gift=root.getObjectByName('Keepsake · '+f.zone)!
    assert(!gift.visible)
    found.add(f)
    step(.41)
    assert(gift.visible)
    assert.equal(stars.count,11)
    assert.equal(stars.instanceMatrix.updateRanges[0].count,11*16)
    assert(stars.frustumCulled && stars.boundingSphere && stars.boundingSphere.radius<12)
    const opened=pose(lid)
    assert.deepEqual(opened.elements.slice(12),hinge.elements.slice(12))
    assert(new T.Vector3(0,0,2).applyMatrix4(opened).y>opened.elements[13]+1.8)
    step()
    assert.deepEqual(pose(lid),opened)
    run.z=f.z
    step(.1)
    assert(!base.visible)
    run.z=f.z-18
    step(.125)
    assert(!base.visible && gift.visible && gift.position.z<run.z)
    step(2)
    assert(!gift.visible && !stars.visible && !base.visible)
  }
})

test('only nearby finds render, a saved collection never replays, recovery stops the burst',()=>{
  const restored=setup(true,true)
  restored.step(.36)
  assert.equal(restored.root.children[0].children.some(m=>m.visible),false)
  const {root,run,step,found,finds,batch}=setup()
  run.z=280
  step()
  assert.equal(root.children[0].children.some(m=>m.visible),false)
  run.z=164
  step()
  assert(!batch('Hooped lid').visible && batch('Folded stars').visible)
  run.z=10
  found.add(finds[0])
  step(.36)
  run.recovered=true
  step(.01)
  assert.equal(root.children[0].children.some(m=>m.visible),false)
})

test('star and nitro reappear on cooldown release while ride stations stay separate',()=>{
  const root=new T.Group()
  const run=Object.freeze({x:7,z:1,yaw:0,recovered:false})
  const finds=['star','nitro','quad','six'].map((kind,i)=>({kind,x:i*4,z:-15}))
  const taken=new Set<typeof finds[number]>()
  const props=makeRoamTreasures({root,light:'day',ground:()=>0,motion:false},finds,
    {available:f=>!taken.has(f)})
  const fuel=root.getObjectByName('Nitro flask') as T.InstancedMesh
  const stars=root.getObjectByName('Folded stars') as T.InstancedMesh
  props.update(0,run)
  assert.equal(stars.count,1)
  assert.equal(fuel.count,1)
  const still=pose(fuel)
  props.update(.3,run)
  assert.deepEqual(pose(fuel),still)
  taken.add(finds[0])
  taken.add(finds[1])
  props.update(.1,run)
  assert(!stars.visible && !fuel.visible)
  taken.clear()
  props.update(15,run)
  assert(stars.visible && fuel.visible)
})
