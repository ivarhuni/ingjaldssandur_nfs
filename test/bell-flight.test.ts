import assert from 'node:assert/strict'
import test from 'node:test'
import { InstancedMesh, Mesh } from 'three'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { racingTracks } from '../src/tracks'
import { makeWorld, rewindSun, updateWorld } from '../src/world'

const track=racingTracks.find(t=>t.id==='brekka')!
const car=cars.find(c=>c.id==='cx30')!

test('Brekka shows the selected pennant, its empty partner and each bell caught on a previous lap',()=>{
  const world=makeWorld(track,'aurora')
  const race=new Race(track,car,makeTune(car),false,'rookie',0,true)
  const bell=race.bell!
  const root=world.getObjectByName('Brekka · bell relay')!
  const left=root.getObjectByName('Cog pennant') as Mesh
  const right=root.getObjectByName('Boost pennant') as Mesh
  const bells=root.getObjectByName('Brekka bells') as InstancedMesh
  const buffer=bells.instanceMatrix
  function draw(motion=true){
    updateWorld(world,0,motion,bell.at,race)
    world.updateMatrixWorld(true)
    return [...left.matrixWorld.elements,...right.matrixWorld.elements,...buffer.array]
  }
  assert(!root.visible)
  bell.at=322
  bell.side=-1
  bell.choiceAge=.9
  const call=draw()
  assert.ok(root.visible && left.scale.x>right.scale.x)
  assert.equal(bells.count,1)
  assert.deepEqual(draw(),call)
  bell.side=1
  assert.notDeepEqual(draw(),call)
  assert.ok(right.scale.x>left.scale.x)
  bell.at=467
  bell.locked=true
  bell.elapsed=.6
  const launch=draw()
  assert.deepEqual(draw(),launch)
  const still=draw(false)
  bell.elapsed=1.8
  assert.deepEqual(draw(false),still)
  bell.at=648
  bell.mask=2
  bell.result='caught'
  bell.resultAge=.7
  draw()
  assert.equal(bells.count,1)
  bell.result='repeat'
  draw()
  assert.equal(bells.count,1)
  bell.side=-1
  bell.result='miss'
  draw()
  assert.equal(bells.count,1)
  bell.mask=3
  bell.result='caught'
  draw()
  assert.equal(bells.count,2)
  updateWorld(world,0,true,648)
  assert(!root.visible)
  draw()
  assert(root.visible)
  rewindSun(world)
  assert(!root.visible)
  assert.equal(bells.instanceMatrix,buffer)
})
