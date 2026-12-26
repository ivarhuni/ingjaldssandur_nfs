import { strict as assert } from 'node:assert'
import test from 'node:test'
import { Vector3, type ShaderMaterial } from 'three'
import { cars, makeTune } from '../src/cars'
import { bridge, descentWidth } from '../src/descent'
import { drivingSurface } from '../src/field-session'
import { activateGraphics } from '../src/graphics'
import { plungeTo, rescueLand } from '../src/rescue-show'
import { road624 } from '../src/road-624'
import { offLimits, openYards, RoamDrive } from '../src/roam-drive'
import { openStrand } from '../src/sea-play'
import { ford } from '../src/shepherd-land'
import { landAt, terrainFor } from '../src/terrain-height'
import type { Track } from '../src/types'
import { racingTracks, tracks } from '../src/tracks'
import { streamBeds, streamGeometry } from '../src/water/streams'
import { waterways } from '../src/world'
import { fromDeck } from './grid-drives'
import { heights } from './high-land'

// One height of water for everybody in a field: the sheet that is drawn there, the one of High (water/streams.ts) or the plain one (water/plain.ts), the wheels, the sheep and the rescue.
// Each is asked alone here. A river that the other setting draws is not there.

const settings = ['high', 'medium'] as const
/** The land of a field on this setting, which is in force until the next one is asked for. */
function field(quality: typeof settings[number], track: Track) {
  activateGraphics({ quality })
  const land = terrainFor(track)
  assert.equal(land.rich, quality === 'high')
  return land
}

type Land = ReturnType<typeof terrainFor>
const plainGeometry = (land: Land) => waterways(land, { defines: {} } as ShaderMaterial, true).geometry
const sheetOf = (land: Land) => land.rich ? streamGeometry(land) : plainGeometry(land)
const fields = settings.map(quality => { const land = field(quality, road624), drawn = sheetOf(land); return { quality, land, sheet: heights(drawn), water: heights(drawn, true) } })

test('a field keeps the rivers it is drawn with, whatever another one is built for meanwhile', () => {
  const [high, plain] = fields, x = 101.5, z = 2711.324
  // There the sheet of High comes over the turf, and the plain one does not.
  assert.ok(high.land !== plain.land && high.sheet(x, z) > plain.land.height(x, z) + .03 && plain.sheet(x, z) < plain.land.height(x, z))
  activateGraphics({ quality: 'medium' })
  const rescue = rescueLand(road624, plain.land.height)
  assert.equal(field('high', road624), high.land)
  activateGraphics({ quality: 'medium' })
  assert.equal(landAt(road624), plain.land, 'the picture has the plain rivers')
  for (const surface of [rescue.surface, rescueLand(road624, plain.land.height).surface]) assert.equal(surface(x, z), plain.land.height(x, z))
  assert.equal(plain.land.wet(x, z), false)
})

test('the water of the round-up lies on every machine where the sheep, the quad and the lens reckon with it', () => {
  let asked = 0
  for (const { quality, land, sheet } of fields) for (let x = ford.ax - 7; x <= ford.ax + 7; x++) for (let z = ford.bz; z <= ford.az; z++) {
    const level = land.waterAt(x, z)
    if (level === undefined || land.height(x, z) > level - .25) continue
    assert.ok(Math.abs(level - land.river(x, z).y - .04) < .01, x + ' ' + z + ': ' + level)
    assert.ok(Math.abs(sheet(x, z) - level) < .001, quality + ' at ' + x + ' ' + z + ': ' + sheet(x, z).toFixed(3) + ' over ' + level.toFixed(3))
    asked++
  }
  assert.ok(asked > 240, String(asked))
  // Nor does a bar of gravel lift the sheet there. Farther up and down the river falls over its sills as before.
  const { land } = fields[0], { lies, places, banks, boulders } = streamBeds(land)
  assert.ok(boulders.length > 300 && boulders.every(b => Math.hypot(b.x - ford.ax, b.z - (ford.az + ford.bz) / 2) > 12), 'no stone stands where they swim')
  let falls = 0
  for (let i = 0; i < lies.length / 4; i++) {
    const x = places[3 * i], z = places[3 * i + 2]
    if (Math.hypot(x - ford.ax, z - (ford.az + ford.bz) / 2) < 14 && Math.abs(lies[4 * i]) < .85 * banks[4 * i + 2]) assert.ok(Math.abs(places[3 * i + 1] - land.river(x, z).y - .04) < .02, x + ' ' + z)
  }
  for (let i = 0; i < lies.length / 4; i++) if (!lies[4 * i] && Math.abs(places[3 * i + 1] - land.river(places[3 * i], places[3 * i + 2]).y - .04) > .1) falls++
  assert.ok(falls > 100, String(falls))
})

