import assert from 'node:assert/strict'
import test from 'node:test'
import { onAirfieldRoad } from '../src/airfield-fields'
import { airstripFrame } from '../src/airstrip'
import { approach, bridge, descentWidth, runout } from '../src/descent'
import { elevation } from '../src/elevation'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'
import { rivers, ain } from '../src/terrain-hydrography'

const land = terrainFor(road624)

test('the open stage grade clears both road edges through the hairpins, start approach and runout', () => {
  const frame = road624.at(0)
  for (let d = -approach; d <= road624.length + runout; ++d) {
    const {position: p, right} = road624.at(d,frame)
    assert.ok(land.distance(p.x,p.z) < .06, String(d))
    if (Math.abs(d - bridge) <= 5) continue
    const r = descentWidth(d) / 2
    for (const side of [-r,0,r]) {
      const clearance = p.y - land.height(p.x + side * right.x, p.z + side * right.z)
      assert.ok(clearance > .18 && clearance < .28, d + ' m, offset ' + side)
    }
  }
})

test('Áin passes under the deck with dry abutments and the other streams stay below the fill', () => {
  const {position: p, right, forward} = road624.at(bridge)
  const stream = land.streams[rivers.indexOf(ain)]
  const centre = stream.points.find(q => Math.hypot(q.x - p.x,q.z - p.z) < .001)!
  assert.ok(centre && p.y - centre.y > 2)
  for (const r of [-2,0,2]) {
    for (const d of [-5,-1,0,1,5]) {
      const x = p.x + forward.x * d + right.x * r, z = p.z + forward.z * d + right.z * r
      const inside = Math.abs(d) < 4
      assert.equal(land.wet(x,z), inside)
      if (inside) assert.ok(land.height(x,z) < centre.y - .5)
      else assert.ok(Math.abs(land.height(x,z) - p.y + .23) < .15)
    }
  }
  for (const d of [4546.3,6789.5,7834.25]) {
    const {x,z} = road624.at(d).position
    assert.ok(land.riverDistance(x,z) < .25)
    assert.equal(land.wet(x,z), false)
  }
})

test('upper pass terrain preserves the DEM without fine-grid spikes', () => {
  for (let d = 0; d <= 900; d += 4) {
    const {position: p, right} = road624.at(d)
    for (const r of [-44,44]) {
      const x = p.x + right.x * r, z = p.z + right.z * r
      const surveyed = elevation(road624.lat - z / 111500, road624.lon + x / 45400)
      assert.ok(Math.abs(land.height(x,z) - surveyed) < .4, String(d))
    }
  }
})

test('the painted lane gives way to the race mesh, retaining Ástún access and the road beyond the finish', () => {
  const original = airstripFrame(road624)
  for (const [lon,lat,painted] of [
    [-23.6983,66.051,false], [-23.6974,66.0465,true], [-23.6998,66.0561,true],
  ] as const) {
    const x = (lon - road624.lon) * 45400, z = (road624.lat - lat) * 111500
    assert.ok(onAirfieldRoad(original,x,z))
    assert.equal(onAirfieldRoad(land.runway,x,z), painted)
  }
})

test('the terrain sectors share one index buffer and placement follows the stitched mesh', () => {
  const {indices, sections, positions} = land
  assert.ok(indices.length / 3 < 450000)
  assert.ok(sections.length > 1 && sections.length < 48)
  let offset = 0
  for (const section of sections) {
    assert.equal(section.buffer, indices.buffer)
    assert.equal(section.byteOffset, offset)
    offset += section.byteLength
  }
  assert.equal(offset, indices.byteLength)
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i+1], z = positions[i+2]
    assert.ok(Math.abs(land.height(x,z) - y) < .001)
  }
})
