import assert from 'node:assert/strict'
import test from 'node:test'
import { InstancedMesh, LOD, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { FarmKit } from '../src/farm-kit'
import { parcels } from '../src/farm-parcels'
import { saebolSouth } from '../src/saebol-south'
import type { SkyLight } from '../src/sky'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

const [,lat,lon,bearing,w,d] = parcels.find(([id]) => id==='south')!

function model(light: SkyLight = 'day') {
  const kit = new FarmKit(()=>0,light)
  saebolSouth(kit.world,w,d)
  const group = kit.finish()
  group.updateMatrixWorld(true)
  const lod = group.children.find(o=>o instanceof LOD)
  assert.ok(lod instanceof LOD)
  const detail = lod.children[0]
  assert.ok(detail instanceof Mesh)
  const {position,normal,finish} = detail.geometry.attributes
  const faces = []
  for (let i=0; i<position.count; i+=4) {
    const a = new Vector3().fromBufferAttribute(position,i)
    const b = new Vector3().fromBufferAttribute(position,i+2)
    const n = new Vector3().fromBufferAttribute(normal,i)
    assert.ok(n.length()>.99 && a.distanceTo(b)>.08)
    faces.push({kind:finish.getX(i),n,center:a.clone().lerp(b,.5),height:Math.abs(a.y-b.y)})
  }
  return {detail,group,lod,faces}
}

test('Sæból 3 has asymmetric paired bays and a single visible upstairs entrance on the north side', () => {
  const glass = model().faces.filter(f=>f.kind===2)
  const west = glass.filter(f=>f.n.x<-.99)
  assert.equal(west.length,6)
  assert.ok(west.every(f=>f.center.z<1 && f.center.x>-w/2))
  assert.equal(west.filter(f=>f.center.y<1 && f.height<.95).length,3)
  const south = glass.filter(f=>f.n.z>.99)
  assert.equal(south.length,4)
  assert.ok(south.every(f=>f.center.z<d/2 && Math.abs(f.center.x)>2.6))
  const east = glass.filter(f=>f.n.x>.99 && f.center.x>w/2-.3)
  assert.equal(east.length,6)
  assert.equal(east.filter(f=>Math.abs(f.center.z)<.1).length,2)
  const north = glass.filter(f=>f.n.z<-.99)
  assert.equal(north.length,2)
  assert.ok(north.every(f=>f.center.y>3))
  assert.equal(glass.filter(f=>f.center.z < -d/2-.4 && f.center.y<2).length,1)
})

test('Sæból 3 deck and steps stay above the local ground and off the course', () => {
  const track = tracks.find(t=>t.id==='saebol-3')!
  const land = terrainFor(track)
  const frame = new FarmKit(land.height,'day').world.ground(
    (lon-track.lon)*45400,(track.lat-lat)*111500,(180-bearing)*Math.PI/180)
  const {detail,faces} = model()
  const platforms = faces.filter(f=>f.kind===3 && f.n.y>.99 && f.center.y<.5)
  assert.ok(platforms.some(f=>f.center.x < -w/2))
  assert.ok(platforms.some(f=>f.center.z > d/2))
  const {position,normal,finish} = detail.geometry.attributes
  for (let i=0; i<position.count; ++i) {
    if (finish.getX(i)!==3 || normal.getY(i)<.99) continue
    const q = frame.point(position.getX(i),position.getY(i),position.getZ(i))
    assert.ok(q.y>land.height(q.x,q.z) && land.distance(q.x,q.z)>track.width/2+3)
  }
})

test('Sæból 3 keeps a single bounded near finish and the distant hip in every light', () => {
  for (const light of ['day','sunset','rain','aurora'] as const) {
    const {group,lod,detail,faces} = model(light)
    assert.equal(group.children.filter(o=>o instanceof LOD).length,1)
    assert.ok(detail.geometry.index.count/3<400)
    assert.equal(faces.filter(f=>f.kind===1 && f.n.y>.9).length,4)
    const shell = group.getObjectByName('Farms · box')
    assert.ok(shell instanceof InstancedMesh && shell.count<280)
    const camera = new PerspectiveCamera()
    for (const distance of [30,210]) {
      camera.position.copy(lod.position).add(new Vector3(0,0,distance))
      camera.updateMatrixWorld()
      lod.update(camera)
      assert.equal(detail.visible,distance===30)
      assert.ok(group.getObjectByName('Farms · hip')?.visible)
    }
  }
})
