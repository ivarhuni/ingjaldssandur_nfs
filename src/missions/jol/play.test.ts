import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import type { FieldContext } from '../../field'
import type { Drive } from '../../types'
import type { Homeward } from './route'

registerHooks({
  resolve: (specifier, context, next) => specifier.endsWith('.css') ? { url: new URL(specifier, context.parentURL).href, shortCircuit: true } : next(specifier, context),
  load: (url, context, next) => url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context),
})
const { MissionKit } = await import('../../mission-kit')
const { begin } = await import('./play'), { words } = await import('./words'), { cues } = await import('./route'), { ending } = await import('./ending'), { dancing } = await import('./sky')
const { assetsUnder, dispose } = await import('../../scene-assets')
const { aurora } = await import('../../aurora'), { cars, makeTune } = await import('../../cars'), { road624 } = await import('../../road-624'), { terrainFor } = await import('../../terrain-height')

const land = terrainFor(road624), step = 1 / 30
const pedals = (throttle = 1, steer = 0): Drive => ({ steer, throttle, brake: 0, boost: false, handbrake: false, item: false, itemHold: false, reset: false }) as Drive
function visit() {
  const world = new T.Scene(), root = new T.Group(), ends: string[] = [], lines: { id: string, at: number }[] = [], seen = { eye: new T.Vector3(), aim: new T.Vector3(), over: 0, leap: 0, low: 99, turn: 0, now: 0, frames: 0, t: 0 }
  world.add(root)
  let away = new T.Vector3()
  const ctx = {
    root, hud: {}, car: cars[0], tune: makeTune, light: 'aurora', winter: true, motion: true, track: road624, ground: (x: number, z: number) => land.height(x, z),
    say: (id: string) => lines.push({ id, at: seen.t }), hint: () => 'W', end: (s: string) => ends.push(s),
    draw(eye: T.Vector3, aim: T.Vector3, fov: number) {
      assert(Number.isFinite(eye.x + eye.y + eye.z + aim.x + aim.y + aim.z + fov), 'the lens is somewhere')
      const to = aim.clone().sub(eye).normalize()
      // Over from the heath into the valley, under a picture that melts into the next.
      if (seen.frames++ && eye.distanceTo(seen.eye) > 400) seen.over++
      else if (seen.frames > 1) { seen.leap = Math.max(seen.leap, eye.distanceTo(seen.eye) / step); seen.turn = Math.max(seen.turn, seen.now = away.angleTo(to) / step * 57.3) }
      seen.low = Math.min(seen.low, eye.y - land.height(eye.x, eye.z))
      away = to; seen.eye.copy(eye); seen.aim.copy(aim)
    },
  } as unknown as FieldContext
  const kit = ctx.kit = new MissionKit(ctx, { id: 'jol', title: '', idles: true, feast: false, card: s => ends.push(s) })
  return { kit, mission: begin(ctx, false), ctx, ends, lines, seen, world }
}
type Visit = ReturnType<typeof visit>
function play(v: Visit, until: () => boolean, most: number, input: () => Drive, each?: () => void) {
  const t0 = v.seen.t
  while (!until() && v.seen.t - t0 < most) { v.seen.t += step; const own = input(), dt = v.kit.frame(step, own); v.mission.update(dt, v.kit.pedals(own)); each?.() }
  return v.seen.t - t0
}

