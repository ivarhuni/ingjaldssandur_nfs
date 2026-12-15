// Offline round-trip check for the runtime sampler and the generated data.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { elevation } from '../src/elevation'
import grid from '../src/data/elevation.json'

const { width, height, north, south, east, west } = grid
const values = Buffer.alloc(width * height * 2)
for (let y = 0; y < height; y++) {
  const lat = north + (south - north) * y / (height - 1)
  for (let x = 0; x < width; x++) {
    const lon = west + (east - west) * x / (width - 1)
    const dm = Math.round(10 * elevation(lat, lon))
    values.writeUInt16LE(dm, (y * width + x) * 2)
  }
}
assert.equal(createHash('sha256').update(values).digest('hex'), grid.sha256)

// Check interpolation away from grid nodes, the shoreline and the direction of the valley.
for (const [name, lat, lon, metres] of [
  ['Háls', 66.0203, -23.6789, 47.5],
  ['Hraun', 66.0282, -23.6834, 43.9],
  ['Brekka', 66.0346, -23.6845, 42.4],
  ['Álfadalur', 66.0388, -23.6995, 37.4],
  ['Villingadalur', 66.0420, -23.6807, 30.9],
  ['Ástún', 66.0461, -23.6992, 25.3],
  ['Sæból', 66.0572, -23.7049, 17.6],
  ['Western slope', 66.035, -23.74, 523.2],
  ['Valley floor', 66.035, -23.69, 30.2],
  ['Eastern slope', 66.035, -23.65, 553.6],
  ['Önundarfjörður', 66.084, -23.694, 0],
] as const) {
  assert.ok(Math.abs(elevation(lat, lon) - metres) < 0.051, name)
}
assert.equal(elevation(south - 1, west - 1), elevation(south, west))
assert.equal(elevation(north + 1, east + 1), elevation(north, east))
console.log(`Verified ${width * height} elevations, farm sites, slopes, sea and edge clamping.`)
