import assert from 'node:assert/strict'
import test from 'node:test'
import { bakeNames, ImpactKit, impactVoice, setPieceVoice } from '../src/impact-kit'
import { db } from '../src/mix-bus'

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

test('distance darkens and lowers an impact; a warning outranks it', () => {
  const near = impactVoice('boom', 1), far = impactVoice('boom', 1, {distance:50})
  assert.equal(near.cutoff, undefined)
  assert.ok(far.cutoff! < 8000 && far.gain < near.gain && far.duckDb < near.duckDb)
  const warned = impactVoice('boom', 1, {}, 'gravel', true)
  assert.ok(Math.abs(warned.gain / near.gain - db(-6)) < 1e-9)
})

test('bad input stays finite and in range; no intensity is silent', () => {
  for (const bad of [NaN, -1, 5, Infinity, 0]) {
    const v = impactVoice('crash', bad, {pan:bad, distance:-3})
    for (const n of [v.gain, v.pan, v.duckDb, v.hold, v.release]) assert.ok(Number.isFinite(n))
    assert.ok(v.gain >= 0 && v.gain <= 1 && Math.abs(v.pan) <= 1 && v.cutoff === undefined)
    if (!(bad > 0)) assert.ok(v.gain === 0 && v.duckDb === 0, String(bad))
  }
})

// A fake context: records sources, their stops and their gain fades.
function kitRig(voices = 3) {
  const started:{name:string, at:number, stop?:number, fade?:number}[] = []
  class Node { connect(n:unknown) { return n } }
  class Source extends Node {
    playbackRate = {value:1}
    entry:{name:string, at:number, stop?:number, fade?:number}
    constructor(_c:unknown, o:{buffer:{name:string}, playbackRate:number}) {
      super(); this.playbackRate.value = o.playbackRate
      this.entry = {name:o.buffer.name, at:-1}
    }
    start(t:number) { this.entry.at = t; started.push(this.entry); current = this.entry }
    stop(t:number) { this.entry.stop = t }
  }
  let current:{fade?:number}|undefined
  class Gain extends Node {
    owner = current
    gain = {setTargetAtTime:(v:number, t:number) => { if (v === 0) (this.owner ?? {}).fade = t }, cancelScheduledValues() {}}
  }
  const globals = {AudioBufferSourceNode:Source, GainNode:Gain, BiquadFilterNode:Node, StereoPannerNode:Node}
  const saved = Object.entries(globals).map(([k, v]) => {
    const old = Object.getOwnPropertyDescriptor(globalThis, k)
    Object.defineProperty(globalThis, k, {value:v, configurable:true})
    return () => old ? Object.defineProperty(globalThis, k, old) : Reflect.deleteProperty(globalThis, k)
  })
  const kit = new ImpactKit({sampleRate:48000} as BaseAudioContext, 1, voices)
  const buffers = (kit as unknown as {buffers:Map<string, unknown[]>}).buffers
  const buffer = (name:string, duration:number) => ({name, duration})
  return {kit, started, buffers, buffer, restore:() => saved.forEach(f => f())}
}

test('the kit plays nothing before its bake, rotates variants and steals the voice nearest its end', t => {
  const {kit, started, buffers, buffer, restore} = kitRig(3)
  t.after(restore)
  const out = {} as AudioNode
  assert.equal(kit.play(out, 0, 'boom-large', 1), false, 'not baked yet')
  buffers.set('boom-large', [buffer('boomA', 4), buffer('boomB', 4)])
  buffers.set('crash-light', [buffer('crash', 1)])
  buffers.set('whoosh-loop', [buffer('loop', 5.6)])
  assert.equal(kit.play(out, 0, 'boom-large', 0), false, 'zero gain')
  for (let i = 0; i < 6; i++) assert.ok(kit.play(out, i * 10, 'boom-large', 1))
  const names = started.map(s => s.name)
  for (let i = 1; i < names.length; i++) assert.notEqual(names[i], names[i - 1], 'never the same variant twice')
  started.length = 0
  assert.ok(kit.play(out, 100, 'whoosh-loop', 1))
  assert.ok(kit.play(out, 100.1, 'boom-large', 1))
  assert.ok(kit.play(out, 100.2, 'crash-light', 1))
  assert.ok(kit.play(out, 100.3, 'crash-light', 1))
  // Four voices, three allowed: the crash ending first (100.2 + 1 s) goes, not the loop.
  const stolen = started.filter(s => s.stop !== undefined)
  assert.equal(stolen.length, 1)
  assert.equal(stolen[0].at, 100.2)
  kit.silence(101)
  assert.ok(started.every(s => s.stop !== undefined), 'pause stops every sounding impact')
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
