import assert from 'node:assert/strict'
import test from 'node:test'
import { InstancedMesh, LOD, Mesh, PerspectiveCamera } from 'three'
import { FarmKit } from '../src/farm-kit'
import { parcels } from '../src/farm-parcels'
import { saebolBarn } from '../src/saebol-barn'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

test('Sæból barn fits both mapped wings and shares one close detail draw', () => {
  const track = tracks.find(t=>t.id==='saebol')!
  const land = terrainFor(track)
  const kit = new FarmKit(land.height,'rain')
  const plots = parcels.filter(row=>row[0]==='zinc')
  assert.equal(plots.length,2)
  for (const [,lat,lon,bearing,w,d,h,dx=0,dz=0] of plots) {
    const p = kit.world.at((lon-track.lon)*45400,0,(track.lat-lat)*111500,(180-bearing)*Math.PI/180).ground(dx,dz)
    for (let i=0;i<=12;i++) for (let j=0;j<=12;j++) {
      const q = p.ground((w+.92)*(i/12-.5),(d+.92)*(j/12-.5)).origin
      assert.ok(Math.abs(q.y-p.origin.y)<.4 && !land.wet(q.x,q.z))
      assert.ok(land.distance(q.x,q.z)>track.width/2+4)
    }
    saebolBarn(p,w,d,h!)
  }
  const farm = kit.finish()
  farm.updateMatrixWorld()
  let triangles = 0
  const near: Mesh[] = []
  farm.traverse(obj=>{
    if (!(obj instanceof Mesh)) return
    const g = obj.geometry
    triangles += (g.index?.count ?? g.attributes.position.count)/3 * (obj instanceof InstancedMesh ? obj.count : 1)
    if (obj.parent instanceof LOD) near.push(obj)
  })
  assert.ok(triangles<2200)
  assert.equal(near.length,1)
  const mesh = near[0], lod = mesh.parent as LOD
  const eye = new PerspectiveCamera()
  // Check both approaches to the start, irrespective of the lap length.
  for (const metres of [track.length-103,0,280]) {
    eye.position.copy(track.at(metres).position)
    eye.updateMatrixWorld()
    lod.update(eye)
    assert.equal(mesh.visible,metres!==280)
  }
})

test('the yard has a raised broad opening and a separate narrow doorway, with the smaller silver eave facing the sea', () => {
  const kit = new FarmKit(()=>0,'day')
  for (const [type,,,,w,d,h,dx=0,dz=0] of parcels) {
    if (type==='zinc') saebolBarn(kit.world.at(dx,0,dz),w,d,h!)
  }
  const mesh = kit.finish().getObjectByName('Sæból · zinc')
  assert.ok(mesh instanceof Mesh)
  const { surface,position,normal } = mesh.geometry.attributes
  let raised = 0, door = 0, silver = 0
  for (let i=0;i<position.count;i++) {
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i)
    if (surface.getX(i)===2 && normal.getZ(i)>.99) {
      if (x<0 && y>.65 && surface.getY(i)>2) raised++
      if (x>10 && z>16 && surface.getY(i)<1) door++
    }
    if (surface.getX(i)===1 && surface.getY(i)===0 && x>13 && normal.getY(i)>.95) silver++
  }
  assert.equal(raised,4)
  assert.equal(door,4)
  assert.ok(silver>=2)
})
