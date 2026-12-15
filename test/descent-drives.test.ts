import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Texture, Uniform, Vector2, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three'
import { applySeason } from '../src/season'
import { airstripFrame } from '../src/airstrip'
import { descentDrives, descentDrivesGLSL } from '../src/descent-drives'
import { activateGraphics } from '../src/graphics'
import { road624 } from '../src/road-624'
import { skyDirection } from '../src/sky'
import { terrainFor } from '../src/terrain-height'
import { surfaceTexture, terrainMaterial } from '../src/terrain-material'
import { tracks } from '../src/tracks'

test('the two driveways run from their 624 junctions to dry ground outside the yards', () => {
  const land = terrainFor(road624)
  assert.equal(descentDrives.length,2)
  for (const [j,{points,halfWidth,bounds}] of descentDrives.entries()) {
    const [station,length,endX,endZ] = j ? [7301,277,-699,-769] : [6233,530,64,714]
    const start = road624.at(station).position
    assert.ok(Math.hypot(points[0][0]-start.x,points[0][1]-start.z)<3)
    const [x,z] = points.at(-1)!
    assert.ok(Math.hypot(x-endX,z-endZ)<1)
    let distance = 0
    for (let i=1; i<points.length; ++i) {
      const [a,b] = points[i-1], [c,d] = points[i]
      const span = Math.hypot(c-a,d-b)
      assert.ok(span>0)
      const u = (c-a)/span, v = (d-b)/span
      for (let s=0; s<span; s++) for (const offset of [-halfWidth,0,halfWidth]) {
        const x = a+s*u+offset*v, z = b+s*v-offset*u
        assert.ok(x>bounds[0][0] && x<bounds[0][1] && z>bounds[1][0] && z<bounds[1][1])
        assert.ok(!land.wet(x,z) && !land.inYard(x,z))
        if (s+distance>13) assert.ok(land.nearbyRoad(x,z)>9)
      }
      distance += span
    }
    assert.ok(Math.abs(distance-length)<1)
  }
})

test('the gravel shares the opaque terrain pass on 624 and compiles out on circuits', t => {
  t.after(() => activateGraphics({quality:'low'}))
  const frame = terrainFor(road624).runway
  const circuit = tracks.find(track=>track.id==='hraun')!
  for (const quality of ['low','high'] as const) for (const track of [road624,circuit]) {
    activateGraphics({quality})
    const runway = track===road624 ? frame : airstripFrame(track)
    const mat = terrainMaterial(surfaceTexture(),skyDirection(track,'day'),new Vector2(),
      new Uniform(0),runway,'day')
    assert.equal(mat.defines.DESCENT,track===road624)
    assert.ok(mat.depthWrite && mat.depthTest && !mat.transparent)
    assert.ok(mat.fragmentShader.includes(descentDrivesGLSL))
    assert.match(mat.fragmentShader,/#ifdef DESCENT\s+col = farmDrives\(/)
    assert.match(descentDrivesGLSL,/^\s*#ifdef DESCENT[\s\S]*#endif\s*$/)
    assert.equal(descentDrivesGLSL.match(/nearest = nearerDrive\(/g)?.length,8)
    assert.doesNotMatch(descentDrivesGLSL,/sampler|texture|gl_FragDepth|discard|NaN|Infinity/)
    const mesh = new Mesh(undefined,mat)
    mesh.name = 'ÍslandsDEM | valley floor and basalt plateaus'
    applySeason(mesh,'day',true)
    const shader = {fragmentShader:mat.fragmentShader, vertexShader:mat.vertexShader,
      uniforms:{...mat.uniforms}} as WebGLProgramParametersWithUniforms
    mat.onBeforeCompile(shader,{} as WebGLRenderer)
    const snow = shader.fragmentShader.indexOf('blanket *= 1. - driveWear;')
    const drive = shader.fragmentShader.indexOf('col = farmland(')
    assert.ok(drive>0 && snow>drive, 'apply winter cover after the shared farm wear calculation')
    assert.ok(shader.fragmentShader.lastIndexOf('#ifdef DESCENT',snow)>drive)
    mesh.geometry.dispose()
    for (const {value} of Object.values(mat.uniforms)) if (value instanceof Texture) value.dispose()
    mat.dispose()
  }
})
