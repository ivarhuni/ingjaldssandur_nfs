import { strict as assert } from 'node:assert'
import test from 'node:test'
import * as T from 'three'
import { FarmKit } from '../src/farm-kit'
import { gardenHedge } from '../src/farm-canopy'
import { parcels } from '../src/farm-parcels'
import { churchyard, gardenFence } from '../src/saebol-yard'
import { tracks } from '../src/tracks'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'

function centres(root:T.Group, name:string, count:number) {
  const mesh = root.getObjectByName(name)
  assert.ok(mesh instanceof T.InstancedMesh)
  assert.equal(mesh.count,count)
  const pose = new T.Matrix4()
  const points = Array.from({length:count},(_,i) => {
    mesh.getMatrixAt(i,pose)
    return new T.Vector3().setFromMatrixPosition(pose)
  })
  return {mesh,points}
}

test('Sæbólskirkja has an open strip for the centred iron gate and six capped piers', () => {
  const kit = new FarmKit(()=>0,'day')
  churchyard(kit.world)
  const root = kit.finish()
  const {mesh,points} = centres(root,'Sæbólskirkja | pointed pickets',468)
  assert.equal(mesh.geometry.index!.count,14*3)
  mesh.geometry.computeBoundingBox()
  assert.ok(Math.abs(mesh.geometry.boundingBox!.max.y-.964)<.001)
  const piers = centres(root,'Farms · hip',6).points
  assert.deepEqual(piers.map(p=>[+p.x.toFixed(2),p.z]),
    [[-10,10],[-10,-13],[-1.12,10],[10,10],[10,-13],[1.12,10]])
  assert.equal(points.filter(p=>p.z===10).length,98)
  assert.equal(points.filter(p=>p.z===-13).length,112)
  for(const p of points) {
    assert.ok(p.z===-13 || Math.abs(p.x)===10 || p.z===10 && Math.abs(p.x)>1.29)
    assert.ok(piers.every(q=>Math.hypot(p.x-q.x,p.z-q.z)>.23))
  }
})

test('the garden and enclosure follow the slopes and clear the road on all five approaches', () => {
  for(const track of [...tracks,road624].filter(t=>['saebol','saebol-1','saebol-3','airport','road-624'].includes(t.id))) {
    const land=terrainFor(track)
    const gardenKit=new FarmKit(land.height,'rain'), yardKit=new FarmKit(land.height,'rain')
    function plot(type:'church'|'saebol') {
      const [,lat,lon,bearing,,,,dx=0,dz=0]=parcels.find(p=>p[0]===type)!
      const kit=type==='saebol'?gardenKit:yardKit
      return kit.world.at((lon-track.lon)*45400,0,(track.lat-lat)*111500,
        (180-bearing)*Math.PI/180).ground(dx,dz)
    }
    const home=plot('saebol')
    gardenHedge(home)
    gardenFence(home)
    const church=plot('church')
    churchyard(church)
    const garden=gardenKit.finish(), yard=yardKit.finish()
    for(const [root,name,n,offset] of [
      [yard,'Sæbólskirkja | pointed pickets',468,0],
      [garden,'Sæból | garden hedge',18,-.18],
      [garden,'Farms · post',15,.49],
    ] as const) {
      const {points}=centres(root,name,n)
      for(const {x,y,z} of points) {
        assert.ok(Math.abs(y-offset-land.height(x,z))<.002,track.id+' '+name)
        assert.ok(!land.wet(x,z) && land.distance(x,z)>track.width/2+10,track.id+' '+name)
      }
    }
  }
})
