import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import {
  cardHasFeature, courseAnchor, courseCard, courseFeatures, coursePiece, courseProblems, courseQuietZones,
  type CourseCard, type CourseFeature,
} from '../src/course-cards'
import { courseGenerations } from '../src/family-circuits'
import { Festival } from '../src/race-festival-kit'
import { raceFestival } from '../src/race-festival'
import { cardRows, firstRaceRow, raceRows } from '../src/race-rows'
import { cardForks, raceStunts } from '../src/race-stunts'
import { road624 } from '../src/road-624'
import { racingTracks, tracks } from '../src/tracks'
import type { Track } from '../src/types'

// The layouts as they stood before the course cards, copied from the code
// that held them. The cards must reproduce every value bit for bit.
type Beat = [start: number, span: number]
const today: Record<string, {
  length: number, at: string, lines: string[], jumps: Beat[], fords: Beat[], loop?: Beat,
  badge: number, anchors: Record<string, number>,
}> = {
  brekka: {
    length: 3140.343831947, at: '67a359a0d8355204d70dfe704ea15494619625f149b7e36984203eac166b265c',
    lines: ['cogs', 'centre', 'right', 'split', 'cogs', 'bank', 'centre', 'split', 'cogs', 'left', 'centre'],
    jumps: [[417,114],[2420,120]], fords: [[1372,46]], loop: [996,186],
    badge: 0, anchors: { 'bell.call': 290, 'sheep.kites': 295, 'bell.gate': 630 },
  },
  astun: {
    length: 2851.382228979914, at: '47b18f90b59422b5976c23786723281769a0f9c80d2effd5d1de287b2b4c9276',
    lines: ['cogs', 'centre', 'split', 'left', 'cogs', 'centre', 'bank', 'right', 'split', 'centre'],
    jumps: [[449,132],[1600,112]], fords: [[1104,46],[2266,62]],
    badge: 1, anchors: { 'garden.open': 185, 'garden.choose': 270, 'garden.peak': 286, 'garden.close': 449 },
  },
  saebol: {
    length: 3140.8335225707524, at: '566c56c7fd7b9de31809e3e35792bd8f80f0bdbe84133ea75dd4d6e9f80841f1',
    lines: ['cogs', 'centre', 'bank', 'split', 'cogs', 'left', 'centre', 'split', 'right', 'cogs', 'centre'],
    jumps: [[1032,140],[1854,106]], fords: [[516,58],[2551,66]],
    badge: 1, anchors: { 'whale.surface': 1760, 'whale.balloons': 1860, 'shell.kite': 2600 },
  },
  hraun: {
    length: 3093.8660434852923, at: '3ff48ee131f7bcb7bf13766b5fe71036d8d06ddd3ce7dafd34a08796efd4089f',
    lines: ['cogs', 'centre', 'cogs', 'bank', 'right', 'split', 'centre', 'left', 'cogs', 'bank', 'centre'],
    jumps: [[735,122],[2700,138]], fords: [[467,44],[1850,54]], loop: [1542,186],
    badge: 0, anchors: { 'mitten.farmer': 446, 'mitten.catch': 467, 'mitten.drop': 516 },
  },
  vonarland: {
    length: 2854.942543724875, at: '4832b62e2fe555ce2494498274db1b4dcedc44418e1ac5c3be0aea8686d3b0e3',
    lines: ['cogs', 'centre', 'left', 'split', 'centre', 'cogs', 'bank', 'split', 'right', 'centre'],
    jumps: [[422,126],[1288,115]], fords: [[996,45],[1620,58]],
    badge: 1, anchors: { 'lanterns.wake': 165, 'lanterns.row': 225, 'lanterns.garden': 411, 'lanterns.end': 491 },
  },
  'saebol-1': {
    length: 3097.0950444119617, at: '7c0c35bfe07a279627878593fd806007ed3a8f3d97b977e69c0e2c146a6b2a33',
    lines: ['cogs', 'centre', 'right', 'centre', 'cogs', 'split', 'centre', 'bank', 'split', 'left', 'cogs'],
    jumps: [[1290,132],[2130,141]], fords: [[430,64],[1650,55]],
    badge: 0, anchors: { 'gulls.line': 960, windsocks: 1190 },
  },
  alfadalur: {
    length: 3147.9291818355473, at: '94be734475a0eca57dc85266d43fb74af652888228e396c35fed719366efeb84',
    lines: ['cogs', 'centre', 'left', 'bank', 'split', 'cogs', 'right', 'centre', 'split', 'centre', 'cogs'],
    jumps: [[1048,111],[2720,134]], fords: [[795,54],[2180,45]], loop: [1264,190],
    badge: 0, anchors: { 'stars.mobile': 245, 'star.pickup': 2180, 'star.deliver': 2350 },
  },
  'saebol-3': {
    length: 3087.640513063043, at: 'c963f3ec54900e9fe154bfb6dee7f1bfaf00ee32cf6ad43ffff8c7824f021694',
    lines: ['cogs', 'centre', 'right', 'split', 'bank', 'centre', 'cogs', 'split', 'centre', 'left', 'cogs'],
    jumps: [[420,115],[1568,141]], fords: [[1093,52],[2160,60]],
    badge: 1, anchors: { 'parade.meadow': 426, 'parade.view': 961, 'parade.wagon': 1092 },
  },
  villingadalur: {
    length: 3149.814900899848, at: 'e3baa910176b5a6e543a6a36fee8ecd4dc5b715dda4b835dcc002d47133f9d61',
    lines: ['cogs', 'centre', 'bank', 'cogs', 'split', 'left', 'centre', 'cogs', 'right', 'split', 'centre'],
    jumps: [[750,133],[1854,123]], fords: [[455,46],[2514,62]],
    badge: 0, anchors: { 'terns.mobiles': 250, 'tern.start': 1180, 'tern.launch': 1270, 'tern.finish': 1650 },
  },
  hals: {
    length: 3122.3378058377357, at: '29e2190dd7ccd59e1b07eaadd29df233c4e4219d7b2b04d8198aadfe703809a4',
    lines: ['cogs', 'centre', 'cogs', 'right', 'bank', 'centre', 'split', 'cogs', 'left', 'bank', 'centre'],
    jumps: [[435,141],[1330,116]], fords: [[1120,44],[2536,64]],
    badge: 0, anchors: { balloons: 477, 'kite.start': 1940, 'kite.end': 2100 },
  },
  airport: {
    length: 3252.259802644105, at: '3fcd813752f14aee2e382f564e24d953eaaed6e0d2b7425571806e8d5f29f84b',
    lines: ['cogs', 'centre', 'split', 'cogs', 'left', 'centre', 'bank', 'split', 'right', 'centre', 'cogs'],
    jumps: [[1370,133],[2850,138]], fords: [[824,52]], loop: [416,200],
    badge: 1, anchors: { 'formation.feathers': 85, 'formation.start': 142, 'formation.end': 293, 'airshow.mast': 373, 'airshow.leave': 1450 },
  },
}

