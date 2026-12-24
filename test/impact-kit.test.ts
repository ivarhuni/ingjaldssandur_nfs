import assert from 'node:assert/strict'
import test from 'node:test'
import { bakeNames, ImpactKit, impactVoice, setPieceVoice } from '../src/impact-kit'
import { Deal, drawLayer, layerNames, layerRate, layerTakes, mixImpact, partsOf, recipeNames, rng } from '../src/impact-layers'
import { band, mono, psd } from '../scripts/sound-lab/signal'

test('a harder impact picks the bigger recipe, plays louder and ducks deeper', () => {
  for (const kind of ['boom', 'crash', 'landing'] as const) {
    const soft = impactVoice(kind, .2), hard = impactVoice(kind, 1)
    assert.ok(hard.gain > soft.gain && hard.duckDb > soft.duckDb, kind)
    assert.ok(bakeNames.includes(soft.bake) && bakeNames.includes(hard.bake))
    assert.ok(hard.duckDb <= 8 && hard.release <= 1.4, 'the music is back within about a second')
  }
  assert.equal(impactVoice('boom', .2).bake, 'boom-small')
  assert.equal(impactVoice('boom', .9).bake, 'boom-large')
  assert.equal(impactVoice('crash', .3).bake, 'crash-light')
  assert.equal(impactVoice('crash', .8).bake, 'crash-heavy')
  assert.equal(impactVoice('landing', 1, {}, 'runway').bake, 'landing-runway')
  assert.equal(impactVoice('landing', 1).bake, 'landing-gravel')
})

test('what was hit and what the wheels land on choose the recipe', () => {
  for (const material of ['fence', 'steel', 'hay', 'tyre', 'snow', 'water'] as const) {
    const v = impactVoice('crash', .6, {material})
    assert.equal(v.bake, 'crash-' + material)
    assert.ok(bakeNames.includes(v.bake))
  }
  assert.equal(impactVoice('crash', .6, {material:'car'}).bake, 'crash-heavy')
  for (const surface of ['gravel', 'runway', 'snow', 'grass', 'water', 'deck'] as const)
    assert.ok(bakeNames.includes(impactVoice('landing', .6, {}, surface).bake), surface)
  assert.equal(impactVoice('landing', .6, {material:'water'}).bake, 'landing-water', 'a splash lands in water whatever the road is')
  assert.equal(impactVoice('boom', .9, {material:'hay'}).bake, 'boom-large', 'an explosion is an explosion')
})

test('a hard gravel landing has a weightier rebound after the axles hit', () => {
  // Same takes and same contact level. Listen during the rebound, with
  // the two wheel hits already past. A small hop keeps the short sound.
  let light = 0, hard = 0
  for (let seed = 1; seed <= 16; seed++) {
    for (const level of [.5, 1]) {
      const {left, right, rate} = mixImpact('landing-gravel', level, new Deal(rng(seed)), 24000, .45)
      let energy = 0
      for (let i = .2 * rate; i < .4 * rate; i++) energy += left[i] ** 2 + right[i] ** 2
      if (level === 1) hard += energy
      else light += energy
    }
  }
  assert.ok(hard > 2 * light, 'a hard gravel landing needs at least 3 dB of rebound over a hop')
})

test('distance darkens and lowers an impact', () => {
  const near = impactVoice('boom', 1), far = impactVoice('boom', 1, {distance:50})
  assert.equal(near.cutoff, undefined)
  assert.ok(far.cutoff! < 8000 && far.gain < near.gain && far.duckDb < near.duckDb)
})

test('bad input stays finite and in range; no intensity is silent', () => {
  for (const bad of [NaN, -1, 5, Infinity, 0]) {
    const v = impactVoice('crash', bad, {pan:bad, distance:-3})
    for (const n of [v.gain, v.pan, v.duckDb, v.hold, v.release]) assert.ok(Number.isFinite(n))
    assert.ok(v.gain >= 0 && v.gain <= 1 && Math.abs(v.pan) <= 1 && v.cutoff === undefined)
    if (!(bad > 0)) assert.ok(v.gain === 0 && v.duckDb === 0, String(bad))
  }
})

