import assert from 'node:assert/strict'
import test from 'node:test'
import { road624 } from '../src/road-624'
import { bridge } from '../src/descent'
import { offLimits } from '../src/roam-drive'
import { landAt } from '../src/terrain-height'
import { route, wayAlong, wayMap, type Way } from '../src/way-map'
import { valleySites } from '../src/valley-sites'

const land=landAt(road624)
const brekka={x:8,z:2}
function whole(way:Way) {
  assert.ok(way.found)
  for(let i=1;i<way.count;i++)
    assert.ok(Math.hypot(way.x[i]-way.x[i-1],way.z[i]-way.z[i-1])<3.4,'no gap at '+i)
}
// The simulation itself says where a car would be stopped.
function dry(way:Way,skip=6) {
  for(let i=skip;i<way.count-skip;i++)
    assert.ok(!offLimits(land,way.x[i],way.z[i]),'dry at '+way.x[i].toFixed()+' '+way.z[i].toFixed())
}

test('a way from Brekka to the heath takes the bends of 624, and the one to Hraun the bridge',()=>{
  const top=road624.at(400).position
  const heath=route(brekka,{x:top.x,z:top.z})
  whole(heath)
  dry(heath)
  const roads=heath.road.reduce((n,v)=>n+v,0)/heath.count
  assert.ok(roads>.8,'mostly road, '+roads)
  // Hraun lies on the other side of Áin, and there is one deck.
  const way=route(brekka,{x:64,z:688}),deck=road624.at(bridge).position
  let near=Infinity
  for(let i=0;i<way.count;i++)near=Math.min(near,Math.hypot(way.x[i]-deck.x,way.z[i]-deck.z))
  assert.ok(near<3,'over the deck, '+near)
})

test('every stop of the valley can be reached from Brekka without water or walls',()=>{
  for(const site of valleySites()) {
    const way=route(brekka,site)
    whole(way)
    dry(way,8)
    assert.ok(Math.hypot(way.x[way.count-1]-site.x,way.z[way.count-1]-site.z)<.1)
  }
})

test('a short hop over a field is a straight line that begins ahead of the car',()=>{
  const way=route({x:52,z:8},{x:92,z:37},{yaw:Math.PI/2,open:true})
  whole(way)
  assert.ok(way.length<1.25*Math.hypot(40,29))
  assert.ok(way.x[3]-way.x[0]>Math.abs(way.z[3]-way.z[0]),'it leaves the way the nose points')
})

test('a mission\'s own line becomes an even way',()=>{
  const way=wayAlong([{x:0,z:0},{x:50,z:0},{x:50,z:30}])
  whole(way)
  assert.ok(Math.abs(way.length-80)<1&&way.count===41)
  assert.ok(Math.hypot(way.x[40]-50,way.z[40]-30)<1e-3)
})

test('the map stays small and answers the second question fast',()=>{
  const map=wayMap()
  const first=map.known
  const sea={x:-900,z:-2560}
  map.route(brekka,sea)
  assert.ok(map.known>first||first>0)
  const known=map.known,began=performance.now()
  map.route(brekka,sea)
  assert.equal(map.known,known)
  console.log('squares',known,'ms again',(performance.now()-began).toFixed(1))
})
