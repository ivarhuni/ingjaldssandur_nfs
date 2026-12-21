import { strict as assert } from 'node:assert'
import test from 'node:test'
import { Color, InstancedMesh, Matrix4, Mesh, Raycaster, Vector3 } from 'three'
import { brekkaGarden, gardenDoor, gardenEast, grassEast, wireEast, gardenEnd } from '../src/brekka-garden'
import { brekkaYard, brekkaYardLight } from '../src/brekka-yard'
import { FarmKit } from '../src/farm-kit'
import { gardenGrass } from '../src/garden-grass'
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
  const heights=new Set<number>()
  const point = new Vector3()
  for (let i = 0; i < boxes.count; i++) {
    boxes.getMatrixAt(i, pose)
    boxes.getColorAt(i, color)
    size.setFromMatrixScale(pose)
    point.setFromMatrixPosition(pose)
    if (size.y > 1.5) { // Each fence span is longer than the gate brace.
      assert.ok(size.x < .008 && size.z < .008)
      assert.ok(color.g > .1 && color.g > 1.7 * Math.max(color.r, color.b))
      wires++
    } else {
      if (size.y > .62 && size.y < .8) {
        assert.ok(Math.max(color.r, color.g, color.b)<.065)
        assert.ok(size.x<.076)
        heights.add(Math.round(100*size.y))
        posts++
        // No return around the sea gable or the wall facing Ástún.
        assert.ok(Math.abs(point.z-gardenEnd)<.001 || Math.abs(point.x-wireEast)<.01)
        assert.ok(point.z>=-6.801 && point.x>=-4.36)
      }
      if (size.x>1 && size.y>.01) {
        assert.ok(size.y<.027)
        leaf++
        assert.ok(point.x>wireEast && point.z>gardenDoor)
        assert.ok(point.x+size.x/2<gardenEast+1.8)
      }
    }
  }
  assert.equal(posts, 13)
  assert.ok(heights.size>=5)
  assert.equal(wires, 11 * 3)
  assert.equal(leaf, 2)
  for (const y of [.15, .34, .53]) {
    const road = new Raycaster(new Vector3(0,y,gardenEnd+2),new Vector3(0,0,-1))
    assert.ok(road.intersectObject(boxes).length)
    const fromParking = (z:number):number =>
      new Raycaster(new Vector3(wireEast+2,y,z),new Vector3(-1,0,0)).intersectObject(boxes).length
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
      const fence=home.ground(wireEast,z).origin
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

test('the east lawn grows by about a third while the parking row remains open',()=>{
  const width=parcels.find(row=>row[0]==='brekka')![4]
  const growth=(grassEast-width/2)/(gardenEast-width/2)
  assert.ok(growth>1.3 && growth<1.4)
  const kit=new FarmKit(()=>0,'day')
  gardenGrass(kit.world,'brekka')
  const grass=kit.finish().getObjectByName('Garden grass · brekka')
  assert.ok(grass instanceof InstancedMesh)
  assert.ok(grass.count>=277*1.3 && grass.count<=277*1.4)
  const pose=new Matrix4(), p=new Vector3()
  let nearDoor=0
  for(let i=0;i<grass.count;i++){
    grass.getMatrixAt(i,pose)
    p.setFromMatrixPosition(pose)
    if(p.x<=width/2)continue
    assert.ok(p.x<grassEast)
    if(p.z<6.8){
      assert.ok(Math.abs(p.z-gardenDoor)>1)
      nearDoor++
    }
  }
  assert.ok(nearDoor>50)
})

test('a spring reveal changes both the bank and yard, then restores the night on rewind',()=>{
  const night=brekkaYard(road624,'aurora'), day=brekkaYard(road624,'day')
  function sample(group:ReturnType<typeof brekkaYard>){
    const yard=group.getObjectByName('Brekka | yard gravel and footings')
    const grass=group.getObjectByName('Brekka | short pasture')
    assert.ok(yard instanceof Mesh && grass instanceof InstancedMesh)
    const {glow,stone,turf}=yard.material.uniforms
    return [glow.value,...stone.value,...turf.value,...grass.material.color]
  }
  const light=brekkaYardLight(night), original=sample(night)
  assert.notDeepEqual(sample(day),original)
  light('day')
  assert.deepEqual(sample(night),sample(day))
  light('aurora')
  assert.deepEqual(sample(night),original)
  brekkaYardLight(null)('day')
})
