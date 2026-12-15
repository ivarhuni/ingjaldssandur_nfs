import { strict as assert } from 'node:assert'
import test, { type TestContext } from 'node:test'
import * as T from 'three'
import { tracks } from '../src/tracks'
import { skyDirection } from '../src/sky'
import { raceFlags } from '../src/race-flags'

// Exercise the real bannerFace canvas path without requiring a display server.
function canvas(t: TestContext) {
  const context = {
    save() {}, restore() {}, translate() {}, scale() {}, transform() {}, fill() {},
    fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
  }
  Object.assign(globalThis, {
    document: { createElement: () => ({ getContext: () => context }) },
    Path2D: class {},
  })
  t.after(() => {
    Reflect.deleteProperty(globalThis, 'document')
    Reflect.deleteProperty(globalThis, 'Path2D')
  })
}

function compile(material: T.MeshBasicMaterial | T.MeshDepthMaterial) {
  const lib = material instanceof T.MeshBasicMaterial ? T.ShaderLib.basic : T.ShaderLib.depth
  const shader = { ...lib, uniforms:{} } as Parameters<T.Material['onBeforeCompile']>[0]
  material.onBeforeCompile(shader, {} as T.WebGLRenderer)
  return shader
}

test('feather flags stay anchored on both sides of the starting grid', t => {
  canvas(t)
  const { geometry, material } = raceFlags(new T.Uniform(0), 'day', tracks[0])
  const { position, uv } = geometry.attributes
  assert.ok(geometry.index && geometry.index.count/3 <= 384)
  assert.ok(geometry.boundingSphere)
  for (const side of [-1,1]) {
    const turn = -side * 1.24
    const transform = new T.Matrix4().compose(
      new T.Vector3(.415*Math.cos(turn),2.28,-.415*Math.sin(turn)),
      new T.Quaternion().setFromEuler(new T.Euler(0,turn,Math.PI/2,'YXZ')),
      new T.Vector3(3.41,.83,1),
    )
    let anchors = 0
    for (let i=0; i<position.count; ++i) {
      const v = new T.Vector3().fromBufferAttribute(position,i)
      assert.ok(geometry.boundingSphere.containsPoint(v))
      v.applyMatrix4(transform)
      if (uv.getY(i) !== 1) continue
      assert.ok(Math.hypot(v.x,v.z) < 1e-6)
      assert.ok(Math.abs(v.y - (2.28 + 3.41*(uv.getX(i)-.5))) < 1e-6)
      ++anchors
    }
    assert.ok(anchors > 2)
  }
  geometry.dispose()
  material.map?.dispose()
  material.dispose()
})

test('both flag faces use one print and share a pausable wind clock with the shadow', t => {
  canvas(t)
  const tints = new Set<string>()
  for (const light of ['day','sunset','aurora','rain'] as const) {
    const time = new T.Uniform(0)
    const { geometry, material, depth } = raceFlags(time, light, tracks[0])
    const face = compile(material), shadow = compile(depth)
    assert.ok(face.uniforms.flagKey.value.distanceTo(skyDirection(tracks[0],light))<1e-4)
    assert.ok(material.map instanceof T.CanvasTexture)
    assert.equal(material.side, T.DoubleSide)
    assert.equal(material.transparent, false)
    assert.equal(face.fragmentShader.match(/texture2D\(\s*map\s*,/g)?.length, 1)
    assert.match(face.fragmentShader, /!gl_FrontFacing.*1\.-st\.y/)
    assert.equal(face.uniforms.damp.value, Number(light==='rain'))
    assert.equal(shadow.uniforms.damp,face.uniforms.damp)
    assert.equal(face.uniforms.flagTime,time)
    assert.equal(shadow.uniforms.flagTime,time)
    tints.add(face.uniforms.flagTint.value.toArray().join())
    let releases = 0
    depth.addEventListener('dispose',()=>releases++)
    geometry.dispose()
    material.map.dispose()
    material.dispose()
    assert.equal(releases,1)
  }
  assert.equal(tints.size,4)
})
