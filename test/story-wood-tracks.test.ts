import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { descentDrives } from '../src/descent-drives'
import { woodTracks, feedTracks } from '../src/story-feed-tracks'
import { makeStoryVehicle } from '../src/story-machinery'

const car=cars.find(c=>c.id==='legacy03')!
const snow={wet:()=>false,inYard:()=>false,roadEdge:()=>Infinity,stripOffset:()=>Infinity}
const ground=(x:number,z:number)=>32+.04*x+.05*Math.abs(z+3)
const name='Heim · timber tracks'

function rig(overrides:Partial<Parameters<typeof woodTracks>[1]>={}) {
  const root=new T.Group(),model=makeStoryVehicle(car,makeTune(car),'wood',ground)
  root.rotation.y=-.45
  root.position.set(31,12,19)
  root.add(model.root)
  const update=woodTracks({root,ground,winter:true,light:'aurora'}, {...snow,...overrides}, model)!
  const mesh=root.getObjectByName(name)
  assert.ok(mesh instanceof T.Mesh)
  const g:T.BufferGeometry=mesh.geometry
  const position=g.getAttribute('position') as T.BufferAttribute
  const stamp=g.getAttribute('stamp') as T.BufferAttribute
  const age=mesh.material.uniforms.age
  const ids=()=>Array.from(g.index!.array.slice(g.drawRange.start,g.drawRange.start+g.drawRange.count))
  function step(speed=9,cargo=0,steer=0,dt=.04) {
    model.root.rotateY(-steer*dt)
    model.root.translateZ(-speed*dt)
    const {x,z}=model.root.position
    model.root.position.y=ground(x,z)+.023
    model.update(dt,speed,steer,false,false)
    model.setLoad(cargo)
    update(dt,speed,false,cargo)
  }
  step(0)
  return {root,mesh,model,g,position,stamp,age,ids,step,update}
}

test('only the wood axle leaves two smooth grooves, including when empty, on the winter drive',()=>{
  const {root,mesh,model,g,position,stamp,ids,step}=rig()
  const kept=position.array
  assert.equal(root.children.length,2)
  assert.ok(mesh.material.forceSinglePass && !mesh.material.depthWrite)
  assert.doesNotMatch(mesh.material.fragmentShader,/glint|cart|sin\(/)
  assert.equal(position.count,24*4)
  assert.ok(!model.feedAxle)
  const axle=model.woodAxle!
  for(const load of [0,1,2]){
    for(let i=0;i<4;i++)step(9,load)
    for(const v of ids().slice(-12).filter((_,i)=>i===2||i===8))
      assert.ok(Math.abs(stamp.getZ(v)+.72+.14*load)<.0001)
  }
  assert.ok(Math.abs(stamp.getZ(0)+.72)<.0001,'new cargo must not recolour old snow')
  for(let i=0;i<100;i++)step(11,2,.8)
  assert.equal(position.array,kept)
  assert.equal(g.drawRange.count,92*3)
  const tail=ids().slice(-12)
  for(const lane of [0,1]){
    const v=tail[lane*6+2]
    const contact=new T.Vector3((lane*2-1)*axle.x,-axle.radius,0)
    root.worldToLocal(axle.pivot.localToWorld(contact)).setY(0)
    const ends=[v,v+1].map(i=>new T.Vector3().fromBufferAttribute(position,i))
    for(const p of ends)assert.ok(Math.abs(p.y-ground(p.x,p.z)-.012)<.0001)
    assert.ok(ends[0].lerp(ends[1],.5).setY(0).distanceTo(contact)<.361)
  }
})

test('parked tracks survive a pause and the lookout, then backing up replaces repeated stamps',()=>{
  const {mesh,model,position,stamp,age,step,update,ids}=rig()
  for(let i=0;i<15;i++)step()
  const before=age.value,version=position.version
  for(let i=0;i<500;i++){update(0,0);step(0)}
  assert.equal(age.value,before)
  assert.equal(position.version,version)
  assert.ok(mesh.visible)
  for(let i=0;i<5;i++)step(-9)
  const tail=ids().slice(-12)
  assert.ok(stamp.getY(tail[0])>stamp.getY(tail[2]))
  for(const lane of [0,1]){
    const live:number[]=[]
    for(const i of new Set(ids()))if(i%4===lane*2 && stamp.getZ(i)){
      const z=position.getZ(i)
      assert.ok(live.every(prev=>Math.abs(prev-z)>.1),'repeated contact must not double the ink')
      live.push(z)
    }
    assert.ok(live.length>=12)
  }
  for(const reset of [false,true]){
    model.root.position.z+=reset?.15:60
    update(.016,0,reset)
    assert.ok(!mesh.visible)
    for(let i=0;i<3;i++)step()
    assert.ok(mesh.visible && ids().length<=36)
  }
})

test('road, gravel drives, apron, yard and wet edges break the relevant strips',()=>{
  for(const mask of [{roadEdge:()=>0},{stripOffset:()=>0},{inYard:()=>true},{wet:()=>true}]){
    const f=rig(mask)
    for(let i=0;i<12;i++)f.step()
    assert.ok(!f.mesh.visible)
  }
  const f=rig({wet:(x:number)=>x< -1.2})
  for(let i=0;i<10;i++)f.step()
  assert.ok(f.mesh.visible)
  assert.ok(f.ids().every((v,i)=>i%12<6?v===0:v>0))
  const gravel=rig()
  const [x,z]=descentDrives[0].points[0]
  gravel.model.root.position.set(x,ground(x,z),z-4.61)
  gravel.update(.04,0,true)
  for(let i=0;i<3;i++)gravel.step()
  assert.ok(!gravel.mesh.visible)
})

test('winter, motion and equipment choose mutually exclusive trail meshes',()=>{
  const root=new T.Group()
  for(const tool of ['feed','wood','haul'] as const) {
    const model=makeStoryVehicle(car,makeTune(car),tool,ground)
    const ctx={root,ground,winter:true,motion:true,light:'aurora' as const}
    if(tool==='wood')assert.equal(feedTracks(ctx,snow,model),undefined)
    else assert.equal(woodTracks(ctx,snow,model),undefined)
    assert.equal(woodTracks({...ctx,winter:false},snow,model),undefined)
    assert.equal(woodTracks({...ctx,motion:false},snow,model),undefined)
  }
  assert.equal(root.children.length,0)
})
