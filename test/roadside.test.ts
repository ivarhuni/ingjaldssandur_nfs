import { strict as assert } from 'node:assert'
import test from 'node:test'
import * as T from 'three'
import { onAirfieldRoad } from '../src/airfield-fields'
import { airstrip } from '../src/airstrip'
import { bridge } from '../src/descent'
import { road624 } from '../src/road-624'
import { roadside } from '../src/roadside'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

for (const track of [road624,...tracks.filter(t => t.id === 'brekka' || t.id === 'airport')]) {
  test(track.name + ' shoulder detail clears the course and culls beyond the driver', () => {
    const land = terrainFor(track)
    const detail = roadside(land,'day')
    const deck = road624.at(bridge).position
    let plants = 0, chips = 0, alpine = 0, strip = 0, bytes = 0
    detail.updateMatrixWorld()
    detail.traverse(node => {
      if (!(node instanceof T.Mesh)) return
      const g = node.geometry
      assert.ok(g instanceof T.InstancedBufferGeometry)
      const {anchor,basis,scatter,position,gravel} = g.attributes
      assert.equal(position.count,gravel.count)
      assert.equal(g.instanceCount,anchor.count)
      bytes += anchor.array.byteLength + basis.array.byteLength + scatter.array.byteLength
      for (let i = 0; i < anchor.count; ++i) {
        const x = anchor.getX(i), y = anchor.getY(i), z = anchor.getZ(i), h = anchor.getW(i)
        assert.ok(!land.inYard(x,z) && !land.wet(x,z) && !onAirfieldRoad(land.runway,x,z))
        if (track === road624) assert.ok(Math.hypot(x-deck.x,z-deck.z) > 62)
        if (h > 0) {
          ++plants
          assert.ok(y < 345 && h < .75)
          assert.ok(Math.abs(land.height(x,z)-y) < .001)
        } else {
          ++chips
          if (y > 360) ++alpine
        }
        // Apply the same horizontal axes as the shader and reserve the
        // maximum wind excursion, including the taller asymmetric stalk.
        const u = basis.getX(i), v = basis.getY(i)
        const points = h > 0 ? position : gravel
        for (let j = 0; j < points.count; ++j) {
          const along = points.getX(j)*scatter.getX(i), across = points.getZ(j)*scatter.getY(i)
          const px = x+u*along-v*across, pz = z+v*along+u*across
          const sway = h > 0 ? .41*h*Math.max(points.getY(j),0) : 0
          assert.ok(land.distance(px,pz)-sway > track.width/2+1.19)
          if (track.id !== 'airport') continue
          const q = land.runway.project(px,pz)
          if (q.along < 0 || q.along > airstrip.length) continue
          const offset = Math.abs(q.lateral)-airstrip.width/2
          assert.ok(offset-sway > .32 && Math.abs(offset-1.4)-sway > .52)
          ++strip
        }
      }
    })
    assert.ok(plants > 300 && chips > 300 && bytes < 1_200_000)
    if (track === road624) assert.ok(alpine > 300)
    if (track.id === 'airport') assert.ok(strip > 300)

    const camera = new T.PerspectiveCamera(69,1.6,.16,6400)
    const frustum = new T.Frustum(), matrix = new T.Matrix4()
    for (let d = 0; d < track.length; d += 25) {
      const frame = track.at(d)
      camera.position.copy(frame.position).addScaledVector(frame.forward,-7)
      camera.position.y += 2.6
      camera.lookAt(track.at(d+12).position)
      camera.updateMatrixWorld()
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
      let draws = 0, tris = 0
      detail.traverseVisible(node => {
        if (node instanceof T.LOD) node.update(camera)
        if (node instanceof T.Mesh && frustum.intersectsObject(node)) {
          draws++
          tris += node.geometry.instanceCount*node.geometry.attributes.position.count/3
        }
      })
      if (!d) assert.ok(draws > 0 && draws <= 2)
      assert.ok(draws <= 5 && tris <= 22000)
    }
  })
}
