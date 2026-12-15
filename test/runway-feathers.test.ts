import assert from 'node:assert/strict'
import test from 'node:test'
import { Raycaster, Uniform, Vector3, type Vector4 } from 'three'
import { roadSurface } from '../src/road-surface'
import { runwayFeathers } from '../src/runway-feathers'
import { RunwayFormation, wingLine } from '../src/runway-formation'
import { racingTracks } from '../src/tracks'

const track = racingTracks.find(t=>t.id==='airport')!

test('two feather trails face up on the paved triangles, clear of the centre, shoulders and pad',()=>{
  const road = roadSurface(track,new Uniform(0),'day')
  const {mesh} = runwayFeathers(track,'day')
  const {geometry,material} = mesh
  assert.ok(!Array.isArray(material) && material.transparent && !material.depthWrite)
  assert.equal(geometry.groups.length,0)
  const {position,feather} = geometry.attributes
  const v = new Vector3()
  for (let i=0;i<position.count;i++) {
    const d = feather.getY(i), side = feather.getZ(i)
    const frame = track.at(d)
    const lateral = v.fromBufferAttribute(position,i).sub(frame.position).dot(frame.right)
    assert.ok(d>=85 && d<=293)
    assert.ok(lateral*side>.45 && lateral*side<7.2)
    assert.ok(Math.abs(lateral*side-wingLine(d)-feather.getX(i))<.001)
  }
  const ray = new Raycaster(), down = new Vector3(0,-1,0)
  for (const d of [85.1,99,141.5,155,170,180,192.4,241,278,292.9]) {
    const {position:centre,right} = track.at(d)
    function aim(lateral:number) {
      ray.set(v.copy(centre).addScaledVector(right,lateral).addScaledVector(down,-1),down)
    }
    aim(0)
    assert.equal(ray.intersectObject(mesh).length,0)
    for (const side of [-1,1]) for (const delta of [-1.1,0,1.1]) {
      aim(side*wingLine(d)+delta)
      const hit = ray.intersectObject(mesh)[0]
      const surface = ray.intersectObject(road)[0]
      assert.ok(hit.face && hit.face.normal.y>.99)
      assert.ok(Math.abs(surface.distance-hit.distance-.009)<.001)
    }
  }
})

test('each side lights independently on every lap and holds its salute only briefly',()=>{
  for (const light of ['day','sunset','rain','aurora'] as const) {
    const {mesh,update} = runwayFeathers(track,light)
    const glow:Vector4 = mesh.material.uniforms.progress.value
    const formation = new RunwayFormation(track.length)
    update(-17,formation)
    assert.deepEqual(glow.toArray(),[track.length-17,0,0,0])
    for (let lap=0;lap<3;lap++) {
      const offset = lap*track.length, side = lap===1 ? -1 : 1
      update(offset+142,formation)
      assert.deepEqual(glow.toArray().slice(1),[0,0,0])
      for (let d=141;d<=293;d++) {
        formation.step(offset+d,side*wingLine(d))
        update(offset+d,formation)
        if (d===186) {
          assert.equal(side<0 ? glow.y : glow.z,.5)
          assert.equal(side<0 ? glow.z : glow.y,0)
          assert.equal(glow.w,0)
        }
      }
      const earned = glow.clone()
      assert.equal(earned.w,side)
      update(offset+293,formation)
      assert.deepEqual(glow,earned)
      update(offset+306,formation)
      assert.ok(glow.w*side>0 && glow.w*side<1)
      update(offset+318,formation)
      assert.ok(glow.w===0)
      update(offset+186)
      assert.deepEqual(glow.toArray().slice(1),[0,0,0])
    }
    formation.reset()
    update(180,formation)
    assert.deepEqual(glow.toArray(),[180,0,0,0])
  }
})