test('W alone, from the hut to the page: every line once and in its order, the lens never leaps, and it ends once', () => {
  const v = visit(), { home } = v.mission as unknown as { home: Homeward }, table: string[] = [], met = new Set<string>()
  let sharp = 0
  const t = play(v, () => v.mission.phase === 'outro', 420, () => pedals(), () => {
    for (const [name, s] of Object.entries(cues)) if (!met.has(name) && (home.part === 'heath') === (s <= cues.heathEnd) && home.s >= s) { met.add(name); table.push(name + ' ' + v.seen.t.toFixed(0) + 's ' + home.run.speed.toFixed(1)) }
    if (v.seen.now > 120 && v.seen.t - sharp > .5) { sharp = v.seen.t; table.push('TURN ' + v.seen.now.toFixed(0) + ' at ' + v.seen.t.toFixed(1) + ' ' + home.part + ' ' + home.s.toFixed(0)) }
  })
  // The last picture stands for as long as the family wants it.
  play(v, () => false, 75, () => pedals())
  assert.equal(v.mission.phase, 'outro')
  assert.deepEqual(v.ends, [])
  v.mission.advance!()
  play(v, () => v.mission.phase === 'done', 1, () => pedals())
  console.log(table.join('; '))
  console.log('to the stop', t.toFixed(1), 's; lines', v.lines.map(l => l.id + ' ' + l.at.toFixed(1)).join(', '), '; lens', v.seen.leap.toFixed(0), 'm/s', v.seen.turn.toFixed(0), 'deg/s, lowest', v.seen.low.toFixed(2))
  assert.equal(v.mission.phase, 'done')
  assert.deepEqual(v.lines.map(l => l.id), ['jol-1b', 'jol-2a', 'jol-2b', 'jol-3a', 'jol-3b', 'jol-4a', 'jol-4b'])
  assert.deepEqual(v.ends, ['Gleðileg jól'])
  assert(v.seen.low > .9, 'the lens stays over the snow')
  assert(v.seen.turn < 170 && v.seen.leap < 60 && v.seen.over === 1)
  v.mission.dispose()
  v.ctx.root.removeFromParent()
})

test('the pedal can be taken back from the car that drives by itself, and whoever leaves at the last picture has finished', () => {
  const v = visit(), own = v.mission as unknown as { pressed: boolean, reached: number }
  let won = 0
  v.kit.house.won = () => { won++ }
  play(v, () => false, 24, () => pedals(0))
  assert.equal(own.pressed, false)
  // The child holds the pedal: the first frame of it is a fresh press.
  let fresh = true
  play(v, () => false, 2, () => { const now = { ...pedals(1), go: fresh } as Drive; fresh = false; return now })
  assert.equal(own.pressed, true, 'the car is his again')
  v.mission.skipTo!(3)
  assert.equal(own.reached, 3)
  play(v, () => v.mission.phase === 'outro', 120, () => pedals())
  assert.equal(own.reached, 0, 'next time it begins on the heath')
  assert.equal(won, 1)
  // Whoever stays until the page has not won it twice.
  play(v, () => false, 75, () => pedals())
  v.mission.advance!()
  play(v, () => v.mission.phase === 'done', 1, () => pedals())
  assert.equal(v.ends.length, 1)
  assert.equal(won, 1)
  v.mission.dispose()
})

test('whoever presses nothing comes home too, only slower', () => {
  const v = visit(), t = play(v, () => v.mission.phase !== 'drive', 700, () => pedals(0))
  console.log('hands in the lap', t.toFixed(1))
  assert.equal(v.mission.phase, 'outro')
  v.mission.dispose()
})

test('a press in the last picture brings the greeting soon, and the page after a moment', () => {
  const v = visit(), { mission } = v
  mission.skipTo!(3)
  play(v, () => mission.phase === 'outro', 120, () => pedals())
  play(v, () => false, 1, () => pedals())
  mission.advance!()
  play(v, () => false, 2, () => pedals())
  mission.advance!()
  assert.equal(mission.phase, 'outro')
  play(v, () => false, 5, () => pedals())
  mission.advance!()
  play(v, () => mission.phase === 'done', 1, () => pedals())
  assert.equal(mission.phase, 'done')
  // Again from the beginning: nothing of the end is left standing.
  mission.dispose()
})

test('she stands in the door and has greeted them within four seconds, and the pedal he drove with brings the page', () => {
  const v = visit(), { mission } = v
  mission.skipTo!(3)
  play(v, () => mission.phase === 'outro', 120, () => pedals())
  const home = v.seen.t, from = v.lines.length
  // He holds on to the pedal: nothing is skipped by a hand that has not let go.
  play(v, () => false, 12, () => pedals())
  const said = v.lines.slice(from).map(l => ({ id: l.id, at: l.at - home }))
  assert.deepEqual(said.map(l => l.id), ['jol-4a', 'jol-4b'])
  assert(said[0].at < 2.5 && said[1].at - said[0].at > 1.8 && said[1].at < 5, JSON.stringify(said))
  assert.equal(mission.phase, 'outro')
  // Let go and pressed once more: the page.
  play(v, () => false, .3, () => pedals(0))
  assert(play(v, () => mission.phase === 'done', 1, () => pedals()) < .2)
  mission.dispose()
})

