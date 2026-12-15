import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, BoxGeometry, ShaderMaterial, PerspectiveCamera } from 'three'
import { activateGraphics } from '../src/graphics'
import { makeSky, type SkyLight } from '../src/sky'
import { tracks } from '../src/tracks'

const farm=tracks.find(t=>t.id==='brekka')!
function sky(light:SkyLight) {
  const sky=makeSky(farm,light)
  const mesh=sky.root.children[0] as Mesh<BoxGeometry, ShaderMaterial>
  const { material }=mesh
  const { time, sunAge, tile }=material.uniforms
  const clock=time.value
  const map=tile.value
  sky.update(12,new PerspectiveCamera())
  sky.rewindSun()
  assert.equal(time.value,clock+12)
  assert.equal(sunAge.value,0)
  assert.equal(tile.value,map)
  assert.equal(sky.root.children.length,1)
  mesh.geometry.dispose()
  material.dispose()
  return material.defines.CLOUD_DEPTH
}

test('cloud depth follows the individual shader choice and leaves rain and aurora alone',()=>{
  try {
    for(const quality of ['low','medium','high'] as const) {
      activateGraphics({quality})
      for(const light of ['day','sunset'] as const)assert.equal(sky(light),quality==='high'?1:undefined)
      for(const light of ['rain','aurora'] as const)assert.equal(sky(light),undefined)
    }
    activateGraphics({quality:'high',graphics:{shader:'medium'}})
    assert.equal(sky('day'),undefined)
    activateGraphics({quality:'low',graphics:{shader:'high'}})
    assert.equal(sky('sunset'),1)
  } finally { activateGraphics({quality:'low'}) }
})
