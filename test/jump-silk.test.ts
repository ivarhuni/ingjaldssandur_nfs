import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, ShaderLib, Vector3, type Vector2, type WebGLRenderer } from 'three'
import { silkJump } from '../src/flight-prizes'
import { makeJumpArt } from '../src/race-jump-art'
import { raceStunts } from '../src/race-stunts'
import { racingTracks } from '../src/tracks'

function program(mesh:Mesh) {
  const {material} = mesh
  assert.ok(!Array.isArray(material))
  const shader = {...ShaderLib.standard,uniforms:{}} as Parameters<typeof material.onBeforeCompile>[0]
  material.onBeforeCompile(shader,{} as WebGLRenderer)
  return shader
}

test('only the plain deck carries the three knots and both painted splits follow the actual lip',()=>{
  for (const track of racingTracks) {
    const art = makeJumpArt(track,true)
    const {jumps} = raceStunts(track)
    const target = silkJump(track)!
    const lip = track.at(target.lip)
    assert.equal(art.children.length,jumps.length)
    const material = (art.children[0] as Mesh).material
    const shader = program(art.children[0] as Mesh)
    const lane:Vector2 = shader.uniforms.silkLane.value
    assert.equal(lane.y,-1)
    art.setSilk(0)
    assert.equal(lane.y,0)
    for (const [index,jump] of jumps.entries()) {
      const mesh = art.children[index] as Mesh
      assert.equal(mesh.material,material)
      assert.equal(mesh.geometry.groups.length,0)
      const {silk,position,uv} = mesh.geometry.attributes
      const sides:number[] = []
      for (let i=0;i<silk.count;i++) {
        if (silk.getW(i)<.999 || uv.getY(i)!==1 || uv.getX(i)===.5) continue
        const across = 2*uv.getX(i)-1
        const lateral = new Vector3().fromBufferAttribute(position,i).sub(lip.position).dot(lip.right)
        assert.ok(Math.abs(lateral/across*lane.x-target.split)<.001,track.id)
        sides.push(Math.sign(across))
      }
      assert.deepEqual([...new Set(sides)].sort(),jump.start===target.start ? [-1,1] : [])
    }
    assert.match(shader.fragmentShader,/silkLane\.y>=0\. && lamps\.a>\.999/)
  }
})

test('one warmed material tracks the displayed mask through rewind, replay suppression and retry',()=>{
  const track = racingTracks[0]
  const art = makeJumpArt(track,true)
  const first = art.children[0] as Mesh
  const shader = program(first)
  const lane:Vector2 = shader.uniforms.silkLane.value
  const set = art.setSilk
  for (const mask of [0,1,3,7,4,2,6,5,undefined,0]) {
    set(mask)
    assert.equal(lane.y,mask ?? -1)
  }
  set(7)
  assert.equal(program(first).uniforms.silkLane.value,lane)
  for (const muted of [makeJumpArt(track),makeJumpArt({...track,laps:1},true)]) {
    const hidden = program(muted.children[0] as Mesh)
    assert.equal(hidden.fragmentShader,shader.fragmentShader)
    muted.setSilk(7)
    assert.equal(hidden.uniforms.silkLane.value.y,-1)
  }
  assert.equal(lane.y,7)
})
