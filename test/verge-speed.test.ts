import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { InstancedMesh } from 'three'
import { terrainFor } from '../src/terrain-height'
import { verge } from '../src/terrain-verge'
import { tracks } from '../src/tracks'

test('meadow probes save terrain queries without changing any planted or stone instances', () => {
  const track = tracks.find(t => t.id === 'villingadalur')!
  const land = terrainFor(track)
  const clearance = track.width / 2 + 2 + 1.05
  function build(probe: boolean) {
    let queries = 0
    const objects = verge({
      ...land,
      // Clip the reported clearance to collapse the search disks. This
      // forces a check at every root without changing either cutoff.
      nearbyRoad(x,z) {
        queries++
        return probe ? land.nearbyRoad(x,z) : Math.min(clearance, land.distance(x,z))
      },
      nearbyRiver(x,z) {
        queries++
        return probe ? land.nearbyRiver(x,z) : 0
      },
      wet(x,z,height) {
        queries++
        return land.wet(x,z,probe ? height : undefined)
      },
    }, land.time, 'sunset')
    const hash = createHash('sha256')
    for (const object of objects) object.traverse(node => {
      if (!(node instanceof InstancedMesh)) return
      hash.update(node.name + node.count)
      hash.update(node.instanceMatrix.array)
      if (node.instanceColor) hash.update(node.instanceColor.array)
    })
    return { queries, digest:hash.digest('hex') }
  }

  const full = build(false), fast = build(true)
  assert.equal(fast.digest, full.digest)
  assert.ok(fast.queries > 0 && fast.queries < full.queries / 2)
})
