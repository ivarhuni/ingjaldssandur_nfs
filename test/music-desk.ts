import assert from 'node:assert/strict'
import { MusicDirector, type Playhead, type RaceHeard } from '../src/music-director'
import { racingTracks } from '../src/tracks'

// A parameter that can be read at any time, as the specification plays it.
export function parameter(value = 0) {
  type Event = {kind:'set'|'lin'|'exp', value:number, at:number}
  let events:Event[] = []
  return {value, writes:0,
    cancelScheduledValues(t:number) { events = events.filter(e => e.at < t); this.writes++ },
    setValueAtTime(v:number, at:number) { events.push({kind:'set', value:v, at}) },
    linearRampToValueAtTime(v:number, at:number) { events.push({kind:'lin', value:v, at}) },
    exponentialRampToValueAtTime(v:number, at:number) {
      assert.ok(v > 0, 'an exponential ramp cannot reach ' + v)
      events.push({kind:'exp', value:v, at})
    },
    at(t:number) {
      let last:Event = {kind:'set', value:this.value, at:-1}
      for (const e of events) {
        if (e.at <= t) { last = e; continue }
        if (e.kind === 'set') break
        const u = (t - last.at) / (e.at - last.at)
        return e.kind === 'lin' ? last.value + (e.value - last.value) * u : last.value * (e.value / last.value) ** u
      }
      return last.value
    }}
}
export function desk(playhead?:() => Playhead|undefined) {
  const played:{name:string, at:number, offset:number, stopped?:number}[] = [], filters:{type:string, frequency:ReturnType<typeof parameter>, gain:ReturnType<typeof parameter>, Q:{value:number}}[] = []
  const gains:ReturnType<typeof parameter>[] = []
  const node = () => ({connect(to:unknown) { return to }, disconnect() {}})
  const ctx = {currentTime:0, sampleRate:48000,
    createGain:() => { const gain = parameter(1); gains.push(gain); return {...node(), gain} },
    createBiquadFilter:() => { const f = {...node(), type:'', frequency:parameter(350), gain:parameter(), Q:{value:1}}; filters.push(f); return f },
    createDelay:() => ({...node(), delayTime:{value:0}}), createStereoPanner:() => ({...node(), pan:{value:0}}),
    createBuffer:(_:number, length:number, rate:number) => ({duration:length / rate, getChannelData:() => new Float32Array(length)}),
    createBufferSource:() => {
      const row = {name:'', at:0, offset:0} as typeof played[number]
      return {...node(), buffer:undefined as undefined|{duration:number}, onended:null,
        start(at = 0, offset = 0) { Object.assign(row, {name:names.get(this.buffer!.duration.toFixed(1)) ?? 'fill', at, offset}); played.push(row) },
        stop(at = ctx.currentTime) { row.stopped = at }}
    }}
  const director = new MusicDirector(ctx as unknown as BaseAudioContext, {} as AudioNode, playhead)
  const [high, low, shelf] = filters
  const read = () => ({low:low.frequency.at(ctx.currentTime), high:high.frequency.at(ctx.currentTime), shelf:shelf.gain.at(ctx.currentTime),
    level:20 * Math.log10(gains[0].at(ctx.currentTime)), ring:gains[2].at(ctx.currentTime)})
  return {ctx, director, played, read, filters, gains}
}
// The band's strips are told apart by their length.
const names = new Map([['1.2', 'riser'], ['0.5', 'kick'], ['2.8', 'fill'], ['3.8', 'fanfare']])
export const course = (id:string) => racingTracks.find(t => t.id === id)!
export type Loose = {-readonly [K in keyof RaceHeard]:RaceHeard[K]} & {player:{distance:number, lateral:number, speed:number, finished:number|null}}
export function race(id = 'brekka', more:Partial<Record<keyof RaceHeard, unknown>> = {}):Loose {
  return {track:{...course(id), laps:3}, countdown:0, lap:1, position:3, racers:Array(6), drifting:false, driftTier:0, miniTurbo:0, impact:0,
    items:{player:{reaction:null}}, player:{distance:30, lateral:0, speed:30, finished:null}, ...more} as unknown as Loose
}
export const open = {low:24000, high:0, shelf:0, level:0, ring:0}
export type Desk = ReturnType<typeof desk>
// The race itself snaps the last breath of its countdown to zero.
export const count = (r:Loose) => () => { r.countdown = r.countdown < 1 / 59 ? 0 : r.countdown - 1 / 60 }
export const run = ({ctx, director}:Desk, r:Loose, seconds:number, each?:(t:number) => void, other?:Loose) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) { each?.(i / 60); director.update(1 / 60, r, other); ctx.currentTime += 1 / 60 }
}
export const near = (a:number, b:number, within:number, text:string) => assert.ok(Math.abs(a - b) <= within, text + ': ' + a + ' is not ' + b)