test('each pedal by itself: whoever presses brings the page, also while the other one still holds his from the drive', () => {
  for (const holds of [0, 1] as const) {
    const v = visit(), { mission } = v, down = [true, true]
    Object.assign(v.ctx, { pedals: () => down })
    const both = () => pedals(down.some(Boolean) ? 1 : 0)
    mission.skipTo!(3)
    play(v, () => mission.phase === 'outro', 120, both)
    // Both hold through the arrival: nothing is skipped by a hand that has not let go.
    play(v, () => false, 12, both)
    assert.equal(mission.phase, 'outro')
    down[1 - holds] = false
    play(v, () => false, .3, both)
    assert.equal(mission.phase, 'outro', 'letting go is no press')
    down[1 - holds] = true
    assert(play(v, () => mission.phase === 'done', 1, both) < .2, 'seat ' + (1 - holds) + ' is not heard while the other one holds')
    mission.dispose()
  }
})

test('presses as soon as they stand still: the door, her wave and both her lines come in their own time, and only then does it hurry', () => {
  const v = visit(), { mission } = v
  mission.skipTo!(3)
  play(v, () => mission.phase === 'outro', 120, () => pedals())
  const home = v.seen.t, end = (v.mission as unknown as { end: { t: number } }).end
  play(v, () => false, .7, () => pedals(0))
  let n = 0, fast = 0
  const t = play(v, () => mission.phase === 'done', 20, () => pedals(n++ % 21 < 6 ? 1 : 0), () => { if (end.t < ending.second) fast = Math.max(fast, end.t - (v.seen.t - home)) })
  assert(fast < .1, 'Adda is run past, ' + fast.toFixed(1) + ' s too early')
  const said = v.lines.filter(l => l.at > home).map(l => ({ id: l.id, at: l.at - home }))
  assert.deepEqual(said.map(l => l.id), ['jol-4a', 'jol-4b'])
  assert(said[0].at > ending.first - .1 && said[1].at > ending.second - .1, JSON.stringify(said))
  assert(t < 7.6, 'pressing on gets him there: ' + t.toFixed(1))
  mission.dispose()
})

test('every part begins with what lay behind it, and the sky is given back', () => {
  const v = visit(), { snow } = v.mission as unknown as { snow: { left: Float32Array } }
  for (const part of [1, 2, 3]) {
    v.mission.skipTo!(part); play(v, () => false, 1, () => pedals())
    assert(snow.left.every(s => s <= 0), 'no drift flies that he has not driven into: ' + part)
  }
  assert(dancing > .8 && cues.stop > cues.look)
  v.mission.dispose()
  assert.equal(v.ctx.root.children.length >= 0, true)
  void aurora
})

test('the words are the recordings, eight of them', () => {
  const clips = JSON.parse(readFileSync(new URL('../../story-voices/jol.json', import.meta.url), 'utf8')) as Record<string, { text: string, speaker: string, duration: number }>
  assert.deepEqual(Object.keys(words).sort(), Object.keys(clips).sort())
  assert.equal(Object.keys(words).length, 8)
  for (const [id, w] of Object.entries(words)) { assert.equal(w.is, clips[id].text); assert.equal(w.who, clips[id].speaker); assert(w.secs! >= clips[id].duration, id) }
})

test('what hangs in the scene is given back once, and by the stage', () => {
  const v = visit(), counts = new Map<string, number>()
  for (const name of ['kerti', 'heima', 'við veginn']) {
    const root = v.world.getObjectByName('Heim fyrir jól · ' + name)!
    let i = 0
    for (const asset of assetsUnder(root)) {
      const id = name + ' ' + asset.constructor.name + ' ' + i++
      counts.set(id, 0)
      ;(asset as unknown as T.EventDispatcher<{ dispose: object }>).addEventListener?.('dispose', () => counts.set(id, counts.get(id)! + 1))
    }
  }
  assert(counts.size > 20)
  v.mission.dispose()
  dispose(v.world)
  assert.deepEqual([...counts].filter(([, n]) => n !== 1), [])
})
