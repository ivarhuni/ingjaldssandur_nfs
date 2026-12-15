import assert from 'node:assert/strict'
import { localGridSize } from '../../src/race'
import chapters from './chapters.json'
import { makeDriver } from './drive'
import { takes } from './lenses'
import cuts from './cuts.json'
import cues from './cue-ticks.json'

const gridTitle=localGridSize+' keppendur'
const gridCut=cuts.find(c=>c[1]==='grid')!
assert.equal(gridCut[2],gridTitle)
assert.equal(chapters.find(c=>c[0]===gridCut[0])?.[1],gridTitle)
assert.equal(chapters.length,14)
assert.equal(cuts.length-1,31)
for(const [i,[at]] of chapters.entries()){
  assert(cuts.some(c=>c[0]===at))
  if(i)assert(at>chapters[i-1][0])
}

// Abort if a new racing model, seed or change in shot duration moves a
// decisive frame outside its camera. Never stage an event in its place.
const evidence:Record<string,string[]>={
  grid:['green'],lanes:['pad','pickup-bale'],throw:['use-bale'],catch:['hit-bale-'+cues.baleTarget],
  pad:['pad'],bend:['tier-1','tier-2','tier-3'],release:['release-3'],tyre:['use-tyre','hit-tyre-'+cues.tyreTarget],
  slick:['hit-oil'],guard:['use-shield','warning-bale','block-bale'],magnet:['use-magnet','pickup-tyre'],
  trade:['trade-tyre-turbo'],combo:['pass','use-turbo','pickup-oil','release-3'],
  crossing:['river'],ribbon:['pass'],verge:['pass','pickup-bale'],duel:['hit-bale'],stripe:['pass','finish'],
}
assert.equal(Math.round(+cuts.at(-1)![0]*60),5510)
assert.equal(cuts[0][0],0)
assert.equal(new Set(cuts.map(c=>c[1])).size,cuts.length)
for(const [i,cut] of cuts.slice(0,-1).entries()){
  const id=String(cut[1]),at=+cut[0]
  const count=Math.round(+cuts[i+1][0]*60)-Math.round(at*60)
  assert(count>0)
  assert(Math.abs(at*60-Math.round(at*60))<1e-6)
  if(!(id in takes))continue
  const {race,first,rate}=takes[id]
  const sim=makeDriver(race),r=sim.advance(first),found=new Map<string,number>()
  assert.equal(r.racers.length,race.grid??localGridSize,id+' field')
  if(id==='grid')assert.equal(new Set(r.racers.map(driver=>driver.car.id)).size,localGridSize)
  if(id==='catch')assert(r.items.shots.some(s=>s.owner===0 && s.kind==='bale'))
  if(id==='trade')assert.equal(r.items.player.held,'tyre')
  if(id==='combo')assert.equal(r.items.player.held,'turbo')
  if(id==='stripe')assert.equal(r.position,5)
  if(['lanes','throw','catch','bend','ribbon','sprint','surge','shore','duel'].includes(id)){
    const next=takes[String(cuts[i+1][1])]
    assert.deepEqual(next.race,race)
    assert.equal(next.first,first+count*rate,id+' must run into the next shot')
  }
  let seen=r.items.events.at(-1)?.id??0,pos=r.position,tier=r.driftTier,boost=r.miniTurbo
  let countdown=r.countdown
  const mark=(key:string)=>found.set(key,sim.tick)
  while(sim.tick<first+(count-1)*rate){
    sim.advance(sim.tick+1)
    if(countdown>0&&r.countdown===0)mark('green')
    countdown=r.countdown
    if(r.driftTier>tier)mark('tier-'+r.driftTier)
    if(r.miniTurbo&&!boost)mark('release-'+r.miniTurboTier)
    if(pos>r.position)mark('pass')
    tier=r.driftTier
    boost=r.miniTurbo
    pos=r.position
    if(r.player.finished!==null&&!found.has('finish'))mark('finish')
    if(r.track.id==='road-624'&&Math.abs(r.player.distance-6102)<.25)mark('river')
    for(const event of r.items.events)if(event.id>seen){
      seen=event.id
      if(!event.racer||event.owner===0){
        if(id==='magnet' && event.kind==='pickup'&&event.item==='tyre'){
          assert(r.items.player.magnet>0 && event.distance-r.player.distance>23,'magnet must pull in a distant tyre')
        }
        const key=event.kind+(event.item?'-'+event.item:'')+(event.racer?'-'+event.racer:'')
        mark(event.traded?'trade-'+event.traded+'-'+event.item:key)
      }
    }
  }
  for(const key of evidence[id]??[])assert(found.has(key),id+' requires '+key+' · '+JSON.stringify([...found]))
  // Sound runs at the first rendered sample on or after the event.
  if(id==='stripe')assert.equal(r.position,4)
  if(id==='catch')assert.equal(found.get('hit-bale-'+cues.baleTarget),cues.baleImpact)
  const sampled=(key:string)=>first+Math.ceil((found.get(key)!-first)/rate)*rate
  if(id==='grid')assert.equal(sampled('green'),cues.green,'retime the starting signal')
  if(id==='stripe')assert.equal(sampled('finish'),cues.finish,'retime the finish sound')
  if(id==='tyre')assert.equal(found.get('hit-tyre-'+cues.tyreTarget),cues.tyreImpact,'retime the tyre camera')
  console.log(id,first,sim.tick,Array.from(found,([e,k])=>e+'@'+k).join(' '))
}
