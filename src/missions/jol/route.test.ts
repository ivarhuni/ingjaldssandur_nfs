import assert from 'node:assert/strict'
import test from 'node:test'
import { cars } from '../../cars'
import { road624 } from '../../road-624'
import { terrainFor } from '../../terrain-height'
import { Homeward, cues, driftPlan, evenly, heath, heathWay, leaves, onLane, onHeath, onValley, paceAt, valleyWay, type Pedals } from './route'
import { ewes, plough, rows } from './wayside'
import { words } from './words'

const tune = { kit: 'street', tyres: 'standard', wing: false, spoiler: 'off', nitrous: 'single' } as never
const car = cars.find(c => c.id === 'cx30')!
function drive(pedals: (t: number) => Pedals, hz = 60) {
  const home = new Homeward(terrainFor(road624), car, tune), at: { t: number, part: string, s: number, v: number, lateral: number }[] = []
  let t = 0
  while (!home.arrived && t < 400) {
    home.update(1 / hz, pedals(t))
    if (home.part === 'heath' && home.s >= cues.heathEnd) home.place('valley', cues.open, home.speed)
    t += 1 / hz
    at.push({ t, part: home.part, s: home.s, v: home.speed, lateral: home.lateral })
    assert.ok(home.speed >= 0, 'never backwards')
  }
  return { t, at, home }
}
const pedal: Pedals = { throttle: 1, brake: 0, steer: 0 }