/** The same sheet laid out over a grid of half metres: how high the water stands on each spot (gravel over it left out), and how high the sheet, whatever its colour. */
const grid = .5, across = 64
class Spots {
  readonly top = new Map<number, Float32Array>()
  readonly drawn = new Map<number, Float32Array>()
  readonly tile = (i: number, j: number) => (Math.floor(i / across) + 2048) * 4096 + Math.floor(j / across) + 2048
  readonly spot = (i: number, j: number) => (i & across - 1) * across + (j & across - 1)
  lay(p: ArrayLike<number>, index: ArrayLike<number>, deep = (_: number) => 1) {
    for (let k = 0; k < index.length; k += 3) {
      const a = index[k], b = index[k + 1], c = index[k + 2], ax = p[3 * a], az = p[3 * a + 2], bx = p[3 * b], bz = p[3 * b + 2], cx = p[3 * c], cz = p[3 * c + 2], d = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
      if (!d) continue
      for (let i = Math.ceil(Math.min(ax, bx, cx) / grid); i <= Math.max(ax, bx, cx) / grid; i++) for (let j = Math.ceil(Math.min(az, bz, cz) / grid); j <= Math.max(az, bz, cz) / grid; j++) {
        const x = i * grid - ax, z = j * grid - az, v = (x * (cz - az) - (cx - ax) * z) / d, w = ((bx - ax) * z - x * (bz - az)) / d, u = 1 - v - w
        if (u < 0 || v < 0 || w < 0) continue
        const t = this.tile(i, j), n = this.spot(i, j)
        if (!this.top.has(t)) { for (const map of [this.top, this.drawn]) map.set(t, new Float32Array(across * across).fill(-Infinity)) }
        const y = u * p[3 * a + 1] + v * p[3 * b + 1] + w * p[3 * c + 1]
        for (const map of u * deep(a) + v * deep(b) + w * deep(c) > 0 ? [this.top, this.drawn] : [this.drawn]) map.get(t)![n] = Math.max(map.get(t)![n], y)
      }
    }
  }
  water(i: number, j: number) { return this.top.get(this.tile(i, j))?.[this.spot(i, j)] ?? -Infinity }
  sheet(i: number, j: number) { return this.drawn.get(this.tile(i, j))?.[this.spot(i, j)] ?? -Infinity }
  here(i: number, j: number) { return this.sheet(i, j) > -Infinity }
  /** Whether a sheet is drawn within half a metre of a spot. */
  near(i: number, j: number) { return this.here(i, j) || this.here(i + 1, j) || this.here(i - 1, j) || this.here(i, j + 1) || this.here(i, j - 1) }
}
function spots(land: Land) {
  const all = new Spots, sheet = sheetOf(land), lie = sheet.attributes.lie?.array
  all.lay(sheet.attributes.position.array, sheet.index!.array, lie && (i => lie[4 * i + 2]))
  return all
}

