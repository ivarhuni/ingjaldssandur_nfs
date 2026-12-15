import assert from 'node:assert/strict'
import test from 'node:test'
import { InstancedMesh, LOD, Matrix4, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { FarmKit } from '../src/farm-kit'
import { parcels } from '../src/farm-parcels'
import { saebolWestBarn } from '../src/saebol-west-barn'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

const plots = parcels.filter(row=>row[0]==='westBarn')

test('four northeast gables and a transverse rear ridge fit the western Sæból barn', () => {
  assert.equal(plots.length,1)
  const [,lat,lon,bearing,w,d] = plots[0]
  assert.deepEqual([lat,lon,bearing,w,d],[66.0570218,-23.7090381,53.8,15.1,15.8])
  const kit = new FarmKit(()=>0,'day')
  saebolWestBarn(kit.world,w,d)
  const farm = kit.finish()
  const gables = farm.getObjectByName('Farms · gable')
  assert.ok(gables instanceof InstancedMesh)
  const pose = new Matrix4(), axis = new Vector3()
  const peaks: number[] = []
  let cross = 0
  for (let i=0;i<gables.count;i++) {
    gables.getMatrixAt(i,pose)
    axis.setFromMatrixColumn(pose,2)
    if (Math.abs(axis.x)>w-.01) {
      assert.ok(pose.elements[14]<0)
      cross++
    } else {
      assert.ok(axis.z>d/2)
      peaks.push(pose.elements[12])
    }
  }
  assert.equal(cross,1)
  assert.equal(peaks.length,4)
  const detail = farm.getObjectByName('Sæból 1 · four barn gables')
  assert.ok(detail instanceof Mesh)
  const { normal, position, finish } = detail.geometry.attributes
  const apertures = new Set<number>()
  for (let i=0;i<position.count;i++) {
    if (finish.getX(i)!==2) continue
    assert.ok(normal.getZ(i)>.99 && position.getZ(i)>d/2 && position.getY(i)>2)
    const index = peaks.findIndex(x=>Math.abs(position.getX(i)-x)<.8)
    assert.ok(index>=0)
    apertures.add(index)
  }
  assert.equal(apertures.size,4)
})

test('the Sæból 1 grid preserves road clearance and culls the single barn finish', () => {
  const track = tracks.find(t=>t.id==='saebol-1')!
  const land = terrainFor(track)
  const [,lat,lon,bearing,w,d] = plots[0]
  const kit = new FarmKit(land.height,'rain')
  const p = kit.world.ground((lon-track.lon)*45400,(track.lat-lat)*111500,(180-bearing)*Math.PI/180)
  for (let i=0;i<=12;i++) for(let j=0;j<=12;j++) {
    const q = p.ground((w+.45)*(i/12-.5),(d+.45)*(j/12-.5)).origin
    assert.ok(Math.abs(q.y-p.origin.y)<.41 && !land.wet(q.x,q.z))
    assert.ok(land.distance(q.x,q.z)>track.width/2+10)
  }
  saebolWestBarn(p,w,d)
  const farm = kit.finish()
  farm.updateMatrixWorld()
  let triangles = 0, draws = 0
  const camera = new PerspectiveCamera()
  farm.traverse(node=>{
    if (!(node instanceof Mesh)) return
    const g = node.geometry
    triangles += (g.index?.count??g.attributes.position.count)/3*(node instanceof InstancedMesh ? node.count : 1)
    if (!(node.parent instanceof LOD)) return
    draws++
    for (const metres of [0,48,300]) {
      camera.position.copy(track.at(metres).position)
      camera.updateMatrixWorld()
      node.parent.update(camera)
      assert.equal(node.visible,metres!==300)
    }
  })
  assert.ok(triangles<1200)
  assert.equal(draws,1)
})