// A fake context: records every source, its stop and the fade of its hit.
interface Entry { name:string, at:number, stop?:number, rate:number }
function kitRig(voices = 3) {
  const started:Entry[] = []
  class Node { connect(n:unknown) { return n } }
  class Source extends Node {
    playbackRate:{value:number}
    entry:Entry
    constructor(_c:unknown, o:{buffer:{name:string}, playbackRate:number}) {
      super()
      this.playbackRate = {value:o.playbackRate}
      this.entry = {name:o.buffer.name, at:-1, rate:o.playbackRate}
    }
    start(t:number) { this.entry.at = t; started.push(this.entry) }
    stop(t:number) { this.entry.stop = t }
  }
  class Gain extends Node { gain = {setTargetAtTime() {}, cancelScheduledValues() {}} }
  const globals = {AudioBufferSourceNode:Source, GainNode:Gain, BiquadFilterNode:Node, StereoPannerNode:Node}
  const saved = Object.entries(globals).map(([k, v]) => {
    const old = Object.getOwnPropertyDescriptor(globalThis, k)
    Object.defineProperty(globalThis, k, {value:v, configurable:true})
    return () => old ? Object.defineProperty(globalThis, k, old) : Reflect.deleteProperty(globalThis, k)
  })
  const kit = new ImpactKit({sampleRate:48000} as BaseAudioContext, 1, voices)
  const buffers = (kit as unknown as {buffers:Map<string, unknown[]>}).buffers
  const bake = () => {
    for (const name of layerNames) buffers.set(name, Array.from({length:layerTakes}, (_, i) => ({name:name + ':' + i, duration:1})))
    buffers.set('whoosh-loop', [{name:'loop:0', duration:5.6}, {name:'loop:1', duration:5.6}])
  }
  return {kit, started, buffers, bake, restore:() => saved.forEach(f => f())}
}

test('the kit plays nothing before its bake and never the same take of a layer twice running', t => {
  const {kit, started, buffers, bake, restore} = kitRig()
  t.after(restore)
  const out = {} as AudioNode
  assert.equal(kit.play(out, 0, 'boom-large', 1), false, 'not baked yet')
  buffers.set('punch', [{name:'punch:0', duration:1}])
  assert.equal(kit.has('boom-large'), false, 'one layer is not a boom')
  bake()
  assert.equal(kit.play(out, 0, 'boom-large', 0), false, 'zero gain')
  for (let i = 0; i < 40; i++) assert.ok(kit.play(out, i * 10, 'crash-heavy', 1))
  const takes = new Map<string, string>()
  for (const {name, rate} of started) {
    const [layer, take] = name.split(':')
    assert.notEqual(takes.get(layer), take, layer)
    takes.set(layer, take)
    assert.ok(rate > .8 && rate < 1.2)
  }
  assert.ok(new Set(started.map(s => s.name)).size > 25, 'forty crashes use most of the takes')
})

test('a pile-up steals the hit nearest its end, and a pause stops them all', t => {
  const {kit, started, bake, restore} = kitRig(3)
  t.after(restore)
  bake()
  const out = {} as AudioNode
  assert.ok(kit.play(out, 100, 'whoosh-loop', 1))
  const whoosh = started.length
  // What comes within .3 s of a blow as hard is the same blow.
  for (const at of [100.1, 100.35, 100.5, 100.9]) assert.ok(kit.play(out, at, 'crash-light', 1))
  assert.ok(!started.some(s => s.at >= 100.35 && s.at < 100.5), 'one blow')
  const stolen = started.filter(s => s.stop !== undefined)
  assert.ok(stolen.length > 1 && stolen.every(s => s.at >= 100.1 && s.at < 100.45), 'every layer of the first crash goes')
  assert.ok(started.slice(0, whoosh).every(s => s.stop === undefined), 'the loop outlives it')
  kit.silence(101)
  assert.ok(started.every(s => s.stop !== undefined), 'pause stops every sounding impact')
})