test('the way is one line without a gap or a sharp corner', () => {
  for (const way of [heathWay, valleyWay]) for (let i = 1; i < way.length; i++) {
    const a = way.at(i - 1), b = way.at(i), turn = Math.abs(Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)))
    assert.ok(Math.hypot(b.x - a.x, b.z - a.z) < 1.2)
    assert.ok(turn < .22, `a corner of ${turn.toFixed(2)} at ${i}`)
  }
  const end = valleyWay.at(valleyWay.length)
  // He stands free in the yard, his nose to the door, and passes churns, post box, lamp and barn with room to spare.
  assert.ok(Math.hypot(end.x - 4.2, end.z + 12.9) < .5)
  assert.ok(Math.abs(Math.atan2(-4.1 - end.x, end.z + 20.3) - end.yaw) < .15, end.yaw.toFixed(2))
  for (const [what, x, z, room] of [['churns', 9.1, -4.8, 3.6], ['post box', 7.2, -3.5, 4], ['lamp', 6, -16.2, 3.4], ['barn', 18.6, -10.2, 5]] as const) for (let s = valleyWay.length - 60; s <= valleyWay.length; s++) {
    const p = valleyWay.at(s)
    assert.ok(Math.hypot(p.x - x, p.z - z) > room, `${what}: ${Math.hypot(p.x - x, p.z - z).toFixed(1)} m`)
  }
})
test('the cues of the evening come one after another, inside their part', () => {
  const { through, heathEnd, open, saebol, there, astun, hraun, hrauned, up, look, back, ease, junction, west, slow, kolla, windows, lit, stop } = cues
  for (const row of [[0, through, heathEnd, heath.tail - heath.from], [0, open, saebol, there, astun, hraun, hrauned, up, look, back, ease, junction, west, slow, kolla, windows, lit, stop]])
    for (let i = 1; i < row.length; i++) assert.ok(row[i] > row[i - 1], `${row[i]} after ${row[i - 1]}`)
  assert.ok(stop <= valleyWay.length)
})
test('on the long way through the valley something small happens every few seconds, and none of it stands in the road', () => {
  const at = [cues.open, ...driftPlan.filter(d => d.part === 'valley').map(d => onValley(d.station)), cues.saebol, cues.astun, ...rows.map(r => onValley(r[0])), ...ewes.map(e => onValley(e.station)), onValley(plough.station), cues.up]
  // At Hraun the lens looks over to the farm for as long as it takes to pass it.
  for (let s = cues.hraun; s <= cues.hrauned + 36; s += 20) at.push(s)
  at.sort((a, b) => a - b)
  for (let i = 1; i < at.length; i++) {
    let t = 0
    for (let s = at[i - 1]; s < at[i]; s++) t += 1 / paceAt('valley', s)
    assert.ok(t < 10.8, `${t.toFixed(1)} s without anything before ${at[i]}`)
  }
  for (const right of [...rows.map(r => r[1]), ...ewes.map(e => e.right), plough.right - 2.6]) assert.ok(Math.abs(right) - .6 > road624.width / 2 + .8)
})
test('no two drifts lie evenly', () => {
  const at = driftPlan.filter(d => d.part === 'heath').map(d => d.station), gaps = at.slice(1).map((s, i) => s - at[i])
  assert.equal(new Set(gaps).size, gaps.length)
  assert.ok(driftPlan.filter(d => d.part === 'valley').every(d => d.station <= 4290))
  assert.equal(driftPlan.length, 6)
  // The heath goes over into the valley in the powder of its last drift, a few metres after the nose has met it.
  assert.ok(at.at(-1)! - heath.to > 1 && at.at(-1)! - heath.to < 7)
})
test('W alone brings him home, and so does no key and the wheel hard over', test => {
  const film = 9
  const whole = drive(() => pedal), when = (part: string, s: number) => (whole.at.find(p => p.part === part && p.s >= s)!.t + film).toFixed(1)
  test.diagnostic(`home after ${(whole.t + film).toFixed(1)} s; heath over ${when('heath', cues.heathEnd - 2)}, road left ${when('valley', leaves)}, up to the house ${when('valley', cues.west)}, windows ${when('valley', cues.windows)}, all lit ${when('valley', cues.lit)}`)
  // Twelve windows light while the whole house is before him, one after another at an even pace, and the last as he stops.
  const beat = evenly(12, cues.windows, cues.lit).map(s => whole.at.find(p => p.part === 'valley' && p.s >= s)!.t), last = whole.t - beat[11], gaps = beat.slice(1).map((t, i) => t - beat[i])
  test.diagnostic(`windows ${gaps.map(g => g.toFixed(2)).join(' ')}, then ${last.toFixed(2)} s to the stop`)
  assert.ok(Math.min(...gaps) > .3 && Math.max(...gaps) < 1.4 && last < 1.8, gaps.join(' '))
  assert.ok(whole.t + film > 180 && whole.t + film < 225, `W: ${(whole.t + film).toFixed(1)} s`)
  for (const { part, s, v, lateral } of whole.at) {
    assert.ok(Math.abs(lateral) < (part === 'valley' && s > leaves - 10 ? 1.1 : .9), `${part} ${s.toFixed(0)}: ${lateral.toFixed(2)} m from the middle`)
    assert.ok(v < 18.6)
  }
  const left = drive(() => ({ throttle: 1, brake: 0, steer: -1 }))
  assert.ok(Math.abs(left.t - whole.t) < 4)
  for (const { lateral } of left.at) assert.ok(Math.abs(lateral) < 2.6)
  const none = drive(t => t < 20 ? { throttle: 0, brake: 0, steer: 0 } : { throttle: .7, brake: 0, steer: 0 })
  assert.ok(none.home.arrived)
  // The pedal of a pad held a little past the middle is the whole pace.
  assert.ok(Math.abs(drive(() => ({ throttle: .65, brake: 0, steer: 0 })).t - whole.t) < .5)
})
test('the same evening at 30, 60 and 120 pictures a second', () => {
  const [a, b, c] = [30, 60, 120].map(hz => drive(() => pedal, hz).t)
  assert.ok(Math.max(a, b, c) - Math.min(a, b, c) < 1.2, [a, b, c].join(' '))
})
test('letting go stops him gently, and he goes on', () => {
  const home = new Homeward(terrainFor(road624), car, tune)
  for (let i = 0; i < 600; i++) home.update(1 / 60, pedal)
  const v = home.speed
  for (let i = 0; i < 60; i++) home.update(1 / 60, { throttle: 0, brake: 0, steer: 0 })
  assert.ok(home.speed > v - 2.2 && home.speed < v)
  for (let i = 0; i < 900; i++) home.update(1 / 60, { throttle: 0, brake: 1, steer: 0 })
  assert.equal(home.speed, 0)
  for (let i = 0; i < 600; i++) home.update(1 / 60, pedal)
  assert.ok(home.speed > 10)
})
test('eight seconds of quiet between two calls, and no line over eight words', () => {
  // The first one is over at 6.4 s of the film, the second begins where the first drift comes into the beams.
  const { at } = drive(() => pedal), when = (part: string, s: number) => at.find(p => p.part === part && p.s >= s)!.t
  const said = (id: string) => words[id].secs! + .6
  const calls = [when('heath', cues.through), when('valley', cues.there), when('valley', cues.up)]
  assert.ok(calls[1] - calls[0] - said('jol-1b') > 8)
  assert.ok(calls[2] - calls[1] - said('jol-2a') - said('jol-2b') > 8)
  for (const { is } of Object.values(words)) assert.ok(is.split(' ').length <= 8)
  assert.equal(Object.keys(words).length, 8)
})
test('the pace is calm: never harder on the brake than a careful driver', () => {
  for (const [part, way] of [['heath', heathWay], ['valley', valleyWay]] as const) for (let s = 1; s < way.length - 1; s++) {
    const a = paceAt(part, s - 1), b = paceAt(part, s)
    assert.ok(Math.abs(b * b - a * a) / 2 < 2.1, `${part} ${s}`)
  }
  assert.ok(onHeath(heath.to) < onHeath(heath.tail) && cues.stop === valleyWay.length)
})
