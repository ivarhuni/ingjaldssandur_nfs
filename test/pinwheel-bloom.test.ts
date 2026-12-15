import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh } from 'three'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { racingTracks } from '../src/tracks'
import { gardenPeaks } from '../src/pinwheel-garden'
import { makeWorld, rewindSun, updateWorld } from '../src/world'

test('Ástún opens only the chosen pair, keeps the original gust and folds back after each pass',()=>{
  const track=racingTracks.find(t=>t.id==='astun')!
  const race=new Race(track,cars[0],makeTune(cars[0]),false,'rookie')
  const garden=race.garden!
  const world=makeWorld(track,'day')
  const wheels=world.getObjectsByProperty('name','Eight folded petals') as Mesh[]
  const count=world.getObjectsByProperty('isMesh',true).length
  const draw=(live:boolean,motion=true)=>updateWorld(world,0,motion,track.length+garden.at,live?race:{pinwheelGust:true})
  for(const [i,w] of wheels.entries()){
    const other=wheels[i^1]
    const stalk=w.parent!
    const h=w.position.y
    garden.at=gardenPeaks[i]
    garden.opened=0
    garden.side=i%2?-1:1
    garden.lean=garden.side
    draw(false)
    const width=w.scale.x,otherWidth=other.scale.x
    draw(true)
    assert(w.scale.x>width*1.2 && w.scale.z<width*.5)
    assert(w.position.y>h && stalk.rotation.z*garden.side>0)
    assert.equal(other.scale.x,otherWidth)
    garden.opened=1<<i
    garden.side=garden.lean=0
    draw(true,false)
    assert(w.scale.x>width*1.2 && w.scale.z<width*.5)
    assert.equal(Math.abs(stalk.rotation.z),0)
    garden.at+=100
    draw(true)
    assert.equal(w.scale.z,w.scale.x)
    assert.equal(w.position.y,h)
    garden.at=gardenPeaks[i]-20
    draw(true)
    assert(w.scale.x>w.scale.z*2)
    updateWorld(world,0,true,garden.at)
    assert.equal(w.scale.z,w.scale.x)
    draw(true)
    rewindSun(world)
    assert.equal(w.scale.z,w.scale.x)
    assert.equal(w.position.y,h)
  }
  assert.equal(world.getObjectsByProperty('isMesh',true).length,count)
})
