import { strict as assert } from 'node:assert'
import test from 'node:test'
import { Color, InstancedMesh, Matrix4, Mesh, Raycaster, Vector3 } from 'three'
import { brekkaGarden, gardenDoor, gardenEast, gardenEnd } from '../src/brekka-garden'
import { brekkaYard } from '../src/brekka-yard'
import { FarmKit } from '../src/farm-kit'
import { parcels } from '../src/farm-parcels'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

const brekka = tracks.find(t => t.id === 'brekka')!

test('black posts and green wires face the road and the parking area, with a gate aligned to the door', () => {
  const kit = new FarmKit(() => 0, 'day')
  brekkaGarden(kit.world)
  const boxes = kit.finish().getObjectByName('Farms · box')
  assert.ok(boxes instanceof InstancedMesh)
  const pose = new Matrix4(), size = new Vector3(), color = new Color()
  let posts = 0, wires = 0, leaf = 0
  const point = new Vector3()
  for (let i = 0; i < boxes.count; i++) {
    boxes.getMatrixAt(i, pose)
    boxes.getColorAt(i, color)
    size.setFromMatrixScale(pose)
    point.setFromMatrixPosition(pose)
    if (size.y > 1.5) { // Each fence span is longer than the gate brace.
      assert.ok(size.x < .016 && size.z < .016)
      assert.ok(color.g > .1 && color.g > 2 * Math.max(color.r, color.b))
      wires++
    } else {
      assert.ok(Math.max(color.r, color.g, color.b) < .05)
      if (size.y > .7 && size.y < .9) {
        posts++
        // No return around the sea gable or the wall facing Ástún.
        assert.ok(Math.abs(point.z-gardenEnd)<.001 || Math.abs(point.x-gardenEast)<.001)
        assert.ok(point.z>=-6.801 && point.x>=-4.351)
      }
      if (size.x>1) {
        leaf++
        assert.ok(point.x>gardenEast && point.z>gardenDoor)
      }
    }
  }
  assert.equal(posts, 17)
  assert.equal(wires, 15 * 3)
  assert.equal(leaf, 2)
  for (const y of [.15, .36, .57]) {
    const road = new Raycaster(new Vector3(0,y,gardenEnd+2),new Vector3(0,0,-1))
    assert.ok(road.intersectObject(boxes).length)
    const fromParking = (z:number):number =>
      new Raycaster(new Vector3(gardenEast+2,y,z),new Vector3(-1,0,0)).intersectObject(boxes).length
    for (const offset of [-.55,0,.55]) assert.equal(fromParking(-1.5+offset),0)
    for (const offset of [-2,2,7]) assert.ok(fromParking(-1.5+offset))
  }
})

for (const track of [brekka,road624]) {
  test(track.id+' keeps the garden level and the parking apron clear on the approach to Hlaða',()=>{
    const land = terrainFor(track)
    const [,lat,lon,bearing] = parcels.find(p=>p[0]==='brekka')!
    const home = new FarmKit(land.height,'day').world.ground(
      (lon-track.lon)*45400,(track.lat-lat)*111500,(180-bearing)*Math.PI/180)
    for(let z=-6.8;z<=gardenEnd;z+=.5) {
      const fence=home.ground(gardenEast,z).origin
      assert.ok(land.inYard(fence.x,fence.z))
      assert.ok(Math.abs(fence.y-home.origin.y)<.05)
      // Sample the actual stitched triangles on the descent to the barn.
      let previous=fence.y
      for(let x=gardenEast+.5;x<=21;x+=.5) {
        const p=home.ground(x,z).origin
        assert.ok(Math.abs(p.y-previous)<.13)
        if(x>=9&&x<=20)assert.ok(!land.inYard(p.x,p.z))
        previous=p.y
      }
    }
    if(track===road624)for(let i=0;i<=32;i++) {
      const x=8+i*.5,z=2-i/16
      assert.ok(!land.inYard(x,z) && !land.wet(x,z))
    }
  })
}

test('the Brekka gravel and lamp pool match the terrain and stay outside the racing surface', () => {
  const land = terrainFor(brekka)
  const group = brekkaYard(brekka, 'aurora')
  group.updateMatrixWorld(true)
  const pad = group.getObjectByName('Brekka | yard gravel and footings')
  assert.ok(pad instanceof Mesh)
  const {position} = pad.geometry.attributes
  const index = pad.geometry.index
  const v = new Vector3()
  const centroid = new Vector3()
  for (let i = 0; i < index.count; i++) {
    v.fromBufferAttribute(position, index.getX(i)).applyMatrix4(pad.matrixWorld)
    assert.ok(land.distance(v.x, v.z) > brekka.width / 2 + 2)
    if (i % 3 === 0) centroid.set(0, 0, 0)
    centroid.add(v)
    if (i % 3 !== 2) continue
    centroid.multiplyScalar(1/3)
    assert.ok(Math.abs(centroid.y - land.height(centroid.x, centroid.z)) < .001)
  }
})

test('short Brekka grasses stay clear of doors and are omitted on other circuits', () => {
  const land = terrainFor(brekka)
  const group = brekkaYard(brekka, 'day')
  group.updateMatrixWorld(true)
  const tufts = group.getObjectByName('Brekka | short pasture')
  assert.ok(tufts instanceof InstancedMesh && tufts.count > 0)
  const pose = new Matrix4()
  const root = new Vector3()
  for (let i = 0; i < tufts.count; i++) {
    tufts.getMatrixAt(i, pose)
    root.setFromMatrixPosition(pose).applyMatrix4(tufts.matrixWorld)
    assert.ok(!land.inYard(root.x, root.z))
    assert.ok(!land.wet(root.x, root.z))
    assert.ok(land.distance(root.x, root.z) > brekka.width / 2 + 3)
  }
  for (const track of tracks) {
    if (track !== brekka) assert.equal(brekkaYard(track, 'day').children.length, 0)
  }
})
