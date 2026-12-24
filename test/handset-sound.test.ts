import assert from 'node:assert/strict'
import { test } from 'node:test'
import { handsetClip } from '../src/handset-sound'
import { storyBook } from '../src/story-book'
import { StoryPlay } from '../src/story-play'
import { StoryVoice } from '../src/story-voice'

const flush = () => new Promise<void>(resolve => setImmediate(resolve))
function createBuffer(_channels: number, length: number, sampleRate: number) {
  const pcm = new Float32Array(length)
  return { length, sampleRate, duration: length / sampleRate, getChannelData: () => pcm } as unknown as AudioBuffer
}

test('key, crackle and squelch are bounded, intermittent and leave the original recording untouched', () => {
  for (const rate of [24000, 44100, 48000, 96000]) {
    const dry = createBuffer(1, rate * 4, rate)
    const clip = () => handsetClip({ createBuffer } as BaseAudioContext, dry)
    const wet = clip()
    const pcm = wet.getChannelData(0)
    assert.equal(wet.duration, dry.duration)
    assert.deepEqual(pcm, clip().getChannelData(0))
    assert(dry.getChannelData(0).every(x => x === 0))
    assert(pcm.every(x => Math.abs(x) < .4))
    const rms = (samples: Float32Array) => Math.sqrt(samples.reduce((sum, x) => sum + x*x, 0) / samples.length)
    const middle = pcm.subarray(rate * .2, -rate * .2)
    assert(rms(pcm.subarray(0, rate * .1)) > .02)
    assert(rms(pcm.subarray(-rate * .12)) > .02)
    assert(rms(middle) > .001 && rms(middle) < .01)
    assert(middle.filter(x => x === 0).length > middle.length * .65)
    assert(middle.some(x => Math.abs(x) > .035))
  }
})

class Node {
  output?: unknown
  connect(output: unknown) { this.output = output }
  disconnect() { this.output = undefined }
}

class Source extends Node {
  buffer?: AudioBuffer
  onended?: () => void
  offset?: number
  stopped = false
  start(_when: number, offset: number) { this.offset = offset }
  stop() { this.stopped = true }
}

class Filter extends Node {
  type = ''
  frequency = { value: 0 }
  Q = { value: 0 }
}

function setup() {
  const sources: Source[] = []
  const filters: Filter[] = []
  const output = {} as AudioNode
  const dry = createBuffer(1, 96000, 24000)
  const ctx = {
    state: 'running', currentTime: 10, sampleRate: 24000, createBuffer,
    createBufferSource() { const s = new Source(); sources.push(s); return s },
    createBiquadFilter() { const f = new Filter(); filters.push(f); return f },
  }
  const duck: boolean[] = []
  const voice = new StoryVoice(ctx as unknown as AudioContext, output, x => duck.push(x), async () => dry)
  voice.enable(true)
  return { sources, filters, ctx, output, dry, voice, duck }
}

test('only a new cue can change the channel, including while loading or after a natural end', async () => {
  const { sources, filters, ctx, output, dry, voice, duck } = setup()
  const play = new StoryPlay(storyBook[0], false)
  let ended = 0
  const done = () => ended++
  voice.line(play, done, true)
  assert(!voice.transmitting)
  voice.line(play, done, false)
  await flush()
  assert(voice.transmitting)
  assert.deepEqual(filters.map(f => [f.type, f.frequency.value]), [['highpass', 235], ['lowpass', 3950]])
  assert.equal(sources[0].output, filters[0])
  assert.equal(filters[0].output, filters[1])
  assert.equal(filters[1].output, output)
  assert.notEqual(sources[0].buffer, dry)
  ctx.state = 'suspended'
  assert(!voice.transmitting)
  ctx.state = 'running'
  ctx.currentTime += .75
  const late = sources[0].onended!
  voice.enable(false)
  assert(!voice.transmitting)
  assert(sources[0].stopped && !sources[0].output && filters.every(f => !f.output))
  voice.enable(true)
  late()
  assert(voice.transmitting)
  assert.equal(ended, 0)
  assert.equal(sources[1].buffer, sources[0].buffer)
  assert.equal(sources[1].offset, .75)
  ctx.currentTime += 3.25
  assert(!voice.transmitting)
  sources[1].onended!()
  assert(!voice.transmitting)
  assert(filters.every(f => !f.output))
  voice.line(play, done, false)
  await flush()
  assert.equal(ended, 1)
  assert.equal(sources.length, 2)
  play.advance()
  voice.line(play)
  await flush()
  voice.line(play, done, true)
  assert(!voice.transmitting)
  assert.equal(sources.length, 3)
  assert.equal(sources[2].buffer, dry)
  assert.equal(sources[2].output, output)
  voice.clear()
  assert.deepEqual(duck, [true, false, true, false, true, false])
})

