import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { FlightCraft } from '../src/flight-craft'

const aircraft=['heli','plane','haywing'] as const
// Draw calls and triangles per aircraft. The rescue helicopter carries its
// hoist, lamp, rotor disc and fenestron (spec heli 11.1). At the default preset
// the Spitfire with its crew stays within the Low budget.
const budget={heli:[22,70000],plane:[16,41400],haywing:[15,45000]} as const
const engines={
  heli:[['Main rotor','y'],['Tail rotor','x']],
  plane:[['Propeller','z']],
  haywing:[['Port fan','y'],['Starboard fan','y']]
} as const

test('aircraft touch the runway at their skids or wheels and fit the flight camera',()=>{
  for(const kind of aircraft) {
    const {root}=new FlightCraft(kind,'aron','Aron Máni')
    const bounds=new T.Box3().setFromObject(root,true)
    assert.ok(Math.abs(bounds.min.y)<.01,kind)
    // The Spitfire stands on its tail, so its top propeller blade is higher and its spinner further back.
    const reach=kind==='plane'?{top:4.3,nose:-2.3}:{top:3.6,nose:-2.5}
    assert.ok(bounds.max.y>2.5 && bounds.max.y<reach.top,kind)
    assert.ok(bounds.min.z<reach.nose && bounds.max.z>3,kind)
    if(kind==='plane')assert.ok(bounds.min.x< -5 && bounds.max.x>5)
    if(kind==='haywing')assert.ok(bounds.min.x< -4 && bounds.max.x>4)
    let calls=0,triangles=0
    // Effects hidden at rest (the Spitfire's flames and puff) are not drawn.
    root.traverse(o=>{
      if(o instanceof T.Mesh && o.visible){
        calls++
        triangles+=o.geometry.index.count/3
      }
    })
    // A browser adds one textured quad for the selected plate.
    assert.ok(calls<=budget[kind][0] && triangles<budget[kind][1],kind+' '+calls+' meshes, '+triangles+' triangles')
  }
})

test('taxiing turns the wheels, flight powers the engines, pause holds and retry resets',()=>{
  for(const kind of aircraft) {
    const model=new FlightCraft(kind,'joi','Jói Afi')
    const wheels=model.root.getObjectsByProperty('name','Wheel')
    assert.equal(wheels.length,{heli:0,plane:3,haywing:4}[kind])
    const rotations=()=>engines[kind].map(([name,axis])=>model.root.getObjectByName(name)!.rotation[axis])
    model.update(.04,7,0,'joi')
    const taxi=wheels.map(w=>w.rotation.x)
    assert.ok(taxi.every(a=>a<0))
    const starting=rotations()
    assert.ok(starting.every(a=>a!==0))
    model.update(.08,24,1,'joi')
    const flying=rotations()
    assert.notDeepEqual(flying,starting)
    if(kind==='haywing')assert.equal(flying[0],-flying[1])
    assert.deepEqual(wheels.map(w=>w.rotation.x),taxi)
    model.update(.08,1,0,'aron')
    assert.deepEqual(rotations(),flying)
    assert.deepEqual(wheels.map(w=>w.rotation.x),taxi)
    model.update(0,0,0,'joi')
    assert.ok(rotations().every(a=>a===0))
    assert.ok(wheels.every(w=>w.rotation.x===0))
  }
})

test('switching pilots swaps the existing crew without moving the aircraft',()=>{
  for(const kind of aircraft) {
    const model=new FlightCraft(kind,'aron','Aron Máni')
    const {root}=model
    root.position.set(13,82,-135)
    root.rotation.set(.02,1.9,-.22)
    root.updateMatrix()
    const worldPose=root.matrix.clone()
    const adult=root.getObjectByName('Jói')!,child=root.getObjectByName('Aron Máni')!
    // Side by side the pilot sits on the left; in the Spitfire's tandem cockpit, in front.
    const flies=(a:T.Object3D,b:T.Object3D)=>kind==='plane'?a.position.z<b.position.z:a.position.x<0 && b.position.x>0
    assert.ok(flies(child,adult))
    const pilot=adult.getObjectByName('Pilot head')!
    const gaze=pilot.quaternion.clone()
    model.update(.35,24,1,'joi')
    assert.ok(flies(adult,child))
    assert.ok(!pilot.quaternion.equals(gaze))
    model.update(.62,24,1,'aron')
    assert.ok(flies(child,adult))
    assert.equal(root.getObjectsByProperty('name','Pilot head').length,2)
    root.updateMatrix()
    assert.ok(root.matrix.equals(worldPose))
  }
})

test('the plane is the Spitfire, and the old Lóa stays behind an argument',()=>{
  const spitfire=new FlightCraft('plane','aron','Aron Máni')
  assert.equal(spitfire.root.name,'Spitfire Mk IX · Lundi')
  assert.ok(spitfire.root.getObjectByName('Airframe'))
  const loa=new FlightCraft('plane','aron','Aron Máni','bush')
  assert.equal(loa.root.name,'Brekka · Lóa')
  assert.equal(loa.root.getObjectByName('Airframe'),undefined)
  assert.equal(loa.root.getObjectsByProperty('name','Wheel').length,3)
  assert.equal(new FlightCraft('haywing','joi','Jói Afi','spitfire').root.name,'Brekka · Heyvængur')
})
