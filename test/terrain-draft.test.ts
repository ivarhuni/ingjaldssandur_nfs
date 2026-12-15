import assert from 'node:assert/strict'
import test from 'node:test'
import { road624 } from '../src/road-624'
import { TerrainDraft, terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

test('preparing the next view leaves the current grid intact and an early start resumes work', () => {
  const first = new TerrainDraft(tracks[0])
  const original = first.activate()
  let calls = 0
  const base = tracks[1]
  const next = {...base, at(...args: Parameters<typeof base.at>) { calls++; return base.at(...args) }}
  const draft = new TerrainDraft(next)
  assert.equal(draft.prepare(0), false)
  assert.ok(calls>0)
  const sampled = calls
  assert.equal(terrainFor(original.track), original)
  const second = draft.activate()
  // The road chords are sampled by the first step alone on a circuit.
  assert.equal(calls, sampled)
  assert.equal(second.track, next)
  assert.equal(terrainFor(next), second)
  assert.equal(first.activate(), original)
  assert.equal(draft.prepare(0), true)
  assert.equal(terrainFor(original.track), original)
  assert.equal(draft.activate(), second)
})

for(const track of [...tracks.filter(t=>t.id==='hals' || t.id==='astun'),road624]) {
  test(track.id + ' sliced terrain samples the rendered triangles across every detail level', () => {
    const draft = new TerrainDraft(track)
    let steps = 0
    while(!draft.prepare(0)) assert.ok(++steps < 5000)
    assert.ok(steps > 100)
    const land = draft.activate()
    const p = land.positions
    const sizes = new Set<number>()
    for(const indices of land.sections) {
      for(let i=0;i<indices.length;i+=6) {
        const a = 3*indices[i], b = 3*indices[i+1], c = 3*indices[i+2], d = 3*indices[i+4]
        const x = p[a], z = p[a+2], step = p[c]-x
        sizes.add(step)
        const mid = (p[b+1]+p[c+1])*.25
        assert.equal(land.height(x+.25*step,z+.25*step),p[a+1]*.5+mid)
        assert.equal(land.height(x+.75*step,z+.75*step),p[d+1]*.5+mid)
      }
    }
    assert.ok(sizes.has(64) && sizes.has(2))
    if(track===road624) assert.ok(sizes.has(1))
    for(let i=0;i<800;i++) {
      const q = track.at(i*track.length/800)
      const {x,z}=q.position.addScaledVector(q.right,(i%169)-84)
      assert.equal(Math.min(40,land.distance(x,z)), Math.min(40,land.nearbyRoad(x,z)))
      assert.equal(Math.min(45,land.riverDistance(x,z)), Math.min(45,land.nearbyRiver(x,z)))
      assert.equal(land.wet(x,z),land.wet(x,z,land.height(x,z)))
    }
  })
}

test('rotated yard corners keep their footing on both sides of a terrain cell edge', () => {
  const land = terrainFor(tracks.find(t=>t.id==='alfadalur')!)
  // The angle of the cellar leaves its footprint probes a fraction
  // north of z=0. A rounded grid index used to put them 2 m too low.
  for (const [x,z] of [[-3.092,-4*Math.cos(Math.PI/2)],[-1.092,-2*Math.cos(Math.PI/2)]]) {
    assert.ok(Math.abs(land.height(x,z)-land.height(x,0))<1e-9)
  }
  for (let i=-12; i<=12; ++i) {
    const edge = i*64
    const offset = Number.EPSILON * Math.max(1,Math.abs(edge))
    for (const side of [-1,1]) {
      assert.ok(Math.abs(land.height(edge+side*offset,3.1)-land.height(edge,3.1))<1e-5)
      assert.ok(Math.abs(land.height(-3.1,edge+side*offset)-land.height(-3.1,edge))<1e-5)
    }
  }
})
