import { strict as assert } from 'node:assert'
import test from 'node:test'
import { LOD, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { farmApron } from '../src/farm-apron'
import { FarmKit } from '../src/farm-kit'
import { parcels } from '../src/farm-parcels'
import { terrainFor } from '../src/terrain-height'
import { racingTracks, tracks } from '../src/tracks'

for (const site of ['astun', 'hraun'] as const) {
  test(`${site} driveway follows terrain facets and fades clear of the race road`, () => {
    const track = tracks.find(t => t.id === site)!
    const land = terrainFor(track)
    const [,lat,lon,bearing,w,d] = parcels.find(([type]) => type === site)!
    function make(light: 'day' | 'rain') {
      const kit = new FarmKit(land.height,light)
      const home = kit.world.at((lon-track.lon)*45400,0,(track.lat-lat)*111500,(180-bearing)*Math.PI/180).ground(0,0)
      farmApron(home,site,w,d)
      const group = kit.finish()
      group.updateMatrixWorld(true)
      assert.equal(group.children.length,1)
      const lod = group.children[0]
      assert.ok(lod instanceof LOD)
      const [patch,empty] = lod.children
      assert.ok(patch instanceof Mesh && !(empty instanceof Mesh))
      assert.equal(patch.material.defines.RAIN,light === 'rain')
      assert.ok(patch.material.transparent && !patch.material.depthWrite)
      return { home, patch, lod }
    }
    const { home, patch, lod } = make('day')
    const { position, yard } = patch.geometry.attributes
    const index = patch.geometry.index
    assert.ok(index.count > 0 && index.count <= 850 * 3)
    assert.deepEqual(make('rain').patch.geometry.attributes.position.array,position.array)
    const v = new Vector3(), centroid = new Vector3()
    let nearSteps = false, nearDrive = false
    for (let i = 0; i < index.count; ++i) {
      const j = index.getX(i)
      v.fromBufferAttribute(position,j).applyMatrix4(patch.matrixWorld)
      assert.ok(land.distance(v.x,v.z) >= track.width/2 + 4)
      assert.ok(!land.wet(v.x,v.z))
      assert.ok(Math.abs(v.y - land.height(v.x,v.z)) < .0001)
      const x = yard.getX(j), z = yard.getY(j)
      const point = home.point(x,0,z)
      assert.ok(Math.hypot(v.x-point.x,v.z-point.z) < .0001)
      if (Math.abs(yard.getZ(j)) <= 1.5) {
        const step = site === 'astun' ? -1.9 : -3.27
        if (x < -w/2 && Math.abs(z-step) < 1.5) nearSteps = true
        if (yard.getW(j) > .72 && (site === 'astun' ? z < -15 : x > 5)) nearDrive = true
      }
      if (i % 3 === 0) centroid.set(0,0,0)
      centroid.add(v)
      if (i % 3 !== 2) continue
      centroid.multiplyScalar(1/3)
      assert.ok(Math.abs(centroid.y - land.height(centroid.x,centroid.z)) < .0001)
    }
    assert.ok(nearSteps && nearDrive)
    const camera = new PerspectiveCamera()
    camera.position.copy(home.origin)
    camera.updateMatrixWorld()
    lod.update(camera)
    assert.ok(patch.visible)
    camera.position.z += 300
    camera.updateMatrixWorld()
    lod.update(camera)
    assert.ok(!patch.visible)
  })
}

test('the track in front of the Hraun barn connects the southern bay to dry ground', () => {
  const track = tracks.find(t=>t.id==='hraun')!
  const land = terrainFor(track)
  const kit = new FarmKit(land.height,'rain')
  const [,lat,lon,bearing,w,d] = parcels.find(([kind,,,,w])=>kind==='hraunBarn' && w>10)!
  const frame = kit.world.at((lon-track.lon)*45400,0,(track.lat-lat)*111500,(90-bearing)*Math.PI/180)
  farmApron(frame,'barn',w,d)
  const group = kit.finish()
  group.updateMatrixWorld(true)
  const mesh = group.getObjectByName('Hraun | barn track')
  assert.ok(mesh instanceof Mesh)
  const { position, yard } = mesh.geometry.attributes
  let bay = false, east = false, error = 0
  const v = new Vector3()
  for (let i=0;i<position.count;i++) {
    v.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
    assert.ok(land.distance(v.x,v.z)>track.width/2+3 && !land.wet(v.x,v.z))
    if (Math.abs(yard.getZ(i))<1.5) {
      if (Math.abs(yard.getX(i)+10.75)<2 && Math.abs(yard.getY(i)-13)<2) bay=true
      if (yard.getX(i)>16 && Math.abs(yard.getY(i))<2.5) east=true
    }
  }
  const index=mesh.geometry.index
  for(let i=0;i<index.count;i+=3) {
    const centre = new Vector3()
    for(let j=0;j<3;j++) centre.add(v.fromBufferAttribute(position,index.getX(i+j)))
    centre.multiplyScalar(1/3).applyMatrix4(mesh.matrixWorld)
    error=Math.max(error,Math.abs(centre.y-land.height(centre.x,centre.z)))
  }
  assert.ok(bay && east)
  assert.ok(error<.0001,'height mismatch '+error)
})

test('beside a race the track at the Hraun barn climbs the mounds of the heath instead of diving under them', () => {
  const track = racingTracks.find(t => t.id === 'hraun')!, land = terrainFor(track), kit = new FarmKit(land.height, 'day')
  const [, lat, lon, bearing, w, d] = parcels.find(([kind, , , , w]) => kind === 'hraunBarn' && w > 10)!
  farmApron(kit.world.at((lon - track.lon) * 45400, 0, (track.lat - lat) * 111500, (90 - bearing) * Math.PI / 180), 'barn', w, d)
  const group = kit.finish()
  group.updateMatrixWorld(true)
  const mesh = group.getObjectByName('Hraun | barn track') as Mesh, { position } = mesh.geometry.attributes, index = mesh.geometry.index!
  const p = [new Vector3(), new Vector3(), new Vector3()], at = new Vector3()
  let below = 0
  for (let i = 0; i < index.count; i += 3) {
    p.forEach((v, k) => v.fromBufferAttribute(position, index.getX(i + k)).applyMatrix4(mesh.matrixWorld))
    for (const [u, v] of [[1 / 3, 1 / 3], [.1, .8], [.8, .1], [.1, .1]]) {
      at.copy(p[0]).multiplyScalar(1 - u - v).addScaledVector(p[1], u).addScaledVector(p[2], v)
      below = Math.max(below, land.height(at.x, at.z) - at.y)
    }
  }
  assert.ok(below < .003, below + ' m under the ground')
  assert.ok(index.count > 850 * 3, 'the heath bends here')
  assert.ok(index.count < 6000 * 3, index.count / 3 + ' triangles')
})
