import assert from 'node:assert/strict'
import test from 'node:test'
import { cars } from '../src/cars'
import { Cup, cupKey, roundLapMetres, splitCupKey } from '../src/cup'
import { laterCupSuffix, readCupSave, writeCupSave } from '../src/cup-saves'
import { LapGhost } from '../src/lap-ghost'
import { plateStyles } from '../src/plates'
import { archivedRecord, circuitBoards, circuitWon, ghostKey, readProfile, record, type CourseVersion, type Profile } from '../src/profile'
import { createProgression } from '../src/progression'
import { circuit, racingTracks, tracks } from '../src/tracks'
import type { Track } from '../src/types'

// Synthetic saves only. This build races version 5, the set-piece generation.
// A version 4 build is asked for by its number, and version 6 stands for the next.
const ids = racingTracks.map(t => t.id)
const board = (shift:number, count = ids.length) => Object.fromEntries(ids.slice(0, count).map((id, i) =>
  [id, { place:1 + (i + shift) % 12, car:cars[(i + shift) % cars.length].id, time:150 + i + shift / 10, wins:(i + shift) % 3 }]))
const grids = (boards:Record<string,unknown>) => Object.fromEntries(Object.keys(boards).map(id => [id, 12]))
const results = board(0), assistedResults = board(5, 6)
const family = { results:{ brekka:{ place:2, car:cars[1].id, time:240, wins:4 } }, assistedResults:{} }
const stageBests = { cx30:{ kit:'street', splits:[10, 20, 30] } }
const v4 = JSON.stringify({
  courseVersion:4, car:'cx30', track:'hals', results, assistedResults,
  placementGrids:{ results:grids(results), assistedResults:grids(assistedResults) },
  familyCircuits:family, stageBests, assistedStageBests:stageBests,
})

// A Cup as the version 4 build wrote it, and the generation after this one.
const asV4 = (save:string|undefined) => save!.replace('"courseVersions":[5]', '"courseVersions":[4]')
const six = 6 as CourseVersion

test('version 4 boards move to the stunt archive at version 5 and stay dormant until then', () => {
  const today = readProfile(v4, 4)
  assert.equal(today.courseVersion, 4)
  assert.deepEqual(today.results, results)
  assert.equal(today.stuntCircuits, undefined)
  assert.deepEqual(readProfile(JSON.stringify({ ...JSON.parse(v4), stuntCircuits:{ results } }), 4), today)

  const next = readProfile(v4)
  assert.equal(next.courseVersion, 5)
  assert.deepEqual([next.results, next.assistedResults], [{}, {}])
  assert.deepEqual(next.stuntCircuits, {
    results, assistedResults, placementGrids:{ results:grids(results), assistedResults:grids(assistedResults) },
  })
  assert.deepEqual(next.familyCircuits, today.familyCircuits)
  assert.deepEqual([next.stageBests, next.assistedStageBests], [today.stageBests, today.assistedStageBests])
  assert.equal(circuitBoards(next).length, 3)
  for (const id of ids) {
    for (const assisted of [false, true]) {
      assert.equal(circuitWon(next, id, assisted), circuitWon(today, id, assisted), id)
      assert.deepEqual(archivedRecord(next, id, assisted), (assisted ? assistedResults : results)[id] ??
        (id === 'brekka' && !assisted ? family.results.brekka : undefined))
    }
  }
  // The newest earlier layout is the one shown as "Old layout".
  assert.deepEqual(archivedRecord(next, 'brekka', false), results.brekka)
  assert.deepEqual(archivedRecord(today, 'brekka', false), family.results.brekka)

  // A first record on the new layout starts a fresh board beside the archive.
  const track = racingTracks.find(t => t.id === 'hals')!
  assert.ok(record(next, track, cars[0], 7, 300, false))
  const saved = readProfile(JSON.stringify(next), 5)
  assert.deepEqual(saved, next)
  assert.equal(saved.results.hals.place, 7)
  assert.deepEqual(saved.stuntCircuits?.results.hals, results.hals)
})

