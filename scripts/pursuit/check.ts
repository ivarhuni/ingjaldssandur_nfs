// Fail before a long capture if newer handling changes move the action
// away from a lens. Times are physics ticks from the original countdown.
import assert from 'node:assert/strict'
import { makeDriver } from './drive'
import cuts from './cuts.json'
import chapters from './chapters.json'

assert.equal(cuts.at(-1)?.[0],72)
assert.equal(chapters[0][0],0)
assert(chapters.every(([at])=>cuts.some(c=>c[0]===at)))
for(const [i,[at]] of cuts.slice(1).entries()){
  assert(+at>+cuts[i][0])
  assert(Math.abs(+at/.6-Math.round(+at/.6))<1e-6)
}
const sim=makeDriver('brekka','cx30')
const events: (string|number|null)[][]=[]
let last=0, handbrake=0
for(let t=1;t<=29234;t++) {
  const race=sim.advance(t)
  if(t===359)assert(race.countdown>0)
  if(t===360)assert.equal(race.countdown,0)
  if(sim.input.handbrake)handbrake++
  // All three real arrivals must align with their recorded cameras.
  if(t===28357)assert.equal(race.racers[2].finished,null)
  if(t===28358)assert.notEqual(race.racers[2].finished,null)
  if(t===28492)assert.equal(race.racers[1].finished,null)
  if(t===28493)assert.notEqual(race.racers[1].finished,null)
  if(t===29233)assert.equal(race.player.finished,null)
  if(t>=4392)continue
  for(const e of race.items.events)if(e.id>last){
    last=e.id
    if(e.racer===0||e.owner===0)events.push([t,e.kind,e.item,e.racer])
  }
}
assert(sim.race.player.finished!==null,'Expected the CX-30 at the stripe on tick 29234')
assert.equal(sim.race.racers[3].finished,null,'Jói must finish third of four')
assert.equal(handbrake,99)
assert.deepEqual(events,[
  [1317,'pickup','shield',0],[1411,'use','shield',0],[1562,'pad',null,0],
  [1891,'pickup','bale',0],[1981,'use','bale',0],[2094,'hit','bale',2],
  [2165,'pad',null,0],[2472,'pickup','oil',0],[2551,'use','oil',0],
  [2855,'pad',null,0],[3183,'pickup','bale',0],[3271,'use','bale',0],
  [3432,'hit','bale',1],[3933,'warning','bale',0],[4095,'hit','bale',0],
])
console.log('Verified the countdown, 15 race events and three finishes through tick',sim.tick)
