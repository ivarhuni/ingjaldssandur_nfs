import { strict as assert } from 'node:assert'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import {
  ArenaAudio, ArenaEventDigest, arenaAccent, arenaCapWindow, arenaDuck, arenaHearing, arenaImpactKind, arenaIntensity,
  arenaSoundCaps, arenaSounds, largeBoom, smallBoom, type ArenaSound,
} from '../src/arena-audio'
import type { ImpactMix } from '../src/impact-kit'
import { ArenaJuice, comicWord, hitStopLimit, popColours, popSize, townFx, townJuiceColours, wordAccent } from '../src/arena-fx'
import { lintProps, nearTape } from '../src/arena-signal'
import { setLanguage } from '../src/i18n'

const kinds = ['boom', 'crash', 'landing']
const here = { x:0, z:0, azimuth:0 }
function recorder() {
  const played: { kind:string, intensity:number, pan:number, distance:number }[] = []
  const accents: { kind:string, level:number, pan:number }[] = []
  const audio = new ArenaAudio((kind, intensity, p) => played.push({ kind, intensity, ...p }),
    (kind, level, pan) => accents.push({ kind, level, pan }))
  return { audio, played, accents }
}

test('every arena event maps to exactly one shared impact kind', () => {
  assert.deepEqual(Object.keys(arenaImpactKind).sort(), [...arenaSounds].sort())
  for (const event of arenaSounds) assert.ok(kinds.includes(arenaImpactKind[event]), event)
  assert.equal(arenaImpactKind.topple, 'boom')
  assert.equal(arenaImpactKind.blast, 'boom')
  for (const event of arenaSounds) {
    const { audio, played } = recorder()
    for (let i = 0; i < 6; i++) audio.hear(event, i * 7, 3, [0, 1, 4, 12, 30, NaN][i], i * 2, here)
    assert.ok(played.length > 0, event)
    assert.deepEqual([...new Set(played.map(p => p.kind))], [arenaImpactKind[event]], event)
  }
})

test('a solid and the tyre wall always play the same kind, whatever the speed or distance', () => {
  for (const event of ['solid', 'tyre'] as ArenaSound[]) {
    const { audio, played, accents } = recorder()
    for (let i = 0; i < 40; i++) audio.hear(event, (i % 8) * 6, i % 5, i * .7, i * .3, here)
    assert.equal(played.length, 40)
    assert.ok(played.every(p => p.kind === 'landing'))
    assert.ok(accents.every(a => a.kind === arenaAccent[event]))
  }
})

test('near booms cap at three a second and far booms never take their slots', () => {
  const { audio, played } = recorder()
  // Three far booms first: only one plays, and small.
  for (let i = 0; i < 3; i++) audio.hear('topple', 40 + i, 0, 12, 1 + i * .01, here)
  assert.equal(played.length, 1)
  assert.ok(played[0].intensity <= smallBoom)
  // Then the player's own stacks beside the car: three of them play, large.
  for (let i = 0; i < 4; i++) audio.hear('topple', 1, 1, 5, 1.1 + i * .01, here, true)
  const own = played.slice(1)
  assert.equal(own.length, arenaSoundCaps.boom)
  assert.ok(own[0].intensity >= .5, 'the player\'s own boom is big')
  assert.ok(own.slice(1).every(p => p.intensity <= smallBoom), 'one large boom per window')
  // A second later there is room again.
  assert.ok(audio.hear('topple', 1, 1, 5, 2.2, here, true))
  // Sliding window: never more than three near booms, or one far, in any second.
  const many = recorder()
  const near: number[] = [], far: number[] = []
  for (let t = 0; t < 10; t += 1 / 60) {
    if (many.audio.hear('topple', 3, 0, 6, t, here)) near.push(t)
    if (many.audio.hear('topple', 0, 45, 12, t, here)) far.push(t)
  }
  for (const start of near) assert.ok(near.filter(t => t >= start && t < start + arenaCapWindow).length <= arenaSoundCaps.boom)
  for (const start of far) assert.ok(far.filter(t => t >= start && t < start + arenaCapWindow).length <= arenaSoundCaps.farBoom)
})

test('events out of earshot play nothing and use no cap', () => {
  const { audio, played, accents } = recorder()
  for (let i = 0; i < 10; i++) assert.equal(audio.hear('topple', arenaHearing + 1, 0, 12, 0, here), false)
  assert.equal(audio.hear('break', NaN, 0, 1, 0, here), false)
  assert.equal(played.length + accents.length, 0)
  assert.ok(audio.hear('topple', 3, 0, 12, 0, here))
})

