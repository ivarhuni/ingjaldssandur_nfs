// Item rows and the silk game on the long cards, behind the dev switches
// that race the v5 cards over two laps. Placed rows keep their own
// stations, off any even pitch, and a piece's kind may add rows of its
// own. The switches must be set before the game loads, so the game is
// imported after them.
import assert from 'node:assert/strict'
import test from 'node:test'
process.env.SANDUR_COURSES = '5'
process.env.SANDUR_LAPS = '2'
const { courseCard } = await import('../src/course-cards')
const { courseGenerations } = await import('../src/family-circuits')
const { RaceItems } = await import('../src/race-items')
const { nearestRow, raceRows, rowAfter } = await import('../src/race-rows')
const { raceStunts } = await import('../src/race-stunts')
const { racingTracks } = await import('../src/tracks')
const { FlightChain, silkJump } = await import('../src/flight-prizes')
const { airCues, airLift } = await import('../src/piece-air')
const { makeSilk } = await import('../src/race-silk')
const { Race } = await import('../src/race')
const { cars, makeTune } = await import('../src/cars')
const { pieceKinds } = await import('../src/set-piece')

const dt = 1 / 120
const long = racingTracks.filter(track => courseCard(track) === courseGenerations[track.id].v5)
const driver = (distance = 0, lateral = 0) => ({distance, lateral, speed: 36, finished: null})

test('the switches race all eleven v5 cards over two laps', () => {
  assert.equal(long.length, 11)
  for (const track of long) assert.equal(track.laps, 2, track.id)
})

test('the row lookups find placed rows by station', () => {
  const rows = [{distance: 90}, {distance: 600}, {distance: 1512}, {distance: 1600}]
  assert.equal(nearestRow(rows, 0), 0)
  assert.equal(nearestRow(rows, 1490), 2)
  assert.equal(nearestRow(rows, 1555), 2)
  assert.equal(nearestRow(rows, 1557), 3)
  assert.equal(nearestRow(rows, 9000), 3)
  assert.equal(nearestRow([], 10), -1)
  assert.equal(rowAfter(rows, 0), 0)
  assert.equal(rowAfter(rows, 600), 1)
  assert.equal(rowAfter(rows, 601), 2)
  assert.equal(rowAfter(rows, 1601), 4)
})

// Each pad and cog alone: an empty car lined up with it drives through
// its row on each lap, with no magnet. A cog on the quick side of a fork's
// divider is out of reach by design; every row keeps one in reach.
test('every placed row on every v5 card is collectable on both laps', () => {
  const missed: string[] = [], unreached: string[] = []
  let placed = 0
  for (const track of long) {
    const layout = new RaceItems(track, [driver()]), {forks} = raceStunts(track)
    assert.ok(layout.gates.length > 0, track.id)
    const rows = new Set(layout.gates.map(g => g.distance))
    for (const [index, {kind, lateral, distance}] of layout.gates.entries()) {
      const fork = forks.find(f => distance >= f.start && distance <= f.end)
      if (kind === 'mud' || (kind === 'crate' && fork && fork.fastSide * lateral >= 0)) continue
      rows.delete(distance)
      placed++
      const car = driver(0, lateral)
      const items = new RaceItems(track, [car]), gate = items.gates[index]
      for (let lap = 0; lap < track.laps; lap++) {
        // A twin cog can have filled two windows on the previous lap.
        items.player.rack.length = 0
        items.player.pad = 0
        let got = false
        for (let x = -27; x <= 27 && !got; x += .3) {
          car.distance = lap * track.length + gate.distance + x
          items.stepAll(dt, [{}])
          got = gate.kind === 'pad' ? items.player.pad > 0 : items.player.held !== null
        }
        const at = track.id + ' ' + gate.kind + ' ' + gate.distance + ' lap ' + (lap + 1)
        if (!got) missed.push(at)
        // The cog hides for this driver alone, as the one this lap took.
        else if (gate.kind === 'crate' && (items.choiceAt(0).pickup !== gate || !items.collected(gate))) missed.push(at + ' shown')
      }
    }
    for (const distance of rows) unreached.push(track.id + ' ' + distance)
  }
  assert.deepEqual(unreached, [], 'rows with nothing in reach')
  assert.ok(placed > 250, String(placed))
  assert.deepEqual(missed, [], missed.length + ' of ' + placed * 2 + ' pickups missed')
})

