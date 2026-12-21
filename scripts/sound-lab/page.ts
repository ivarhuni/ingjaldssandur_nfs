// The browser half of scripts/sound-lab/graph.ts. It is bundled with every file in scenes/.
import { limiterTap, over3dB } from './reduction'
import { Studio, Soundtrack } from 'lab:mixer'
import { freshFaders, type Kernels, type Kit, type Loose, type Scene } from './scene'

const scenes = new Map<string, Scene>(), kernels = new Map<string, Kernels[string]>()
export function add(list: Record<string, Scene> = {}, machines: Kernels = {}) {
  for (const [name, scene] of Object.entries(list)) {
    if (scenes.has(name)) throw new Error('two scenes are called ' + name)
    scenes.set(name, scene)
  }
  for (const [name, kernel] of Object.entries(machines)) kernels.set(name, kernel)
}

const page = globalThis as Loose
// What a sound costs: nodes made and parameter events written.
const tally = {nodes: 0, events: 0, byType: {} as Record<string, number>}
const count = (name: string) => { tally.nodes++; tally.byType[name] = (tally.byType[name] ?? 0) + 1 }
for (const name of Object.keys(Object.getOwnPropertyDescriptors(globalThis)).filter(n => /^[A-Z].*Node$/.test(n) && n !== 'AudioNode' && n !== 'Node')) {
  const original = page[name]
  if (typeof original !== 'function' || !(original.prototype instanceof AudioNode)) continue
  page[name] = new Proxy(original, {construct(target, args, self) {
    count(name)
    const node: AudioNode = Reflect.construct(target, args, self === page[name] ? target : self)
    meet(node, name, args.slice(1))
    return node
  }})
}
const makers = BaseAudioContext.prototype as Loose
for (const name of Object.getOwnPropertyNames(makers).filter(n => /^create/.test(n) && n !== 'createBuffer' && n !== 'createPeriodicWave')) {
  const original = makers[name]
  makers[name] = function (...args: unknown[]) {
    const node = original.apply(this, args)
    if (node instanceof AudioNode) { count(name.slice(6) + 'Node'); meet(node, name.slice(6) + 'Node', args) }
    return node
  }
}
const params = AudioParam.prototype as Loose
for (const name of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'setValueCurveAtTime']) {
  const original = params[name]
  params[name] = function (...args: unknown[]) { tally.events++; return original.apply(this, args) }
}

// Everything the game hands the audio engine, in order: nodes and their
// options, wires, starts, property changes and parameter events, folded into
// one number. Chromium adds a node's inputs in the order of their addresses,
// so two renders of one graph differ in the last bits. Two traces do not.
const trace = {on: false, ctx: undefined as unknown, steps: 0, a: 0, b: 0}
const ids = new WeakMap<object, string>(), prints = new WeakMap<object, string>()
let nextId = 0
function fold(text: string) {
  trace.steps++
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    trace.a = Math.imul(trace.a ^ c, 2654435761); trace.b = Math.imul(trace.b ^ c, 1597334677)
    trace.a ^= trace.b >>> 13; trace.b ^= trace.a >>> 16
  }
}
function print(v: unknown): string {
  if (typeof v !== 'object' || !v) return String(v)
  const known = ids.get(v) ?? prints.get(v)
  if (known) return known
  let text: string
  if (v instanceof AudioBuffer) {
    // A baked buffer carries the same rounding, so compare its energy.
    let sum = 0
    for (let c = 0; c < v.numberOfChannels; c++) for (const x of v.getChannelData(c)) sum += x * x
    text = 'buffer ' + [v.numberOfChannels, v.length, v.sampleRate, sum.toPrecision(4)].join(' ')
  } else if (v instanceof BaseAudioContext) return 'ctx'
  else if (ArrayBuffer.isView(v)) text = '[' + (v as Float32Array).join() + ']'
  else return '{' + Object.entries(v).map(([k, x]) => k + ':' + print(x)).join() + '}'
  prints.set(v, text)
  return text
}
function meet(node: Loose, name: string, options: unknown) {
  if (!trace.on || node.context !== trace.ctx || ids.has(node)) return
  const id = name + nextId++
  ids.set(node, id)
  for (const key in node) if (node[key] instanceof AudioParam) ids.set(node[key], id + '.' + key)
  node.parameters?.forEach((p: AudioParam, key: string) => ids.set(p, id + '.' + key))
  fold('new ' + id + print(options))
}
function watch(proto: Loose, names: readonly string[]) {
  for (const name of names) {
    const own = Object.getOwnPropertyDescriptor(proto, name)
    if (!own) continue
    if (typeof own.value === 'function') proto[name] = function (...args: unknown[]) {
      if (trace.on && ids.has(this)) fold(ids.get(this) + '.' + name + '(' + args.map(print).join() + ')')
      return own.value.apply(this, args)
    }
    else if (own.set) Object.defineProperty(proto, name, {...own, set(v) {
      if (trace.on && ids.has(this)) fold(ids.get(this) + '.' + name + '=' + print(v))
      own.set!.call(this, v)
    }})
  }
}
for (const name of Object.getOwnPropertyNames(globalThis)) {
  const type = page[name]
  if (typeof type !== 'function' || !type.prototype || !(type.prototype === AudioNode.prototype || type.prototype instanceof AudioNode)) continue
  watch(type.prototype, Object.getOwnPropertyNames(type.prototype).filter(n => n !== 'constructor' && !n.startsWith('on')))
}
watch(AudioParam.prototype, ['value', 'setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime',
  'setValueCurveAtTime', 'cancelScheduledValues', 'cancelAndHoldAtTime'])