test('a near topple after three far booms still plays', () => {
  const { audio, played } = recorder()
  audio.hear('topple', 0, 38.7, 6, 5.5, here)
  audio.hear('topple', 0, 54.8, 6, 5.55, here)
  audio.hear('topple', 0, 55.2, 6, 5.6, here)
  assert.ok(audio.hear('topple', 1.4, 0, 5, 5.7, here))
  assert.equal(audio.cue.near, true)
  assert.equal(played.at(-1)!.distance.toFixed(1), '1.4')
})

test('breaks: eight near a second, at most two far, and far ones never block near ones', () => {
  const { audio, played } = recorder()
  for (let t = 0; t < 10; t++) audio.hear('break', 0, 40, 1, 1 + t * .01, here)
  assert.equal(played.length, arenaSoundCaps.farBreak)
  for (let t = 0; t < 20; t++) audio.hear('break', 1, 1, 1, 1.2 + t * .02, here)
  assert.equal(played.length, arenaSoundCaps.farBreak + arenaSoundCaps.break)
  // Rival bumps far away: one a second.
  const bumps = recorder()
  for (let t = 0; t < 5; t++) bumps.audio.hear('bump', 0, 30, .8, t * .1, here)
  assert.equal(bumps.played.length, arenaSoundCaps.farBump)
  for (let t = 0; t < 5; t++) assert.ok(bumps.audio.hear('bump', 0, 5, .8, t * .1, here))
})

test('two boom sizes: small stacks and crowded seconds play the small boom, the player\'s own and blasts the large', () => {
  const { audio, played } = recorder()
  audio.hear('topple', 2, 0, 4, 0, here)
  assert.ok(played[0].intensity <= smallBoom, 'a stack under six units is small')
  audio.hear('topple', 2, 0, 12, 1, here)
  assert.ok(played[1].intensity >= .5, 'a tower is large')
  audio.hear('topple', 2, 0, 12, 1 + largeBoom.window / 2, here)
  assert.ok(played[2].intensity <= smallBoom, 'one large boom per window')
  audio.hear('topple', 2, 0, 4, 1 + largeBoom.window + .01, here, true)
  assert.ok(played[3].intensity >= .5, 'the player\'s own stack is large, whatever its size')
  audio.hear('blast', 2, 0, 8, 5, here)
  assert.ok(played[4].intensity >= .5)
})

test('ducking: only a large boom close by ducks, under a ceiling and with a short release', () => {
  const mixes: ImpactMix[] = []
  const audio = new ArenaAudio((_k, _i, _p, mix) => { mixes.push(mix) })
  audio.hear('break', 1, 1, 1, 0, here)
  audio.hear('bump', 1, 1, 1, 0, here)
  audio.hear('solid', 1, 1, 12, 0, here, true)
  audio.hear('topple', 0, arenaDuck.within + 1, 12, 2, here)
  audio.hear('topple', 0, 3, 4, 3, here)
  assert.ok(mixes.every(m => m.duck === false))
  audio.hear('topple', 0, 5, 12, 4, here, true)
  const near = mixes.at(-1)!
  assert.notEqual(near.duck, false)
  assert.equal(near.ceilingDb, arenaDuck.ceilingDb)
  assert.ok(near.releaseMax! <= .7)
})

test('nothing allocates per call once warm', () => {
  const audio = new ArenaAudio(() => {}, () => {})
  const digest = new ArenaEventDigest()
  for (let i = 0; i < 4; i++) {
    digest.reset()
    digest.tower(3, true)
    digest.break('topple', 3, 1, 1, true)
    digest.break('touch', 5, 2, 2, false)
  }
  assert.equal(digest.stackCount, 1)
  assert.deepEqual([digest.stackSite[0], digest.stackUnits[0], digest.stackOwn[0]], [3, 2, 1])
  assert.equal(digest.crates.n, 1)
  // The cue is one reused object.
  audio.hear('topple', 1, 1, 6, 0, here)
  const cue = audio.cue
  audio.hear('break', 1, 1, 1, 0, here)
  assert.equal(audio.cue, cue)
})