// Every stream of every course from its mouth to its source, all mouths and all ends: each half metre of it, and what lies round it.
for (const quality of settings) for (const [kind, list] of [['624', [road624]], ['race', racingTracks], ['tour', tracks]] as const) test('drawn and wet are the same thing, every half metre of all rivers: ' + kind + ' on ' + quality, () => {
  for (const track of list) {
    const land = field(quality, track), all = spots(land), rescue = rescueLand(track, land.height), tiles = new Set<number>()
    for (const t of all.top.keys()) for (const a of [-4096, 0, 4096]) for (const b of [-1, 0, 1]) tiles.add(t + a + b)
    let water = 0, beds = 0
    for (const t of tiles) {
      const i0 = (Math.floor(t / 4096) - 2048) * across, j0 = (t % 4096 - 2048) * across
      for (let i = i0; i < i0 + across; i++) for (let j = j0; j < j0 + across; j++) {
        const x = i * grid, z = j * grid, level = land.waterAt(x, z), top = all.water(i, j)
        const sheet = all.sheet(i, j)
        if (level === undefined && sheet === -Infinity) { if (!all.near(i, j) && land.wet(x, z) && land.height(x, z) > .05) assert.fail(kind + ' ' + track.id + ' at ' + x + ' ' + z + ': wet, and no sheet'); continue }
        const h = land.height(x, z), where = () => kind + ' ' + track.id + ' at ' + x + ' ' + z + ', ' + land.river(x, z).distance.toFixed(1) + ' m from the middle: '
        // Gravel goes for water where it would stand in the doors of a car. A bar that only takes the wheels is dry.
        if (sheet > h + .36 && !land.wet(x, z)) assert.fail(where() + 'dry in ' + (sheet - h).toFixed(2) + ' m of gravel')
        if (level === undefined && h > .05 && sheet < h + .34 && land.wet(x, z)) assert.fail(where() + 'wet, and no water')
        if (level !== undefined) {
          if (!all.near(i, j)) assert.fail(where() + 'wet, and no sheet within half a metre')
          // In the valley the water has to show: a sheet that lies under the turf makes nobody wet.
          if (track === road624 && ![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => all.water(i + a, j + b) > land.height((i + a) * grid, (j + b) * grid))) assert.fail(where() + 'wet, and no water shows within half a metre')
          beds++
        }
        if (top > h + .15) {
          water++
          if (level === undefined || !land.wet(x, z) || !land.wet(x, z, h)) assert.fail(where() + 'dry under ' + (top - h).toFixed(2) + ' m of water')
          if (Math.abs(level - top) > .02) assert.fail(where() + 'the water stands at ' + top.toFixed(2) + ' and not at ' + level.toFixed(2))
          if (!(i % 16 || j % 16)) assert.equal(rescue.surface(x, z), Math.max(h, level, h <= .05 ? 0 : -9))
        }
      }
    }
    assert.ok(water > 200_000 && beds >= water, kind + ' ' + track.id + ': ' + water + ' of ' + beds)
  }
})

