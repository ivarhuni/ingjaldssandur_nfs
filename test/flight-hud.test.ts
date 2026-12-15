import assert from 'node:assert/strict'
import test from 'node:test'
import { flightCue, flightSymbol, horizonTransform } from '../src/flight-hud'
import { FlightPlay } from '../src/flight-play'
import { flightRoute, type FlightAction } from '../src/flight-routes'

test('aircraft ask for one press and acknowledge a queued or running job without requesting another',()=>{
  const job={goal:{action:'lift'},canAct:true,queued:false,progress:0} as const
  assert.equal(flightCue({...job,canAct:false}),'fly')
  assert.equal(flightCue(job),'press')
  assert.equal(flightCue({...job,queued:true}),'armed')
  assert.equal(flightCue({...job,canAct:false,queued:true}),'armed')
  assert.equal(flightCue({...job,queued:true,progress:.5}),'busy')
  assert.equal(flightCue({...job,canAct:false,progress:.03}),'busy')
  assert.equal(flightCue({...job,goal:{action:'land'},canAct:false}),'land')
})

test('following only the on-screen prompts reaches every job and lands all three aircraft',()=>{
  for(const id of ['heli','plane','haywing'] as const) {
    const play=new FlightPlay(id,()=>0,false)
    while(play.phase==='intro')play.advance()
    const pressed=new Set<number>()
    for(let i=0;i<9000 && play.phase==='drive';i++) {
      const cue=flightCue(play)
      if(cue==='press') {
        assert.ok(play.interact)
        assert.ok(!pressed.has(play.target),id+' requested another press for '+play.goal.action)
        pressed.add(play.target)
      }
      play.update(.1,{
        steer:0,throttle:cue==='fly'||cue==='armed'?1:0,item:cue==='press',
        brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false,
      })
    }
    assert.equal(play.phase,'outro',id+' stopped at '+play.goal.action)
    assert.equal(pressed.size,play.total)
    assert.equal(play.jobs,play.total)
    assert.ok(play.landed)
  }
})

test('a right bank tilts the horizon left, climbing moves it down and steep pitch stays inside the bezel',()=>{
  assert.equal(horizonTransform(0,0),'rotate(0 32 32) translate(0 0)')
  assert.equal(horizonTransform(.25,Math.PI/6),'rotate(-30 32 32) translate(0 11)')
  assert.equal(horizonTransform(-.25,-Math.PI/6),'rotate(30 32 32) translate(0 -11)')
  assert.match(horizonTransform(Math.PI/2,0),/translate\(0 23\)$/)
  assert.match(horizonTransform(-Math.PI/2,0),/translate\(0 -23\)$/)
})

test('all routes have a matching picture at each mark, including distinct loading and unloading pictures',()=>{
  const artwork=new Map<FlightAction,string>()
  for(const id of ['heli','plane','haywing'] as const) {
    for(const goal of flightRoute(id,()=>1)) {
      const drawing=flightSymbol(goal.action)
      assert.match(drawing,/^<svg viewBox="0 0 64 64"/)
      assert.match(drawing,/aria-hidden="true"/)
      assert.doesNotMatch(drawing,/undefined|NaN/)
      artwork.set(goal.action,drawing)
    }
  }
  assert.notEqual(artwork.get('lift'),artwork.get('deliver'))
  assert.equal(artwork.get('land'),artwork.get('approach'))
  assert.equal(new Set(artwork.values()).size,artwork.size-1)
})
