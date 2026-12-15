import test from 'node:test'
import assert from 'node:assert/strict'
import { isIcelandic, setLanguage } from '../src/i18n'
import { ChristmasRhythm, christmasActivity } from '../src/christmas-games'

const stops=[0,1,2,3]

function play(game:ChristmasRhythm,hz:number,early=false) {
  const notes:number[]=[]
  let pressed=false
  for(let frame=0;frame<70*hz && !game.done;frame++) {
    if(game.hit)pressed=false
    const press=!pressed && !game.hit && (early||game.ready)
    if(press)pressed=true
    const note=game.update(1/hz,press)
    if(note!==undefined)notes.push(note)
  }
  return notes
}

test('each stop has its own eight-step task, with short cues in both languages',t=>{
  const original=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(original))
  setLanguage('is')
  const is=stops.map(christmasActivity)
  setLanguage('en')
  const en=stops.map(christmasActivity)
  assert.equal(new Set(is.map(a=>a.draw)).size,4)
  for(const [i,a] of is.entries()) {
    assert.equal(a.total,8)
    assert.equal(a.total,en[i].total)
    assert.equal(a.draw,en[i].draw)
    for(const key of ['title','helper'] as const) {
      assert.notEqual(a[key],en[i][key])
      assert.ok(a[key].length>0 && en[i][key].length>0)
      assert.doesNotMatch(a[key]+en[i][key],/Aron|Jói|Grandpa|[<>]/)
    }
  }
  assert.throws(()=>christmasActivity(4),RangeError)
})

test('early presses and on-cue presses both give a complete musical turn at every stop',()=>{
  for(const hz of [30,60,120])for(const early of [true,false]) {
    const tunes=new Set<string>()
    for(const stop of stops) {
      const game=new ChristmasRhythm(stop,0xfffffff0)
      const notes=play(game,hz,early)
      assert.equal(game.done,true)
      assert.equal(game.progress,1)
      assert.equal(game.earned,8)
      assert.ok(game.time>=30 && game.time<=60,String(game.time))
      assert.equal(notes.length,8)
      assert.ok(notes.every(hz=>hz>260 && hz<525))
      tunes.add(notes.join(','))
      assert.equal(game.update(.1,true),undefined)
      assert.equal(game.earned,8)
    }
    assert.equal(tunes.size,4)
  }
})

test('a child can wait through many demonstrations and catch the next pass without losing a star',()=>{
  const game=new ChristmasRhythm(0,25,4)
  for(let i=0;i<1600;i++)game.update(.1,false)
  assert.equal(game.earned,4)
  assert.ok(!game.done && !game.hit)
  while(game.phase<.76 || game.phase>.79)game.update(.02,false)
  assert.equal(game.update(.01,true),undefined)
  assert.ok(game.queued)
  const initial=game.returning
  let notes=0
  for(let i=0;i<180;i++)if(game.update(.04,false)!==undefined) {
    assert.notEqual(game.returning,initial)
    notes++
  }
  assert.equal(notes,1)
  assert.equal(game.earned,5)
  assert.equal(game.returning,false)
  assert.ok(!game.queued)
})

test('repeated taps during a celebration cannot leak into the next catch',()=>{
  const game=new ChristmasRhythm(1,66)
  game.update(.01,true)
  while(!game.hit)game.update(.1,false)
  while(game.hit)game.update(.05,true)
  assert.equal(game.earned,1)
  for(let i=0;i<90;i++)game.update(.1,false)
  assert.equal(game.earned,1)
  assert.ok(!game.queued)
})

test('an on-time tap immediately earns the visible star, even if the player leaves mid-animation',()=>{
  for(const stop of stops) {
    const game=new ChristmasRhythm(stop,412,5)
    while(!game.ready)game.update(1/60,false)
    const sound=game.update(1/60,true)
    assert.ok(sound && game.hit>0)
    assert.equal(game.earned,6)
    assert.equal(game.round,5)
    const restored=new ChristmasRhythm(stop,game.seed,game.earned)
    assert.equal(restored.round,6)
    assert.equal(play(restored,60).length,2)
  }
})

test('replaying a saved leg restores the next color, pace and unsung notes only',()=>{
  for(const stop of stops) {
    const full=new ChristmasRhythm(stop,55)
    const notes=play(full,60)
    for(const count of [0,3,7,8]) {
      const saved=new ChristmasRhythm(stop,55,count)
      assert.equal(saved.earned,count)
      assert.equal(saved.progress,count/8)
      assert.deepEqual(play(saved,60,true),notes.slice(count))
      assert.equal(saved.done,true)
    }
    assert.notEqual(new ChristmasRhythm(stop,55).period,new ChristmasRhythm(stop,56).period)
  }
})
