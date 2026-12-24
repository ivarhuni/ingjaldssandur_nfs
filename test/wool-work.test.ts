import assert from 'node:assert/strict'
import test from 'node:test'
import { acts, starts, Work, type Hands } from '../src/missions/lopapeysan/work'
import { keepSweater, readSweater } from '../src/missions/lopapeysan/save'

function play(w: Work, hands: (t: number) => Hands, most = 900) {
  const seen: string[] = [], spans = new Map<string, number>()
  let t = 0
  while (!w.finished && t < most) {
    const id = w.act.id
    if (seen.at(-1) !== id) seen.push(id)
    spans.set(id, (spans.get(id) ?? 0) + 1 / 60)
    w.update(1 / 60, hands(t)); t += 1 / 60
  }
  return { seen, spans, t }
}
test('W alone goes through all four parts, a flank takes about ten seconds and a ewe 20 to 25', () => {
  const w = new Work(); w.begin(1)
  const { seen, spans, t } = play(w, () => ({ first: true, steer: 0 }))
  assert.deepEqual(seen, acts.map(a => a.id))
  const sum = (...ids: string[]) => ids.reduce((n, id) => n + spans.get(id)!, 0)
  for (const s of [sum('white-1', 'turn-1', 'white-2'), sum('brown-1', 'turn-2', 'brown-2')]) assert.ok(s > 20 && s < 25, 'a ewe takes ' + s)
  for (const id of ['white-1', 'white-2', 'brown-1', 'brown-2']) assert.ok(spans.get(id)! > 9 && spans.get(id)! < 11, id + ' ' + spans.get(id))
  assert.ok(sum('spin-1', 'spin-2') > 26 && sum('spin-1', 'spin-2') < 34)
  assert.ok(spans.get('knit')! > 50 && spans.get('knit')! < 62)
  assert.ok(t > 170 && t < 330, 'whole ' + t)
})
test('without a key it comes to its end as well, slowly, and says once more what is to be done, at the ewe and at the samples', () => {
  const w = new Work(); w.begin(1)
  let again = 0, sign = 0
  const { t } = play(w, () => { again += w.take().filter(n => n === 'again').length; if (w.sign === 'again') sign++; return { first: false, steer: 0 } })
  assert.ok(w.finished); assert.equal(again, 2); assert.ok(sign > 60)
  assert.ok(t < 520, 'whole ' + t)
})
test('two seats: both together are quicker, the second alone is enough, an idle one stops nothing', () => {
  const time = (first: boolean, second: boolean) => { const w = new Work(); w.begin(2); return play(w, () => ({ first, second, steer: 0 })).t }
  assert.ok(time(true, true) < time(true, false)); assert.ok(time(false, true) < 250)
})
test('every part can be reached, and says when it begins and when it is done', () => {
  assert.deepEqual(starts.map(i => acts[i].id), ['white-1', 'spin-1', 'samples', 'dress'])
  for (const part of [1, 2, 3, 4]) {
    const w = new Work(); w.begin(part)
    assert.equal(w.part, part)
    const news: string[] = []
    for (let i = 0; i < 60 * 200 && !w.finished && w.part === part; i++) { w.update(1 / 60, { first: true, steer: 0 }); news.push(...w.take()) }
    // One answer for a step that is done, not one for each ewe.
    assert.ok(news.includes('begin'), 'part ' + part); assert.equal(news.filter(n => n === 'done').length, 1, 'part ' + part)
  }
})
/** Which one is lit at which second of the choice, and when one is taken. */
function choose(hands: (t: number) => Hands) {
  const w = new Work(); w.begin(3)
  const light: number[] = []
  let at = 0
  for (let i = 0; i < 60 * 40 && w.act.id !== 'needles'; i++) { const on = w.act.id === 'pick', t = w.t; if (on && !w.chosen) { at = t; if (light.at(-1) !== w.yoke) light.push(w.yoke) } w.update(1 / 60, hands(on && !w.chosen ? t : -1)) }
  return { yoke: w.yoke, at, light }
}
test('all three samples have their turn in the light before one is taken, also when W is held the whole time', () => {
  const held = choose(() => ({ first: true, steer: 0 }))
  assert.deepEqual(held.light.slice(0, 3), [1, 2, 0]); assert.ok(held.at > 5.9 && held.at < 6.6, 'taken at ' + held.at); assert.equal(held.yoke, 1)
})
test('W takes the sample that is lit, and one he pressed for before all were shown is his as well', () => {
  for (const [press, want] of [[.8, 1], [3, 2], [5, 0], [8.8, 2], [10.6, 0]] as const) {
    const { yoke, at } = choose(t => ({ first: t > press && t < press + .2, steer: 0 }))
    assert.equal(yoke, want, 'pressed at ' + press); assert.ok(at >= Math.max(5.9, press) && at < Math.max(6, press) + .5, press + ' taken at ' + at)
  }
})
test('a yoke is chosen with one press to a side as well, without a key one is taken in the end, and it is kept', () => {
  for (const [side, want] of [[-1, 0], [1, 2]] as const) for (const first of [true, false]) assert.equal(choose(t => ({ first: first || t > 6.5 && t < 7, steer: t > 1 && t < 1.4 ? side : 0 })).yoke, want)
  const { at, light } = choose(() => ({ first: false, steer: 0 }))
  assert.ok(at > 19.5 && at < 21, 'taken at ' + at); assert.ok(light.length > 8)
  const box = new Map<string, string>(), store = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v) } }
  assert.equal(readSweater(store).yoke, undefined)
  keepSweater({ yoke: 2 }, store); keepSweater({ chosen: 0 }, store); assert.deepEqual(readSweater(store), { yoke: 2, chosen: 0 })
  store.setItem('sandur.lopapeysa.v1', '{"v":1,"yoke":7}'); assert.equal(readSweater(store).yoke, undefined)
})