test('a live room takes the place of the drawn valley tail', t => {
  const {kit, started, bake, restore} = kitRig()
  t.after(restore)
  bake()
  kit.play({} as AudioNode, 0, 'boom-large', 1)
  assert.ok(started.some(s => s.name.startsWith('slopes')))
  started.length = 0
  kit.room = {} as AudioNode
  kit.play({} as AudioNode, 9, 'boom-large', 1)
  assert.ok(started.length > 4 && !started.some(s => s.name.startsWith('slopes')))
})

test('every layer is clean: finite, full scale, no click at either end, and its takes differ', () => {
  let bytes = 0
  for (const name of layerNames) {
    const takes = Array.from({length:layerTakes}, (_, i) => drawLayer(name, i))
    for (const d of takes) {
      bytes += d.length * 4
      let peak = 0
      for (const v of d) { assert.ok(Number.isFinite(v), name); peak = Math.max(peak, Math.abs(v)) }
      assert.ok(peak > .99 && peak < 1.0001, name)
      assert.ok(d[0] === 0 && Math.abs(d[d.length - 1]) < .002, name + ' ends in silence')
    }
    assert.deepEqual(drawLayer(name, 0), takes[0], 'the same seed draws the same take')
    assert.notDeepEqual(takes[0], takes[1], name)
    assert.ok(layerRate(name) >= 16000)
  }
  assert.ok(bytes < 48e6, 'the whole kit stays under 48 MB, is ' + bytes)
})

test('every hit has weight under it and a body above it, and a harder one has more layers', () => {
  const share = (x:Float32Array, rate:number, hz:number) => {
    // Energy under hz, by a one-pole filter run twice.
    const k = 1 - Math.exp(-2 * Math.PI * hz / rate)
    let a = 0, b = 0, under = 0, all = 0
    for (const v of x) { a += k * (v - a); b += k * (a - b); under += b * b; all += v * v }
    return under / all
  }
  for (const name of recipeNames) {
    const {left, rate} = mixImpact(name, .9, new Deal(rng(3)), 24000)
    const low = share(left, rate, 110)
    assert.ok(low > .12 && low < .93, name + ' ' + low.toFixed(2))
    assert.ok(partsOf(name, 1).length >= partsOf(name, .2).length && partsOf(name, .2).length >= 3, name)
  }
})

test('big hits carry bass below 80 Hz as well as detail for small speakers', () => {
  for (const name of ['boom-large', 'crash-heavy', 'landing-gravel'] as const) {
    const deal = new Deal(rng(3))
    for (let i = 0; i < layerTakes; i++) {
      const hit = mixImpact(name, .9, deal, 24000)
      const power = psd(mono(hit), 4096), total = band(power, hit.rate, 15, 12000)
      const bass = band(power, hit.rate, 30, 80) / total
      const detail = band(power, hit.rate, 180, 12000) / total
      assert.ok(bass > .12 && detail > .08, `${name} take ${i} bass ${bass}, detail ${detail}`)
    }
  }
})

test('broken wood and plastic have a sharp edge that bubbles lack', () => {
  for (const name of ['plastic', 'splinters', 'droplets'] as const) {
    const rate = layerRate(name)
    for (let i = 0; i < layerTakes; i++) {
      const power = psd(drawLayer(name, i), 2048)
      const edge = band(power, rate, 3600, 16000) / band(power, rate, 60, rate / 2)
      assert.ok(name === 'droplets' ? edge < .05 : edge > .2, `${name} take ${i} edge ${edge}`)
    }
  }
})

test('a set-piece whoosh stretches with the time inside but never far', () => {
  for (const seconds of [0, .2, 1, 3.6, 9, NaN]) {
    const v = setPieceVoice('loop', seconds, 1)
    assert.ok(v.rate >= .75 && v.rate <= 1.3, String(seconds))
  }
  assert.equal(setPieceVoice('loop', 3.6, 1).rate, 1)
  assert.equal(setPieceVoice('jump', 1, .5).bake, 'whoosh-jump')
  assert.ok(setPieceVoice('loop', 3.6, 0).duckDb === 0)
})
