import assert from 'node:assert/strict'
import test from 'node:test'
import { Flock } from '../src/herd-mind'
import { bandErrand, bandPlace } from '../src/story-flock-crowd'
import { storyRoute } from '../src/story-play'

// The three ewes go into the fold; the other bands stay on the home field.
const [calls,[pen]]=storyRoute('sheep'),last=calls.at(-1)!
const yaw=Math.atan2(pen.x-last.x,pen.z-last.z)

test('inside 35 m of the fold no band follows the car: they walk to the field and stay 12 m clear of it',()=>{
  const far={x:pen.x-60*Math.sin(yaw),z:pen.z-60*Math.cos(yaw)},c=Math.cos(yaw),s=Math.sin(yaw)
  const behind=bandErrand(1,{...far,yaw:Math.atan2(Math.sin(yaw),-Math.cos(yaw)),speed:6},pen,yaw,false)
  assert.ok(Math.hypot(behind.x-far.x,behind.z-far.z)<9.1,'on the way they follow the car')
  const places=calls.map((_,g)=>bandPlace(pen,yaw,g))
  const mind=new Flock({height:()=>0},{count:77,seed:31,groups:places.map((_,g)=>({
    x:pen.x-44*s+(g-1)*4*c,z:pen.z-44*c-(g-1)*4*s,count:g?25:27,spread:6}))})
  // The car rolls the last 30 m at 6 m/s and stands in the ring.
  for(let t=0;t<30;t+=.05) {
    const along=Math.min(-8,-34+t*6),run={x:pen.x+along*s,z:pen.z+along*c,yaw:0,speed:along<-8?6:0}
    mind.bands.forEach((band,g)=>{
      band.errand=bandErrand(g,run,pen,yaw,along>=-8)
      assert.deepEqual([band.errand.x,band.errand.z],[places[g].x,places[g].z])
    })
    mind.update(.05)
  }
  const car={x:pen.x-8*s,z:pen.z-8*c}
  for(const sheep of mind.sheep)assert.ok(Math.hypot(sheep.x-car.x,sheep.z-car.z)>12)
})
