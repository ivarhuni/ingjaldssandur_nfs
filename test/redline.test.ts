import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { Chase } from '../src/chase'
import { Race } from '../src/race'
import { tracks } from '../src/tracks'
import { makeTractor } from '../src/tractor'
import type { Drive } from '../src/types'

// Re-run the two drives in the 20 s film. The controller works in metres
// from the centreline and writes only player inputs. Two 120 Hz physics
// ticks supply each frame of the 60 Hz camera and active wing animation.
for (const id of ['airport','brekka']) {
  test('Redline clears three rivals and deploys the active wing correctly on '+id,()=>{
    const track=tracks.find(t=>t.id===id)!
    const car=cars.find(c=>c.id==='massey-max')!
    const tune=makeTune(car)
    tune.kit='rally'
    // Pin the film's three actual opponents even as the garage expands.
    const grid=(id==='airport'?['cx30','corolla','massey']:['massey-super','volvo','lancer'])
      .map(name=>cars.find(c=>c.id===name)!)
    const race=new Race(track,car,tune,false,'club',0,false,grid)
    const vehicle=makeTractor(car,tune)
    const wing=vehicle.root.getObjectByName('Redline air brake')!
    const chase=new Chase()
    const input:Drive={steer:0,boost:false,throttle:1,handbrake:false,
      brake:0,clutch:0,shiftUp:false,shiftDown:false,reset:false}
    const r=race.player
    let peak=0,angle=0,deployed=0,boosted=0,impact=0
    const order=new Set<number>()
    for(let tick=1;tick<=(id==='airport'?1228:1858);++tick) {
      const x=r.distance,v=r.speed
      const bend=track.at(x+.14*v).curvature*v*v*.64
      const target=id==='airport' ? (x<45?7.5:0) : (x<28?6.3:0)
      input.steer=Math.max(-1,Math.min(1,(bend+7.6*(target-r.lateral)-3.5*r.sideSpeed)/22))
      input.boost=id==='airport' ? race.time>1.4 : (race.time>1.08 && x<60) || x>340
      input.handbrake=id==='brekka' && x>=148 && x<202
      race.step(1/120,input)
      impact=Math.max(impact,race.impact)
      if (tick%2) continue
      chase.update(race,track.at(r.distance),track.at(r.distance+14),1/60,true,true,
        id==='brekka' && tick>=1350,id==='airport' && tick>=960)
      vehicle.update(1/60,r.speed,r.steer,r.brake,r.boost)
      order.add(race.position)
      peak=Math.max(peak,r.speed*3.6)
      angle=Math.max(angle,Math.abs(r.yaw))
      if (r.brake && wing.rotation.x < -.99 && !r.boost) deployed++
      if (r.boost && wing.rotation.x > -.06 && chase.exposure > .009) boosted++
    }
    assert.deepEqual([...order],[4,3,2,1])
    assert.equal(impact,0)
    assert.ok(peak > (id==='airport'?280:300))
    assert.ok(boosted>40)
    if(id==='brekka') {
      assert.ok(angle>.29)
      assert.ok(deployed>30)
    } else assert.equal(deployed,0)
  })
}