// Every frame field at stations off the half-metre bins, across both seams.
function sampler(track: Track) {
  const hash = createHash('sha256'), frame = new Float64Array(10)
  for (let d = -400; d < track.length * 2 + 400; d += 0.37) {
    const {position: p, forward: f, right: r, curvature} = track.at(d)
    frame.set([p.x, p.y, p.z, f.x, f.y, f.z, r.x, r.y, r.z, curvature])
    hash.update(new Uint8Array(frame.buffer))
  }
  return hash.digest('hex')
}

const section = ([start, span]: Beat) => ({start, end: start + span})

test('each card rebuilds the same circuit geometry', () => {
  assert.deepEqual(racingTracks.map(t => t.id), Object.keys(today))
  for (const track of racingTracks) {
    const was = today[track.id]
    assert.equal(track.length, was.length, track.id)
    assert.equal(sampler(track), was.at, track.id)
  }
})

test('rows, forks, jumps, fords and loops sit at the same stations', () => {
  for (const track of racingTracks) {
    const was = today[track.id]
    const pitch = (track.length - 85 - 200) / (was.lines.length - 1)
    const rows = was.lines.map((line, i) => ({distance: 85 + pitch * i, line}))
    assert.deepEqual(raceRows(track), rows, track.id)
    const forks = rows.filter(r => r.line === 'left' || r.line === 'right')
      .map(({distance, line}) => ({start: distance - 72, end: distance + 72, fastSide: line === 'left' ? -1 : 1}))
    assert.deepEqual(raceStunts(track), {
      forks, jumps: was.jumps.map(section), fords: was.fords.map(section), loops: was.loop ? [section(was.loop)] : [],
    }, track.id)
    const card = courseCard(track)!
    assert.ok('first' in card.rows && card.rows.first === firstRaceRow, track.id)
    assert.deepEqual(cardForks(card, track.length), forks, track.id)
  }
})