const rate = 48000, quantum = 128
const hash = (text: string) => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0 }

async function render(name: string, scene: Scene, take: number, traced = false) {
  const whole = scene.seconds * (scene.strip ? scene.takes ?? 1 : 1)
  const ctx = new OfflineAudioContext(scene.meterLimiter ? 4 : 2, Math.round(whole * rate), rate)
  if (scene.meterLimiter) ctx.destination.channelInterpretation = 'discrete'
  nextId = 0
  Object.assign(trace, {on: traced, ctx, steps: 0, a: 1, b: 2})
  const saved = {random: Math.random, setTimeout: page.setTimeout, clearTimeout: page.clearTimeout, setInterval: page.setInterval, clearInterval: page.clearInterval}
  let seed = hash(name) + take * 7919 >>> 0
  Math.random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  // Timers run on the audio clock, so a fade that disconnects itself two
  // seconds later does so two seconds later in the recording.
  type Timer = {at: number; every?: number; call: () => void}
  const timers = new Map<number, Timer>()
  let ids = 1
  let started = false
  const later = (call: () => void, ms = 0, every?: number) => {
    // While the mixer is being built, a zero timeout only yields, as between two bakes.
    if (!started && !ms && every === undefined) return saved.setTimeout.call(page, call, 0)
    timers.set(ids, {at: ctx.currentTime + ms / 1000, every, call})
    return ids++
  }
  const steps: ((t: number, frame: number) => void | Promise<void>)[] = []
  let spent = 0, failure: unknown
  const first = {ms: 0, nodes: 0, events: 0}
  const kit: Kit = {
    ctx: ctx as unknown as AudioContext, rate, take,
    run: step => { steps.push(step) },
    async game({master = freshFaders.master, music = freshFaders.music, sfx = freshFaders.sfx, scene: mode = 'race', worklet = true} = {}) {
      const game: Loose = new Soundtrack()
      game.mode(mode)
      const studio = game.studio = new Studio(ctx)
      if (await studio.limiter === false) throw new Error("master limiter did not load")
      if (scene.meterLimiter) {
        const meter = ctx.createChannelMerger(4)
        meter.connect(ctx.destination)
        limiterTap(studio.master, meter, 2)
      }
      if (!worklet) studio.combustion = studio.ground = Promise.resolve(false)
      else if (!await studio.combustion || await studio.ground === false) throw new Error('a worklet did not load')
      if (!await studio.impacts.ready) throw new Error('the impact kit did not bake')
      // The item strips, as behind the loading screen. Older commits have none.
      studio.items?.finish()
      game.settings(master, music, sfx)
      return game
    },
    solo(game, node) {
      const {studio} = game
      studio.master.disconnect()
      const level = new GainNode(ctx, {gain: game.master * game.sfx})
      node.connect(level).connect(ctx.destination)
    },
  }
  try {
    Object.assign(page, {
      setTimeout: later, clearTimeout: (id: number) => timers.delete(id),
      setInterval: (call: () => void, ms = 0) => later(call, ms, ms / 1000), clearInterval: (id: number) => timers.delete(id),
    })
    await scene.play(kit)
    started = true
    const frames = Math.floor(whole * 60)
    const standing = {at: {} as Record<string, number>, nodes: 0, events: 0}
    const frame = async (i: number) => {
      const from = performance.now(), t = ctx.currentTime
      for (const [id, timer] of [...timers]) if (timer.at <= t + 1e-9) {
        if (timer.every) while (timer.at <= t) timer.at += timer.every
        else timers.delete(id)
        timer.call()
      }
      for (const step of steps) await step(t, i)
      // Let promises settle, such as the one that hands over the worklet.
      for (let k = 0; k < 4; k++) await Promise.resolve()
      if (i === 30) Object.assign(standing, {nodes: tally.nodes, events: tally.events})
      const elapsed = performance.now() - from
      spent += elapsed
      if (i === 0) Object.assign(first, {ms: elapsed, nodes: tally.nodes, events: tally.events})
    }
    const pause = (i: number) => {
      const at = Math.ceil(i / 60 * rate / quantum) * quantum / rate
      if (i >= frames || at * rate >= ctx.length) return
      void ctx.suspend(at).then(() => frame(i)).catch(e => { failure ??= e }).then(() => { pause(i + 1); return ctx.resume() })
    }
    tally.nodes = tally.events = 0; tally.byType = {}
    pause(0)
    const from = performance.now(), sound = await ctx.startRendering(), ms = performance.now() - from
    if (failure) throw failure
    return {left: sound.getChannelData(0), right: sound.getChannelData(1), ms, main: spent, first,
      trace: {steps: trace.steps, print: (trace.a >>> 0).toString(16) + (trace.b >>> 0).toString(16)},
      cost: {nodes: tally.nodes, events: tally.events, seconds: whole, byType: tally.byType, after: standing,
        ...(scene.meterLimiter ? {reduction: over3dB([0, 1, 2, 3].map(i => sound.getChannelData(i)), rate)} : {})}}
  } finally {
    trace.on = false
    Math.random = saved.random
    Object.assign(page, {setTimeout: saved.setTimeout, clearTimeout: saved.clearTimeout, setInterval: saved.setInterval, clearInterval: saved.clearInterval})
  }
}

function pack(samples: Float32Array) {
  const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength)
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}

page.lab = {
  list: () => [...scenes].map(([name, s]) => ({name, seconds: s.seconds, takes: s.takes ?? 1, strip: !!s.strip, expect: s.expect, surface: s.surface})),
  kernels: () => [...kernels.keys()],
  async render(name: string, take: number, traced: boolean) {
    const {left, right, ...rest} = await render(name, scenes.get(name)!, take, traced)
    return {left: pack(left), right: pack(right), ...rest}
  },
  // Milliseconds for the whole render and for the game code inside it.
  async time(name: string) { const {ms, main, first, cost} = await render(name, scenes.get(name)!, 0); return {ms, main, first, cost} },
  async idle(seconds: number) { return (await render('idle', {seconds, play: () => {}}, 0)).ms },
  kernel(name: string, seconds: number) {
    const run = kernels.get(name)!(rate), left = new Float32Array(quantum), right = new Float32Array(quantum)
    const blocks = Math.round(seconds * rate / quantum)
    const from = performance.now()
    for (let i = 0; i < blocks; i++) run(left, right)
    return (performance.now() - from) * 1e6 / (blocks * quantum)
  },
}
