import { strict as assert } from 'node:assert'
import test from 'node:test'
import { type ShaderMaterial, Uniform } from 'three'
import { activateGraphics } from '../src/graphics'
import { road624 } from '../src/road-624'
import { roadSurface } from '../src/road-surface'
import { terrainFor } from '../src/terrain-height'
import { streamGeometry } from '../src/water/streams'
import { waterways } from '../src/world'
import { bridgeStarts, drives, fromDeck, type Start } from './grid-drives'
import { heights } from './high-land'

// The bridge over Áin has walls and the gravel at the source of Áin has a height. Every spot round both of them, not only the drives that once went wrong.

const road = heights(roadSurface(road624, new Uniform(0), 'day').geometry)
const few = (bad: readonly string[]) => bad.length + ' went wrong:\n' + bad.slice(0, 8).join('\n')
for (const quality of ['high', 'medium', 'low'] as const) {
  const field = () => {
    activateGraphics({ quality })
    const land = terrainFor(road624)
    assert.equal(land.rich, quality === 'high')
    return { land, sheet: heights(land.rich ? streamGeometry(land) : waterways(land, { defines: {} } as ShaderMaterial, true).geometry) }
  }

  test('on the bridge a car stands level between its walls, beside it she is fetched or stands on the bank: ' + quality, () => {
    const { land, sheet } = field()
    // From rest, both ways, every 25 cm across and every 50 cm back, straight and a little askew, and stopped with the handbrake.
    const grid = drives(land, sheet, road, bridgeStarts([-3.5, 3.5, .25], [8, 24, .5], quality === 'low' ? [0] : [0, -.1, .1]))
    // The four drives of the review, from the axis outwards in steps of 34 cm.
    const [along] = fromDeck(31.1951, 241.4312), named = drives(land, sheet, road, bridgeStarts([-3.4, 3.4, .34], [Math.abs(along), Math.abs(along) + .1, 1]))
    for (const { bad } of [grid, named]) assert.equal(bad.length, 0, few(bad))
    assert.equal(named.drives, 42)
    assert.ok(grid.drives > 1900 && grid.fetched > 150 && grid.knocks.filter(k => Math.abs(k.along) < 4).length > 300, JSON.stringify([grid.drives, grid.fetched, grid.stood]))
  })

  // Low has the land of Medium and the same walls.
  if (quality !== 'low') test('the road leads her in between the walls at every pace: ' + quality, () => {
    const { land, sheet } = field(), starts = [12, 33, 41].flatMap(speed => bridgeStarts([-1.5, 1.5, .25], [30, 34, .5], [0, -.03, .03], speed))
    const { bad, knocks, fetched } = drives(land, sheet, road, starts, { gas: Infinity, frames: 240 })
    assert.equal(bad.length, 0, few(bad))
    assert.equal(fetched, 0)
    for (const { start, hit, along } of knocks) assert.ok(hit < .05 && Math.abs(along) > 8, start.name + ': a knock of ' + hit.toFixed(2) + ', and came to ' + along.toFixed(1))
  })

  if (quality !== 'low') test('whoever runs into a parapet from the lane slides along it, and nobody goes over: ' + quality, () => {
    const { land, sheet } = field(), starts = [6, 12, 20].flatMap(speed => bridgeStarts([-.1, .1, .1], [0, 5, .5], [-.35, -.2, .2, .35], speed))
    const { bad, fetched, stood } = drives(land, sheet, road, starts, { gas: 6 })
    assert.equal(bad.length, 0, few(bad))
    assert.ok(!fetched && stood === starts.length, fetched + ' of ' + starts.length + ' in the river')
    // Askew over the end of the deck, up to 40 degrees: the nose is in before the wall is met.
    const askew = drives(land, sheet, road, [8, 14, 20].flatMap(speed => bridgeStarts([-1.75, 1.75, .25], [4.5, 9, .5], [-.7, -.55, -.4, .4, .55, .7], speed)), { gas: 60, frames: 200 })
    // Some are thrown back from an end onto the steep bank farther off. That is the valley's own.
    const through = askew.bad.filter(b => b.includes('parapet'))
    assert.equal(through.length, 0, few(through))
    // A child who turns round on the bridge, forwards and back with the wheel hard over: too long for it, and never through a wall.
    for (const steer of [-1, 1]) {
      const round = drives(land, sheet, road, bridgeStarts([-.5, .5, .5], [-3, 3, 1]), { gas: Infinity, frames: 500, hands: k => ({ steer, throttle: k % 140 < 50 ? .6 : 0, brake: k % 140 < 70 ? 0 : 1 }) })
      const inside = round.bad.filter(b => b.includes('parapet'))
      assert.equal(inside.length, 0, few(inside))
    }
  })

  test('the gravel at the source of Áin never stands in the doors of a car: ' + quality, () => {
    const { land, sheet } = field(), starts: Start[] = []
    for (const yaw of [Math.PI / 2, -Math.PI / 2]) for (let x = 74; x <= 80; x += .5) for (let z = -5; z <= 5; z += .25) { const at = yaw > 0 ? x : x + 24; starts.push({ x: at, z: 2856.7 + z, yaw, name: 'from ' + at + ' ' + (2856.7 + z).toFixed(2) + (yaw > 0 ? ' east' : ' west') }) }
    const { bad, stood, fetched } = drives(land, sheet, road, starts)
    assert.equal(bad.length, 0, few(bad))
    assert.ok(stood > 100 && fetched > 300, stood + ' stood, ' + fetched + ' fetched')
  })
}
