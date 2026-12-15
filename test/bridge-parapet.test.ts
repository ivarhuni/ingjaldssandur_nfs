import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { bridgeSection, stageBridge } from '../src/bridge-parapet'
import { bridge, descentWidth } from '../src/descent'
import { Batch, type Frame } from '../src/road'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

function fittings() {
  const box = new T.BoxGeometry()
  return {
    steel: new Batch(box,new T.MeshStandardMaterial()),
    lenses: new Batch(box,new T.MeshBasicMaterial()),
  }
}

test('Áin keeps its full opening between solid walls and four slim corner markers', () => {
  const kit = fittings()
  stageBridge(road624,kit)
  const {position,forward,right} = road624.at(bridge)
  const edge = descentWidth(bridge)/2
  const posts = new Set<string>(), walls = new Set<number>()
  const up = new T.Vector3(0,1,0)
  const local = new T.Matrix4().makeBasis(right,up,forward.clone().negate()).setPosition(position).invert()
  const unit = new T.Box3(new T.Vector3(-.5,-.5,-.5),new T.Vector3(.5,.5,.5))
  for (const batch of [kit.steel,kit.lenses]) {
    for (const matrix of batch.matrices) {
      const bounds = unit.clone().applyMatrix4(matrix.clone().premultiply(local))
      const {min,max} = bounds
      if (max.y <= 0) continue
      assert.ok(min.x > edge || max.x < -edge)
      const side = Math.sign(min.x)
      if (min.y < 0 && max.y > .4 && min.z <= -3.99 && max.z >= 3.99) walls.add(side)
      if (max.y < .65) continue
      assert.ok(max.x-min.x < .12 && Math.min(Math.abs(min.z),Math.abs(max.z)) > 3.7)
      if (batch === kit.steel && max.y-min.y > .4) {
        assert.ok(min.y < .65 && max.y > 1)
        posts.add(side+','+Math.sign(min.z))
      }
    }
  }
  assert.equal(walls.size,2)
  assert.equal(posts.size,4)
  assert.equal(kit.lenses.matrices.length,8)
})

test('Brekka race bridge seats both end piers in the bank and keeps the stripes on their panels', () => {
  const track = tracks.find(t=>t.id==='brekka')!
  const land = terrainFor(track)
  const pitch = track.length/Math.ceil(track.length/4)
  function frame(i: number): Frame {
    const {position,right,curvature} = track.at(i*pitch)
    return {
      yaw: Math.atan2(-right.z,right.x), curvature,
      point: (x,y,z=0) => position.clone().addScaledVector(right,x).add(new T.Vector3(-right.z*z,y,right.x*z)),
    }
  }
  const centre = Math.round(1944/pitch)
  for (const side of [-1,1]) {
    const x = side*(track.width/2+1.73)
    // A complete span has a continuous cap meeting both uprights.
    const span = fittings()
    const a = frame(centre), b = frame(centre+1)
    bridgeSection(track,span,a,b,x,side,true,true)
    const rails = span.steel.matrices.filter(m =>
      new T.Vector3().setFromMatrixScale(m).z > 2 && m.elements[13]-a.point(0,0).y > .7)
    assert.equal(rails.length,2)
    for (const rail of rails) {
      const start = new T.Vector3(0,0,-.5).applyMatrix4(rail)
      const finish = new T.Vector3(0,0,.5).applyMatrix4(rail)
      const offset = start.y-a.point(0,0).y
      assert.ok(start.distanceTo(a.point(x+side*.09,offset)) < .01)
      assert.ok(finish.distanceTo(b.point(x+side*.09,offset)) < .01)
    }
    for (const exit of [false,true]) {
      const kit = fittings()
      const row = exit ? centre+4 : centre-5
      bridgeSection(track,kit,frame(row),frame(row+1),x,side,exit,!exit)
      const pier = kit.steel.matrices.find(m => {
        const size = new T.Vector3().setFromMatrixScale(m)
        return size.y > 1.25 && size.z > 1
      })
      assert.ok(pier)
      for (const u of [-.5,.5]) for (const v of [-.5,.5]) {
        const p = new T.Vector3(u,-.5,v).applyMatrix4(pier)
        assert.ok(p.y < land.height(p.x,p.z))
      }
      const panel = kit.steel.matrices.find(m => {
        const size = new T.Vector3().setFromMatrixScale(m)
        return size.y > 1.25 && size.z < .5
      })
      assert.ok(panel)
      const inverse = panel.clone().invert()
      const strips = kit.lenses.matrices.filter(m=>m.elements[1]!==0)
      assert.equal(strips.length,3)
      for (const m of strips) {
        assert.equal(Math.sign(m.elements[1]),side)
        for (const u of [-.5,.5]) for (const v of [-.5,.5]) {
          const p = new T.Vector3(u,v,0).applyMatrix4(m).applyMatrix4(inverse)
          assert.ok(Math.abs(p.x)<.5 && Math.abs(p.y)<.5 && p.z>.5 && p.z<.54)
        }
      }
    }
  }
})
