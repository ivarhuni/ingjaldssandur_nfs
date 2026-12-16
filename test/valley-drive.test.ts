import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { bridge } from '../src/descent'
import { road624 } from '../src/road-624'
import { RoamDrive, roamStart } from '../src/roam-drive'
import { atlasIds, type AtlasId } from '../src/story-atlas'
import { terrainFor } from '../src/terrain-height'
import type { Drive } from '../src/types'
import { ValleyRoute, valleySites } from '../src/valley-sites'
import type { FieldContext } from '../src/field'
import { setLanguage } from '../src/i18n'
import { valleyPanel } from '../src/valley-panel'
import { miniDocument, shownText } from './mini-dom'
import { digitsIn } from './visible-text'

const land=terrainFor(road624),mazda=cars.find(c=>c.id==='cx30')!
const throttle:Drive={throttle:1,steer:0,brake:0,clutch:0,handbrake:false,boost:false,
  shiftUp:false,shiftDown:false,reset:false}

function trip(id:AtlasId,from?:AtlasId) {
  const route=new ValleyRoute(id)
  const run=new RoamDrive(land,mazda,makeTune(mazda))
  route.start(run,from)
  function tick(input:Drive=throttle,dt=.1) {
    const ctrl=route.controls(dt,run,input)
    run.update(dt,ctrl)
    route.observe(run)
  }
  return {route,run,tick}
}

function driveTo(id:AtlasId,from?:AtlasId,boost=false) {
  const {route,run,tick}=trip(id,from)
  const meter=route.remaining
  const input={...throttle,boost}
  assert.ok(!route.nearby)
  for(let i=0;i<3800;i++) {
    const x=run.x,z=run.z
    tick(input)
    assert.equal(run.impact,0,id)
    assert.equal(run.recovered,false,id)
    assert.ok(Math.hypot(run.x-x,run.z-z)<7,'no jumps on the assisted route to '+id)
    if(route.nearby===route.goal && !run.speed)break
  }
  assert.equal(route.nearby,route.goal,id)
  assert.equal(route.selected,id)
  assert.ok(route.remaining<meter)
  assert.equal(run.speed,0)
  return {route,run,tick}
}

test('every atlas activity has one dry stop and the family can reach it on throttle alone',()=>{
  assert.deepEqual(valleySites().flatMap(s=>s.ids).sort(),[...atlasIds].sort())
  for(const stop of valleySites()) {
    assert.ok(!land.wet(stop.x,stop.z))
    assert.ok(!land.inYard(stop.x,stop.z))
  }
  for(const id of atlasIds)driveTo(id)
})

test('each direction uses the 624 bridge, never a shortcut across Áin',()=>{
  const deck=road624.at(bridge)
  for(const [id,from] of [['birds','shepherd'],['shepherd','birds']] as const) {
    const {route,run,tick}=trip(id,from)
    let crossed=false
    const previous=valleySites().find(s=>s.ids.includes(from))!
    assert.deepEqual([run.x,run.z],[previous.x,previous.z])
    for(let i=0;i<2200 && route.nearby!==route.goal;i++) {
      tick({...throttle,boost:true})
      const x=run.x-deck.position.x,z=run.z-deck.position.z
      if(Math.hypot(x,z)<4) {
        crossed=true
        assert.ok(Math.abs(x*deck.right.x+z*deck.right.z)<.75)
      }
    }
    assert.equal(route.nearby,route.goal)
    assert.ok(crossed)
  }
})

test('shared stops offer the selected job first and change once per steering press',()=>{
  const {route,tick}=driveTo('plane','bakery')
  assert.deepEqual(route.nearby?.ids,['heli','plane','haywing'])
  const held={...throttle,throttle:0,steer:1}
  for(let i=0;i<12;i++)tick(held)
  assert.equal(route.selected,'haywing')
  tick({...held,steer:0})
  tick(held)
  assert.equal(route.selected,'heli')
  const farm=driveTo('six','bakery')
  farm.tick({...held,steer:-1})
  assert.equal(farm.route.selected,'bakery')
})

test('a new destination changes the arrows without moving the car',()=>{
  const {route,run,tick}=trip('year')
  assert.deepEqual([run.x,run.z],[roamStart.x,roamStart.z])
  const before=route.mark(0)
  route.cycle()
  route.observe(run)
  assert.notDeepEqual(route.mark(0),before)
  assert.deepEqual([run.x,run.z],[roamStart.x,roamStart.z])
  for(let i=0;i<180 && route.nearby!==route.goal;i++)tick()
  assert.equal(route.selected,'fishing')
  assert.equal(route.nearby,route.goal)
})

test('steering leaves the marked lane, then reset and low pedal travel restore guidance',()=>{
  const {route,run,tick}=trip('quad')
  for(let i=0;i<12;i++)tick({...throttle,steer:1})
  assert.ok(!route.guided)
  assert.ok(run.steer>.8)
  tick({...throttle,reset:true})
  assert.equal(run.speed,0)
  for(let i=0;i<220 && route.nearby!==route.goal;i++)tick({...throttle,throttle:.16})
  assert.ok(route.guided)
  assert.equal(route.nearby,route.goal)
})

test('a different activity on the way can be entered without reaching the chosen destination',()=>{
  const {route,tick}=trip('birds')
  const offers=new Set<AtlasId>()
  for(let i=0;i<580 && !offers.has('roadworks');i++) {
    tick()
    if(route.nearby)offers.add(route.selected)
  }
  assert.deepEqual([...offers],['shepherd','roadworks'])
  assert.notEqual(route.nearby,route.goal)
  assert.equal(route.target,'birds')
})

test('the valley drive shows stamps as stars and the way left as pips, never digits',t=>{
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    const body=miniDocument(t)
    const ctx={hud:body,hint:(key:string)=>key==='item'?'V':'W'} as unknown as FieldContext
    const id:AtlasId='birds',done=atlasIds.slice(0,5)
    const {route,tick}=trip(id)
    const panel=valleyPanel(ctx,route,done,()=>'Enter',()=>{})
    assert.equal(body.querySelectorAll('.valley-stamps i').length,atlasIds.length)
    assert.equal(body.querySelectorAll('.valley-stamps i.got').length,done.length)
    const seen=new Set<string>(),pips=new Set<number>()
    for(let i=0;i<3800 && route.nearby!==route.goal;i++) {
      tick()
      panel.update()
      for(const text of shownText(body))seen.add(text)
      pips.add(body.querySelectorAll('.valley-pointer em i.got').length)
    }
    panel.update()
    for(const text of shownText(body))seen.add(text)
    assert.ok(seen.has(lang==='is'?'Komin!':'Here!'))
    assert.ok(pips.size>=3,'the pips go out as the stop nears')
    assert.equal(body.querySelector('.valley-pointer small')!.textContent,'','arrival is announced once, by the visible word')
    assert.deepEqual(digitsIn([...seen]),[],lang)
    panel.dispose()
  }
})