/** Frames at 60 Hz. The wheel is nudged on the frames of turn while there is gas, so that no help takes it; then the handbrake. calm: on this setting she drives on, or stands there, and is not fetched. fetched: she is. */
type Run = { name: string, x: number, z: number, yaw: number, speed?: number, turn?: number[], gas: number, frames: number, calm?: readonly string[], fetched?: readonly string[] }
const often = [0, 42, 84], east = Math.PI / 2
const runs: Run[] = [
  { name: 'by the source of Áin', x: 83, z: 2875, yaw: 0, speed: 10, gas: Infinity, frames: 66, calm: settings },
  { name: 'by the source of Áin, two metres east', x: 85, z: 2875, yaw: 0, speed: 10, gas: Infinity, frames: 32, calm: settings },
  { name: 'by the source south of Brekka', x: 748, z: 1875, yaw: 0, speed: 10, gas: Infinity, frames: 60 },
  { name: 'by the source in the west', x: -2096.7, z: -2128, yaw: 0, speed: 10, gas: Infinity, frames: 60 },
  { name: 'into the first mouth', x: 112.3432, z: 2008.918, yaw: .8345, speed: 10, gas: 26, frames: 180, fetched: settings },
  { name: 'into the second mouth', x: 161.8621, z: 1058.7488, yaw: 0, speed: 10, gas: 26, frames: 180, fetched: settings },
  { name: 'at Áin from the west, 2711', x: 89.5, z: 2711.3, yaw: east, turn: often, gas: Infinity, frames: 114, calm: ['medium'] },
  { name: 'at Áin from the west, 2864', x: 78.6, z: 2863.8, yaw: east, turn: often, gas: Infinity, frames: 94, calm: ['medium'] },
  { name: 'at Áin from the west, 2736', x: 83.1, z: 2736.4, yaw: east, turn: often, gas: Infinity, frames: 101, calm: ['medium'] },
  { name: 'at the river in the west', x: -193.3, z: -466.5, yaw: 0, turn: often, gas: Infinity, frames: 95, calm: ['high'] },
  { name: 'at the river in the west, and brakes', x: -193.3, z: -466.5, yaw: 0, turn: often, gas: 79, frames: 240, calm: ['high'] },
  { name: 'into the gravel by the source of Áin', x: 78.8, z: 2856.7, yaw: east, turn: often, gas: 78, frames: 240, fetched: ['high'] },
  { name: 'beside the bridge, on the left', x: 28.56525151, z: 241.06763733, yaw: -1.49371764, turn: often, gas: 78, frames: 220, fetched: settings },
  { name: 'beside the bridge, on the right', ...(({ position: p, right: r }) => ({ x: p.x + 2.24 * r.x, z: p.z + 2.24 * r.z }))(road624.at(bridge - 12)), yaw: -1.49371764, turn: often, gas: 78, frames: 220, fetched: settings },
]
for (const { quality, land, sheet, water } of fields) test('a car is fetched from the river that is drawn and from nowhere else, and never stands in it: ' + quality, () => {
  field(quality, road624)
  const ground = drivingSurface(road624), rescue = rescueLand(road624, ground), report: string[] = [], splash = new Vector3()
  for (const run of runs) for (const aside of [0, -4, -2, -1, 1, 2, 4]) {
    const drive = new RoamDrive({ ...openStrand(land), pace: { height: land.height, road: land.nearbyRoad } }, cars[0], makeTune(cars[0])), name = quality + ', ' + run.name + ', ' + aside + ' m aside'
    Object.assign(drive, { x: run.x + aside * Math.cos(run.yaw), z: run.z + aside * Math.sin(run.yaw), yaw: run.yaw, speed: run.speed ?? 0 })
    let x = 0, z = 0, speed = 0, k = 0
    for (; k < run.frames; k++) {
      ({ x, z, speed } = drive)
      drive.update(1 / 60, { steer: k < run.gas && (run.turn ?? [0]).includes(k) ? .11 : 0, throttle: k < run.gas ? 1 : 0, brake: 0, handbrake: k >= run.gas, reset: false } as Parameters<RoamDrive['update']>[1])
      if (drive.recovered) break
      const y = ground(drive.x, drive.z), at = ' at ' + drive.x.toFixed(2) + ' ' + drive.z.toFixed(2)
      assert.ok(water(drive.x, drive.z) - y < .15, name + ': under ' + (water(drive.x, drive.z) - y).toFixed(2) + ' m of water' + at)
      assert.ok(sheet(drive.x, drive.z) - y < .45, name + ': in ' + (sheet(drive.x, drive.z) - y).toFixed(2) + ' m of gravel' + at)
    }
    report.push(name + (drive.recovered ? ': fetched on frame ' + (k + 1) + ' at ' + x.toFixed(2) + ' ' + z.toFixed(2) : ': not fetched, at ' + drive.x.toFixed(2) + ' ' + drive.z.toFixed(2)))
    const last = report[report.length - 1]
    if (drive.recovered) {
      // Whoever is fetched had the river before the wheels, and could see it. The splash is in water that shows, too.
      const front = [0, .25, .5].map(d => [x + d * Math.sin(run.yaw), z - d * Math.cos(run.yaw)] as const)
      // A corner in 35 cm of it is enough, and beside the bridge one that hangs over the edge.
      const [fx, fz] = [Math.sin(run.yaw), -Math.cos(run.yaw)], corners = [-2.3, 2.3].flatMap(v => [-.9, .9].map(u => [x + v * fx - u * fz, z + v * fz + u * fx] as const))
      assert.ok(front.some(([a, b]) => water(a, b) > land.height(a, b) || sheet(a, b) > land.height(a, b) + .35) || corners.some(([a, b]) => sheet(a, b) > land.height(a, b) + .3) || run.name.startsWith('beside the bridge') && corners.some(([a, b]) => Math.abs(fromDeck(a, b)[0]) < 4), last + ', and no river there')
      if (plungeTo(rescue, x, z, Math.sin(run.yaw) * speed, -Math.cos(run.yaw) * speed, splash)) assert.ok(water(splash.x, splash.z) > land.height(splash.x, splash.z), last + ', and the splash is on dry ground')
      else assert.ok(front.every(([a, b]) => water(a, b) <= land.height(a, b)), last + ', and there is no splash')
    }
    if (!aside && run.calm?.includes(quality)) assert.equal(drive.recovered, false, last)
    if (!aside && run.fetched?.includes(quality)) assert.equal(drive.recovered, true, last)
  }
  // The splashes that were chosen there lay on dry ground.
  for (const [x, z] of [[83.025, 2862.64], [83.013, 2868.643], [85.013, 2868.518], [85.023, 2863.699]]) assert.equal(rescue.surface(x, z), ground(x, z))
  if (process.env.RUNS) console.log(report.join('\n'))
})