test('skipping a remote host cancels all sound, leaving cached local speech and map pins dry', async t => {
  const { voice, sources, filters, dry } = setup()
  t.mock.timers.enable({ apis: ['setTimeout'] })
  voice.host('heli', 0, undefined, true)
  voice.clear()
  await flush()
  assert.equal(sources.length, 0)
  voice.host('heli', 0, () => assert.fail('aborted host'), true)
  await flush()
  assert(voice.transmitting)
  const late = sources[0].onended!
  voice.host()
  assert(!voice.transmitting && sources[0].stopped && filters.every(f => !f.output))
  voice.host('heli')
  await flush()
  late()
  assert(!voice.transmitting)
  assert.equal(sources[1].buffer, dry)
  voice.pin('heli')
  t.mock.timers.tick(300)
  await flush()
  assert(!voice.transmitting)
  assert.equal(sources[2].buffer, dry)
  assert.equal(filters.length, 2)
})

test('a transport-only context can still play a radio line without processing', async () => {
  const source = new Source()
  const ctx = { currentTime: 0, createBufferSource: () => source }
  const dry = { duration: 4 } as AudioBuffer
  const out = {} as AudioNode
  const voice = new StoryVoice(ctx as unknown as AudioContext, out, () => {}, async () => dry)
  voice.host('plane', 0, undefined, true)
  await flush()
  assert(!voice.transmitting)
  voice.enable(true)
  assert.equal(source.output, out)
  assert.equal(source.buffer, dry)
  assert(voice.transmitting)
  source.onended!()
  assert(!voice.transmitting)
})

test('Bettý calls on the final leg, speaks in person by the star, then hands over to the radio', async () => {
  const {voice,sources,dry}=setup()
  voice.activity('christmas','drive',3,true)
  await flush()
  assert(voice.transmitting)
  assert.equal(sources[0].buffer?.duration,dry.duration)
  voice.activity('christmas','game',3,false)
  assert(sources[0].stopped && !voice.transmitting)
  voice.activity('christmas','finale',0,false)
  await flush()
  assert.equal(sources[1].buffer,dry)
  voice.activity('christmas','finale',1,true)
  assert(sources[1].stopped)
  await flush()
  assert(voice.transmitting)
  assert.equal(sources[2].buffer?.duration,dry.duration)
})

test('an unavailable drive recording produces one burst, never a late burst after skipping', async () => {
  const {ctx,output,sources}=setup()
  const voice=new StoryVoice(ctx as unknown as AudioContext,output,()=>{},async()=>{throw Error('missing')})
  voice.enable(true)
  const call=()=>voice.activity('christmas','drive',3,true)
  call()
  voice.clear()
  await flush()
  assert.equal(sources.length,0)
  call()
  await flush()
  assert.equal(sources[0].buffer?.duration,.35)
  sources[0].onended!()
  call()
  await flush()
  assert.equal(sources.length,1)
})

test('unvoiced calls chirp once per stop and release the receiver when the caption closes', () => {
  const {voice, sources, filters} = setup()
  voice.signal('christmas','drive',1)
  assert(voice.transmitting)
  assert.equal(sources[0].buffer?.duration,.35)
  assert(sources[0].buffer?.getChannelData(0).some(x => Math.abs(x)>.01))
  sources[0].onended!()
  assert(!voice.transmitting)
  voice.signal('christmas','drive',1)
  assert.equal(sources.length,1)
  voice.signal('christmas','drive',2)
  assert(voice.transmitting)
  voice.host()
  assert(!voice.transmitting)
  assert.equal(sources.length,2)
  assert(sources[1].stopped && filters.every(f => !f.output))
})
