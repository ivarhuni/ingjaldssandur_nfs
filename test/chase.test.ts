import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { tracks } from '../src/tracks'
import { Chase } from '../src/chase'
import { makeTractor } from '../src/tractor'

const airfield=tracks.find(t=>t.id==='airport')!
const redline=cars.find(c=>c.id==='massey-max')!
const frame=airfield.at(20), ahead=airfield.at(34)

function drive(hz:number) {
  const race=new Race(airfield,redline,makeTune(redline),false,'club')
  const chase=new Chase()
  const dt=1/hz
  race.countdown=0
  race.player.speed=58
  const tick=()=>chase.update(race,frame,ahead,dt,true,true,false,false)
  for(let i=0;i<hz;i++) tick()
  return {chase,race,tick}
}

test('chase lens takes a damped set under boost, then settles equally at different frame rates',()=>{
  function run(hz:number) {
    const {chase,race,tick}=drive(hz)
    const zoom=chase.zoom
    assert.ok(chase.back < -1 && chase.height < -.8)
    race.player.boost=true
    const result=[]
    for(let sample=0;sample<10;sample++) {
      let prior=chase.zoom
      for(let i=0;i<hz/10;i++) {
        tick()
        assert.ok(Math.abs(chase.zoom-prior)*hz<64)
        prior=chase.zoom
      }
      result.push(chase.zoom-zoom,chase.exposure)
      if(sample===3) race.player.boost=false
    }
    assert.ok(result[2]>5 && result[3]>.009)
    assert.ok(Math.abs(result.at(-2)!)<.4 && result.at(-1)!<.0056)
    return result
  }
  const reference=run(120)
  for(const hz of [30,60,90,240]) run(hz).forEach((v,i)=>assert.ok(Math.abs(reference[i]-v)<1e-8))
})

test('drift response follows tyre slip, freezes with the clock and cancels on Motion off and retry',()=>{
  const {chase,race,tick}=drive(60)
  race.player.sideSpeed=5
  race.player.yaw=Math.atan2(5,58)
  tick()
  assert.ok(Math.abs(chase.side)<1e-8)
  race.player.yaw=.4
  race.player.boost=true
  for(let n=0;n<15;n++) tick()
  assert.ok(chase.side>.4 && chase.side<.8)
  const pose={...chase}
  chase.update(race,frame,ahead,0,true,true,false,false)
  assert.deepEqual({...chase},pose)
  chase.update(race,frame,ahead,1/60,false,true,false,false)
  assert.deepEqual(chase,new Chase())
  tick()
  chase.reset()
  assert.deepEqual(chase,new Chase())
})

test('the Redline upper wing opens in braking, flattens under power and resets on the grid',()=>{
  const wing='Redline air brake'
  const vehicle=makeTractor(redline,makeTune(redline))
  const flap=vehicle.root.getObjectByName(wing)!
  const rest=flap.rotation.x
  vehicle.update(.5,42,0,false,true)
  assert.ok(flap.rotation.x>rest && flap.rotation.x<0)
  vehicle.update(.3,35,0,true,false)
  const deployed=flap.rotation.x
  assert.ok(deployed < -1 && deployed > -1.08)
  vehicle.update(0,35,0,false,true)
  assert.equal(flap.rotation.x,deployed)
  vehicle.update(1/120,35,0,true,false,false)
  assert.equal(flap.rotation.x,rest)
  vehicle.update(.4,64,0,true,false)
  vehicle.update(0,0,0,false,false)
  assert.equal(flap.rotation.x,rest)
  assert.equal(makeTractor(redline,{...makeTune(redline),wing:false}).root.getObjectByName(wing),undefined)
})
