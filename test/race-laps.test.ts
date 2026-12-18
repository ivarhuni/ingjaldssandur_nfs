// A full race of two laps on today's cards, behind the dev switch that
// races another lap count before the flip (raceLaps in src/tracks.ts).
// The switch must be set before the game loads, so the game is imported
// after it.
import assert from 'node:assert/strict'
import test from 'node:test'
process.env.SANDUR_LAPS = '2'
delete process.env.SANDUR_COURSES
const { courseCard } = await import('../src/course-cards')
const { courseGeneration, courseGenerations } = await import('../src/family-circuits')
const { isFullRace, raceLaps, racingTracks } = await import('../src/tracks')
const { Cup, cupLaps } = await import('../src/cup')
const { Race } = await import('../src/race')
const { cars, makeTune } = await import('../src/cars')
const { FlightChain, silkJump } = await import('../src/flight-prizes')
const { makeSilk } = await import('../src/race-silk')

const gas = {steer: 0, throttle: 1, brake: 0, clutch: 0, boost: false, handbrake: false,
  shiftUp: false, shiftDown: false, reset: false}

test('the switch races two laps on the v4 cards, Cup rounds included', () => {
  assert.equal(courseGeneration, 4)
  assert.equal(raceLaps, 2)
  assert.equal(cupLaps, 2)
  for (const track of racingTracks) {
    assert.equal(courseCard(track), courseGenerations[track.id].v4, track.id)
    assert.equal(track.laps, 2, track.id)
    assert.ok(isFullRace(track), track.id)
    for (const laps of [1, 3]) assert.ok(!isFullRace({...track, laps}), track.id + ' ' + laps)
  }
  const cup = new Cup(cars[0], racingTracks.slice(0, 3))
  assert.equal(cup.raceTrack.laps, 2)
  assert.ok(isFullRace(cup.raceTrack))
})

test('an assisted Rookie race on a v4 card ends after two laps with the full-race festival built', () => {
  const track = racingTracks.find(t => t.id === 'brekka')!
  const race = new Race(track, cars[0], makeTune(cars[0]), false, 'rookie', 0, true)
  assert.equal(race.racers.length, 12)
  assert.ok(race.bell, 'the bell relay is built for a full race')
  assert.equal(new Race(track, cars[0], makeTune(cars[0]), false, 'rookie', 1, true).bell, undefined)
  const limit = (race.countdown + 2 * 110) * 120
  for (let tick = 0; tick < limit && race.player.finished === null; tick++) {
    race.step(1 / 120, gas)
    assert.ok(Math.abs(race.player.lateral) < race.player.limit)
  }
  assert.notEqual(race.player.finished, null)
  assert.equal(race.lapTimes.length, 2)
  assert.equal(race.player.distance, 2 * track.length)
})

// Every gate a full race opens, one feature a circuit, in a quick assisted
// Rookie race. A timed lap builds none but the runway formation.
const features = {
  brekka: 'bell', astun: 'garden', saebol: 'whales', hraun: 'mitten', vonarland: 'lanterns', 'saebol-1': 'gulls',
  alfadalur: 'starLift', 'saebol-3': 'parade', villingadalur: 'tern', hals: 'driftKite', airport: 'formation',
} as const

test('a two-lap race builds the festival feature of every circuit', () => {
  assert.deepEqual(Object.keys(features).sort(), racingTracks.map(t => t.id).sort())
  for (const track of racingTracks) {
    const field = features[track.id as keyof typeof features]
    const race = new Race(track, cars[0], makeTune(cars[0]), false, 'rookie', 0, true)
    assert.ok(race[field], track.id + ' ' + field)
    if (track.id === 'astun') assert.ok(race.pinwheelGust)
    if (track.id !== 'airport') assert.equal(new Race(track, cars[0], makeTune(cars[0]), false, 'rookie', 1, true)[field], undefined, track.id)
  }
})

test('a Pro Cup round of two laps keeps the Cup grid', () => {
  const car = cars[0]
  const cup = new Cup(car, racingTracks.slice(0, 3), 'pro')
  const rivals = cars.filter(c => c.id !== car.id).slice(0, 11)
  const grid = (track: typeof cup.raceTrack) => (new Race(track, car, makeTune(car), false, 'pro', 0, false, rivals) as unknown as {cupGrid: boolean}).cupGrid
  assert.equal(cup.raceTrack.laps, 2)
  assert.equal(grid(cup.raceTrack), true)
  assert.equal(grid({...cup.raceTrack, laps: 3}), false)
})

test('the silk game splits the deck in two and two laps win both colours', () => {
  for (const track of racingTracks) {
    const silk = silkJump(track)!
    assert.equal(silk.split, 0, track.id)
    assert.equal(silk.full, 5, track.id)
    assert.ok(makeSilk(track, () => {}), track.id)
    const chain = new FlightChain(track)
    for (const [lap, side] of [-1, 1].entries()) {
      const station = lap * track.length + silk.lip
      chain.step(station - 1, side * .5, 50)
      chain.step(station + 1, side * .5, 50)
      assert.equal(chain.silkLane, side, track.id)
    }
    assert.equal(chain.silkMask, silk.full, track.id)
  }
})
