import assert from 'node:assert/strict'
import test from 'node:test'
import { FarmKit } from '../src/farm-kit'
import { roughPasture } from '../src/rough-pasture'
import { terrainFor } from '../src/terrain-height'
import { racingTracks } from '../src/tracks'

test('most turf crests taper into the bank and stay below a metre without flattening the field', () => {
  const track = racingTracks.find(t => t.id === 'saebol-1')!
  // Level the ground to exclude tall rock shards and measure only the turf.
  const land = {...terrainFor(track), height: () => 10}
  const world = new FarmKit(land.height,'day').world
  const east = (-23.7049-track.lon)*45400, south = (track.lat-66.0572)*111500
  const positions:number[] = [], index:number[] = []
  roughPasture(land,world,()=>true,east,south,positions,[],index)
  assert.ok(index.length/3 <= 8400)

  // Count each shared ridge once, in the direction of increasing vertex ID.
  let crests = 0, tapered = 0, raised = 0
  for (let i=0; i<index.length; i+=3) {
    for (let j=0; j<3; j++) {
      const a = index[i+j], b = index[i+(j+1)%3]
      const h = positions[3*a+1]-10, k = positions[3*b+1]-10
      if (a>=b || h<=0 || k<=0) continue
      const peak = Math.max(h,k)
      assert.ok(peak<1)
      if (Math.min(h,k)<.7*peak) tapered++
      if (peak>.5) raised++
      crests++
    }
  }
  assert.ok(crests>0 && tapered>.75*crests && raised>.4*crests)
})
