import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh } from 'three'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { racingTracks } from '../src/tracks'
import { makeWorld, rewindSun, updateWorld } from '../src/world'

const track=racingTracks.find(t=>t.id==='saebol-3')!
const car=cars.find(c=>c.id==='cx30')!

test('the hay wagon reveals one dark sheep with a bell, or two separate pale heads',()=>{
  const world=makeWorld(track,'aurora')
  const r=new Race(track,car,makeTune(car),false,'rookie',0,true)
  const play=r.parade!
  const row=world.getObjectByName('Sæból 3 · puppet wagon')!
  const actors=['Kolla','Cream fleece','White fleece'].map(n=>row.getObjectByName(n) as Mesh)
  const bell=row.getObjectByName('Kolla’s bell')!
  const meshes=actors.map(m=>m.geometry)
  const shown=()=>actors.filter(m=>m.visible).map(m=>m.name)
  function pose(){
    row.updateMatrixWorld(true)
    return [...actors,bell].map(m=>m.matrixWorld.toArray())
  }
  assert.equal(bell.parent,actors[0])
  assert.deepEqual(shown(),[])
  for(const act of [1,2] as const){
    play.act=act
    play.elapsed=.28
    updateWorld(world,.02,true,942,r)
    assert.deepEqual(shown(),act===1?['Kolla']:['Cream fleece','White fleece'])
    const lift=pose()
    updateWorld(world,0,true,942,r)
    assert.deepEqual(pose(),lift)
    play.elapsed=.61
    updateWorld(world,.02,true,958,r)
    assert.notDeepEqual(pose(),lift)
    updateWorld(world,.02,false,958,r)
    const held=pose()
    assert.equal(shown().length,act)
    play.elapsed=1.02
    updateWorld(world,.02,false,975,r)
    assert.deepEqual(pose(),held)
    updateWorld(world,0,true,975)
    assert.deepEqual(shown(),[])
    updateWorld(world,0,true,975,r)
    assert.equal(shown().length,act)
    rewindSun(world)
    assert.deepEqual(shown(),[])
  }
  for(const [i,m] of actors.entries())assert.equal(m.geometry,meshes[i])
})
