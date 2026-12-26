import test from 'node:test'
import assert from 'node:assert/strict'
import { loudness } from '../scripts/sound-lab/metrics'
import { sirenLines, tell } from '../scripts/sound-lab/siren'
import { band, mono, psd } from '../scripts/sound-lab/signal'
import { MokaSound, across, engine, fan, growGap, ladder, warmSounds } from '../src/missions/moka/sound'
import { clipNames, clips, drawClip, drawEngine, gaits, takesOf, type Clip } from '../src/missions/moka/sound-strips'
import { stripRate as rate } from '../src/strip-bank'

const loops = clipNames.filter(name => clips[name].loop)
const first = new Map(clipNames.map(name => [name, drawClip(name)] as const))
const of = (name: Clip) => { const ears = first.get(name)!; return { ...ears, rate, x: mono(ears) } }
/** Seconds until it has fallen 40 dB under its loudest hundredth. */
function long(x: Float32Array) {
  const n = rate / 100, blocks = Array.from({ length: Math.ceil(x.length / n) }, (_, i) => x.subarray(i * n, i * n + n).reduce((s, v) => s + v * v, 0)), top = Math.max(...blocks)
  return (blocks.findLastIndex(v => v > top * 1e-4) + 1) / 100
}

test('nothing in it is held and nothing glides: no sound of the mucking out has the line of a siren', () => {
  for (const name of clipNames) for (let take = 0; take < takesOf(name); take++) {
    const ears = drawClip(name, take), found = sirenLines(mono(ears), rate)
    assert.deepEqual(found.map(tell), [], name + take)
  }
  for (const gait of gaits) assert.deepEqual(sirenLines(drawEngine(gait), rate).map(tell), [], gait)
})

test('a dollop, a shovelful, the giant, the wall, a whole lorry, both at once: each is longer and louder than the one before, and a small speaker can play them all', () => {
  const steps = (['dollop', 'splat', 'giant', 'wall', 'load', 'tip'] as const).map(name => ({ name, lufs: loudness(of(name)).momentary, long: long(of(name).x), p: psd(of(name).x, 8192) }))
  for (const [i, s] of steps.entries()) {
    const all = band(s.p, rate, 20, rate / 2)
    assert.ok(band(s.p, rate, 120, 2000) / all > .3, s.name + ' has a body over 120 Hz')
    assert.ok(band(s.p, rate, 2000, rate / 2) / all < .1, s.name + ' does not hiss')
    if (!i) continue
    assert.ok(s.lufs - steps[i - 1].lufs > 1.4, s.name + ' is louder: ' + s.lufs.toFixed(1))
    assert.ok(s.long > steps[i - 1].long, s.name + ' is longer: ' + s.long)
  }
})

test('every step of the ladder is another sound, played louder and with more room round it, and the tip alone is at the top', () => {
  const heard = [1, 2.5, 3.2, 4, 5, 7].map(strength => {
    const { sound, started, gains, goal, ground, ctx } = desk(), n = started.length
    sound.splat(strength)
    const row = started[n], step = ladder.find(x => strength >= x.from)!
    assert.equal(started.length, n + 1)
    assert.equal(goal(ground, ctx.currentTime + step.clear - .01), 0)
    return { out: loudness(of(step.clip)).momentary + 20 * Math.log10(gains.at(-1)!.value), clear: step.clear, long: row.seconds / row.rate.value }
  })
  for (let i = 1; i < heard.length; i++) {
    assert.ok(heard[i].out - heard[i - 1].out > .4, i + ': ' + heard.map(h => h.out.toFixed(1)))
    assert.ok(heard[i].clear >= heard[i - 1].clear)
  }
  assert.ok(heard[5].out - heard[4].out > 2, 'room at the top: ' + heard.map(h => h.out.toFixed(1)))
  assert.ok(heard[5].long > heard[4].long + .3)
})

test('under a great blow the springs answer after it and below it', () => {
  const { sound, started, gains, ctx, run } = desk(), t = ctx.currentTime
  sound.springs(0, 1)
  const alone = gains.at(-1)!.value
  run(1, () => {})
  sound.splat(5); sound.springs(0, 1)
  assert.ok(started.at(-1)!.at - ctx.currentTime > .1)
  assert.ok(gains.at(-1)!.value < alone * .5)
  assert.ok(started.at(-1)!.at > t)
})

