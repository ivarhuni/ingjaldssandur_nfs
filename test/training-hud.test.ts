import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { powerIcon } from '../src/hud-item-art'
import { setLanguage } from '../src/i18n'
import { practiceItemKinds, itemName } from '../src/race-items'
import { Training } from '../src/training'
import { trainingGates, type TrainingLesson } from '../src/training-course'
import { trainingCue } from '../src/training-hud'
import { trainingIcon } from '../src/training-icons'

function station(lesson:TrainingLesson,manual=false) {
  const r=new Training(cars[0],makeTune(cars[0]),manual)
  r.stage=trainingGates.findIndex(g=>g.lesson===lesson)
  return r
}

test('each gate and the driving display share a self-contained sign',()=>{
  const signs=trainingGates.map(g=>trainingIcon(g.lesson))
  assert.equal(new Set(signs).size,trainingGates.length)
  for(const svg of signs) {
    assert.match(svg,/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 100 100"/)
    assert.doesNotMatch(svg,/undefined|<text|href=|class=/)
  }
  assert.notEqual(trainingIcon('steer',-1),trainingIcon('steer',1))
  for(const item of practiceItemKinds)
    assert.equal(trainingIcon(item).replace(' xmlns="http://www.w3.org/2000/svg"',''),powerIcon(item,true))
})

test('every lesson has a localized primary instruction and caption',()=>{
  try {
    for(const {lesson} of trainingGates) {
      const r=station(lesson)
      setLanguage('is')
      const is=trainingCue(r)
      setLanguage('en')
      const en=trainingCue(r)
      assert.notEqual(is.title,en.title,lesson)
      assert.notEqual(is.hint,en.hint,lesson)
      assert.equal(is.action,en.action)
    }
  } finally {setLanguage('en')}
})

test('items teach collection first, including when an old item is still held',()=>{
  for(const item of practiceItemKinds) {
    const r=station(item)
    r.items.player.held=item==='oil'?'turbo':'oil'
    assert.equal(trainingCue(r).icon,'cog')
    r.items.player.held=item
    for (const seconds of [.5,0]) {
      r.items.player.rolling=seconds
      const cue=trainingCue(r)
      assert.equal(cue.action,'item')
      assert.equal(cue.gesture,'tap')
      assert.equal(cue.title,itemName(item))
    }
    r.succeeded=true
    assert.equal(trainingCue(r).action,'throttle')
    const used=trainingCue(r).hint
    r.automaticUse=true
    assert.notEqual(trainingCue(r).hint,used)
  }
})

test('accelerate first, then hold nitro, release the brake and lift after a charged slide',()=>{
  const r=station('nitro')
  assert.equal(trainingCue(r).action,'throttle')
  r.input.throttle=1
  r.player.speed=22
  assert.equal(trainingCue(r).with,'throttle')
  assert.equal(trainingCue(r).action,'boost')
  r.succeeded=r.input.boost=true
  assert.equal(trainingCue(r).gesture,'release')
  const brake=station('brake')
  brake.input.brake=1
  brake.succeeded=true
  assert.equal(trainingCue(brake).gesture,'release')
  brake.input.brake=0
  assert.equal(trainingCue(brake).action,'throttle')
  const drift=station('drift')
  drift.player.speed=22
  drift.input.throttle=1
  assert.equal(trainingCue(drift).gesture,'hold')
  assert.equal(trainingCue(drift).with,'steer')
  drift.driftTier=1
  assert.equal(trainingCue(drift).gesture,'release')
  assert.equal(trainingCue(drift).action,'handbrake')
  drift.autoDrift=true
  assert.equal(trainingCue(drift).action,'steer')
  drift.driftExit={stage:'catch',tier:1,fill:.2}
  drift.input.throttle=0
  const catchCue=trainingCue(drift)
  assert.equal(catchCue.action,'throttle')
  drift.driftExit={stage:'banked',tier:1,fill:.5}
  drift.input.throttle=1
  assert.notEqual(trainingCue(drift).title,catchCue.title)
})

test('a guard responds to the incoming bale and a queued use stops requesting taps',()=>{
  const r=station('shield')
  r.player.distance=trainingGates[r.stage].distance+64
  r.items.player.held='shield'
  const normal=trainingCue(r)
  r.items.player.warning=.8
  assert.notEqual(trainingCue(r).title,normal.title)
  r.items.player.warning=0
  r.items.player.rolling=.5
  r.step(1/120,{...r.input,item:true})
  assert.equal(r.items.itemQueued,true)
  assert.notEqual(trainingCue(r).action,'item')
})

test('pad hop is a bonus and does not require a second press on landing',()=>{
  const r=station('pad')
  assert.equal(trainingCue(r).action,'throttle')
  r.padHop!.cue='hop'
  assert.equal(trainingCue(r).action,'handbrake')
  assert.equal(trainingCue(r).gesture,'tap')
  r.padHop!.cue='landed'
  assert.equal(trainingCue(r).action,'throttle')
})

test('manual prompts respect the available gear, automatic never asks for clutch, and camera leads to pause',()=>{
  const r=station('gear',true)
  assert.equal(trainingCue(r).action,'shiftUp')
  assert.equal(trainingCue(r).with,'clutch')
  r.gear=2
  assert.equal(trainingCue(r).action,'shiftDown')
  r.gear=6
  r.player.speed=100
  assert.equal(trainingCue(r).action,'brake')
  assert.equal(trainingCue(station('gear')).with,undefined)
  const last=station('camera')
  assert.equal(trainingCue(last).action,'camera')
  last.cameraChanged()
  assert.equal(trainingCue(last).action,'pause')
})
