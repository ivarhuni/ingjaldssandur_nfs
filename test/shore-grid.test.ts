import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import './shore-today'
import { MiniElement, miniDocument } from './mini-dom'
import type { NextRace } from '../src/next-race'
import type { Race } from '../src/race'
import type { Ground, GridHost } from '../src/shore/next-grid'
import { readProfile } from '../src/profile'

const {NextGrid} = await import('../src/shore/next-grid')

/** A yard with a grid that is built in one step, and a list of what was asked of it. */
function yard(t:TestContext) {
  miniDocument(t)
  const p = readProfile(null), told:string[] = [], scene = new MiniElement('div')
  let standing:unknown, quiet = true, fails = false, ready = () => {}
  const racers = () => Array.from({length:12}, (_, i) => ({distance:100 - 6 * i}))
  const ground = {get standing() { return standing },
    async start(race:Race, _tune:unknown, _ghost:unknown, light:string, _parallel:boolean, winter:boolean) {
      told.push('one ' + light + (winter ? ' in snow' : ''))
      standing = race
      await new Promise<void>(done => { ready = done })
      if (fails) throw Error('no memory')
    },
    async startSplit(race:Race, second:Race) { told.push('two, ' + race.racers.indexOf(second.player));standing = race },
    stop() { told.push('stop');standing = undefined }} as unknown as Ground
  const host:GridHost = {p, quiet:() => quiet, winterTitle:() => p.titleSeason === 'winter', race:(_next, two) => {
    const all = racers(), race = {racers:all, player:all[0]} as unknown as Race
    return {race, tune:{} as never, ...two ? {second:{race:{racers:all, player:all[1]} as unknown as Race, tune:{} as never, plate:'P2'}} : {}}
  }}
  const next = {track:{id:'brekka'}, light:'day', cars:Array.from({length:12}, (_, i) => ({id:'c' + i})), mine:'P1', competitive:true} as unknown as NextRace
  const grid = new NextGrid(scene as unknown as HTMLElement, host)
  return {p, told, grid, next, ground, standing:() => standing as Race|undefined, quiet(on:boolean) { quiet = on }, fail() { fails = true },
    raise:() => grid.raise(ground, grid.plan(next), () => 0), async built() { ready();await new Promise(setImmediate) }}
}

test('the next grid is built once, when nobody touches anything, and is seen when it is whole', async t => {
  const y = yard(t)
  y.quiet(false);y.raise()
  assert.deepEqual(y.told, [])
  y.quiet(true);y.raise();y.raise()
  assert.deepEqual(y.told, ['one day'])
  assert.equal(y.grid.seen, false)
  await y.built()
  assert.equal(y.grid.seen, true)
  y.raise()
  assert.equal(y.told.length, 1)
  y.grid.drop()
  assert.deepEqual([y.told.at(-1), y.grid.up, y.grid.seen], ['stop', false, false])
})

test('opponents glide closer when the level rises, and the player stands still', async t => {
  const y = yard(t)
  y.p.level = 'rookie'
  y.raise();await y.built()
  const far = y.standing()!.racers.map(r => r.distance)
  assert.equal(far[0], 100)
  y.p.level = 'pro'
  let steps = 0
  while (y.grid.frame(1 / 60)) if (++steps > 200) assert.fail('they never arrive')
  const near = y.standing()!.racers.map(r => r.distance)
  assert.ok(steps > 10, 'on their way, not at once')
  assert.equal(near[0], 100)
  assert.ok(far.every((at, i) => !i || at - near[i] === 26 || Math.abs(at - near[i] - 26) < 1e-9))
})

test('the row about two people puts two on the sea, the row about the sound leaves them there, and the camera has one again', async t => {
  const y = yard(t)
  y.raise();await y.built()
  y.grid.show({show:'split', at:'side'});y.raise();await y.built()
  assert.equal(y.told.at(-1), 'two, 1')
  assert.deepEqual(y.standing()!.racers.slice(0, 2).map(r => r.distance), [100, 94], 'both players in their own places')
  y.grid.show({show:'volume', of:'master', at:.5});y.raise()
  assert.equal(y.told.length, 2)
  y.grid.show({show:'camera', at:0});y.raise();await y.built()
  assert.equal(y.told.at(-1), 'one day')
})

test('the season of the title is on the sea when somebody has changed it, and not before', async t => {
  const y = yard(t)
  y.p.titleSeason = 'winter'
  y.raise();await y.built()
  y.grid.show({show:'season', at:'winter'});y.raise();await y.built()
  assert.deepEqual([y.told, y.grid.called], [['one day'], false])
  y.grid.season()
  assert.equal(y.grid.called, false, 'the green one is not shown on the way to the white one')
  y.raise();await y.built()
  assert.deepEqual([y.told, y.grid.called], [['one day','one day in snow'], true])
})

test('the painted yard stays until a row has something to show on the grid', async t => {
  const y = yard(t)
  y.raise();await y.built()
  for (const sea of [undefined, {show:'volume', of:'master', at:.5}, {show:'assist', on:true}, {show:'season', at:'auto'}] as const) {
    y.grid.show(sea)
    assert.equal(y.grid.called, false)
  }
  y.grid.show({show:'opponents', at:'club'})
  assert.equal(y.grid.called, true)
  y.grid.show({show:'volume', of:'master', at:.5})
  assert.equal(y.grid.called, true, 'and then it stays')
  y.grid.drop()
  assert.equal(y.grid.called, false)
})

test('a grid that cannot be built leaves the painted yard', async t => {
  const y = yard(t), said = t.mock.method(console, 'warn', () => undefined)
  y.fail()
  y.raise();await y.built()
  assert.deepEqual([y.grid.up, y.grid.seen, said.mock.callCount()], [false, false, 1])
})

test('a grid that could not be built is not tried in every picture, but again when something else is asked for', async t => {
  const y = yard(t), warn = console.warn
  console.warn = () => undefined
  t.after(() => { console.warn = warn })
  y.fail();y.raise();await y.built()
  assert.deepEqual([y.told, y.grid.up], [['one day','stop'], false], 'and what stood half built is taken away')
  for (let n = 0; n < 5; n++) y.raise()
  assert.equal(y.told.length, 2)
  y.grid.season();y.p.titleSeason = 'winter';y.grid.season();y.raise();await y.built()
  assert.equal(y.told[2], 'one day in snow')
  y.grid.drop();y.raise()
  assert.equal(y.told.at(-1), 'one day', 'and when the menu is opened anew')
})

test('what a row asked for is forgotten when the menu shuts, also before anything was built', async t => {
  const y = yard(t)
  y.p.titleSeason = 'winter'
  y.grid.show({show:'split', at:'side'});y.grid.season()
  y.grid.drop()
  y.raise();await y.built()
  assert.deepEqual([y.told, y.grid.called], [['one day'], false])
})