test('placement: far is quieter in the accent, pan follows the lens, intensity stays in range', () => {
  const { audio, played, accents } = recorder()
  audio.hear('topple', 0, 5, 12, 0, here)
  audio.hear('topple', 0, 50, 12, 2, here)
  assert.ok(accents[0].level > accents[1].level)
  assert.ok(played[1].distance > played[0].distance)
  // Facing -Z (azimuth 0), +X is screen right.
  audio.hear('solid', 10, 0, 6, 4, here)
  assert.ok(played[2].pan > 0)
  for (const event of arenaSounds) for (const size of [-1, 0, .5, 1, 3, 12, 99, NaN, Infinity]) {
    const v = arenaIntensity(event, size)
    assert.ok(v > 0 && v <= 1, event + ' ' + size + ' ' + v)
  }
  assert.ok(arenaIntensity('topple', 12) > arenaIntensity('topple', 3), 'a bigger stack is a bigger boom')
  assert.equal(arenaIntensity('topple', 12), 1)
})

test('no private bus, compressor or audio context in arena code', () => {
  const files = readdirSync('src').filter(f => /^arena.*\.ts$/.test(f) || f === 'soapbox.ts')
  assert.ok(files.includes('arena-audio.ts') && files.includes('arena.ts'))
  for (const f of files) {
    const text = readFileSync('src/' + f, 'utf8')
    assert.doesNotMatch(text, /AudioContext|DynamicsCompressor|createGain|GainNode|BiquadFilter|StereoPanner|new Studio/, f)
  }
})

test('comic words are in the profile language', () => {
  try {
    setLanguage('is')
    assert.deepEqual(arenaSounds.map(comicWord), ['KRAKK!', 'BÚMM!', 'KABÚMM!', 'DONG!', 'BOING!', 'BAMM!'])
    setLanguage('en')
    assert.deepEqual(arenaSounds.map(comicWord), ['CRACK!', 'BOOM!', 'KABOOM!', 'DONG!', 'BOING!', 'BAM!'])
  } finally { setLanguage('en') }
})

test('A5: words, pops and the ring-out pop keep clear of the tape yellow', () => {
  assert.deepEqual(lintProps(townJuiceColours()), [])
  for (const c of [...popColours, ...Object.values(wordAccent)]) assert.equal(nearTape(c), false, c.toString(16))
  // The pop grows, overshoots and vanishes: no lingering ash cloud.
  assert.equal(popSize(0), 0)
  assert.equal(popSize(1), 0)
  assert.ok(popSize(.22) > 1)
  assert.ok(popSize(.95) < .1)
})

test('hit-stop holds at most 60 ms at any frame rate and needs a rest before the next', () => {
  for (const fps of [30, 60, 120, 144, 240]) {
    const juice = new ArenaJuice(), offset = new T.Vector3(), dt = 1 / fps
    let held = 0, holds = 0, was = false
    for (let frame = 0; frame < fps * 2; frame++) {
      juice.kick(1, true) // a topple every frame
      const holding = juice.update(dt, true, offset)
      if (holding) held += dt
      if (holding && !was) holds++
      was = holding
      // The longest single run of held frames stays inside the limit.
      assert.ok(held <= hitStopLimit * holds + 1e-9, fps + ' fps held ' + held)
    }
    assert.ok(holds >= 1 && holds <= 2 / .3 + 1, fps + ' fps: ' + holds + ' holds in 2 s')
  }
})

test('a kick without stop shakes but never freezes', () => {
  const juice = new ArenaJuice(), offset = new T.Vector3()
  juice.kick(1, true, false)
  assert.equal(juice.update(1 / 60, true, offset), false)
  assert.equal(juice.update(1 / 60, true, offset), false)
  assert.ok(offset.length() > 0)
})

test('Motion off: no shake and no hit-stop', () => {
  const juice = new ArenaJuice(), offset = new T.Vector3()
  for (let i = 0; i < 60; i++) {
    juice.kick(1, false)
    assert.equal(juice.update(1 / 60, false, offset), false)
    assert.equal(offset.length(), 0)
  }
  // On: a kick moves the camera and settles again.
  juice.kick(1, true)
  juice.update(1 / 60, true, offset)
  juice.update(1 / 60, true, offset)
  assert.ok(offset.length() > 0)
  for (let i = 0; i < 120; i++) juice.update(1 / 60, true, offset)
  assert.equal(offset.length(), 0)
})