test('a slap is a shout the first time, half of it when they throw and throw, and two in one breath are alike', () => {
  const { sound, gains, run } = desk(), size = () => { sound.flap(); return gains.at(-1)!.value }
  assert.equal(size(), 1)
  run(.2, () => {})
  assert.equal(size(), 1)
  run(1, () => {})
  assert.ok(size() < .65)
  run(6, () => {})
  assert.equal(size(), 1)
})

test('what goes on lies far under what lands', () => {
  const splat = loudness(of('splat')).momentary
  for (const name of loops.filter(n => n !== 'gust')) assert.ok(splat - loudness(of(name)).momentary > 8, name)
  for (const gait of gaits) { const x = drawEngine(gait); assert.ok(splat - loudness({ left: x, right: x, rate }).momentary > 8, gait) }
})

test('a loop has no seam', () => {
  const worst = (x: Float32Array) => { let most = 0; for (let i = 1; i < x.length; i++) most = Math.max(most, Math.abs(x[i] - x[i - 1])); return most }
  for (const name of loops) for (const x of [of(name).left, of(name).right]) assert.ok(Math.abs(x[0] - x[x.length - 1]) <= worst(x), name)
  for (const gait of gaits) { const x = drawEngine(gait); assert.ok(Math.abs(x[0] - x[x.length - 1]) <= worst(x), gait) }
})

/** A desk that writes down what was started and where every gain was sent. */
function desk() {
  type Sent = { at: number, to: number }
  const started: { at: number, seconds: number, rate: { value: number }, loop: boolean, end: number }[] = []
  let buffers = 0
  const param = (value: number) => { const sent: Sent[] = []; return { value, sent, setTargetAtTime(to: number, at: number) { sent.push({ at, to }) }, cancelScheduledValues(at: number) { for (let i = sent.length - 1; i >= 0; i--) if (sent[i].at >= at) sent.splice(i, 1) } } }
  const node = () => ({ connect: (to: unknown) => to, disconnect() {} }), gains: ReturnType<typeof param>[] = []
  const ctx = {
    currentTime: 1, sampleRate: 48000,
    createBuffer: (_: number, n: number, hz: number) => { buffers++; return { duration: n / hz, getChannelData: () => new Float32Array(n) } },
    createGain: () => { const gain = param(1); gains.push(gain); return { ...node(), gain } },
    createStereoPanner: () => ({ ...node(), pan: param(0) }),
    createBufferSource: () => { const own = { ...node(), buffer: undefined as unknown as { duration: number }, loop: false, playbackRate: param(1), row: undefined as unknown as typeof started[number],
      start(at: number) { own.row = { at, seconds: own.buffer.duration, rate: own.playbackRate, loop: own.loop, end: Infinity }; started.push(own.row) }, stop(at: number) { own.row.end = at } }; return own },
  }
  const asked: number[] = [], sound = new MokaSound(ctx as unknown as BaseAudioContext, node() as unknown as AudioNode, s => { asked.push(s) })
  /** Where a gain is told to be at t. */
  const goal = (g: ReturnType<typeof param>, t: number) => [...g.sent].filter(s => s.at <= t + 1e-9).sort((a, b) => a.at - b.at).at(-1)?.to ?? g.value
  return { ctx, sound, asked, started, gains, goal, made: () => buffers, ground: gains[1], run(seconds: number, each: (dt: number) => void, hz = 60) { for (let i = 0, n = Math.round(seconds * hz); i < n; i++) { ctx.currentTime += 1 / hz; each(1 / hz) } } }
}
const near = (a: number, b: number, by: number, what: string) => assert.ok(Math.abs(a - b) <= by, what + ': ' + a + ', expected ' + b)

test('silence takes everything away that goes on, and the splat keeps it away until it has rung out', () => {
  const { ctx, sound, gains, goal, ground } = desk()
  sound.motor(0, 'lorry', 1); sound.roof(1); sound.splat(1)
  const ringing = gains.at(-1)!, t = ctx.currentTime
  sound.silence(.7)
  assert.equal(goal(ground, t), 0)
  assert.equal(goal(ringing, t + .05), ringing.value, 'a blow that has only just struck has its first tenth of a second')
  assert.equal(goal(ringing, t + .11), 0, 'and then what rang is gone too')
  assert.equal(goal(ground, t + .69), 0)
  assert.equal(goal(ground, t + .71), 1, 'and it comes back when nothing lands')
  ctx.currentTime = t + .3
  sound.silence(.1)
  assert.equal(goal(ground, t + .6), 0, 'a shorter one inside it ends nothing')
  ctx.currentTime = t + .7
  sound.splat(5)
  assert.equal(goal(gains.at(-1)!, ctx.currentTime), gains.at(-1)!.value, 'the landing itself is heard')
  assert.equal(goal(ground, t + .7 + 1.4), 0)
  assert.equal(goal(ground, t + .7 + 1.6), 1)
})