for (const { quality, land, sheet, water } of fields) test('south of Hraun a car runs into Áin and is fetched, and never drives on along the bottom: ' + quality, () => {
  const deep = (x: number, z: number) => water(x, z) - land.height(x, z)
  assert.ok(deep(103, 855) > 1.5, 'there is water in the river')
  for (const speed of [9.66, 2]) {
    const drive = new RoamDrive(land, cars[0], makeTune(cars[0]))
    Object.assign(drive, { x: 94, z: 855, yaw: Math.PI / 2, speed })
    let deepest = 0, ticks = 0, last = 94
    for (; ticks < 480; ticks++) {
      drive.update(1 / 60, { steer: 0, throttle: speed > 3 ? 1 : .2, brake: 0, handbrake: false, reset: false } as Parameters<RoamDrive['update']>[1])
      if (drive.recovered) break
      deepest = Math.max(deepest, deep(drive.x, drive.z)); last = drive.x
    }
    assert.ok(drive.recovered && ticks > 5 && last > 95 && last < 98 && [-.9, .9].some(w => sheet(last + 2.3, 855 + w) > land.height(last + 2.3, 855 + w) + .3) && deepest < .15, speed + ' m/s: ' + deepest.toFixed(2) + ' m under water, ' + ticks + ' ticks, as far as ' + last.toFixed(2))
  }
})

for (const { quality, land } of fields) test('a bridge is dry as far as it is built, and the 624 from edge to edge all the way: ' + quality, () => {
  const { position: p, right: r } = road624.at(bridge), out = openYards(land)
  for (const across of [-.45, 0, .45]) {
    const x = p.x + r.x * across * descentWidth(bridge), z = p.z + r.z * across * descentWidth(bridge)
    assert.equal(land.wet(x, z, p.y), false, 'on the deck')
    assert.equal(land.waterAt(x, z, p.y), undefined)
    assert.equal(land.wet(x, z), true, 'and under it runs the river')
  }
  for (let s = 0; s < road624.length; s += Math.abs(s - bridge) < 16 ? .25 : 2) {
    const { position: p, right: r } = road624.at(s)
    for (const across of [-.5, -.25, 0, .25, .5]) { const w = across * descentWidth(s); assert.equal(offLimits(out, p.x + w * r.x, p.z + w * r.z), false, s + ' m, ' + w.toFixed(2) + ' m from the middle') }
  }
  // Beside it is the river, and whoever runs off is fetched.
  let beside = 0
  for (let s = bridge - 12; s <= bridge + 12; s += .25) for (const w of [-4, -3, -2.24, -2, 2, 2.24, 3, 4]) {
    const { position: p, right: r } = road624.at(s), x = p.x + w * r.x, z = p.z + w * r.z
    if (!land.wet(x, z)) continue
    assert.equal(offLimits(out, x, z), true, s + ' m, ' + w + ' m from the middle'); beside++
  }
  assert.ok(beside > 100, String(beside))
})
