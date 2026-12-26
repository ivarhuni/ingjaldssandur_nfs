// The crowd and the wind of the motocross finish, on the game's own cue code: the
// cheer that is there already, a window in front, a window hidden, and once more.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { Group, Vector3 } from 'three'
import type { FieldContext } from '../src/field'
import { road624 } from '../src/road-624'
import { sceneFor } from '../src/window-sound'
import { roadUnder } from '../src/missions/motokross/site'
import type { Drive } from '../src/types'
import { game } from './sound-game'

registerHooks({
  resolve: (specifier, context, next) => specifier.endsWith('.css') ? { url: new URL(specifier, context.parentURL).href, shortCircuit: true } : next(specifier, context),
  load: (url, context, next) => url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context),
})
const { Motocross } = await import('../src/missions/motokross/mission')
const land = roadUnder(road624)

/** The race is won, the party cheers as src/party/party.ts does, unless the mission says that it has a crowd of its own, and everybody is on the way up. */
async function finish() {
  const { audio, live, wait } = game(), party = { done: false, play: { phase: 'throws' } }
  const ctx = { root: new Group(), light: 'evening', winter: false, track: road624, car: { position: new Vector3(), quaternion: { x: 0, y: 0, z: 0, w: 1 } }, ground: (x: number, z: number) => land.height(x, z), draw() {}, end() {}, say: () => true,
    sceneCue: (...ask: Parameters<typeof audio.sceneCue>) => audio.sceneCue(...ask) } as unknown as FieldContext
  const field = new Motocross(ctx, false, () => '')
  field.skipTo(3)
  // The way into the last lap is a film of its own.
  for (let i = 0; i < 90; i++) { field.update(1 / 30, {} as Drive); await wait(1 / 30) }
  Object.assign(field.frame, { party, win: (win: { crowd?: true }) => { if (!win.crowd) audio.sceneCue('cheer', { gain: 1.1 }) } })
  ;(field as unknown as { over(): void }).over()
  const held = () => [...live].filter(s => s.loop && s.end === Infinity).length
  return { audio, party, field, held, all: () => live.size, people: () => (field as unknown as { air?: { people: { gain: number } } }).air?.people.gain ?? 0, gate: () => (audio as unknown as { cueGate: GainNode }).cueGate.gain.value,
    async run(seconds: number) { for (let i = 0; i < seconds * 60; i++) { field.update(1 / 60, {} as Drive); await wait(1 / 60); await null } } }
}

test('one crowd claps from the flag on: loud at first, then on through the throws, and never two applauses over each other', async () => {
  const { run, held, all, people, field } = await finish()
  for (let i = 0; i < 40; i++) {
    await run(.25)
    // Whatever sounds counts, also what will stop by itself.
    assert.equal(all(), 2, 'one applause and the wind, after ' + (i + 1) / 4 + ' s')
    assert.equal(held(), 2)
    if (i === 5) assert(people() > 1, 'for a winner they clap loudly')
  }
  assert(people() > .25 && people() < .35, 'and then go on: ' + people())
  field.dispose()
})

test('behind another window the celebration is quiet, and it is there again when the window comes back', async () => {
  const { audio, party, run, held, gate, field } = await finish()
  const card = { hidden: false, screen: 'field-finish', celebrating: true, underway: true }
  await run(2)
  party.play.phase = 'page'; party.done = true
  await run(1)
  assert.equal(gate(), 1)
  audio.mode(sceneFor({ ...card, away: true }))
  await run(2)
  assert.equal(gate(), 0, 'nothing is heard from behind another window')
  audio.mode(sceneFor({ ...card, away: false }))
  await run(1)
  assert.equal(gate(), 1)
  assert.equal(held(), 2, 'the same two go on')
  field.dispose()
  // What is no celebration keeps the mix it had.
  for (const away of [false, true]) {
    assert.equal(sceneFor({ ...card, celebrating: false, away }), 'finish')
    assert.equal(sceneFor({ ...card, hidden: true, away }), 'silent')
    assert.equal(sceneFor({ ...card, screen: 'field', away }), 'race')
    assert.equal(sceneFor({ ...card, screen: 'field-pause', away }), 'pause')
    assert.equal(sceneFor({ ...card, screen: 'home', underway: false, away }), 'menu')
  }
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8')
  assert.match(main, /addEventListener\('blur',[^\n]*screen==='field-finish'\)windowSound\(true\)/)
  assert.match(main, /addEventListener\('focus',[^\n]*screen==='field-finish'\)windowSound\(false\)/)
})

test('a window that was hidden on the card: the crowd and the wind come back with it, also when they are thrown again', async () => {
  const { audio, party, run, held, field } = await finish()
  await run(2)
  party.play.phase = 'page'; party.done = true
  await run(1)
  audio.mode('silent')
  await run(1)
  assert.equal(held(), 0)
  audio.mode('race')
  party.play.phase = 'throws'; party.done = false
  await run(1)
  assert.equal(held(), 2, 'they were asked for again')
  field.dispose()
})