test('a version 4 build carries a version 5 save through its own saves without losing either board', () => {
  // The newer build moves today's boards aside and earns a first best on its layout.
  const next = readProfile(v4, 5)
  assert.ok(record(next, racingTracks.find(t => t.id === 'hals')!, cars[0], 7, 300, false))
  const newer = JSON.stringify({ ...next, futureField:{ lights:2 } })

  // Back on this build, the version 4 boards are current again.
  const back = readProfile(newer, 4)
  assert.equal(back.courseVersion, 4)
  assert.deepEqual([back.results, back.assistedResults], [results, assistedResults])
  for (const id of ids) assert.equal(circuitWon(back, id), circuitWon(readProfile(v4, 4), id), id)
  const astun = racingTracks.find(t => t.id === 'astun')!
  assert.ok(record(back, astun, cars[0], 1, results.astun.time - 1, false))
  // Two saves and reads later, the newer board and field are still there.
  const twice = JSON.stringify(readProfile(JSON.stringify(back), 4))
  assert.deepEqual(JSON.parse(twice).later.futureField, { lights:2 })
  assert.deepEqual(JSON.parse(twice).later.results, next.results)

  // The newer build gets its board back, and this build's new best is archived.
  const again = readProfile(twice, 5)
  assert.equal(again.later, undefined)
  assert.deepEqual(again.results, next.results)
  assert.equal(again.stuntCircuits?.results.astun.time, results.astun.time - 1)
  assert.equal(again.stuntCircuits?.results.astun.wins, results.astun.wins + 1)
  assert.deepEqual(again.stuntCircuits?.assistedResults, assistedResults)
  assert.deepEqual(again.familyCircuits, next.familyCircuits)
})

test('a build sets aside a Cup save it cannot read instead of replacing it', () => {
  const entries = new Map<string, string>()
  const store = { getItem:(key:string) => entries.get(key) ?? null,
    setItem:(key:string, value:string) => { entries.set(key, value) }, removeItem:(key:string) => { entries.delete(key) } }
  const old = new Cup(cars[0])
  old.record(finish(old))
  const moved = Cup.restore(asV4(old.serialize()), 'rookie', false, six)!
  moved.record(finish(moved))
  const newer = moved.serialize()!
  entries.set(cupKey, newer)
  assert.equal(readCupSave(store, false, 'rookie'), undefined)
  const fresh = new Cup(cars[1])
  fresh.record(finish(fresh))
  writeCupSave(store, fresh, fresh.checkpoint()!)
  assert.equal(entries.get(cupKey + laterCupSuffix), newer)
  assert.equal(readCupSave(store, false, 'rookie')?.player, cars[1])
  assert.equal(Cup.restore(entries.get(cupKey + laterCupSuffix)!, 'rookie', false, six)?.round, 3)
  // A readable save is replaced as before, and the waiting one is untouched.
  const another = new Cup(cars[2])
  another.record(finish(another))
  writeCupSave(store, another, another.checkpoint()!)
  assert.equal(entries.get(cupKey + laterCupSuffix), newer)
})

test('session ghosts stay keyed by car and assist and replay only on their own layout', () => {
  const track = racingTracks[0]
  const ghost = new LapGhost(track)
  assert.equal(ghostKey(cars[0], true), 'assist:' + cars[0].id)
  assert.ok(ghost.matches({ ...track }))
  assert.ok(!ghost.matches({ ...track, length:track.length * 2.2 }))
})

function finish(cup:Cup, margin = 0) {
  const track = cup.raceTrack
  const racers = [cup.player, ...cup.rivals].map((car, seat) => ({
    car, distance:track.length * track.laps - (seat && margin ? margin + seat : 0),
    finished:seat && margin ? null : 120 + seat,
  }))
  return { track, player:racers[0], racers }
}

