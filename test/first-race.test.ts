import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { aheadParts, type AheadPart } from '../src/ahead'
import { racingTracks } from '../src/tracks'
import type { FirstRace, Mirrored, Started } from './first-race'

// Work done ahead of a race has thrown a player back to Home twice, each time
// only in the first race of a visit and only on some courses and presets. So
// every race here is the first of a process, with Start pressed at once.
//   SANDUR_RACE_SWEEP=1 adds every course, preset, season, light and number of
//   players (264 races), and breaks everything that is done ahead: some twenty minutes.

const whole = !!process.env.SANDUR_RACE_SWEEP
const cwd = fileURLToPath(new URL('..',import.meta.url)), patience = 240
const first = (what:FirstRace)=>new Promise<Started>((done,fail)=>execFile(process.execPath,['--import','tsx','test/first-race.ts',JSON.stringify(what)],
  {cwd,maxBuffer:1e8,timeout:patience*1000,killSignal:'SIGKILL'},(error,stdout,stderr)=>{
    const said = stdout.trim().split('\n').at(-1) ?? ''
    if(error?.killed) fail(Error(JSON.stringify(what)+' has not started after '+patience+' seconds'))
    else if(error || !said.startsWith('{')) fail(Error(JSON.stringify(what)+' ends on Home: '+stderr.replace(/^THREE\..*\n/gm,'').slice(0,900)))
    else done(JSON.parse(said) as Started)
  }))
/** So many at a time. */
async function each<A>(all:readonly A[], one:(a:A)=>Promise<void>) {
  const left = [...all], wrong:unknown[] = []
  await Promise.all(Array.from({length:4},async()=>{
    for(let next;(next = left.shift());) await one(next).catch(error=>wrong.push(error))
  }))
  if(wrong.length) throw Error(wrong.map(error=>(error as Error).message).join('\n\n'))
}
/** The nearest rivals stand in the lacquer of every seat, and no shadow lies there without its car. */
function mirrors(paint:readonly Mirrored[], seats:number, name:string) {
  for(let seat=0;seat<seats;seat++) {
    const mine = paint.filter(one=>one.seat===seat)
    assert.equal(mine.length,6,name+' seat '+seat+' has not looked round')
    assert.ok(mine.some(({cars})=>cars.filter(({rival})=>rival).length>5),name+' seat '+seat+' sees no grid')
    // Over the grid hangs the start, and its lamps do not hang in the air.
    const ahead = mine.reduce((most,one)=>one.cars.length>most.cars.length ? one : most)
    if(name.includes('saebol')) assert.ok(ahead.start,name+' seat '+seat+' has no gantry '+JSON.stringify(ahead))
    // The other player stands beside this one, with all of his parts.
    if(seats===2) assert.ok(mine.some(({cars})=>cars.some(({rival,body,shade})=>!rival && body && shade)),name+' seat '+seat+' does not mirror the other')
    for(const {side,cars} of mine) {
      const all = name+' seat '+seat+' side '+side+' '+JSON.stringify(cars)
      assert.deepEqual(cars.filter(({body,shade})=>shade && !body),[],'shadows without a car: '+all)
      assert.deepEqual(cars.slice(0,4).filter(({rival,body})=>rival && !body),[],'not in the paint: '+all)
    }
  }
}
async function starts(what:FirstRace) {
  const {told,built,calls,paint} = await first(what), name = JSON.stringify(what)
  assert.deepEqual(told,[],name)
  assert.equal(built,1,name+' was built twice')
  assert.ok(calls.every(n=>n>50),name+' draws '+calls)
  if(what.paint) mirrors(paint,what.seats,name)
}
const day = {track:'saebol',quality:'high',seats:1,winter:false,light:'day'} as const satisfies FirstRace
const lines = (told:readonly string[], end:string)=>told.filter(line=>line.endsWith(end)).length

test('the first race of a visit starts, and the paint of every seat mirrors the nearest rivals',()=>each<FirstRace>([
  {...day,paint:true}, {...day,seats:2,winter:true,light:'aurora',paint:true}, {...day,quality:'medium',winter:true}, {...day,quality:'low',seats:2},
],starts))

test('a driver that takes no shadow ahead and a card that refuses a shape do not stop a race',async()=>{
  const {told,built,calls} = await first({...day,seats:2,noShadows:true,breaks:{shapes:40}})
  assert.equal(built,1)
  assert.ok(lines(told,'No program for a shadow')>0)
  assert.equal(lines(told,'Broken on purpose: shapes'),1,told.join(' | '))
  assert.ok(calls.every(n=>n>50),String(calls))
})

test('a valley that breaks when the start takes it over half made is made anew',async()=>{
  const {built,told,calls} = await first({...day,slices:900,breaks:{valley:905}})
  assert.equal(built,2)
  assert.equal(lines(told,'Broken on purpose: valley'),1,told.join(' | '))
  assert.ok(calls.every(n=>n>50))
})

// Whatever only the menu does, a race that starts at once never asks for (test/ahead.test.ts).
const menu:readonly AheadPart[] = ['garage','hay','maps','sounds']
// How far these come before a start is a matter of time.
const timed:readonly AheadPart[] = ['short shapes','materials']

test('whatever breaks ahead of a race, and however often, the race starts and draws the same',{skip:!whole},async()=>{
  const {asked,calls} = await first({...day,breaks:{}})
  assert.deepEqual(Object.keys(asked).sort(),aheadParts.filter(part=>!menu.includes(part)).sort(),'no race here does that ahead')
  const parts = Object.keys(asked) as AheadPart[]
  const tries:FirstRace[] = parts.flatMap(part=>{
    const n = asked[part]!, at = timed.includes(part) ? [1] : [...new Set([1,Math.ceil(n/2),n])]
    return [...at.map(k=>({...day,breaks:{[part]:k}})),{...day,always:[part]}]
  })
  tries.push({...day,always:parts},{...day,cold:true},{...day,cold:true,noShadows:true},{...day,seats:2,cold:true,always:parts},{...day,seats:2,always:parts,light:'aurora'})
  await each(tries,async what=>{
    const after = await first(what), name = JSON.stringify(what)
    for(const part of Object.keys(what.breaks ?? {})) assert.equal(lines(after.told,'Broken on purpose: '+part),1,name+' told '+after.told.join(' | '))
    for(const part of what.always?.length===1 ? what.always : []) assert.ok(lines(after.told,'Broken on purpose: '+part)>0,name)
    assert.ok(after.built<=2,name)
    if(what.seats===1) assert.deepEqual(after.calls,calls,name)
    else assert.ok(after.calls.every(n=>n>50),name)
  })
})

const kinds = [0,1,2,3,4,5,6,7].map(k=>({seats:k&1 ? 2 : 1, winter:!!(k&2), light:k&4 ? 'aurora' : 'day'} as const))
test('no first race of a visit ends on Home, on any course and preset',{skip:!whole},()=>each<FirstRace>(
  racingTracks.flatMap(({id})=>(['high','medium','low'] as const).flatMap(quality=>kinds.map(kind=>({track:id,quality,...kind,paint:quality==='high'})))),starts))
