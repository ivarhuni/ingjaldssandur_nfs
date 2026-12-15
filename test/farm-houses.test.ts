import assert from 'node:assert/strict'
import test from 'node:test'
import { InstancedMesh, LOD, Matrix4, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { dwelling } from '../src/farm-buildings'
import { FarmKit } from '../src/farm-kit'
import { parcels } from '../src/farm-parcels'
import { makeScenery } from '../src/scenery'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'
import { viewpoints } from '../src/viewpoints'
import type { SkyLight } from '../src/sky'

function model(site: 'astun' | 'hraun', light: SkyLight = 'day') {
  const [,,,,w,d] = parcels.find(([id]) => id === site)!
  const kit = new FarmKit(()=>0,light)
  dwelling(kit.world,site,w,d)
  const group = kit.finish()
  group.updateMatrixWorld(true)
  const lod = group.children.find(o=>o instanceof LOD)
  assert.ok(lod instanceof LOD)
  const mesh = lod.children[0]
  assert.ok(mesh instanceof Mesh)
  const { position, finish, normal } = mesh.geometry.attributes
  const faces = []
  for (let i = 0; i < position.count; i+=4) {
    const from = new Vector3().fromBufferAttribute(position,i)
    const to = new Vector3().fromBufferAttribute(position,i+2)
    const n = new Vector3().fromBufferAttribute(normal,i)
    assert.ok(n.length()>.999 && from.distanceTo(to)>.1)
    faces.push({ type:finish.getX(i), centre:from.clone().lerp(to,.5), n, width:Math.hypot(to.x-from.x,to.z-from.z) })
  }
  return { group, mesh, lod, faces }
}

test('Ástún presents a triangular south gable, two main windows and an upper opening', () => {
  const {group,faces} = model('astun')
  const south = faces.filter(f=>f.type===2 && f.n.z>.99).sort((a,b)=>a.centre.y-b.centre.y)
  assert.equal(south.length,3)
  assert.ok(south[0].width>1.8 && south[1].width>1.8)
  assert.ok(south[2].centre.y>4 && Math.abs(south[2].centre.x)<.001)
  assert.equal(faces.filter(f=>f.type===1 && f.n.y>.8).length,2)
  assert.equal(group.getObjectByName('Farms · hip'),undefined)
  assert.ok(group.getObjectByName('Farms · gable'))
})

test('Hraun keeps the northwest return, interrupted hip and distinct lane frontage', () => {
  const {group,faces} = model('hraun')
  const hip = group.getObjectByName('Farms · hip')
  assert.ok(hip instanceof InstancedMesh && hip.count===2)
  const box = group.getObjectByName('Farms · box')
  assert.ok(box instanceof InstancedMesh)
  const m = new Matrix4()
  const wall = []
  for(let i=0; i<box.count; ++i) {
    box.getMatrixAt(i,m)
    const size = new Vector3().setFromMatrixScale(m)
    if (size.y>2.6 && size.y<4 && size.z>5) wall.push({size, p:new Vector3().setFromMatrixPosition(m)})
  }
  assert.equal(wall.length,2)
  const [main,wing] = wall
  assert.ok(Math.abs(main.p.x-1.25)<.01 && Math.abs(main.size.x-9.2)<.01)
  assert.ok(Math.abs(wing.p.x-wing.size.x/2+5.85)<.01)
  assert.ok(Math.abs(wing.p.z-wing.size.z/2+7.4)<.03 && Math.abs(wing.p.z+wing.size.z/2+1.65)<.03)
  const glass = faces.filter(f=>f.type===2 && f.centre.y>1)
  assert.equal(glass.filter(f=>f.n.z>.99 && f.centre.z>7 && f.width>2.7).length,2)
  const east = glass.filter(f=>f.n.x>.99).sort((a,b)=>a.centre.z-b.centre.z)
  assert.equal(east.length,5)
  assert.ok(east[0].width<1 && east[1].width<1 && east[2].width>2 && east[3].centre.z>0)
  assert.equal(faces.filter(f=>f.type===1 && f.n.y>.85).length,8)
})

for (const site of ['astun','hraun'] as const) {
  test(site+' batches plaster, glazing and roofs, retaining the distant silhouette in every sky', () => {
    for (const light of ['day','rain','aurora','sunset'] as const) {
      const {group,lod,mesh,faces} = model(site,light)
      assert.ok(mesh.geometry.index.count/3<170)
      assert.equal(faces.filter(f=>f.type===3 && f.n.y>.99).length,site==='astun'?3:7)
      const eye = new PerspectiveCamera()
      for (const distance of [32,240]) {
        eye.position.copy(lod.position).add(new Vector3(0,1,distance))
        eye.updateMatrixWorld()
        lod.update(eye)
        assert.equal(mesh.visible,distance===32)
        assert.ok(group.getObjectByName('Farms · box')!.visible)
      }
    }
  })

  test(site+' keeps its stairs grounded and the map-facing cameras unobstructed', () => {
    const track = tracks.find(t=>t.id===site)!
    const land = terrainFor(track)
    const group = makeScenery(track,'day')
    group.updateMatrixWorld(true)
    const name = site==='astun'?'Ástún':'Hraun'
    const house = group.children.flatMap(o=>o.children).find(o=>o.name.startsWith(name+' · '))
    assert.ok(house instanceof Mesh)
    const { position, finish, normal } = house.geometry.attributes
    for (let i=0;i<position.count;i++) {
      if (finish.getX(i)!==3 || normal.getY(i)<.9) continue
      const p = new Vector3().fromBufferAttribute(position,i).applyMatrix4(house.matrixWorld)
      assert.ok(p.y>land.height(p.x,p.z))
      assert.ok(!land.wet(p.x,p.z) && land.distance(p.x,p.z)>track.width/2+3)
    }
    const shots = viewpoints(track)
    assert.equal(shots[0].name,name)
    for (const shot of shots.slice(3)) {
      for (let i=0; i<=48; ++i) {
        const p=shot.position.clone().lerp(shot.target,i/48)
        assert.ok(p.y>land.height(p.x,p.z)+.5)
      }
    }
  })
}
