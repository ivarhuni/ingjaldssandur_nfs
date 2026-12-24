// The world lane: five rooms, the creatures and the beds (src/space.ts,
// src/creature-voices.ts, src/ambience-beds.ts).
import { bakeBed, bedIds } from '../../../src/ambience-beds'
import { call, creatures, takesEach, type Creature } from '../../../src/creature-voices'
import { finish } from '../../../src/sound-kernel'
import { response, roomIds, rooms } from '../../../src/space'
import type { Expect, ShotSubject } from '../subjects'

const roomShots: readonly ShotSubject[] = roomIds.map(id => ({
  kind: 'shot', id: 'room-' + id, take: 'next',
  expect: {decay: {250: rooms[id].decay[0], 1000: rooms[id].decay[1], 4000: rooms[id].decay[2]}},
  render: (rate, take) => {
    const [left, right] = response(id, rate, take)
    return {left, right, rate}
  },
}))

// Six takes of each. No two may be alike, but for the bell: it is one bell.
const shape: Readonly<Partial<Record<Creature, Expect>>> = {
  snipe: {tone: {low: 250, high: 360, prominence: 6}},
  plover: {tone: {low: 1600, high: 3000, prominence: 20}},
  bell: {tone: {low: 1225, high: 1255, prominence: 12}},
}
const creatureShots: readonly ShotSubject[] = creatures.map(kind => ({
  kind: 'shot', id: 'creature-' + kind, take: 'next', takes: takesEach,
  expect: {truePeak: -3, ...(kind === 'bell' ? {} : {takesBelow: .9}), ...shape[kind]},
  render: (rate, take) => {
    const x = call(kind, take, rate)
    return {left: x, right: x, rate}
  },
}))
// Each bed twice round its own seam: the seam is at the middle of the picture.
// The rope on the windsock's pole taps now and then and is silent between, so
// its loop is quieter than the wind and the water.
const bedShots: readonly ShotSubject[] = bedIds.map(id => ({
  kind: 'shot', id: 'bed-' + id, take: 'next',
  expect: {truePeak: -.5, integrated: [id === 'mast' ? -30 : -25.5, -21]},
  render: () => {
    const {samples, rate} = finish(bakeBed(id)), half = samples.length >> 1
    const turned = new Float32Array(samples.length)
    turned.set(samples.subarray(half))
    turned.set(samples.subarray(0, half), samples.length - half)
    const x = raise(turned, 48000 / rate)
    return {left: x, right: x, rate: 48000}
  },
}))
// The lab measures at 48 kHz. The browser does this with its own filter.
function raise(x: Float32Array, by: number) {
  const out = new Float32Array(x.length * by)
  for (let i = 0; i < out.length; i++) { const a = Math.floor(i / by), k = i / by - a; out[i] = x[a] * (1 - k) + x[(a + 1) % x.length] * k }
  return out
}
export const subjects: readonly ShotSubject[] = [...roomShots, ...creatureShots, ...bedShots]
