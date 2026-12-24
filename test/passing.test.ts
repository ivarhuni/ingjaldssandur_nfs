import assert from 'node:assert/strict'
import test from 'node:test'
import { drivers } from '../src/driver-roster'
import { crest, Passing, passLevel } from '../src/passing'
import { roadside } from '../src/stands'
import { momentary } from '../src/strip'
import { drawStrip, stripRate } from '../src/strip-bank'
import { hornSeconds, roadStrips, valleyStrips, type ValleyClip } from '../src/valley-strips'
import { racingTracks } from '../src/tracks'

const names = Object.keys(valleyStrips) as ValleyClip[]
const draw = (name:ValleyClip, take = 0) => drawStrip(valleyStrips[name], 1 + names.indexOf(name) * 6007, take)
const track = racingTracks.find(t => t.id === 'brekka')!

test('every strip of the road is clean, at its own loudness, in both ears and ends in silence', () => {
  for (const name of names) for (let take = 0; take < (valleyStrips[name].takes ?? 1); take++) {
    const {left, right} = draw(name, take), id = name + ' ' + take
    let peak = 0, side = 0, mid = 0
    left.forEach((v, i) => { assert.ok(Number.isFinite(v), id); peak = Math.max(peak, Math.abs(v), Math.abs(right[i])); side += (v - right[i]) ** 2; mid += (v + right[i]) ** 2 })
    assert.ok(peak > .1 && peak <= .9701, id + ' peak ' + peak)
    const lufs = momentary([left, right], stripRate)
    assert.ok(lufs > -26.5 && lufs < -8.5, id + ' ' + lufs.toFixed(1))
    assert.ok(side > 1e-3 * mid, id + ' is mono')
    assert.ok(Math.abs(left[0]) < .06 && Math.abs(left.at(-1)!) < .03, id + ' clicks')
  }
})

test('the strips that go by are loudest when the thing is alongside', () => {
  for (const name of ['post', 'arch', 'house', 'by'] as const) {
    const {left, right} = draw(name), block = Math.round(.03 * stripRate)
    let best = 0, at = 0
    for (let i = 0; i + block <= left.length; i += block >> 1) {
      let sum = 0
      for (let j = i; j < i + block; j++) sum += left[j] ** 2 + right[j] ** 2
      if (sum > best) { best = sum; at = (i + block / 2) / stripRate }
    }
    assert.ok(Math.abs(at - crest[name]) < .09 + .3 * crest[name], name + ' is loudest at ' + at.toFixed(2))
  }
})

test('every course has things beside it, in lap order, on both sides, and none on the road', () => {
  for (const course of racingTracks) for (const winter of [false, true]) {
    const stands = roadside(course, winter)
    assert.ok(stands.length > 25, course.id + ' has ' + stands.length)
    let last = -1
    for (const q of stands) {
      assert.ok(q.s >= last && q.s <= course.length + 1e-6, course.id)
      assert.ok(Math.abs(q.x) > course.width / 2 - .6, course.id + ' ' + q.kind + ' at ' + q.x.toFixed(1))
      last = q.s
    }
    assert.ok(stands.some(q => q.x < 0) && stands.some(q => q.x > 0))
  }
})

test('the air grows with the speed and with how close it was', () => {
  for (const kind of ['post', 'rail', 'arch', 'house', 'heap'] as const) {
    assert.equal(passLevel(kind, 6, 1), 0)
    assert.ok(passLevel(kind, 50, 1) > passLevel(kind, 25, 1) * 1.8)
    assert.ok(passLevel(kind, 50, 1) > passLevel(kind, 50, 12) * 1.8)
  }
})

function rig() {
  const heard:{name:string, t:number, gain:number, pan:number, rate:number}[] = []
  const s = {valley:{play:(_:unknown, t:number, name:string, gain:number, pan:number, rate = 1) => { heard.push({name, t, gain, pan, rate}) }}} as never
  return {heard, s}
}

test('each thing goes by once a lap, on its own side, when it is alongside, at any frame rate', () => {
  for (const dt of [1 / 144, 1 / 60, 1 / 15]) {
    const {heard, s} = rig(), pass = new Passing(s, {} as AudioNode, track), speed = 40, car = {distance:-6, lateral:0, speed, finished:null}
    const steps = Math.round(track.length / speed / dt)
    for (let i = 0; i < steps; i++) { car.distance += speed * dt; pass.update(car, [], dt, i * dt) }
    const all = roadside(track).filter(q => passLevel(q.kind, speed, Math.abs(q.x) - .85) >= .05)
    // The sheets on a farmhouse buzz just after the car, and only there.
    const iron = heard.splice(0).flatMap(h => { if (h.name === 'iron') return [h]; heard.push(h); return [] })
    for (const buzz of iron) assert.ok(heard.some(h => h.name === 'house' && buzz.t > h.t + .2 && buzz.t < h.t + .4), 'a buzz with no house')
    assert.ok(heard.length > all.length * .6 && heard.length <= all.length, heard.length + ' of ' + all.length + ' at ' + (1 / dt).toFixed(0))
    // Alongside: the crest of the strip falls within two metres of the thing.
    for (const h of heard) {
      const at = (h.t + crest[h.name as 'post']) * speed - 6 + speed * dt
      assert.ok(all.some(q => Math.sign(q.x) === Math.sign(h.pan) && Math.abs(q.s - at) < 3.2 + speed * dt), h.name + ' at ' + at.toFixed(1))
    }
  }
  const {heard, s} = rig(), pass = new Passing(s, {} as AudioNode, track), car = {distance:900, lateral:0, speed:40, finished:null}
  pass.update(car, [], 1 / 60, 0)
  car.distance = 100
  pass.update(car, [], 1 / 60, .1)
  assert.ok(heard.length <= 3, 'a rewind plays everything in between')
})

test('a car that goes by at a hand\'s breadth is heard once, on its side, and one that sits alongside is not', () => {
  const {heard, s} = rig(), empty = {...track, id:'none', at:track.at.bind(track), length:1e6} as typeof track
  const pass = new Passing(s, {} as AudioNode, empty), me = {distance:500000, lateral:0, speed:30, finished:null}, him = {distance:499990, lateral:2.4, speed:42, finished:null}, mate = {distance:500001, lateral:-2.4, speed:30, finished:null}
  for (let i = 0; i < 120; i++) { me.distance += .5; him.distance += .7; mate.distance += .5 + .002 * Math.sin(i); pass.update(me, [me, him, mate], 1 / 60, i / 60) }
  const by = heard.filter(h => h.name === 'by')
  assert.equal(by.length, 1)
  assert.ok(by[0].pan > .5 && by[0].gain > .3)
})

test('every driver has a horn of his own, by rhythm or by note', () => {
  const prints = drivers.map(({id}) => { const {left, right} = draw(id), env = Array.from({length:28}, (_, i) => {
    let sum = 0
    for (let j = Math.round(i * .05 * stripRate); j < Math.min(left.length, Math.round((i + 1) * .05 * stripRate)); j++) sum += left[j] ** 2 + right[j] ** 2
    return sum > 4 ? 1 : 0
  }).join('')
  let crossings = 0
  for (let i = 1; i < left.length; i++) if (left[i - 1] < 0 && left[i] >= 0) crossings++
  return {id, env, crossings:crossings / hornSeconds(id)} })
  for (const a of prints) for (const b of prints) if (a.id < b.id)
    assert.ok(a.env !== b.env || Math.abs(a.crossings - b.crossings) > 25, a.id + ' and ' + b.id + ' sound the same')
  for (const name of roadStrips) assert.ok(name in valleyStrips)
})
