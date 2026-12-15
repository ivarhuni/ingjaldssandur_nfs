import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { FlightChain, silkJump } from '../src/flight-prizes'
import { Race } from '../src/race'
import { makeSilk } from '../src/race-silk'
import type { SceneState } from '../src/replay'
import { racingTracks } from '../src/tracks'

function launch(track:typeof racingTracks[number],lateral:number) {
  const {start,end,lip}=silkJump(track)!
  const car=cars[0]
  const race=new Race(track,car,makeTune(car),false,'rookie',0,true)
  const flight=new FlightChain(track)
  const scene:SceneState=Object.assign(race,{flight})
  let mark:number|undefined
  const art=makeSilk(track,value=>{mark=value})!
  const p=scene.player
  p.speed=44
  p.lateral=lateral
  function advance(d:number) {
    for(let m=p.distance+1;m<d;m++)flight.step(m,p.lateral,p.speed)
    flight.step(d,p.lateral,p.speed)
    p.distance=d
    art.update(scene,true,false)
  }
  p.distance=lip-1
  advance(lip-1)
  assert.equal(mark,0)
  assert.equal(art.root.visible,false)
  advance(start+(end-start)*.45)
  return {art,flight,scene,advance,start,end,mask:()=>mark}
}

test('each festival ramp weaves a pair of finite ribbons and clears the view before the fork',()=>{
  for(const track of racingTracks) {
    assert.equal(makeSilk({...track,laps:1},()=>{}),undefined)
    for(const lane of [-1,0,1]) {
      const {art,advance,mask,start,end}=launch(track,lane*4)
      assert.equal(art.root.visible,true)
      assert.equal(mask(),1<<(lane+1))
      const {geometry}=art.root
      assert.equal(geometry.index!.count/3,480)
      for(const name of ['position','color']) {
        assert.ok(geometry.getAttribute(name).array.every(Number.isFinite),track.id)
      }
      advance(start+(end-start)*.79)
      assert.equal(art.root.visible,false)
      assert.equal(mask(),1<<(lane+1))
    }
  }
})

test('sampling the same flight is stable and cannot feed back into a lap, replay or retry',()=>{
  const {art,scene,flight,mask}=launch(racingTracks[0],-4)
  const {geometry}=art.root
  const position=geometry.getAttribute('position').array
  const paint=geometry.getAttribute('color').array
  const before=position.slice(),single=paint.slice()
  const state={...flight}
  art.update(scene,true,false)
  assert.deepEqual(before,position)
  assert.deepEqual(single,paint)
  art.update(scene,false,true)
  assert.notDeepEqual(before,position)
  assert.deepEqual(state,{...flight})
  flight.silkMask=7
  art.update(scene,true,false)
  assert.equal(mask(),7)
  assert.notDeepEqual(single,paint)
  assert.deepEqual(before,position)
  delete scene.flight
  art.update(scene,true,false)
  assert.equal(mask(),undefined)
  assert.equal(art.root.visible,false)
  scene.flight=flight
  art.update(scene,true,false)
  assert.equal(art.root.visible,true)
  art.reset()
  assert.equal(mask(),undefined)
  assert.equal(art.root.visible,false)
})

test('paint and cloth both respond at the interpolated lip, before the next physics tick',()=>{
  const track=racingTracks[0]
  const {lip}=silkJump(track)!
  const {art,scene,flight,mask}=launch(track,4)
  flight.reset()
  flight.step(lip-.2,4,44)
  scene.player.distance=lip+.1
  art.update(scene,true,false)
  assert.equal(art.root.visible,true)
  assert.equal(mask(),4)
  assert.equal(flight.silkMask,0)
  scene.player.distance=lip-.1
  art.update(scene,true,false)
  assert.equal(art.root.visible,false)
  assert.equal(mask(),0)
})
