import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, ShaderMaterial } from 'three'
import { road624 } from '../src/road-624'
import { makeSpindrift } from '../src/spindrift'
import { tracks } from '../src/tracks'

function weather() {
  const storm = makeSpindrift(road624, 'day')
  const mesh = storm.root.children[0]
  assert.ok(mesh instanceof Mesh && mesh.material instanceof ShaderMaterial)
  return { ...storm, geometry: mesh.geometry, material: mesh.material }
}

test('crosswind follows the high road grade and tapers at the snowline', () => {
  const { geometry } = weather()
  const p = geometry.getAttribute('position'), flow = geometry.getAttribute('flow')
  let bank = 0, grain = 0, steep = 0
  for (let i = 0; i < p.count; i += 4) {
    const altitude = p.getY(i)
    const strength = flow.getW(i)
    assert.ok(altitude > 365)
    if (altitude < 380) assert.ok(Math.abs(strength) < .08)
    if (strength < 0) grain++
    if (strength > 0) bank++
    if (Math.hypot(flow.getX(i), flow.getY(i)) > .14) steep++
  }
  assert.ok(grain > bank && bank > 0 && steep > 0)
  for (const distance of [0, 420, 600, 735, 1060]) {
    const { forward, position } = road624.at(distance)
    let closest = -1, separation = Infinity
    for (let i = 0; i < p.count; i += 4) {
      const d = Math.hypot(position.x - p.getX(i), position.z - p.getZ(i))
      if (d < separation) { closest = i; separation = d }
    }
    assert.ok(separation < 5)
    // Project the two orthogonal wind axes back onto the centreline.
    const rise = flow.getX(closest) * (-.921 * forward.x - .389 * forward.z)
      + flow.getY(closest) * (.389 * forward.x - .921 * forward.z)
    assert.ok(Math.abs(forward.y - rise) < .007)
  }
})

test('one bounded draw remains at the pass and disappears below it, including on retries', () => {
  const { update, root, geometry, material } = weather()
  assert.equal(root.children.length, 1)
  assert.equal(material.forceSinglePass, true)
  assert.equal(material.depthWrite, false)
  const clock = material.uniforms.seconds
  const positions = geometry.getAttribute('position')
  for (let d = 0; d <= road624.length; d += 5) {
    update(d, 1 / 120)
    const { start, count } = geometry.drawRange
    assert.ok(count <= 1300 * 3 && start + count <= geometry.index!.count)
    if (d < 1150) assert.ok(root.visible && count > 0)
    if (d > 1600) assert.ok(!root.visible && count === 0)
  }
  const stopped = clock.value
  for (const dt of [0, -1, NaN, Infinity]) update(-7, dt)
  assert.equal(clock.value, stopped)
  assert.ok(root.visible && geometry.drawRange.count > 0)
  update(0, 6)
  assert.ok(Math.abs(clock.value - stopped - .1) < 1e-8)
  assert.equal(positions.version, 0)
  assert.equal(positions, geometry.getAttribute('position'))
})

test('ordinary circuits never allocate snow geometry', () => {
  for (const track of tracks) {
    const { root, update } = makeSpindrift(track, 'aurora')
    update(0, 1 / 60)
    assert.equal(root.children.length, 0, track.name)
  }
})

test('High winter gusts loop at the same station, independent of lap or direction',()=>{
  for(const track of tracks.filter(t=>t.id!=='airport')) {
    const {root,update}=makeSpindrift(track,'sunset',true)
    assert.equal(root.children.length,1)
    const mesh=root.children[0] as Mesh
    const geometry=mesh.geometry, index=geometry.getIndex()!
    const points=geometry.getAttribute('position')
    assert.equal((mesh.material as ShaderMaterial).forceSinglePass,true)
    assert.ok(points.count>0)
    for(const offset of [-35,0,140.5,track.length/2]){
      update(offset,1/60)
      const {start,count}=geometry.drawRange
      assert.ok(root.visible && start>=0 && count>0 && count<=21*16*6 && start+count<=index.count)
      update(offset+track.length*2,0)
      assert.deepEqual(geometry.drawRange,{start,count})
    }
    // The two copies of the visible strip spanning the line are identical.
    const step=16*4
    for(const key of ['position','flow','size']) {
      const {array,itemSize}=geometry.getAttribute(key)
      const end=(points.count-20*step)*itemSize
      assert.deepEqual(array.slice(0,20*step*itemSize),array.slice(end))
    }
    for(let i=0;i<index.count;i++)assert.ok(index.getX(i)<points.count)
    update(NaN,.2)
    assert.equal(root.visible,false)
    update(-4,0)
    assert.equal(root.visible,true)
    assert.ok('version' in points && points.version===0)
  }
})

test('the pass keeps its winter powder to the bottom, the wet and paved roads stay clear',()=>{
  const storm=makeSpindrift(road624,'day',true)
  storm.update(road624.length-8,1/60)
  assert.ok(storm.root.visible && storm.root.children.length===1)
  for(const track of [road624,...tracks]){
    assert.equal(makeSpindrift(track,'rain',true).root.children.length,0)
    if(track.id==='airport')assert.equal(makeSpindrift(track,'day',true).root.children.length,0)
  }
})
