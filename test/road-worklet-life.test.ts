import assert from 'node:assert/strict'
import test from 'node:test'
import { engineSpecs, engineVoices } from '../src/engine-specs'
import { groundSpec } from '../src/ground-specs'

interface Processor {
  process(inputs: never[], outputs: Float32Array[][], params: Record<string, Float32Array>): boolean
}
interface Registration {
  new (options: {processorOptions: unknown}): Processor
  parameterDescriptors: {name: string, defaultValue: number}[]
}

test('race worklets keep their sound on pause and let go of it on exit', async t => {
  // Keep the actual registered wrappers alive, as a browser can do after process returns false.
  const processors = new Map<string, Registration>()
  const host = {AudioWorkletProcessor: class {}, sampleRate: 48000,
    registerProcessor: (name: string, type: Registration) => processors.set(name, type)}
  for (const [key, value] of Object.entries(host)) {
    const saved = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, {value, configurable: true})
    t.after(() => { if (saved) Object.defineProperty(globalThis, key, saved); else Reflect.deleteProperty(globalThis, key) })
  }
  await import('../src/engine-core-worklet.js')
  await import('../src/ground-worklet.js')

  const options = {
    'sandur-engine-core': engineSpecs.cx30,
    'sandur-engine-pack': engineVoices.map(id => engineSpecs[id]),
    'sandur-ground': {...groundSpec, seed: 37},
  }
  for (const [name, processorOptions] of Object.entries(options)) await t.test(name, () => {
    const Type = processors.get(name)!
    const held = new Type({processorOptions}), continuous = new Type({processorOptions})
    const driven: Record<string, number> = {rpm: 5400, pedal: .9, car0: 0, rpm0: 5200, pedal0: .8, speed: 32, left: 1, right: 1}
    const params = Object.fromEntries(Type.parameterDescriptors.map(p => [p.name, new Float32Array([driven[p.name] ?? p.defaultValue])]))
    function block(processor: Processor, on: number) {
      params.on[0] = on
      const out = [[new Float32Array(128), new Float32Array(128)]]
      if (name === 'sandur-engine-pack') out.push([new Float32Array(128)])
      assert.equal(processor.process([], out, params), on >= 0)
      if (on <= 0) for (const channel of out.flat()) assert.ok(channel.every(v => v === 0))
      return out
    }
    for (let i = 0; i < 24; i++) assert.deepEqual(block(held, 1), block(continuous, 1))
    block(held, 0)
    const resumed = block(held, 1)
    assert.ok(resumed[0][0].some(v => v !== 0))
    assert.deepEqual(resumed, block(continuous, 1))
    block(held, -1)
    // The host stub has no fields. All buffers and synthesis objects belong to the wrapper.
    const retained = Object.entries(held).filter(([, v]) => v != null && typeof v === 'object').map(([k]) => k)
    assert.deepEqual(retained, [])
  })
})
