import assert from 'node:assert/strict'
import test from 'node:test'
import { CubeTexture, Mesh, Texture, Vector3 } from 'three'
import { bridge } from '../src/descent'
import { elevation } from '../src/elevation'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'
import { merkislaekur, rivers } from '../src/terrain-hydrography'
import { tracks } from '../src/tracks'
import { makeWorld } from '../src/world'
import { activateGraphics } from '../src/graphics'
import { crestGlow, waterMaterial } from '../src/water-material'

for (const track of [road624, ...tracks.filter(t => ['villingadalur','saebol','astun'].includes(t.id))]) {
  test(track.name + ' carries the current through bends without inverted triangles or exposed source ends', () => {
    const land = terrainFor(track)
    const water = makeWorld(track).getObjectByName('Áin, tributaries and Önundarfjörður')
    assert.ok(water instanceof Mesh)
    const { position, uv, rapid } = water.geometry.attributes
    assert.equal(rapid.count, position.count)
    assert.equal(rapid.itemSize, 4)
    const { array } = water.geometry.index
    let channel = 0
    for (let i = 0; i < array.length; i += 3) {
      const a = array[i], b = array[i+1], c = array[i+2]
      if (uv.getX(a) > 2) continue
      const dx = position.getX(b) - position.getX(a)
      const dz = position.getZ(b) - position.getZ(a)
      const signed = dx * (position.getZ(c) - position.getZ(a)) - dz * (position.getX(c) - position.getX(a))
      assert.ok(signed < 0, 'water ribbon folded or collapsed at triangle ' + i / 3)
      channel++
    }
    assert.ok(channel > 0)
    // Every upstream end is submerged, including the short tributary
    // visible to the right of the second hairpin on Road 624.
    let row = position.count
    for (const [index, { points }] of [...land.streams.entries()].reverse()) {
      for (let i = row-3; i < row; i++) {
        const ground = land.height(position.getX(i),position.getZ(i))
        assert.ok(position.getY(i) < ground)
      }
      row -= 3 * points.length
      for (let i = 0; i < points.length; i++) {
        const gully = rapid.getW(row + 3 * i)
        assert.ok(gully >= 0 && gully <= 1)
        assert.equal(gully, rapid.getW(row + 3 * i + 1))
        assert.equal(gully, rapid.getW(row + 3 * i + 2))
        if (rivers[index] !== merkislaekur || points[i].y < 18) assert.equal(gully, 0)
        else if (points[i].y > 55) assert.equal(gully, 1)
      }
    }
    for (let i = 0; i < row; i++) assert.equal(rapid.getW(i), 0)
    if (track === road624) {
      const deck = track.at(bridge).position
      let crossing = false
      for (let i = row; i < position.count; i++) {
        if (Math.hypot(position.getX(i)-deck.x,position.getZ(i)-deck.z) > .1) continue
        crossing = true
        const y = position.getY(i)
        assert.ok(y > land.height(deck.x,deck.z) && y < deck.y - 2)
        assert.ok(rapid.getX(i) > .6 && rapid.getY(i) > .6)
        // The edge coordinate must reach one at the actual wet rock on
        // both sides, even where the abutments pinch the river in half.
        assert.equal(rapid.getZ(i),0)
        for (const j of [i-1,i+1]) {
          const dx = position.getX(j) - deck.x, dz = position.getZ(j) - deck.z
          const shore = 1 / rapid.getZ(j), margin = .08 / Math.hypot(dx,dz)
          const bed = (t: number) => land.height(deck.x + dx*t,deck.z + dz*t)
          assert.ok(shore > 0 && shore < 1)
          assert.ok(bed(shore-margin) < y && bed(shore+margin) > y)
        }
      }
      assert.ok(crossing)
    }
  })
}

test('the narrow cut north of Ástún stays open across grid seams without raised field banks', () => {
  const track = tracks.find(t => t.id === 'astun')!
  const land = terrainFor(track)
  const { points } = land.streams[rivers.indexOf(merkislaekur)]
  const z = (track.lat - 66.0468) * 111500
  let samples = 0
  for (let i = 1; i < points.length; i++) {
    const a = points[i-1], b = points[i]
    if (a.z !== z || b.z !== z) continue
    for (let k = 0; k < 12; k++) {
      const x = a.x + (b.x - a.x) * k / 12
      const level = a.y + (b.y - a.y) * k / 12 + .04
      // Even the lowest phase of the chop should clear the centre.
      assert.ok(land.height(x,z) < level - .072)
      for (const side of [-1,1]) {
        assert.ok(land.height(x,z + 2.4 * side) > level + .072)
        for (const d of [6,8,10]) {
          const bank = z + d * side
          const dem = elevation(track.lat - bank / 111500,track.lon + x / 45400)
          assert.ok(land.height(x,bank) < dem + .2)
        }
      }
      samples++
    }
  }
  assert.ok(samples > 490)
})

test('the wave-peak tint lights only day and sunset crests, clear of the boost cyan', () => {
  const site = terrainFor(tracks.find(t => t.id === 'saebol')!)
  const sky = new CubeTexture(), noise = new Texture(), key = new Vector3(-.61,.162,-.776).normalize()
  const hue = ([r, g, b]: readonly number[]) => {
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
    const h = max === r ? (g - b) / d : max === g ? 2 + (b - r) / d : 4 + (r - g) / d
    return (60 * h + 360) % 360
  }
  // Boost pads and their outline (training-icons pad colours).
  for (const glow of Object.values(crestGlow)) for (const cyan of [[0x54,0xff,0xff],[0x44,0xf4,0xff]]) {
    const gap = Math.abs(hue(glow) - hue(cyan))
    assert.ok(Math.min(gap, 360 - gap) >= 25, 'crest tint ' + hue(glow) + ' vs cyan ' + hue(cyan))
  }
  activateGraphics({quality:'high'})
  try {
    for (const light of ['day','sunset','aurora','rain'] as const) {
      const water = waterMaterial(noise,key,site.time,light,site,sky)
      const lit = !!(water.defines.DAY || water.defines.SUNSET)
      assert.equal(lit, light === 'day' || light === 'sunset')
      // Compiled out at aurora and in rain: the term sits behind DAY or SUNSET.
      const at = water.fragmentShader.indexOf('colour += crestGlow')
      assert.ok(at > 0 && water.fragmentShader.lastIndexOf('#if defined(DAY) || defined(SUNSET)', at) > 0)
      assert.match(water.fragmentShader, /\* shelter;\s*\}\s*#endif\s*return colour;/)
      // The High bay finish must not paint over it.
      assert.ok(at > water.fragmentShader.indexOf('colour = mix(colour,sheet,.89)'))
      water.dispose()
    }
  } finally {
    activateGraphics({quality:'low'})
  }
})
