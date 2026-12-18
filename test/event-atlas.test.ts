import test from 'node:test'
import assert from 'node:assert/strict'
import { airstripFrame } from '../src/airstrip'
import { arenaRadius } from '../src/arena-sim'
import { townPlan } from '../src/arena-town-plan'
import { cars, makeTune } from '../src/cars'
import { driftLine } from '../src/drift-line'
import { DriftRun, driftVenues } from '../src/drift-run'
import { arenaName } from '../src/arena-name'
import { eventMap } from '../src/event-atlas'
import { setLanguage } from '../src/i18n'
import { road624 } from '../src/road-624'
import { roamStart } from '../src/roam-drive'
import { tracks } from '../src/tracks'

test('Free Roam highlights the starting point and shows the valley without a prescribed route', () => {
  const map = eventMap('roam',0)
  assert.equal(map.mode,'roam')
  assert.deepEqual(map.sites.map(site=>site.name),['Brekka','Hraun','Samkomuhúsið','Ástún','Flugvöllur','Sæból','Sæbólsvík'])
  assert.deepEqual(map.sites.filter(site=>site.active),[{name:'Brekka',at:roamStart,active:true}])
  assert.ok(map.sites.every(site=>!site.badge && map.description.includes(site.name)))
  assert.ok(map.description.startsWith('Free Roam · Start · Brekka'))
  for (const site of map.sites.slice(1,-1)) {
    const place = tracks.find(t=>t.name===site.name)!
    assert.equal(road624.lon + site.at.x/45400,place.lon)
    assert.equal(road624.lat - site.at.z/111500,place.lat)
  }
})

test('both venue maps place all ten flags on the playing line in Brekka coordinates', () => {
  for (const [index,venue] of driftVenues.entries()) {
    const map = eventMap('drift',index)
    assert.equal(map.mode,'drift')
    assert.deepEqual(map.sites.map(s=>s.name),['Flugstöðin Ingjaldssandi','Fjaran'])
    assert.deepEqual(map.sites.filter(s=>s.active).map(s=>s.name),[venue.name])
    assert.match(map.description,/10 gates · Target · 5000/)
    assert.equal(map.path.length,12)
    assert.equal(map.path[0].at,0)
    assert.equal(map.path.at(-1)?.at,index ? 576 : 570)
    const line = driftLine(venue)
    const run = new DriftRun(venue,cars[0],makeTune(cars[0]))
    for (const [i,gate] of run.gates.entries()) {
      const p = line.at(gate.at,gate.side)
      const mapped: typeof map.path[number] = map.path[i+1]
      assert.ok(Math.abs(mapped.x-p.x-(venue.track.lon-road624.lon)*45400)<.001)
      assert.ok(Math.abs(mapped.z-p.z-(road624.lat-venue.track.lat)*111500)<.001)
      assert.equal(mapped.side,gate.side)
    }
  }
})

test('the Arena map shows the deck, time and actual six-driver starting positions', () => {
  const map = eventMap('arena',0)
  assert.equal(map.mode,'arena')
  assert.deepEqual(map.sites.map(s=>s.name),['Flugvöllur'])
  assert.deepEqual(map.center,airstripFrame(road624).at(274))
  assert.ok(map.description.startsWith('Karmageddon · Flugvöllur · '))
  assert.ok(map.description.endsWith(`Ø ${2*arenaRadius} m · 90 s`))
  assert.equal(map.drivers.length,6)
  assert.ok(map.drivers.every(d=>d.radial<arenaRadius))
})

test('the Kassaveisla map names the town and shows its own start slots inside the tyre wall', () => {
  const map = eventMap('arena',0,'town')
  assert.equal(map.layout,'town')
  assert.deepEqual(map.center,airstripFrame(road624).at(274))
  assert.ok(map.description.startsWith('Karmageddon · Flugvöllur · Crate Party · '))
  assert.ok(map.description.endsWith(`${2*townPlan.apothem} m · 90 s`))
  assert.equal(map.drivers.length,6)
  assert.ok(map.drivers.every(d=>Math.hypot(d.x,d.z)<townPlan.apothem))
  assert.ok(eventMap('arena',0).description.includes(' · The Ring · '))
})

test('localized map descriptions retain the venue and landmark names', () => {
  setLanguage('is')
  try {
    assert.match(eventMap('roam',0).description,/Frjáls akstur · Byrjun · Brekka · Hraun/)
    assert.match(eventMap('drift',0).description,/Flugstöðin Ingjaldssandi · 570 m · 10 hlið · Markmið/)
    assert.match(eventMap('drift',1).description,/Fjaran · 576 m/)
    assert.match(eventMap('arena',0).description,/^Kassabíla Karmageddon · Flugvöllur · /)
  } finally { setLanguage('en') }
})

test('the arena display name is translated while its mode ID stays arena', () => {
  assert.equal(arenaName(),'Karmageddon')
  setLanguage('is')
  try {
    assert.equal(arenaName(),'Kassabíla Karmageddon')
    assert.equal(eventMap('arena',0).mode,'arena')
  } finally { setLanguage('en') }
})
