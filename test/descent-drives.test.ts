import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Texture, Uniform, Vector2, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three'
import { applySeason } from '../src/season'
import { airstripFrame } from '../src/airstrip'
import { brekkaLane, descentDrives, descentDrivesGLSL } from '../src/descent-drives'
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

test('the Brekka lane leaves 624 and climbs the bank to Hlaða\'s south doors', () => {
  const land = terrainFor(road624)
  const {points,bounds,halfWidth} = brekkaLane
  assert.equal(points.length,16)
  // OSM way 279195942 starts on 624 north of the bridge and ends at the
  // tall wing's south gable, (18.7,-9.5) to (24.9,-10.9) in this frame.
  assert.ok(land.nearbyRoad(points[0][0],points[0][1])<3)
  const [x,z] = points.at(-1)!
  assert.ok(Math.hypot(x-21.8,z+10.2)<5)
  let length = 0
  for (let i=1; i<points.length; i++) length += Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1])
  assert.ok(Math.abs(length-525)<5)
  assert.ok(halfWidth>1 && halfWidth<2)
  for (const [px,pz] of points) assert.ok(px>bounds[0][0] && px<bounds[0][1] && pz>bounds[1][0] && pz<bounds[1][1])
  // Its box meets the first drive's only where the lane has no segment,
  // so the shader tests it after both drives.
  const [first] = descentDrives
  for (let i=1; i<points.length; i++) for (let s=0; s<=1; s+=.05) {
    const qx = points[i-1][0]+s*(points[i][0]-points[i-1][0]), qz = points[i-1][1]+s*(points[i][1]-points[i-1][1])
    assert.ok(!(qx>first.bounds[0][0]-6 && qx<first.bounds[0][1]+6 && qz>first.bounds[1][0]-6 && qz<first.bounds[1][1]+6))
  }
  const blocks = descentDrivesGLSL.split(' else ')
  assert.ok(blocks.at(-2)!.includes(points[0][0].toFixed(3)))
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
    assert.equal(descentDrivesGLSL.match(/nearest = nearerDrive\(/g)?.length,8+brekkaLane.points.length-1)
    assert.doesNotMatch(descentDrivesGLSL,/sampler|texture|gl_FragDepth|discard|NaN|Infinity/)
    const mesh = new Mesh(undefined,mat)
    mesh.name = 'ÍslandsDEM | valley floor and basalt plateaus'
    applySeason(mesh,'day',true)
    const shader = {fragmentShader:mat.fragmentShader, vertexShader:mat.vertexShader,
      uniforms:{...mat.uniforms}} as WebGLProgramParametersWithUniforms
    mat.onBeforeCompile(shader,{} as WebGLRenderer)
    // The painted ground keeps packed snow on the drives. The detailed ground of old, which ground/land.ts has replaced on High, has a winter of its own (terrain-from-ice.ts).
    const ploughed = quality==='low' ? 'blanket *= 1. - .72 * driveWear;' : 'blanket *= 1. - driveWear;'
    assert.equal(shader.fragmentShader.split(/blanket \*= 1\. - (?:[.\d]+ \* )?driveWear;/).length,2)
    const snow = shader.fragmentShader.indexOf(ploughed)
    const drive = shader.fragmentShader.indexOf('col = farmland(')
    assert.ok(drive>0 && snow>drive, 'apply winter cover after the shared farm wear calculation')
    assert.ok(shader.fragmentShader.lastIndexOf('#ifdef DESCENT',snow)>drive)
    mesh.geometry.dispose()
    for (const {value} of Object.values(mat.uniforms)) if (value instanceof Texture) value.dispose()
    mat.dispose()
  }
})
