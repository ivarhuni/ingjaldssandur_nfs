import { strict as assert } from 'node:assert'
import test from 'node:test'
import * as T from 'three'
import { airstrip } from '../src/airstrip'
import { activateGraphics } from '../src/graphics'
import { terrainFor } from '../src/terrain-height'
import { raceBeacons } from '../src/terrain-airfield'
import { tracks } from '../src/tracks'
import { road624 } from '../src/road-624'

test('temporary air race gates clear the strip and its return road at full sway', t => {
  t.after(() => activateGraphics({quality:'low'}))
  const field = terrainFor(tracks.find(t => t.id==='airport')!)
  for (const quality of ['low','medium','high'] as const) {
    activateGraphics({quality})
    const pieces = raceBeacons(field,'sunset')
    assert.equal(pieces.length,quality==='high'?4:3)
    if (quality!=='high') continue
    const mesh=pieces[3]
    const {position, airMotion} = mesh.geometry.attributes
    const poles=new Set<string>()
    const face = new T.Triangle()
    const index = mesh.geometry.index!
    assert.ok(index.count / 3 < 4500)
    for (let i=0;i<index.count;i+=3) {
      face.a.fromBufferAttribute(position,index.getX(i))
      face.b.fromBufferAttribute(position,index.getX(i+1))
      face.c.fromBufferAttribute(position,index.getX(i+2))
      assert.ok(face.getArea()>0)
    }
    for (let i=0;i<position.count;i++) {
      const x=position.getX(i),z=position.getZ(i)
      const {lateral,along}=field.runway.project(x,z)
      const sway=airMotion.getX(i)*.32
      assert.ok(Math.abs(lateral)-sway>airstrip.width/2+1.9)
      assert.ok(field.roadEdge(x,z)-sway>1)
      if (airMotion.getX(i) === 0) poles.add([Math.round(along/10),Math.sign(lateral)].join('/'))
    }
    assert.equal(poles.size,8)
    const depth = mesh.customDepthMaterial!
    let released=false
    depth.addEventListener('dispose',()=>released=true)
    for (const material of [mesh.material,depth]) {
      assert.ok(material instanceof T.Material)
      const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <emissivemap_fragment>'} as T.WebGLProgramParametersWithUniforms
      material.onBeforeCompile(shader,{} as T.WebGLRenderer)
      assert.equal(shader.uniforms.gateTime,field.time)
      assert.match(shader.vertexShader,/airMotion/)
    }
    mesh.material.dispose()
    assert.ok(released)
  }
  assert.equal(raceBeacons(terrainFor(road624),'day').length,3)
})
