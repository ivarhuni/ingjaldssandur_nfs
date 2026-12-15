import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { cars, isTractor, makeTune } from '../src/cars'
import { makeVehicle } from '../src/vehicle'
import { makeGhostCar } from '../src/ghost-car'
import { applyRainFinish } from '../src/rain-paint'
import { road624 } from '../src/road-624'
import { LapGhost } from '../src/lap-ghost'
import { Race } from '../src/race'
import { racingTracks, tracks } from '../src/tracks'

test('the ghost car hides a lap from another layout with the same location ID',()=>{
  const car=cars[0], tune=makeTune(car), course=racingTracks[0]
  const ghost=makeGhostCar(car,tune,course)
  for(const track of [course,tracks[0]]) {
    const race=new Race(track,car,tune,false,'rookie',1)
    const lap=new LapGhost(race.track)
    lap.record(race)
    ghost.update(lap,0,1/60,-24,0)
    assert.equal(ghost.root.visible,track===course)
  }
})

test('a road ghost shares the shell and wheels while its coating and wiper geometry stay separate',()=>{
  for(const car of cars.filter(c=>!isTractor(c))) {
    const tune=makeTune(car)
    const player=makeVehicle(car,tune)
    applyRainFinish(player.root)
    const original=new Map<T.BufferGeometry,T.Material>()
    player.root.traverse(node=>{
      if(node instanceof T.Mesh) original.set(node.geometry,node.material)
    })
    const ghost=makeGhostCar(car,tune,road624,player)
    assert.equal(ghost.root.visible,false)
    let wheels=0
    ghost.root.traverse(node=>{
      if(!(node instanceof T.Mesh)) return
      if(node.name==='Tire') wheels++
      assert.ok(node.material instanceof T.ShaderMaterial)
      assert.ok(!node.castShadow && !node.receiveShadow)
      assert.equal(original.has(node.geometry),node.name!=='Rear wiper',car.id+' '+node.name)
    })
    assert.equal(wheels,car.id==='motorbike'?2:4)
    const blade=ghost.root.getObjectByName('Rear wiper') as T.Mesh|undefined
    const park=blade?.geometry.attributes.position.array.slice()
    for(let i=0;i<70;i++) player.update(1/60,36,.25,false,false)
    player.root.traverse(node=>{
      if(node instanceof T.Mesh) assert.equal(node.material,original.get(node.geometry))
    })
    if(blade){
      assert.deepEqual(blade.geometry.attributes.position.array,park)
      const active=player.root.getObjectByName('Rear wiper') as T.Mesh
      assert.notDeepEqual(active.geometry.attributes.position.array,park)
    }
  }
})

test('a copied rig follows the original suspension, wheel rotation and steering independently',()=>{
  for(const car of cars.filter(c=>!isTractor(c))) {
    const tune={...makeTune(car),kit:'rally' as const}
    const player=makeVehicle(car,tune)
    const copy=player.makeGhost!()
    const reference=makeVehicle(car,tune)
    const pose=(root:T.Group)=>{
      root.updateMatrixWorld(true)
      return root.getObjectsByProperty('name','Tire').concat(root.getObjectByName('Bodywork')!)
        .map(part=>part.matrixWorld.toArray())
    }
    const start=pose(player.root)
    for(const speed of [0,27,36,48,19,5]) {
      for(const vehicle of [copy,reference]) vehicle.update(.04,speed,-.42,speed===19,false,true,.02)
      assert.deepEqual(pose(copy.root),pose(reference.root),car.id)
    }
    assert.deepEqual(pose(player.root),start)
    assert.notDeepEqual(pose(copy.root),start)
  }
})
