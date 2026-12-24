import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, MeshLambertMaterial } from 'three'
import { onAirfieldRoad } from '../src/airfield-fields'
import { activateGraphics } from '../src/graphics'
import { makeScenery } from '../src/scenery'
import { applySeason } from '../src/season'
import { terrainFor } from '../src/terrain-height'
import { withOpenSides } from '../src/open-track'
import { racingTracks } from '../src/tracks'

const banks = 'Pasture · field banks'
// The closed road: where the heath is open its own mounds stand instead of the folds.
const course = (id: string) => withOpenSides(racingTracks.find(track => track.id === id)!, false)

test('field banks follow model detail and share one opaque winter treatment', t => {
  t.after(() => activateGraphics({quality:'low'}))
  const brekka = course('brekka')
  for (const quality of ['low','medium'] as const) {
    activateGraphics({quality})
    assert.equal(makeScenery(brekka,'day').getObjectByName(banks), undefined)
  }
  activateGraphics({quality:'medium',graphics:{model:'high'}})
  const scene = makeScenery(brekka,'day')
  const [edges] = scene.getObjectsByProperty('name',banks)
  assert.equal(scene.getObjectsByProperty('name',banks).length,1)
  assert.ok(edges instanceof Mesh && edges.material instanceof MeshLambertMaterial)
  assert.equal(edges.material.transparent,false)
  const key = edges.material.customProgramCacheKey()
  applySeason(scene,'day',true)
  assert.equal(edges.material.customProgramCacheKey(),key+'-season-grass')
})

test('the whole bank including its stones keeps clear of farm drives, water and racing lines', t => {
  t.after(() => activateGraphics({quality:'low'}))
  activateGraphics({quality:'high'})
  for (const id of ['brekka','saebol-1','saebol-3','airport','villingadalur']) {
    const track = course(id)
    const land = terrainFor(track)
    const mesh = makeScenery(track,'day').getObjectByName(banks)
    assert.ok(mesh instanceof Mesh)
    assert.ok(mesh.geometry.index.count/3 < 20_000,id)
    const points = mesh.geometry.getAttribute('position')
    assert.ok(points.count > 0)
    for (let i=0; i<points.count; i++) {
      const x = points.getX(i), z = points.getZ(i)
      assert.ok(land.roadEdge(x,z)>9 && land.stripOffset(x,z)>48,id)
      assert.ok(!land.wet(x,z) && !land.inYard(x,z) && !onAirfieldRoad(land.runway,x,z),id)
    }
  }
})

test('rough headlands keep relief after individual grass blades fade in the three open approaches', t => {
  t.after(() => activateGraphics({quality:'low'}))
  activateGraphics({quality:'high'})
  for (const [id, station] of [['saebol-3',289],['airport',320],['villingadalur',387]] as const) {
    const track = course(id)
    const {position, forward, right} = track.at(station)
    const land = terrainFor(track)
    const [mesh, extra] = makeScenery(track,'sunset').getObjectsByProperty('name',banks)
    assert.ok(mesh instanceof Mesh && !extra,id)
    const points = mesh.geometry.getAttribute('position')
    let relief = 0
    for (let i=0; i<points.count; i++) {
      const x = points.getX(i), z = points.getZ(i)
      const dx = x-position.x, dz = z-position.z
      const range = Math.hypot(dx,dz)
      if (range < 50 || range > 150 || Math.abs(dx*right.x+dz*right.z) >= dx*forward.x+dz*forward.z) continue
      const height = points.getY(i)-land.height(x,z)
      if (height > .14 && height < 1) relief++
    }
    assert.ok(relief >= 35,id)
  }
})

test('broad folds still clear the ground in the 80–400 m chase view beyond the blade fade', t => {
  t.after(() => activateGraphics({quality:'low'}))
  activateGraphics({quality:'high'})
  for (const [id,station,side] of [['brekka',448,1],['saebol-1',311,1],['saebol-3',272,-1]] as const) {
    const track=course(id), land=terrainFor(track)
    const {position,forward,right}=track.at(station)
    const eye=position.addScaledVector(forward,-6.55)
    eye.y+=2.68
    const [mesh,extra]=makeScenery(track,'day').getObjectsByProperty('name',banks)
    assert.ok(mesh instanceof Mesh && !extra,id)
    const points=mesh.geometry.getAttribute('position'), index=mesh.geometry.index!
    assert.ok(index.count/3<20_000,id)
    let coverage=0
    for (let i=0;i<index.count;i+=3) {
      const a=index.getX(i), b=index.getX(i+1), c=index.getX(i+2)
      const x=points.getX(a), z=points.getZ(a)
      // Count broad faces only. Posts, wire and tiny stems are already
      // prominent at Sæból but cannot break up a smooth field.
      const area=((points.getZ(b)-z)*(points.getX(c)-x)-(points.getX(b)-x)*(points.getZ(c)-z))*.5
      if (area<1.6) continue
      const dx=x-eye.x, dz=z-eye.z, distance=Math.hypot(dx,dz)
      const across=side*(dx*right.x+dz*right.z)
      if (distance<80 || distance>400 || across<=0 || across>dx*forward.x+dz*forward.z) continue
      const peak=[a,b,c].some(j=>{
        const u=points.getX(j), y=points.getY(j), v=points.getZ(j)
        if (y-land.height(u,v)<.28) return false
        for (let n=1;n<25;n++) {
          const f=n/25
          if (land.height(eye.x+(u-eye.x)*f,eye.z+(v-eye.z)*f)>eye.y+(y-eye.y)*f) return false
        }
        return true
      })
      if (peak) coverage+=area
    }
    assert.ok(coverage>100, `${id} has ${coverage} m² of candidate face area`)
  }
})
