// Just enough Web Audio for game code to run in Node. Every parameter keeps the
// last value it was sent to, and every node knows what it is connected to.
import type { TestContext } from 'node:test'

export class FakeParam {
  events = 0
  constructor(public value: number) {}
  setTargetAtTime(to: number) { this.value = to; this.events++; return this }
  setValueAtTime(to: number) { this.value = to; this.events++; return this }
  linearRampToValueAtTime(to: number) { this.value = to; this.events++; return this }
  exponentialRampToValueAtTime(to: number) { this.value = to; this.events++; return this }
  cancelScheduledValues() { return this }
  cancelAndHoldAtTime() { return this }
}
export class FakeNode {
  readonly to = new Set<FakeNode>()
  readonly buffer?: FakeBuffer
  readonly loop: boolean
  running = false
  startedAt?: number
  readonly gain: FakeParam
  readonly pan: FakeParam
  readonly frequency: FakeParam
  readonly playbackRate: FakeParam
  readonly delayTime = new FakeParam(0)
  constructor(readonly ctx: FakeContext, options: {gain?: number; pan?: number; frequency?: number; playbackRate?: number; buffer?: FakeBuffer; loop?: boolean} = {}) {
    this.gain = new FakeParam(options.gain ?? 1)
    this.pan = new FakeParam(options.pan ?? 0)
    this.frequency = new FakeParam(options.frequency ?? 350)
    this.playbackRate = new FakeParam(options.playbackRate ?? 1)
    this.buffer = options.buffer
    this.loop = !!options.loop
    ctx.nodes.push(this)
  }
  connect(node: FakeNode) { this.to.add(node); return node }
  disconnect(node?: FakeNode) { if (node) this.to.delete(node); else this.to.clear() }
  // A sound that does not loop ends by itself.
  start(at = 0) {
    this.running = true
    this.startedAt = at
    if (this.buffer && !this.loop) this.ctx.stops.push({at: Math.max(at, this.ctx.currentTime) + this.buffer.duration / this.playbackRate.value, node: this})
  }
  stop(at = 0) { if (at <= this.ctx.currentTime) this.running = false; else this.ctx.stops.push({at, node: this}) }
}
export class FakeBuffer {
  readonly length: number
  readonly sampleRate: number
  readonly numberOfChannels: number
  private readonly data: Float32Array[]
  constructor({length, sampleRate, numberOfChannels = 1}: {length: number; sampleRate: number; numberOfChannels?: number}) {
    this.length = length
    this.sampleRate = sampleRate
    this.numberOfChannels = numberOfChannels
    this.data = Array.from({length: numberOfChannels}, () => new Float32Array(length))
  }
  get duration() { return this.length / this.sampleRate }
  getChannelData(i: number) { return this.data[i] }
  copyToChannel(x: Float32Array, i: number) { this.data[i].set(x) }
}
export class FakeContext {
  readonly sampleRate = 8000
  readonly nodes: FakeNode[] = []
  readonly stops: {at: number; node: FakeNode}[] = []
  private clock = 0
  get currentTime() { return this.clock }
  set currentTime(t) {
    this.clock = t
    for (const {at, node} of this.stops) if (at <= t) node.running = false
  }
  createBuffer(numberOfChannels: number, length: number, sampleRate: number) { return new FakeBuffer({numberOfChannels, length, sampleRate}) }
}

// Puts the fakes where the browser has the real ones, until the test ends.
export function fakeAudio(t: TestContext) {
  const names = ['GainNode', 'BiquadFilterNode', 'StereoPannerNode', 'AudioBufferSourceNode', 'DelayNode', 'ConvolverNode', 'AudioBuffer']
  for (const name of names) {
    const saved = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, {value: name === 'AudioBuffer' ? FakeBuffer : class extends FakeNode {}, configurable: true})
    t.after(() => saved ? Object.defineProperty(globalThis, name, saved) : Reflect.deleteProperty(globalThis, name))
  }
  const ctx = new FakeContext()
  return {ctx, audio: ctx as unknown as AudioContext, node: () => new FakeNode(ctx)}
}
export const asNode = (node: FakeNode) => node as unknown as GainNode
