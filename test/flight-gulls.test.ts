import assert from 'node:assert/strict'
import test from 'node:test'
import { InstancedMesh, Matrix4, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { racingTracks } from '../src/tracks'
import { makeWorld, rewindSun, updateWorld } from '../src/world'

const track=racingTracks.find(t=>t.id==='saebol-1')!
const car=cars.find(c=>c.id==='cx30')!

test('the gulls open together, glide off the left verge and reset for replay and retry',()=>{
  const world=makeWorld(track,'aurora')
  const race=new Race(track,car,makeTune(car),false,'rookie',0,true)
  const flight=race.gulls!
  const bodies=world.getObjectByName('Gull bodies') as InstancedMesh
  const wings=world.getObjectByName('Gull wings') as InstancedMesh
  const matrices=()=>[...bodies.instanceMatrix.array,...wings.instanceMatrix.array]
  const initial=matrices()
  assert.equal(wings.count,2*bodies.count)
  const wingBuffer=wings.instanceMatrix
  const draw=(t:number,motion=true)=>{
    flight.active=true
    flight.elapsed=t
    updateWorld(world,0,motion,960+t*50,race)
    return matrices()
  }
  assert.deepEqual(draw(0),initial)
  const flying=draw(.19)
  assert.notDeepEqual(flying,initial)
  assert.deepEqual(draw(.19),flying)
  const still=draw(.35,false)
  assert.notDeepEqual(still,initial)
  assert.deepEqual(draw(1.1,false),still)
  assert.notDeepEqual(draw(1.1),still)
  draw(2.5)
  assert(!bodies.visible&&!wings.visible)
  updateWorld(world,0,true,960)
  assert(bodies.visible&&wings.visible)
  assert.deepEqual(matrices(),initial)
  const airborne=draw(.7)
  flight.interruptedAt=flight.elapsed
  flight.interrupted=true
  flight.active=false
  updateWorld(world,0,true,995,race)
  assert.deepEqual(matrices(),airborne)
  flight.elapsed+=.25
  updateWorld(world,0,true,1005,race)
  assert(bodies.visible&&wings.visible)
  assert.notDeepEqual(matrices(),airborne)
  flight.elapsed+=.6
  updateWorld(world,0,true,1020,race)
  assert(!bodies.visible&&!wings.visible)
  rewindSun(world)
  assert(bodies.visible&&wings.visible)
  assert.deepEqual(matrices(),initial)
  assert.equal(wingBuffer,wings.instanceMatrix)
})

test('opening wings and trailing tips remain off the racing line, even at launch',()=>{
  const world=makeWorld(track,'day')
  world.updateMatrixWorld()
  const race=new Race(track,car,makeTune(car),false,'rookie',0,true)
  const flight=race.gulls!
  const mesh=world.getObjectByName('Gull wings') as InstancedMesh
  const edge=mesh.geometry.getAttribute('position')
  const pose=new Matrix4(),v=new Vector3()
  const road=Array.from({length:171},(_,i)=>track.at(975+i).position)
  flight.active=true
  for(let step=0;step<=70;step++){
    flight.elapsed=step/30
    updateWorld(world,0,true,960+step*1.65,race)
    for(let bird=0;bird<mesh.count;bird++){
      mesh.getMatrixAt(bird,pose)
      pose.premultiply(mesh.matrixWorld)
      for(let i=0;i<edge.count;i++){
        v.fromBufferAttribute(edge,i).applyMatrix4(pose)
        for(const p of road){
          if(v.y<p.y+12)assert((v.x-p.x)**2+(v.z-p.z)**2>11**2)
        }
      }
    }
  }
})
