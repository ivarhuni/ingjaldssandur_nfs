import { strict as assert } from 'node:assert'
import test from 'node:test'
import { Mesh, Uniform, Vector3 } from 'three'
import { onAirfieldRoad } from '../src/airfield-fields'
import { airstrip, airstripFrame } from '../src/airstrip'
import { airstripVerge } from '../src/airstrip-verge'
import { activateGraphics } from '../src/graphics'
import { windsock } from '../src/farm-airfield'
import { FarmKit } from '../src/farm-kit'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

const track = tracks.find(t => t.id === 'airport')!

test('624 and the Ástún spur remain aligned across different course origins', () => {
  for (const site of tracks) {
    const frame = airstripFrame(site)
    for (const [lon,lat] of [[-23.6983,66.051],[-23.6958,66.0466],[-23.6974,66.0465],[-23.6986,66.0463]]) {
      assert.ok(onAirfieldRoad(frame, (lon-site.lon)*45400, (site.lat-lat)*111500),site.name)
    }
    for (let along = 0; along <= airstrip.length; along += 5) {
      for (const lateral of [-12, 0, 12]) {
        const p = frame.at(along,lateral)
        assert.ok(!onAirfieldRoad(frame,p.x,p.z),site.name)
      }
    }
  }
})

test('the parallel lane crosses the stream south of the runway without a channel cut through its gravel', () => {
  const land = terrainFor(track)
  const heights: number[] = []
  for (let along = -28; along <= -6; along++) {
    const p = land.runway.at(along,-29)
    assert.ok(onAirfieldRoad(land.runway,p.x,p.z))
    heights.push(land.height(p.x,p.z))
  }
  assert.ok(Math.max(...heights)-Math.min(...heights) < .6)
  const stream = land.runway.at(-16.6,-19)
  assert.ok(land.wet(stream.x,stream.z))
  assert.ok(land.height(stream.x,stream.z) < Math.min(...heights)-1)
})

test('loose stones, grass at full sway and gravel shoulders stay off the 24 m strip', () => {
  const land = terrainFor(track)
  const parts = airstripVerge(land,'day')
  const p = new Vector3()
  let grass = 0, stone = 0
  for (const part of parts) {
    part.updateMatrixWorld(true)
    part.traverse(node => {
      if (!(node instanceof Mesh)) return
      const vertices = node.geometry.getAttribute('position')
      const stalk = node.geometry.getAttribute('stalk')
      for (let i = 0; i < vertices.count; i++) {
        p.fromBufferAttribute(vertices,i).applyMatrix4(node.matrixWorld)
        const {lateral} = land.runway.project(p.x,p.z)
        const sway = (stalk?.getX(i) ?? 0) * .24
        assert.ok(Math.abs(lateral) - sway > airstrip.width / 2)
        if (sway > 0) grass++
        else stone++
      }
    })
  }
  assert.ok(grass && stone)
  assert.deepEqual(airstripVerge(terrainFor(tracks[0]),'day'), [])
})

test('High keeps the widened grass clear of the light bases without extra triangles', t => {
  t.after(()=>activateGraphics({quality:'low'}))
  const land = terrainFor(track)
  const point = new Vector3()
  const counts = (quality:'low'|'high') => {
    activateGraphics({quality})
    const parts = airstripVerge(land,'sunset')
    const indices:number[] = []
    for (const part of parts) {
      part.updateMatrixWorld(true)
      part.traverse(node => {
        if (!(node instanceof Mesh)) return
        indices.push(node.geometry.index!.count)
        const stalk = node.geometry.getAttribute('stalk')
        if (!stalk) return
        const vertices = node.geometry.getAttribute('position')
        for (let i = 0; i < vertices.count; i++) {
          point.fromBufferAttribute(vertices,i).applyMatrix4(node.matrixWorld)
          const offset = Math.abs(land.runway.project(point.x,point.z).lateral) - airstrip.width / 2
          assert.ok(offset < .88 || offset - .24 * stalk.getX(i) > 1.92)
        }
      })
    }
    assert.ok(indices.length > 1)
    return indices
  }
  assert.deepEqual(counts('high'),counts('low'))
})

test('windsock stays attached to the mast and releases its moving shadow on scene disposal', () => {
  const kit = new FarmKit(()=>19,'day')
  const mast = kit.world.ground(71,226,Math.atan2(.39,-.92))
  const cloth = windsock(mast,new Uniform(0))
  assert.ok(cloth.position.distanceTo(mast.point(.66,6.55,0))<1e-8)
  assert.equal(cloth.rotation.y,mast.yaw)
  assert.ok(cloth.customDepthMaterial)
  let disposed = 0
  cloth.customDepthMaterial.addEventListener('dispose', () => disposed++)
  cloth.material.dispose()
  assert.equal(disposed,1)
})
