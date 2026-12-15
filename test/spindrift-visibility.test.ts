import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh } from 'three'
import { activateGraphics, type Tier } from '../src/graphics'
import { road624 } from '../src/road-624'
import { makeSpindrift } from '../src/spindrift'
import { tracks } from '../src/tracks'

function sheets(particles:Tier,track=road624,winter=true) {
  activateGraphics({quality:'low',graphics:{particles}})
  const storm=makeSpindrift(track,'sunset',winter)
  storm.update(513,1/60)
  const mesh=storm.root.children[0]
  assert.ok(mesh instanceof Mesh)
  return mesh.geometry
}

test('overlapping winter sheets thin on the high pass while grains and sheltered gusts stay intact', t=>{
  t.after(()=>activateGraphics({quality:'low'}))
  // Feed the same winter cells to both builders to compare their seeded gusts.
  const reference=sheets('medium'), high=sheets('high')
  for (const name of ['size','position','uv'])
    assert.deepEqual(high.attributes[name].array,reference.attributes[name].array)
  assert.deepEqual(high.drawRange,reference.drawRange)
  const {position,flow,size}=high.attributes
  const initial=reference.attributes.flow
  let veils=0,curls=0,ribbons=0
  for (let i=0;i<position.count;i+=4) {
    const before=initial.getW(i), after=flow.getW(i)
    if (before<0 || position.getY(i)<365) {
      assert.equal(after,before)
    } else if (position.getY(i)>460) {
      assert.ok(after>0)
      if (size.getZ(i)>2) {
        assert.ok(after<.2*before)
        veils++
      } else if (size.getZ(i)>.9) {
        assert.ok(after>.2*before && after<.35*before)
        curls++
      } else {
        assert.ok(after>.35*before && after<.5*before)
        ribbons++
      }
    }
  }
  assert.ok(veils>0 && curls>0 && ribbons>0)
  const farm=tracks.find(t=>t.id==='brekka')!
  for (const [track,winter] of [[road624,false],[farm,true]] as const)
    assert.deepEqual(sheets('high',track,winter).attributes.flow.array,sheets('medium',track,winter).attributes.flow.array)
})