test('they throw and throw: only the first two that meet in the air stop the engines, a great landing always does', () => {
  const { sound, asked, ground, goal, ctx, run } = desk(), meet = () => { sound.toss(0); sound.toss(1); run(.4, () => {}); sound.silence(.25, true); sound.flap(); const shut = goal(ground, ctx.currentTime) === 0; run(.3, () => {}); return shut }
  assert.deepEqual([meet(), meet(), meet(), meet(), meet(), meet()], [true, true, false, false, false, false])
  assert.equal(asked.length, 2, 'and the valley is left alone too')
  sound.silence(.2)
  assert.equal(goal(ground, ctx.currentTime), 0, 'the breath before the first hump, though they have just thrown')
  run(.3, () => {})
  sound.silence(.4)
  assert.equal(goal(ground, ctx.currentTime), 0, 'the second hump')
  run(4, () => {})
  assert.equal(meet(), true, 'after a while it is new again')
  run(3, () => {})
  for (let i = 0; i < 5; i++) { sound.silence(.2); assert.equal(goal(ground, ctx.currentTime), 0, 'without throwing every breath is held'); run(.5, () => {}) }
})

test('the valley is asked to be quiet as well', () => {
  const asked: number[] = [], { ctx } = desk()
  new MokaSound(ctx as unknown as BaseAudioContext, { connect() {} } as unknown as AudioNode, s => asked.push(s)).silence(.4)
  assert.deepEqual(asked, [.4])
})

test('a pause in the middle of the breath: what is left of it is held afterwards, and what went on goes on', () => {
  const { ctx } = desk(), asked: number[] = [], out = { connect() {}, disconnect() {} } as unknown as AudioNode, breath = (s: number) => { asked.push(s) }
  const make = (own = breath) => new MokaSound(ctx as unknown as BaseAudioContext, out, own) as unknown as { silence(s: number): void, scrape(side: 0 | 1, level: number): void, dispose(): void, levels: Map<string, number>, until: number }
  const before = make()
  before.scrape(0, .7); before.silence(.7)
  ctx.currentTime += .3
  before.dispose()
  ctx.currentTime += 60
  const after = make()
  near(asked.at(-1)!, .4, 1e-6, 'the rest of it')
  near(after.until - ctx.currentTime, .4, 1e-6, 'and the engines wait for it')
  assert.equal(after.levels.get('scrape0'), .7)
  after.scrape(0, 0); ctx.currentTime += 1; after.dispose()
  const last = make()
  assert.equal(asked.length, 2, 'only once')
  assert.ok(!last.levels.get('scrape0'))
  assert.equal(make(() => {}).levels.size, 0, 'another visit begins from nothing')
})

test('the beaters thud unevenly at any frame rate and far under a splat, what they threw lands 1.1 s later, and in a silence they rest', () => {
  for (const hz of [30, 60, 144]) {
    const { sound, started, gains, run, ctx } = desk(), begun = started.length, loud = gains.length
    run(20, () => sound.throwing(1), hz)
    const now = started.slice(begun).filter(s => s.at <= ctx.currentTime), late = started.slice(begun).filter(s => s.seconds < .2)
    const thuds = started.slice(begun).filter(s => s.seconds > .2).map(s => s.at), gaps = thuds.slice(1).map((at, i) => at - thuds[i]), mean = gaps.reduce((a, b) => a + b, 0) / gaps.length
    near(thuds.length, 40, 8, 'thuds at ' + hz)
    near(late.length, 2 * thuds.length, 0, 'lumps at ' + hz)
    assert.ok(Math.min(...gaps) >= fan.every[0] - 1 / hz - 1e-9 && Math.max(...gaps) <= fan.every[1] + 1 / hz + 1e-9)
    assert.ok(Math.sqrt(gaps.reduce((s, g) => s + (g - mean) ** 2, 0) / gaps.length) > .1, 'no beat to count')
    assert.ok(Math.max(...gains.slice(loud).map(g => g.value)) < .5, 'under every splat')
    assert.ok(now.length)
    sound.silence(1)
    const held = started.length
    run(.9, () => sound.throwing(1), hz)
    assert.equal(started.length, held)
  }
  assert.equal(fan.flight, 1.1)
})

