import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { blastGap, hornSignatures, type HornWho, type SceneCueName } from '../src/scene-cues'
import { crankSeconds, faderLoss, foleyRate, recipes, renderCue, renderScene } from '../src/scene-foley'
import { bedLufs, fanfareSeconds, renderRace, renderSong, riserSeconds } from '../src/scene-score'
import { momentary } from '../src/strip'

const names = Object.keys(recipes) as Exclude<SceneCueName, 'hush'>[]
const peak = (x:Float32Array) => { let top = 0; for (const v of x) top = Math.max(top, Math.abs(v)); return top }

test('every cue is made in code at its own level, whole at both ends and the same each time', () => {
  for (const name of names) {
    const {left, right, loop} = renderScene(name), recipe = recipes[name]
    assert.ok(left.length > foleyRate * .05, name)
    assert.ok(left.every(Number.isFinite) && right.every(Number.isFinite), name)
    const top = Math.max(peak(left), peak(right)), lufs = momentary([left, right]) - faderLoss
    assert.ok(top <= (recipe.peak ?? .8) + 1e-6, name + ' peaks at ' + top)
    // Short knocks reach their highest peak before their level.
    assert.ok(Math.abs(lufs - recipe.lufs) < .05 || lufs < recipe.lufs && top > .79, name + ' is at ' + lufs)
    if (!loop) assert.ok(Math.abs(left.at(-1)!) < 1e-6 && Math.abs(right.at(-1)!) < 1e-6, name + ' is cut off')
    else {
      // The turn of a loop is no bigger a step than the steps around it.
      let step = 0
      for (let i = 1; i < left.length; i++) step = Math.max(step, Math.abs(left[i] - left[i - 1]))
      assert.ok(Math.abs(left[0] - left.at(-1)!) <= step, name + ' clicks as it comes round')
      if (recipe.rise) assert.ok(Math.abs(left[0]) < .02 && Math.abs(left.at(-1)!) < .02, name + ' starts at ' + left[0])
      assert.ok(Math.abs(left.length / foleyRate - loop) < .001, name)
    }
  }
  for (const name of ['boots', 'ghost', 'start', 'reed'] as const) assert.deepEqual(renderCue(name), renderCue(name), name)
})
test('what comes back is another take, and no take stands apart from the rest', () => {
  for (const name of names.filter(n => recipes[n].varied)) {
    const takes = [1, 2, 3, 4, 5, 6].map(take => renderCue(name, {take}))
    for (let i = 1; i < takes.length; i++) assert.notDeepEqual(takes[i], takes[i - 1], name)
  }
})
test('an engine is as long as the scene holds it and lights its lamps on the catch', () => {
  assert.ok(Math.abs(renderCue('start', {pitch:.62, seconds:5}).length / foleyRate - 5) < .01)
  const rms = (x:Float32Array, a:number, b:number) => Math.sqrt(x.subarray(a * foleyRate, b * foleyRate).reduce((s, v) => s + v * v, 0) / ((b - a) * foleyRate))
  for (const car of ['cx30', 'lancer', 'massey', 'corolla'] as const) {
    const x = renderCue('start', {car})
    assert.ok(rms(x, crankSeconds + .1, crankSeconds + .4) > 1.5 * rms(x, .05, crankSeconds), car + ' catches')
  }
  assert.notDeepEqual(renderCue('start', {pitch:.62}), renderCue('start', {pitch:1.2}))
})
test('six people speak with their horns, and every signature is its own', () => {
  const seen = new Set<string>()
  for (const [who, {horn, blasts, pitch = 1}] of Object.entries(hornSignatures)) {
    seen.add([horn, blasts, pitch].join())
    const x = renderCue(('horn-' + who) as `horn-${HornWho}`, {room:'yard'})
    assert.ok(x.length / foleyRate > blasts.reduce((sum, b) => sum + b, 0) + blastGap * (blasts.length - 1))
  }
  assert.equal(seen.size, 6)
})
test('the two jokes: two takes of one reed, and nothing outside a scene may ask for it', async () => {
  const inside = renderScene('reed', {take:1, room:'cabin'}), outside = renderScene('reed', {take:2, room:'valley'})
  assert.ok(Math.abs(inside.left.length / foleyRate - 2.55) < .5)
  assert.ok(outside.left.length / foleyRate > 6.6)
  // At most 6 dB over a bed of -30.
  for (const s of [inside, outside]) assert.ok(momentary([s.left, s.right]) - faderLoss <= -23.9)
  // Half a second of nothing between the pop and the question.
  const gap = peak(renderCue('reed', {take:2, room:'cabin'}).subarray(.75 * foleyRate, .98 * foleyRate))
  assert.ok(gap < .03 * peak(outside.left), 'the held breath is ' + gap)
  // After four seconds of the joke and 1.75 s of waiting, the fell answers.
  const heard = (from:number, to:number) => momentary([outside.left, outside.right].map(
    channel => channel.subarray(from * foleyRate, to * foleyRate)))
  const softer = heard(0, 4) - heard(5.75, 6.65)
  assert.ok(Math.abs(softer - 12) < .25, 'the echo is ' + softer + ' dB below the joke')
  assert.ok(heard(5.2, 5.7) < heard(5.75, 6.65) - 12, 'the answer waits for the full pause')
  const src = new URL('../src/', import.meta.url), asks:string[] = []
  for (const file of await readdir(src, {recursive:true})) if (file.endsWith('.ts') && !/scene-(foley|cues|score|sound)\.ts$/.test(file)) {
    const text = await readFile(new URL(file, src), 'utf8')
    for (const _ of text.matchAll(/cue:\s*'reed'|(?:sceneCue|playCue|renderCue)\([^)]*'reed'/g)) asks.push(file)
  }
  assert.ok(asks.length <= 2, 'the reed is heard in ' + asks.join())
  assert.ok(asks.every(file => file.startsWith('cutscenes/')), asks.join())
})
test('the music under a scene and the race\'s own band', () => {
  const song = renderSong('neon', 20)
  assert.ok(Math.abs(momentary([song.left, song.right]) - bedLufs) < .6, 'the song is at ' + momentary([song.left, song.right]))
  assert.ok(peak(song.left) <= 1)
  assert.equal(song.left.length, 20 * foleyRate)
  assert.equal(renderSong('plan', 20).loop, 64 * 15 / 112)
  assert.ok(renderRace('riser').left.length / foleyRate >= riserSeconds)
  assert.ok(renderRace('fanfare').left.length / foleyRate >= fanfareSeconds)
  // The fill lands on the fifth beat whatever the song's tempo.
  for (const beat of [.375, .46]) {
    const {left} = renderRace('fill', beat), at = Math.round(4 * beat * foleyRate)
    assert.ok(peak(left.subarray(at, at + 1600)) > .6 * peak(left), 'beat ' + beat)
  }
})
