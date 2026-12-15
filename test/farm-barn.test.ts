import assert from 'node:assert/strict'
import test from 'node:test'
import { InstancedMesh, LOD, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { barn } from '../src/farm-barn'
import { FarmKit } from '../src/farm-kit'
import { parcels } from '../src/farm-parcels'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

for (const site of ['astun','hraun'] as const) {
  test(site + ' keeps its barn roofs over dry ground and batches their nearby detail', () => {
    const track = tracks.find(t => t.id === site)!
    const land = terrainFor(track)
    const kit = new FarmKit(land.height,'rain')
    const plots = parcels.filter(row => row[0] === site + 'Barn')
    assert.equal(plots.length, site === 'hraun' ? 2 : 1)
    for (const [,lat,lon,bearing,w,d,h,dx=0,dz=0] of plots) {
      const x = (lon-track.lon)*45400, z = (track.lat-lat)*111500
      const p = kit.world.at(x,0,z,(180-bearing)*Math.PI/180).ground(dx,dz)
      // Include the overhanging sheets and the outer edge of the bay lintel.
      for (let i=0; i<=12; ++i) for (let j=0; j<=12; ++j) {
        const q = p.ground((w+.52)*(i/12-.5),(d+.52)*(j/12-.5)).origin
        assert.ok(Math.abs(q.y-p.origin.y) < .4)
        assert.ok(!land.wet(q.x,q.z) && land.distance(q.x,q.z) > track.width/2 + 4)
      }
      barn(p,w,d,h!,site)
    }
    const root = kit.finish()
    root.updateMatrixWorld()
    let triangles = 0
    const detail: Mesh[] = []
    root.traverse(node => {
      if (!(node instanceof Mesh)) return
      const g = node.geometry
      triangles += (g.index?.count ?? g.attributes.position.count)/3 * (node instanceof InstancedMesh ? node.count : 1)
      if (g.hasAttribute('panel')) detail.push(node)
    })
    assert.ok(triangles < (site === 'hraun' ? 1800 : 750))
    assert.equal(detail.length, 1)
    const mesh = detail[0], lod = mesh.parent
    assert.ok(lod instanceof LOD)
    const camera = new PerspectiveCamera()
    for (const distance of [70,250]) {
      camera.position.copy(lod.position).add(new Vector3(0,2,distance))
      camera.updateMatrixWorld()
      lod.update(camera)
      assert.equal(mesh.visible,distance === 70)
    }
    if (site === 'astun') return
    const { position, normal, panel } = mesh.geometry.attributes
    // The southern photograph shows a large bay in the west wing, five
    // high windows and a narrow doorway at either end of the lower wall.
    const windows: number[] = [], doors: number[] = [], bay: number[] = []
    for (let i=0; i<position.count; ++i) {
      if (normal.getZ(i) < .98) continue
      const kind = panel.getX(i), x = position.getX(i)
      if (kind === 2) windows.push(x)
      if (kind === 3 && Math.abs(panel.getY(i)-2.51) < .01) doors.push(x)
      if (kind === 4) bay.push(x)
    }
    assert.equal(windows.length, 5*4)
    assert.equal(doors.length, 2*4)
    assert.equal(bay.length, 4)
    assert.ok(Math.max(...bay) < Math.min(...doors))
    assert.ok(Math.min(...doors) < Math.min(...windows) && Math.max(...windows) < Math.max(...doors))
  })
}
