import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { grassTracks } from '../src/grass-tracks'
import type { VehicleModel } from '../src/types'

const ground=(x:number,z:number)=>12+.003*x-.002*z
const land={nearbyRoad:()=>Infinity,nearbyRiver:()=>Infinity,wet:()=>false,inYard:()=>false,stripOffset:()=>Infinity,shoreline:()=>-3000}
const axles={rear:1.3,rearTyre:{x:.85,width:.25},front:1.3,radius:.38}

function field(patch:Partial<Parameters<typeof grassTracks>[1]>={},x=0,z=0,angle=0) {
  const root=new T.Group()
  const tick=grassTracks({root,ground,light:'day',winter:false},{...land,...patch})!
  const model={root:new T.Group(),axles} as VehicleModel
  model.root.position.set(x,ground(x,z),z)
  model.root.rotation.y=angle
  tick(0,model,0)
  const mesh=root.children[0] as T.Mesh<T.BufferGeometry,T.Material>
  const {geometry}=mesh
  const move=(steps:number,speed=12)=>{
    for(let i=0;i<steps;i++) {
      model.root.translateZ(-speed*.05)
      tick(.05,model,speed)
    }
  }
  function triangles() {
    const {start,count}=geometry.drawRange
    const result:T.Vector3[][]=[]
    if(mesh.visible) for(let i=start;i<start+count;i+=3) {
      const ids=[0,1,2].map(j=>geometry.index!.getX(i+j))
      if(new Set(ids).size===3) result.push(ids.map(v=>new T.Vector3().fromBufferAttribute(geometry.attributes.position,v)))
    }
    return result
  }
  return {tick,model,move,mesh,geometry,triangles}
}

test('Two separate grass paths follow the rotated rear axle and the slope',()=>{
  const {move,mesh,triangles}=field({},0,0,-Math.PI/2)
  move(8)
  assert.equal(mesh.name,'Grass · tyre paths')
  assert.equal(mesh.material.side,T.DoubleSide)
  assert.ok(mesh.material.forceSinglePass)
  const faces=triangles(), points=faces.flat()
  for(const face of faces) assert.ok(face.every(p=>p.z*face[0].z>0))
  for(const side of [-1,1]) {
    const lane=points.filter(p=>side*p.z>0)
    const zs=lane.map(p=>p.z)
    assert.ok(Math.abs((Math.min(...zs)+Math.max(...zs))/2-side*axles.rearTyre.x)<.001)
    assert.ok(Math.abs(Math.min(...lane.map(p=>p.x))+axles.rear)<.01)
    for(const p of lane) assert.ok(Math.abs(p.y-ground(p.x,p.z))<.1)
  }
})

test('Neither water nor gravel gets a connecting triangle when grass resumes',()=>{
  const gap=(z:number)=>Math.abs(z+4)<1
  for(const patch of [{wet:(_:number,z:number)=>gap(z)},{nearbyRoad:(_:number,z:number)=>gap(z)?0:Infinity}]) {
    const {move,triangles}=field(patch)
    move(18)
    const faces=triangles()
    assert.ok(faces.some(f=>f.every(p=>p.z>-3)) && faces.some(f=>f.every(p=>p.z<-5)))
    for(const face of faces) assert.ok(face.every(p=>p.z>=-3) || face.every(p=>p.z<=-5))
  }
})

test('Yards, river banks, bare strand and airstrip stay clean',()=>{
  const fields=[field({inYard:()=>true}),field({nearbyRiver:()=>0}),field({shoreline:()=>-20}),field({stripOffset:()=>-1})]
  for(const f of fields) {
    f.move(10)
    assert.equal(f.triangles().length,0)
  }
})

test('Stopped paths hold still, reverse leaves tracks and recovery or a new car clears them',()=>{
  const {tick,model,move,triangles}=field()
  move(5,-8)
  const before=triangles()
  assert.ok(before.flat().some(p=>p.z>axles.rear))
  tick(0,model,0)
  move(20,0)
  assert.deepEqual(triangles(),before)
  tick(0,model,0,true)
  assert.equal(triangles().length,0)
  move(5)
  assert.ok(triangles().length)
  model.root.position.z+=100
  tick(.05,model,12)
  assert.equal(triangles().length,0)
  move(5)
  assert.ok(triangles().length)
  tick(.05,{...model,root:model.root.clone()},12)
  assert.equal(triangles().length,0)
})

test('A long drive reuses bounded geometry and drops old paths without joining the ends',()=>{
  const {move,geometry,triangles}=field()
  const buffer=geometry.attributes.position.array
  move(600)
  assert.equal(geometry.attributes.position.array,buffer)
  assert.ok(geometry.drawRange.count<=240*3)
  const faces=triangles()
  assert.ok(faces.length && faces.flat().every(p=>p.z<-180))
  for(const face of faces) assert.ok(face.every(p=>Math.abs(p.z-face[0].z)<1))
})

test('Winter and reduced motion allocate no grass mesh',()=>{
  for(const winter of [true,false]) {
    const root=new T.Group()
    assert.equal(grassTracks({root,ground,light:'day',winter,motion:winter},land),undefined)
    assert.equal(root.children.length,0)
  }
})

test('Grass recovers in active time without rewriting a stopped mesh or drifting during pause',()=>{
  const {model,move,mesh,geometry,tick}=field()
  move(3)
  const positions=geometry.getAttribute('position') as T.BufferAttribute
  const version=positions.version
  for(let i=0;i<300;i++)tick(0,model,0)
  assert.ok(mesh.visible)
  move(190,0)
  assert.equal(mesh.visible,false)
  assert.equal(positions.version,version)
  move(3)
  assert.ok(mesh.visible)
})