test('badge, silk and festival anchors keep their stations', () => {
  for (const track of racingTracks) {
    const was = today[track.id], card = courseCard(track)!
    const ramp = coursePiece(track.id, card.badge.piece), silk = coursePiece(track.id, card.silk)
    assert.deepEqual([ramp.start, ramp.span], was.jumps[was.badge], track.id)
    assert.deepEqual([silk.start, silk.span], was.jumps[1 - was.badge], track.id)
    assert.deepEqual(card.anchors, was.anchors, track.id)
    for (const [name, station] of Object.entries(was.anchors)) assert.equal(courseAnchor(track.id, name), station)
  }
  assert.throws(() => courseAnchor('brekka', 'whale.surface'))
  assert.throws(() => coursePiece('brekka', 'astun.jump-1'))
})

test('pieces carry unique ids in lap order', () => {
  for (const track of racingTracks) {
    const {pieces} = courseCard(track)!
    assert.ok(pieces.every(p => p.id.startsWith(track.id + '.')), track.id)
    assert.equal(new Set(pieces.map(p => p.id)).size, pieces.length, track.id)
    assert.ok(pieces.every((p, i) => !i || pieces[i - 1].start < p.start), track.id)
  }
})

test('quiet zones mark living shapes near the road on the circuits only', () => {
  for (const track of [...tracks, road624]) {
    assert.equal(courseCard(track), undefined)
    assert.deepEqual(courseQuietZones(track), [])
  }
  const marked = racingTracks.filter(t => courseQuietZones(t).length).map(t => t.id)
  assert.deepEqual(marked, ['brekka', 'saebol', 'hraun', 'saebol-1', 'villingadalur'])
  for (const track of racingTracks) for (const zone of courseQuietZones(track)) {
    assert.ok(zone.start >= 0 && zone.start <= zone.end && zone.end < track.length, track.id)
    assert.ok(Math.abs(zone.lateral) - track.width / 2 <= 30, track.id + ' ' + zone.name)
  }
  const oneLap: Track = {...racingTracks[0], laps: 1}
  assert.deepEqual(courseQuietZones(oneLap), courseQuietZones(racingTracks[0]))
})

const features = Object.keys(courseFeatures) as CourseFeature[]

test('every generation of every card holds what its features, badge and rows read', () => {
  assert.deepEqual(Object.keys(courseGenerations), racingTracks.map(t => t.id))
  for (const [id, file] of Object.entries(courseGenerations)) {
    assert.ok(Object.keys(file).every(key => key === 'v4' || key === 'v5'), id)
    for (const card of Object.values(file)) {
      assert.equal(card.id, id)
      assert.deepEqual(courseProblems(card), [], id)
      for (const feature of features.filter(f => courseFeatures[f].track === id)) assert.ok(cardHasFeature(card, feature), feature)
    }
  }
  assert.ok(features.every(f => Object.hasOwn(courseGenerations, courseFeatures[f].track)))
})

test('a card that renames a linked ramp or drops an anchor is named and loses only that feature', () => {
  const brekka = courseGenerations.brekka.v4, hals = courseGenerations.hals.v4
  const renamed: CourseCard = {
    ...brekka, pieces: brekka.pieces.map(p => p.id === 'brekka.jump-1' ? {...p, id: 'brekka.river-jump'} : p),
  }
  assert.deepEqual(courseProblems(renamed), [
    'brekka: link bell.ramp names brekka.jump-1, which is not a piece on the card',
    'brekka: badge names brekka.jump-1, which is not a piece on the card',
  ])
  assert.equal(cardHasFeature(renamed, 'brekka.bell'), false)
  assert.equal(cardHasFeature(renamed, 'brekka.kites'), true)
  const {'kite.end': _end, ...anchors} = hals.anchors
  const short: CourseCard = {...hals, anchors}
  assert.deepEqual(courseProblems(short), ['hals: hals.kite needs anchor kite.end'])
  assert.equal(cardHasFeature(short, 'hals.kite'), false)
  assert.equal(cardHasFeature(short, 'hals.balloons'), true)
  const stray: CourseCard = {...hals, anchors: {...hals.anchors, 'kite.ends': 2100}}
  assert.deepEqual(courseProblems(stray), ['hals: anchor kite.ends is read by no feature'])
})

