import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { DriftKite } from '../src/drift-kite'
import { Race } from '../src/race'
import { makePocket } from '../src/item-rack'
import { withOpenSides } from '../src/open-track'
import { racingTracks, tracks } from '../src/tracks'
import { onTodaysDeck } from './item-roster'
import { clearRoad } from './clear-road'

const track=racingTracks.find(t=>t.id==='hals')!
const car=cars.find(c=>c.id==='cx30')!,tune=makeTune(car)
const gas={steer:0,throttle:1,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
const dt=1/120
const idle={driftCharge:0,driftTier:0,miniTurbo:0,miniTurboTier:0}
const slide={...idle,driftCharge:.7,driftTier:2}
const turbo={...idle,miniTurbo:1,miniTurboTier:2}
const exit={...idle,driftExit:{stage:'banked' as const,tier:2,fill:1}}

test('only local twelve-car Háls races and full Cups fly the kite',()=>{
  const race=new Race(track,car,tune,false,'rookie')
  assert.ok(race.driftKite)
  const roster=race.racers.slice(1).map(r=>r.car)
  assert.ok(new Race(track,car,tune,false,'club',0,false,roster).driftKite)
  assert.equal(new Race(track,car,tune,false,'club',0,false,roster.slice(0,3)).driftKite,undefined)
  race.bindNetworkItems(race.items,0)
  assert.equal(race.driftKite,undefined)
  for(const other of [racingTracks[0],tracks.find(t=>t.id==='hals')!])
    assert.equal(new Race(other,car,tune,false,'rookie').driftKite,undefined)
  for(const turn of [1,2] as const)
    assert.equal(new Race(track,car,tune,false,'rookie',turn).driftKite,undefined)
})

test('ignore incoming, expired, resumed or interrupted awards and power from outside this bend',()=>{
  const kite=new DriftKite(track.length)
  kite.step(1939,dt,slide,false,false)
  kite.step(1940,dt,exit,false,false)
  kite.step(1941,dt,turbo,true,true)
  assert.equal(kite.release,0)
  kite.step(1950,dt,slide,false,false)
  kite.step(1951,dt,exit,false,false)
  assert.ok(kite.waiting && kite.lift>0)
  kite.step(1952,dt,idle,false,false)
  assert.equal(kite.waiting,false)
  kite.step(1953,dt,turbo,true,true)
  assert.equal(kite.release,0)
  kite.step(1970,dt,slide,false,false)
  kite.step(1971,dt,turbo,false,true)
  assert.equal(kite.release,0)
  kite.step(1980,dt,slide,false,false)
  kite.step(1981,dt,turbo,true,false)
  assert.equal(kite.waiting,true)
  kite.step(1982,dt,idle,false,false)
  kite.step(1983,dt,turbo,false,true)
  assert.equal(kite.release,0)
})

test('a second hop can carry an unspent catch but never replay a thrust',()=>{
  const kite=new DriftKite(track.length)
  kite.step(1960,dt,slide,false,false)
  kite.step(1970,dt,exit,false,false)
  kite.step(1971,dt,idle,false,false,2)
  kite.step(1972,dt,turbo,true,true)
  assert.equal(kite.release,1972)
  kite.step(1973,dt,idle,false,false,2)
  kite.step(1974,dt,turbo,false,true)
  assert.equal(kite.release,1972)
})

test('a caught release banks on first thrust, then settles over 15 metres and resets across laps',()=>{
  const kite=new DriftKite(track.length)
  for(const lap of [0,1,2]){
    const base=lap*track.length
    kite.step(base+1940,dt,slide,false,false)
    assert.ok(kite.lift>0)
    assert.equal(kite.release,0)
    kite.step(base+1950,dt,exit,false,false)
    kite.step(base+1960,dt,turbo,true,false)
    assert.equal(kite.bank,0)
    kite.step(base+1970,dt,turbo,false,true)
    assert.ok(Math.abs(kite.release-1970)<1e-8)
    assert.ok(kite.bank>0)
    const release=kite.release
    kite.step(base+1977,dt,turbo,false,true)
    assert.equal(kite.release,release)
    assert.ok(kite.bank>.99)
    kite.step(base+1986,dt,turbo,false,true)
    assert.equal(kite.bank,0)
    kite.step(base+2100,dt,turbo,false,true)
    assert.equal(kite.lift,0)
    assert.equal(kite.release,0)
    assert.equal(kite.tier,0)
  }
})

test('assisted pack nudges lift the sail, three holds bank it and a real item delays the bank',()=>onTodaysDeck(()=>{
  for(const [seconds,expected,seed,tap] of [
    [0,0,624],[.25,0,624],[1,1,624],[1.2,2,624],[2,3,624],
    [1,1,87],[1,1,87,2034], // Pause the earned burst while Turbo still has the road.
  ]){
    // The others are out of the way, on the road and on the heath: they change the draw of the pack.
    const race=clearRoad(new Race(withOpenSides(track,false),car,tune,false,'rookie',0,true))
    race.seedGrid(seed)
    race.items.setSeed(seed)
    const kite=race.driftKite!
    let ticks=0,peak=0,bank=0,tier=0,release=0,held=0,pressed=false,paused=false
    for(let i=0;i<14000 && race.player.distance<2101;i++){
      const at=race.player.distance
      const steer=at>=1970 && ticks++<seconds*120 ? 1 : 0
      const handbrake=!!tap && at>=tap && at<tap+2
      // Fire a real Turbo as the slide begins, so that both cases exercise
      // the delayed kite release while the course still has room for it.
      const item=seed===87 && !pressed && at>=1971
      if(item){
        pressed=true
        race.items.player.rack[0]=makePocket('turbo')
      }
      const parking=handbrake && !paused
      if(parking)assert.ok(kite.waiting && race.miniTurbo>0 && race.items.player.turbo>0)
      race.step(dt,{...gas,steer,handbrake,item})
      if(parking){
        paused=true
        assert.equal(race.miniTurbo,0)
      }
      if(item)assert.ok(race.items.events.some(e=>e.kind==='use' && e.item==='turbo' && e.racer===0))
      peak=Math.max(peak,kite.lift)
      bank=Math.max(bank,kite.bank)
      if(kite.waiting && race.items.player.turbo>0)held++
      if(!release && kite.release){
        assert.equal(kite.release,at)
        assert.ok(race.miniTurbo>0 && race.player.boost)
        tier=kite.tier
        release=kite.release
      }
    }
    assert.ok(race.player.distance>=2100)
    assert.equal(tier,expected)
    assert.equal(bank>.95,expected>0)
    assert.equal(peak>.2,seconds>0)
    if(tap)assert.ok(paused)
    if(seed===87)assert.ok(held>60 && release>2070)
  }
}))

test('a successful recovery clears the kite together with the stored drift',()=>{
  const race=new Race(track,car,tune,false,'rookie')
  Object.assign(race.player,{distance:2000,speed:30})
  race.countdown=0
  const kite=race.driftKite!
  kite.step(1998,dt,slide,false,false)
  kite.step(1999,dt,turbo,true,true)
  assert.ok(kite.bank>0)
  race.step(dt,{...gas,reset:true})
  assert.equal(kite.release,0)
  assert.equal(kite.lift,0)
})

test('stopping with the handbrake held clears an item-delayed burst before the driver releases',()=>onTodaysDeck(()=>{
  // One seeded race on the marked road: rivals out in the heath would change who carries what.
  const race=clearRoad(new Race(withOpenSides(track,false),car,tune,false,'rookie',0,true))
  race.seedGrid(34)
  race.items.setSeed(34)
  const kite=race.driftKite!
  let ticks=0
  for(let i=0;i<14000 && race.player.distance<2011;i++){
    const at=race.player.distance, steer=at>=1970 && ticks++<120 ? 1 : 0
    // A real Turbo during the slide holds the earned burst back.
    const item=!race.items.player.turbo && at>=1985
    if(item)race.items.player.rack[0]=makePocket('turbo')
    race.step(dt,{...gas,steer,item})
  }
  assert.ok(kite.waiting && race.miniTurbo>0 && race.items.player.turbo>0)
  const stop={...gas,throttle:0,brake:1,handbrake:true}
  race.step(dt,stop)
  assert.ok(kite.waiting && !race.miniTurbo)
  for(let i=0;i<600 && race.player.speed>0;i++)race.step(dt,stop)
  assert.equal(race.player.speed,0)
  assert.ok(race.player.distance<2100)
  assert.equal(kite.waiting,false)
  for(let i=0;i<120;i++)race.step(dt,stop)
  assert.equal(kite.lift,0)
  for(let i=0;i<120;i++)race.step(dt,gas)
  assert.equal(kite.release,0)
}))
