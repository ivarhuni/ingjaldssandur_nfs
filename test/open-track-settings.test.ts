import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { splitRivals } from '../src/cup'
import { driverById } from '../src/drivers'
import { setLanguage } from '../src/i18n'
import { OpenTrackSettings, openSidesControl, openSidesKey, openTrackLegend } from '../src/open-track-settings'
import { readProfile, record } from '../src/profile'
import { Race } from '../src/race'
import { road624 } from '../src/road-624'
import { SplitRace } from '../src/split-race'
import { racingTracks, tracks } from '../src/tracks'

registerHooks({
  load:(url,context,next)=>url.endsWith('.css') ? {format:'module',source:'',shortCircuit:true} : next(url,context),
})
const { splitSetup } = await import('../src/split-setup')
const { splitResults } = await import('../src/split-results')

function storage(raw:string|null=null) {
  const values = new Map<string,string|null>([[openSidesKey,raw]])
  return ()=>({
    getItem:(key:string)=>values.get(key)??null,
    setItem:(key:string,value:string)=>{values.set(key,value)},
  })
}

test('every circuit defaults to closed and keeps its own selection across reloads',()=>{
  const store=storage()
  const settings=new OpenTrackSettings(store)
  for(const track of racingTracks) {
    assert.equal(settings.route(track,false),track)
    assert.ok(settings.toggle(track))
    const reloaded=new OpenTrackSettings(store)
    for(const other of racingTracks)assert.equal(reloaded.enabled(other),track===other)
    const open=reloaded.route(track,false)
    assert.equal(open.openSides,true)
    assert.equal(settings.route(track,false),open)
    assert.equal(settings.route(open,true),track)
    assert.equal(settings.route(track,true),track)
    assert.ok(settings.toggle(track))
    assert.equal(new OpenTrackSettings(store).route(track,false),track)
  }
})

test('closing one circuit leaves every other selected circuit open',()=>{
  const store=storage()
  const settings=new OpenTrackSettings(store)
  for(const track of racingTracks)settings.toggle(track)
  settings.toggle(racingTracks[1])
  const restored=new OpenTrackSettings(store)
  for(const track of racingTracks)assert.equal(restored.enabled(track),track!==racingTracks[1])
})

test('stale or denied storage cannot open scenic, timed or short courses',()=>{
  const track=racingTracks[0]
  for(const raw of ['not JSON','null','true','{}',JSON.stringify([{},false,'old-layout'])]) {
    assert.equal(new OpenTrackSettings(storage(raw)).enabled(track),false)
  }
  const denied=new OpenTrackSettings(()=>{throw Error('denied')})
  assert.equal(denied.enabled(track),false)
  assert.equal(denied.toggle(track),false)
  assert.equal(denied.enabled(track),true)
  for(const other of [tracks[0],road624,{...track,laps:1}]) {
    assert.equal(denied.route(other,false),other)
    assert.equal(denied.toggle(other),false)
  }
  assert.equal(denied.enabled(track),true)
})

test('an open win cannot change times, wins or placement grids on either board',()=>{
  const settings=new OpenTrackSettings(storage())
  const profile=readProfile(null)
  for(const track of racingTracks) {
    settings.toggle(track)
    for(const assisted of [false,true]) {
      assert.equal(record(profile,track,cars[0],3,120,assisted),true)
      const before=structuredClone(profile)
      assert.equal(record(profile,settings.route(track,false),cars[1],1,98,assisted),false)
      assert.deepEqual(profile,before)
    }
  }
})

test('both seats get the selected variant and both languages explain the setting and results',()=>{
  const track=racingTracks[0], settings=new OpenTrackSettings(storage())
  settings.toggle(track)
  const route=settings.route(track,false)
  const [a,b]=cars, drivers=[driverById('aron'),driverById('joi')] as const
  const race=new Race(route,a,makeTune(a),false,'rookie',0,true,splitRivals(a,b,route))
  const split=new SplitRace(race,makeTune(b))
  assert.equal(split.first.track,route)
  assert.equal(split.second.track,route)
  for(const [lang,label,note] of [['is','Út fyrir braut','Met ekki skráð'],['en','Drive off track','No records saved']] as const) {
    setLanguage(lang)
    const off=openSidesControl(false,track.name), on=openSidesControl(true,track.name)
    assert.ok(off.includes(label) && off.includes(track.name) && !off.includes(note))
    assert.ok(on.includes(label) && on.includes(track.name) && on.includes(note))
    assert.ok(openTrackLegend().includes(note))
    assert.match(openTrackLegend(),lang==='is'?/>Út<.*>Inn</s:/>Out<.*>Back</s)
    assert.match(off,/aria-pressed="false"/)
    assert.match(on,/aria-pressed="true"/)
    assert.match(on,/data-cycle="true"[\s\S]*data-delta="-1"[\s\S]*data-delta="1"/)
    const setup=(row='')=>splitSetup(drivers[0],a,drivers[1],b,'side','<button data-act="split-layout"></button>',[0,0],row)
    assert.doesNotMatch(setup(),/open-sides/)
    assert.match(setup(on),/data-act="split-layout"[\s\S]*data-act="open-sides"[\s\S]*data-act="split-go"/)
    assert.ok(splitResults(race,undefined,undefined,drivers).includes(note))
  }
  setLanguage('is')
})