test('a card may place its rows and forks explicitly', () => {
  const stations = [{distance: 120, line: 'cogs'}, {distance: 410.5, line: 'left'}, {distance: 980, line: 'split'}] as const
  assert.deepEqual(cardRows({stations}, 3000), stations)
  const forks = [{start: 300, end: 470, fastSide: 1}, {start: 1500, end: 1640, fastSide: -1}] as const
  const card = courseGenerations.astun.v4
  assert.deepEqual(cardForks({rows: {stations}, forks}, 3000), forks)
  assert.deepEqual(cardForks({rows: {stations}}, 3000), [{start: 338.5, end: 482.5, fastSide: -1}])
  assert.deepEqual(courseProblems({...card, rows: {stations}, forks}), [])
  assert.deepEqual(courseProblems({...card, rows: {stations: [...stations].reverse()}}).length, 2)
  assert.deepEqual(courseProblems({...card, forks: [...forks].reverse()}), ['astun: fork 300-470 m is out of order or has no fast side'])
})

test('features read the cards only through featureAnchor and featureLink', () => {
  const src = new URL('../src/', import.meta.url)
  for (const name of readdirSync(src).filter(f => f.endsWith('.ts') && f !== 'course-cards.ts')) {
    const text = readFileSync(new URL(name, src), 'utf8')
    assert.doesNotMatch(text, /\bcourse(Anchor|Piece)\(/, name)
  }
})

// Every prop the festivals place, living or not. A living prop within 30 m
// of the road edge needs a quiet zone at its own station and offset; a new
// prop must be sorted into one list or the other.
const living: Record<string, string> = {
  'Brekka · sheep kite': 'Sheep kite',
  'Sæbólsvík · hörpudiskur': 'Scallop kite',
  'Sæbólsvík · whale balloon': 'Whale balloon',
  'Hraun · straw greeter': 'Straw greeter',
  'Sæból 1 · gulls': 'Carved gulls',
  'Sæból 1 · cod windsock': 'Cod windsock',
  'Sæból 3 · puppet wagon': 'Puppet wagon',
  'Villingadalur · tern mobile': 'Tern mobile',
}
const scenery = new Set([
  'Ástún · pinwheel garden', 'Hraun · flying mitten', 'Vorblóm · lantern garden', 'Álfadalur · starlight mobile',
  'Sæból 3 · farm parade', 'Háls · balloon ascent', 'Flugvöllur · biplane flypast',
])

test('quiet zones follow the festival props they come from', () => {
  const placed: {track: string, name: string, station: number, offset: number}[] = []
  const place = Festival.prototype.place
  Festival.prototype.place = function (this: Festival, name: string, station: number, offset: number, altitude?: number, scale?: number) {
    placed.push({track: this.track.id, name, station, offset})
    return place.call(this, name, station, offset, altitude, scale)
  }
  try { for (const track of racingTracks) raceFestival(track, 'day', () => 0) } finally { Festival.prototype.place = place }
  for (const track of racingTracks) {
    const zones = courseQuietZones(track), width = courseCard(track)!.width
    const props = placed.filter(p => p.track === track.id)
    const matched = new Set<object>()
    for (const prop of props) {
      assert.ok(prop.name in living || scenery.has(prop.name), 'sort ' + prop.name + ' into living or scenery')
      if (!(prop.name in living) || Math.abs(prop.offset) - width / 2 > 30) continue
      const zone = zones.find(z => z.name === living[prop.name] && z.start === prop.station && z.lateral === prop.offset)
      assert.ok(zone, track.id + ' ' + prop.name + ' at ' + prop.station + ' m, ' + prop.offset + ' m has no quiet zone')
      matched.add(zone)
    }
    for (const zone of zones.filter(z => !matched.has(z) && z.name !== 'Paper tern'))
      assert.fail(track.id + ' quiet zone ' + zone.name + ' at ' + zone.start + ' m marks no prop')
  }
  // The paper tern flies the race window, from its perch to past the line.
  const tern = racingTracks.find(t => t.id === 'villingadalur')!
  assert.deepEqual(courseQuietZones(tern).find(z => z.name === 'Paper tern'), {
    name: 'Paper tern', start: courseAnchor('villingadalur', 'tern.start') - 30,
    end: courseAnchor('villingadalur', 'tern.finish') + 70, lateral: -16,
  })
})
