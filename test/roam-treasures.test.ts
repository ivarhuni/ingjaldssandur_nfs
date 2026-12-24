import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { SevenFound } from '../src/roam-seven'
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
  const base=batch('Painted coffer'),lid=batch('Hooped lid')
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
    const hinge=pose(lid)
    const gift=root.getObjectByName('Keepsake · '+f.zone)!
    assert(!gift.visible)
    found.add(f)
    step(.41)
    assert(gift.visible)
    assert.equal(batch('Folded stars').count,0,'no stars round it')
    assert.equal(lid.instanceMatrix.updateRanges[0].count,16)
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
    step(1)
    assert(!gift.visible && !base.visible,'in its slot after a second and a half')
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
  assert(!batch('Hooped lid').visible && !batch('Folded stars').visible)
  run.z=100
  step()
  assert(batch('Hooped lid').visible)
  run.z=10
  found.add(finds[0])
  step(.36)
  run.recovered=true
  step(.01)
  assert.equal(root.children[0].children.some(m=>m.visible),false)
})

test('only treasures have a chest',()=>{
  const root=new T.Group()
  makeRoamTreasures({root,light:'day',ground:()=>0,motion:false},
    ['quad','six'].map((kind,i)=>({kind,x:i*4,z:-15})),{available:()=>true}).update(0,{x:7,z:1,yaw:0,recovered:false})
  assert.equal(root.children[0].children.some(m=>m.visible),false)
})

test('all seven: three notes and one burst over the horizon, over after a second and a half',(t)=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const root=new T.Group(),notes:number[]=[],lens=new T.PerspectiveCamera()
  lens.position.set(40,7,-20)
  lens.rotation.set(-.25,1.1,0,'YXZ')
  lens.updateMatrixWorld()
  const all=new SevenFound({root,lens:()=>lens,chime:n=>void notes.push(n),motion:true}),m=new T.Matrix4(),p=new T.Vector3()
  all.update(.1)
  assert(!all.mesh.visible,'nothing before the seventh')
  all.fire()
  t.mock.timers.tick(400)
  assert.deepEqual(notes,[523.25,698.46,880])
  for(let i=0;i<14;i++){
    all.update(.1)
    assert(all.mesh.visible)
    for(let k=0;k<all.mesh.count;k++){
      all.mesh.getMatrixAt(k,m)
      p.setFromMatrixPosition(m)
      assert(p.y>lens.position.y,'over the horizon')
      p.applyMatrix4(lens.matrixWorldInverse)
      assert(p.z<-10,'ahead, never in the face')
    }
  }
  all.update(.2)
  assert(!all.mesh.visible)
  const still=new SevenFound({root,lens:()=>lens,motion:false})
  still.fire()
  still.update(.1)
  assert(!still.mesh.visible,'whoever wants no motion only hears it')
})
