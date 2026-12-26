import { Soundtrack } from '../src/audio'

// Says yes to everything a sound asks of the studio, and does nothing.
export const nothing: unknown = new Proxy(() => {}, {get: (_, key) => key === Symbol.toPrimitive ? () => 0 : key === 'then' ? undefined : nothing, set: () => true, apply: () => nothing})

// A game with its sound on, and a list of everything that sounds in it.
export function game() {
  type Source = {loop: boolean, buffer?: {duration: number}, end: number, onended?: () => void}
  const live = new Set<Source>()
  // A level is at once where it is told to go.
  const param = (value = 0) => { const p = {value, to(v: number) { p.value = v }, setTargetAtTime: (v: number) => p.to(v), setValueAtTime: (v: number) => p.to(v), linearRampToValueAtTime: (v: number) => p.to(v), cancelScheduledValues() {}}; return p }
  const node = () => ({connect: (to: unknown) => to, disconnect() {}, gain: param(1), pan: param(), frequency: param(), Q: param()})
  const ctx = {currentTime: 1, sampleRate: 48000, createGain: node, createStereoPanner: node, createBiquadFilter: node,
    createBuffer: (_: number, length: number, rate: number) => ({duration: length / rate, getChannelData: () => new Float32Array(length)}),
    createBufferSource() {
      const source: Source = {loop: false, end: Infinity}
      return Object.assign(source, {connect: (to: unknown) => to, disconnect() {},
        start: () => { live.add(source); if (!source.loop) source.end = ctx.currentTime + source.buffer!.duration },
        stop: (at = ctx.currentTime) => { source.end = Math.min(source.end, at) }})
    }}
  const audio = new Soundtrack()
  const studio = new Proxy({ctx, bus: node, roadLevel: node()}, {get: (own, key) => key in own ? own[key as keyof typeof own] : nothing})
  Object.assign(audio, {studio, world: nothing, music: 0})
  audio.mode('race')
  const wait = async (seconds: number) => {
    ctx.currentTime += seconds
    for (const s of live) if (s.end <= ctx.currentTime) { live.delete(s); s.onended?.() }
    await null
  }
  return {audio, live, wait, ctx}
}
