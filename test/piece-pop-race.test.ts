// The pop kit in a real race (decision 2.4 in .studio/t3/tracks/decision.md,
// Fable 2.4 #3): a full Rookie grid with the accelerator held, two laps, on
// every card with pop pieces. The player bursts a unit at every row that
// stands across the road on both laps, however many rivals got there first.
//
// The switch races the v5 cards in this test's own process. It must be set
// before the game loads, so the game is imported after it.
import assert from 'node:assert/strict'
import test from 'node:test'
process.env.SANDUR_COURSES = '5'
const { cars, makeTune } = await import('../src/cars')
const { courseCard } = await import('../src/course-cards')
const { Race } = await import('../src/race')
const { racingTracks } = await import('../src/tracks')
const { PopField, popLayout, popSites } = await import('../src/piece-pop')

const held = {throttle: 1, steer: 0, brake: 0, clutch: 0, boost: false, handbrake: false, shiftUp: false, shiftDown: false, reset: false}
const dt = 1 / 120

for (const id of ['brekka', 'vonarland', 'saebol-1', 'airport']) for (const throttle of [1, .8]) {
  test(id + ': the held player bursts every row of every pop piece on both laps at throttle ' + throttle, () => {
    const track = racingTracks.find(t => t.id === id)!
    const specs = (courseCard(track)?.pieces ?? []).filter(p => p.kind === 'dress' && p.profile === 'pop')
    assert.ok(specs.length, id + ' has pop pieces')
    const rows = specs.flatMap(spec => popSites(spec, popLayout(spec, track.width)).map((site, row) => ({site, name: spec.id + ' row ' + (row + 1)})))
    const field = new PopField(track.length, rows.map(r => r.site))
    const race = new Race({...track, laps: 2}, cars[0], makeTune(cars[0]), false, 'rookie', 0, true)
    assert.equal(race.racers.length, 12)
    const L = track.length, humans = new Uint8Array(race.racers.length)
    humans[0] = 1
    const burst = rows.map(() => [0, 0])
    const drive = {...held, throttle}
    for (let tick = 0; tick < (race.countdown + 2 * L / 15) / dt && race.player.finished === null; tick++) {
      race.step(dt, drive)
      const events = field.step(race.racers, dt, humans)
      for (let e = 0; e < events.count; e++) {
        if (events.racer[e]) continue
        let row = 0
        while (row + 1 < rows.length && events.unit[e] >= field.unitIndex(row + 1)) row++
        const lap = Math.floor(race.player.distance / L)
        if (lap < 2) burst[row][lap]++
      }
    }
    assert.notEqual(race.player.finished, null, id + ' finished')
    const missed = rows.flatMap(({site, name}, row) => site.across ? [0, 1].filter(lap => !burst[row][lap]).map(lap => name + ' lap ' + (lap + 1)) : [])
    assert.deepEqual(missed, [])
  })
}