test('a foot that taps for a minute does not make a siren of an engine: it stands, it pulls, and takes its time from one to the other', () => {
  for (const hz of [30, 60, 144]) {
    const { sound, gains, run } = desk()
    sound.motor(0, 'lorry', .15); sound.motor(1, 'lorry', .15)
    const sent = () => gains.reduce((n, g) => n + g.sent.length, 0), first = sent()
    let t = 0
    // What the drive asks for while he taps every 1.7 s: up to .5 and down to nearly nothing.
    run(54, dt => { t += dt; for (const w of [0, 1] as const) sound.motor(w, 'lorry', .3 + .2 * Math.sin(t * 2 * Math.PI / 1.7 + w)) }, hz)
    assert.equal(sent() - first, 4, 'each has gone over to pulling once, at ' + hz)
    run(5, () => { for (const w of [0, 1] as const) sound.motor(w, 'lorry', .15) }, hz)
    assert.equal(sent() - first, 8, 'and back once, when nobody has pulled for three seconds')
  }
  assert.ok(engine.up >= 1 && engine.down >= engine.up)
})

test('it creaks while the lump gives way, and holds its breath while nothing moves', () => {
  const { sound, started, run } = desk(), begun = started.length
  let a = 0
  run(2.5, dt => { a += dt / 2.5; sound.creak(a) })
  const creaks = started.length - begun
  assert.ok(creaks >= 8 && creaks <= 26, creaks + ' creaks')
  run(2, () => sound.creak(1))
  assert.equal(started.length, begun + creaks)
})

test('the grass is asked sixty times a second and answers now and then, never the same twice close together', () => {
  for (const [lane, share] of [.1, .5, .9].entries()) {
    const { sound, started, run } = desk(), begun = started.length
    run(60, () => sound.grow(share))
    const notes = started.slice(begun), tunes: number[][] = []
    let last = -9
    for (const n of notes) { if (n.at - last > .5) tunes.push([]); tunes.at(-1)!.push(Math.round(12 * Math.log2(n.rate.value))); last = n.at }
    assert.ok(tunes.length <= 60 / growGap[0] && tunes.length >= 60 / growGap[1], tunes.length + ' tunes a minute')
    assert.ok(tunes.every(t => t.length === lane + 1), 'one note in the first lane, two in the second, three in the third')
    for (let i = 1; i < tunes.length; i++) assert.notDeepEqual(tunes[i], tunes[i - 1])
  }
})

test('no tune while something is funny, and after the flowers have opened there is nothing more', () => {
  const { sound, started, run, ctx, asked } = desk()
  for (const joke of [() => sound.flap(), () => sound.umbrella(), () => sound.kick()]) {
    run(4, () => {})
    joke()
    const n = started.length
    run(1.3, () => sound.grow(.9))
    assert.equal(started.length, n)
    run(4, () => sound.grow(.9))
    assert.ok(started.length > n, 'and then it goes on')
  }
  run(4, () => {})
  const n = started.length, t = ctx.currentTime
  sound.bloom(2.5)
  run(10, () => sound.grow(1))
  const notes = started.slice(n)
  assert.equal(notes.length, across.length)
  assert.deepEqual(asked, [2.9], 'the wind waits for them')
  near(notes.at(-1)!.at - t, 2.5, .05, 'the last flower')
})

test('a pause in the middle of the flowers takes no note away: they go by the clock of the wave', () => {
  const { sound, started, run, ctx } = desk(), n = started.length
  let u = -1
  const go = (upTo: number) => { while (u < upTo) { const was = u; u = was < 0 ? 0 : was + 1 / 60; sound.blooming(was, u, 2.5); run(1 / 60, () => {}) } }
  go(1.2)
  const half = started.length - n
  assert.ok(half > 1 && half < across.length - 1, 'notes so far: ' + half)
  run(3, () => {}); assert.equal(started.length - n, half, 'none while it stands')
  const t = ctx.currentTime
  go(2.6)
  assert.equal(started.length - n, across.length); near(started.at(-1)!.at - t, 1.3, .1, 'the last one')
})

test('the second visit draws nothing again, and what was started is stopped', () => {
  const { ctx, sound, started, made } = desk(), was = made(), out = { connect() {}, disconnect() {} } as unknown as AudioNode
  sound.motor(0, 'loader', 1); sound.motor(0, 'lorry', 1); sound.motor(1, 'massey', 1)
  sound.dispose()
  assert.ok(started.filter(s => s.loop).every(s => s.end < Infinity), 'every loop ends')
  warmSounds()
  new MokaSound(ctx as unknown as BaseAudioContext, out)
  assert.equal(made(), was)
})
