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

test('a pair weaves only those two dyes, starting with the lane just crossed, even before the next tick',()=>{
  const track=racingTracks[0],{lip}=silkJump(track)!
  const lanes=[-1,0,1] as const
  const launches=lanes.map(lane=>launch(track,lane*4))
  for(const motion of [true,false])for(const bumper of [true,false]){
    const plain=launches.map(({art,scene,flight},lane)=>{
      flight.silkMask=1<<lane
      art.update(scene,motion,bumper)
      return art.root.geometry.getAttribute('color').array.slice()
    })
    for(const [lane,{art,scene,flight,mask,start,end}] of launches.entries()){
      const {position,color}=art.root.geometry.attributes
      const shape=position.array.slice()
      for(let previous=0;previous<3;previous++){
        flight.silkMask=(1<<previous)|(1<<lane)
        art.update(scene,motion,bumper)
        assert.deepEqual(position.array,shape)
        if(lane===previous){
          assert.deepEqual(color.array,plain[lane])
          continue
        }
        // Every row is either a piece of one of the two original
        // ribbons or an ivory seam. The two sides have matching panels.
        for(let v=0;v<color.count;v++){
          const same=(index:number)=>[0,1,2].every(k=>color.array[3*v+k]===plain[index][3*v+k])
          const row=Math.floor(v/7)%21
          if(!row || row===12)assert(same(lane))
          if(row===7 || row===20)assert(same(previous))
          if(!same(lane) && !same(previous)){
            const r=color.getX(v),g=color.getY(v),b=color.getZ(v)
            assert(r>=g && g>=b && b>r*.65)
          }
        }
      }
      // A previous colour is present in the history while this frame
      // alone has crossed the lip. Sampling it never mutates the history.
      flight.reset()
      flight.step(lip-.2,scene.player.lateral,44)
      const prior=1<<((lane+1)%3)
      flight.silkMask=prior
      scene.player.distance=lip+.1
      art.update(scene,motion,bumper)
      assert.equal(mask(),prior|1<<lane)
      assert.equal(flight.silkMask,prior)
      const tween=color.array.slice()
      flight.step(lip+.1,scene.player.lateral,44)
      art.update(scene,motion,bumper)
      assert.deepEqual(color.array,tween)
      art.reset()
      flight.reset()
      flight.step(lip-.2,scene.player.lateral,44)
      flight.step(lip+.1,scene.player.lateral,44)
      scene.player.distance=start+(end-start)*.45
      art.update(scene,motion,bumper)
      assert.deepEqual(color.array,plain[lane])
    }
  }
})