test('a hosted seat\'s last cog is the one its guest hides', () => {
  for (const track of long) {
    const car = driver()
    const items = new RaceItems(track, [car])
    for (const gate of items.gates) {
      if (gate.kind !== 'crate') continue
      car.distance = gate.distance
      items.showChoice(0, false, 2.2, 0, gate)
      assert.ok(items.collected(gate), track.id + ' ' + gate.distance)
      for (const other of items.gates) if (other !== gate && other.distance !== gate.distance)
        assert.ok(!items.collected(other), track.id + ' ' + other.distance)
    }
  }
})

test('pilots aim for the next row by station', () => {
  for (const track of long) {
    const items = new RaceItems(track, [driver()])
    const upcoming = (at: number) => (items as unknown as {upcoming(at: number, lookahead: number): {distance: number} | undefined}).upcoming(at, 121)
    for (const {distance} of raceRows(track)) {
      for (const gap of [1, 40, 90]) if (distance - gap >= 0) assert.equal(upcoming(distance - gap)?.distance, distance, track.id + ' ' + distance + ' ' + gap)
    }
  }
})

test('a kind\'s pads join the item rows by station on every lap', () => {
  const dress = pieceKinds.dress as {pads?: (spec: {start: number, span: number}) => readonly {distance: number, line: 'centre'}[]}
  const before = dress.pads
  try {
    dress.pads = spec => [{distance: spec.start + spec.span / 2, line: 'centre'}]
    const track = long.find(t => t.id === 'brekka')!
    const added = courseCard(track)!.pieces.filter(p => p.kind === 'dress').map(p => p.start + p.span / 2)
    assert.ok(added.length > 0)
    const items = new RaceItems(track, [driver()])
    for (const distance of added) {
      const gates = items.gates.filter(g => g.distance === distance)
      assert.ok(gates.length > 0, String(distance))
      const gate = gates.find(g => g.kind === 'pad') ?? gates[0]
      const car = driver(0, gate.lateral), run = new RaceItems(track, [car])
      for (let lap = 0; lap < track.laps; lap++) {
        run.player.held = null
        run.player.pad = 0
        let got = false
        for (let x = -27; x <= 27 && !got; x += .3) {
          car.distance = lap * track.length + distance + x
          run.stepAll(dt, [{}])
          got = run.player.pad > 0 || run.player.held !== null
        }
        assert.ok(got, distance + ' lap ' + (lap + 1))
      }
    }
    const stations = items.gates.map(g => g.distance)
    assert.deepEqual(stations, [...stations].sort((a, b) => a - b))
  } finally {
    dress.pads = before
  }
})

// The silk game picks a colour where the car leaves the road on its piece,
// whatever the piece's air profile: a ramp's lip, a float's launch pad, a
// glide's plate.
test('every v5 card races the silk game on its own piece', () => {
  for (const track of long) {
    const card = courseCard(track)!, spec = card.pieces.find(p => p.id === card.silk)!
    const silk = silkJump(track)
    assert.ok(silk, track.id + ' ' + spec.profile)
    const launch = airCues(spec, 0).find(cue => cue.name === 'launch')!.at
    assert.deepEqual([silk.start, silk.end], [spec.start, spec.start + spec.span], track.id)
    assert.ok(Math.abs(silk.lip - (spec.start + launch * spec.span)) < 1e-9, track.id)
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

test('the silk streamers rise with a piece off the ramp\'s arc', () => {
  const off = long.filter(track => !['ramp', 'big'].includes(silkJump(track)!.piece.profile))
  assert.deepEqual(off.map(track => track.id).sort(), ['airport', 'hals'])
  for (const track of off) {
    const {start, end, lip, piece} = silkJump(track)!
    const car = cars[0], race = new Race(track, car, makeTune(car), false, 'rookie', 0, true)
    const flight = new FlightChain(track), scene = Object.assign(race, {flight}), p = scene.player
    const art = makeSilk(track, () => {})!
    p.speed = 44
    p.lateral = 2
    const at = start + (end - start) * .45
    for (let d = lip - 1; d < at; d++) flight.step(d, p.lateral, p.speed)
    flight.step(at, p.lateral, p.speed)
    p.distance = at
    art.update(scene, true, false)
    assert.ok(art.root.visible, track.id)
    const y = art.root.geometry.getAttribute('position')
    let low = Infinity
    for (let i = 0; i < y.count; i++) low = Math.min(low, y.getY(i))
    const lift = airLift(track, piece, 0, .45, p.lateral)
    assert.ok(lift > 3, track.id)
    assert.ok(low > track.at(at).position.y + lift, track.id + ' ' + low)
  }
})