test('Cups saved on version 4 resume at version 5 and score the rest there', () => {
  for (const second of [undefined, cars[1]]) {
    const cup = new Cup(cars[0], undefined, 'rookie', false, second)
    cup.record(finish(cup))
    const saved = JSON.parse(asV4(cup.serialize()))
    assert.deepEqual(saved.courseVersions, [4])
    const resumed = Cup.restore(JSON.stringify(saved), 'rookie', !!second, 5)!
    assert.equal(resumed.round, 2)
    assert.equal(resumed.secondCar, second)
    assert.deepEqual(resumed.standings, cup.standings)
    resumed.record(finish(resumed))
    const next = JSON.parse(resumed.checkpoint()!)
    assert.deepEqual(next.courseVersions, [4, 5])
    assert.equal(Cup.restore(JSON.stringify(next), 'rookie', !!second, 5)?.round, 3)
    // A version 4 build cannot read a later layout, and no round goes back.
    assert.equal(Cup.restore(JSON.stringify(next), 'rookie', !!second, 4), undefined)
    for (const courseVersions of [[5, 4], [4, 6], [6, 6], [4, '5']]) {
      assert.equal(Cup.restore(JSON.stringify({ ...next, courseVersions }), 'rookie', !!second, 5), undefined)
    }
  }
})

test('a Club win on version 4 keeps its own lap metres and three laps at version 5', async () => {
  for (const id of ids) {
    const card = (await import('../src/course-' + id)).v4
    const site = tracks.find(t => t.id === id)!
    const built:Track = circuit({ ...site, laps:3, width:card.width, difficulty:card.difficulty, description:card.description }, card.plan, card.grade)
    assert.equal(roundLapMetres({ id, length:1 }, 4, 5), built.length, id)
    assert.equal(roundLapMetres({ id, length:1 }, 5), 1)
  }
  const brekka = roundLapMetres({ id:'brekka', length:0 }, 4, 5)!
  const field = cars.slice(0, 12).map(c => c.id)
  const order = field.map((_, seat) => seat)
  for (const gap of [-1, 1]) {
    const saved = { version:3, route:['brekka', 'saebol', 'airport'], field, results:[order], level:'club', retries:0,
      courseVersions:[4], times:[{ time:300, unit:'m', margin:brekka * 3 / 10 + gap }] }
    const cup = Cup.restore(JSON.stringify(saved), 'rookie', false, 5)!
    cup.record(finish(cup, cup.track.length))
    const last = Cup.restore(cup.checkpoint()!, 'rookie', false, 5)!
    last.record(finish(last))
    assert.ok(last.complete)
    assert.equal(last.challenge, gap > 0 ? 'pro' : undefined)
  }
})

test('plate stamps from version 4 boards and Cups survive the move to version 5', () => {
  const at = (id:string) => racingTracks.find(t => t.id === id)!
  const solo = new Cup(cars[0], ['astun', 'hals', 'hraun'].map(at))
  const split = new Cup(cars[0], undefined, 'rookie', false, cars[1])
  for (const cup of [solo, split]) cup.record(finish(cup))
  // The solo Cup played its second round after the move.
  const moved = Cup.restore(asV4(solo.serialize()), 'rookie', false, 5)!
  moved.record(finish(moved))
  const profile = JSON.stringify({ courseVersion:4,
    assistedResults:Object.fromEntries(['saebol', 'alfadalur'].map(id => [id, results[id]])) })
  for (const current of [4, 5] as const) {
    const data = new Map([[cupKey, moved.serialize()!], [splitCupKey, asV4(split.serialize())]])
    const storage = { getItem:(key:string) => data.get(key) ?? null, setItem:(key:string, value:string) => { data.set(key, value) } }
    const book = createProgression(() => storage, () => assert.fail('a restore is silent'), current)
    book.restoreProgress(readProfile(profile, current) as Profile)
    // A version 4 build cannot read a round scored on version 5, so it lacks one stamp.
    assert.equal(book.plateReward('champion').unlocked, current === 5, 'version ' + current)
    assert.equal(plateStyles.filter(id => book.plateReward(id).unlocked).length, plateStyles.length - +(current === 4))
  }
})