test('comic words never cover each other: the bigger event keeps the spot', () => {
  const root = new T.Group()
  const fx = townFx(root)
  // Lens 8 m behind the car looking along -Z, as the chase camera.
  fx.view(0, 5.25, 8.65, 0, -1)
  fx.pop('break', 0, -10, .4)
  fx.pop('topple', .5, -10, 1)
  assert.deepEqual(fx.live().map(w => w.event), ['topple'])
  fx.pop('break', .3, -10, .4)
  assert.deepEqual(fx.live().map(w => w.event), ['topple'], 'a smaller word waits')
  // Far apart on screen: both show.
  fx.pop('solid', 25, -10, 1)
  assert.deepEqual(fx.live().map(w => w.event).sort(), ['solid', 'topple'])
  fx.update(1, true)
  assert.equal(fx.live().length, 0)
  fx.dispose()
})

test('a word at or behind the lens blocks no word on screen', () => {
  const fx = townFx(new T.Group())
  // The chase lens 8.65 m behind the car; the player topples a stack 2 m ahead.
  fx.view(0, 5.25, 8.65, 0, -1)
  fx.pop('topple', 0, -2, 1, true)
  fx.update(.4, true)
  // 0.4 s later the lens has passed that word: it is 2 m behind the lens.
  fx.view(0, 5.25, -4, 0, -1)
  fx.pop('topple', 6, -40, 1)
  fx.pop('break', -3, -14, .4)
  const shown = fx.live().map(w => w.z)
  assert.ok(shown.includes(-40), 'the topple ahead shows')
  assert.ok(shown.includes(-14), 'the crate ahead shows')
  // A word right at the lens blocks nothing either.
  fx.update(1, true)
  fx.view(0, 5.25, 0, 0, -1)
  fx.pop('blast', 0, 0, 1)
  fx.pop('break', 0, -12, .4)
  assert.ok(fx.live().some(w => w.z === -12))
  // Two words on one spot behind the lens would cover each other once the
  // camera turns: the bigger one keeps the spot there too.
  fx.update(1, true)
  fx.pop('topple', 0, 6, 1)
  fx.pop('break', .5, 6, .4)
  assert.deepEqual(fx.live().map(w => w.event), ['topple'])
  fx.dispose()
})

test('every topple and blast bursts its pop puffs, even when its word is refused', () => {
  const root = new T.Group()
  const fx = townFx(root)
  const puffs = root.getObjectByName('Pop puffs') as T.InstancedMesh
  fx.view(0, 5.25, 8.65, 0, -1)
  fx.pop('blast', 0, -10, 1)
  fx.update(.6, true)
  // The blast's word is still up and outranks a topple at the same spot.
  fx.pop('topple', .4, -10, 1)
  assert.deepEqual(fx.live().map(w => w.event), ['blast'])
  fx.update(1 / 60, true)
  assert.ok(puffs.count > 0, 'the refused topple still pops')
  fx.dispose()
})

test('the player\'s own topple or blast takes the spot from any word of equal or lower rank', () => {
  const fx = townFx(new T.Group())
  fx.view(0, 5.25, 8.65, 0, -1)
  // A rival's topple word is up; the player's own topple beside it shows.
  fx.pop('topple', 0, -10, 1)
  fx.pop('topple', .5, -10, 1, true)
  assert.deepEqual(fx.live().map(w => [w.event, w.x]), [['topple', .5]])
  // A rival's topple there now waits: the own word is the same rank.
  fx.pop('topple', .2, -10, 1)
  assert.deepEqual(fx.live().map(w => w.x), [.5])
  // The player's own blast takes the spot from the own topple.
  fx.pop('blast', .3, -10, 1, true)
  assert.deepEqual(fx.live().map(w => w.event), ['blast'])
  // A higher-ranked word keeps it: the player's own topple waits behind a blast.
  fx.pop('topple', .1, -10, 1, true)
  assert.deepEqual(fx.live().map(w => w.event), ['blast'])
  // Never two words over each other.
  const g = townFx(new T.Group())
  g.view(0, 5.25, 8.65, 0, -1)
  g.pop('bump', 0, -10, 1)
  g.pop('break', .6, -10, .4)
  g.pop('topple', .3, -10, 1, true)
  assert.deepEqual(g.live().map(w => w.event), ['topple'])
  fx.dispose()
  g.dispose()
})
