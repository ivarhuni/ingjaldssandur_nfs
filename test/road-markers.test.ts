import test from 'node:test'
import assert from 'node:assert/strict'
import { Color, Group, InstancedMesh, Matrix4, MeshStandardMaterial, ShaderLib, Vector3, type WebGLRenderer } from 'three'
import { activateGraphics } from '../src/graphics'
import { descentPosts } from '../src/descent-props'
import { road624 } from '../src/road-624'
import { RoadMarkers } from '../src/road-markers'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

test('624 poles stand plumb at both shoulders with the original heights and approach colours',()=>{
  const rows = descentPosts(road624)
  const land = terrainFor(road624), group = new Group(), markers = new RoadMarkers(road624,'aurora')
  for (const {distance,offset,snow} of rows) {
    markers.add(distance,-offset,snow)
    markers.add(distance,offset,snow)
  }
  markers.finish(group)
  const [mesh] = group.children
  assert.ok(mesh instanceof InstancedMesh)
  assert.equal(mesh.count,rows.length*2)
  const pose = new Matrix4(), centre = new Vector3(), face = new Vector3(), colour = new Color()
  for (let i=0; i<mesh.count; i++) {
    const {distance,offset,snow} = rows[Math.floor(i/2)]
    const {position,right,forward} = road624.at(distance)
    const side = i%2 ? 1 : -1
    const {x,y,z} = position.addScaledVector(right,side*offset)
    mesh.getMatrixAt(i,pose)
    centre.setFromMatrixPosition(pose)
    assert.ok(Math.hypot(centre.x-x,centre.z-z)<.0005)
    assert.ok(Math.abs(centre.y+.12-land.height(x,z))<.0001)
    assert.equal(pose.elements[4],0)
    assert.equal(pose.elements[6],0)
    assert.ok(Math.abs(centre.y+pose.elements[5]-y-(snow ? 2.04 : .98))<.0001)
    face.setFromMatrixColumn(pose,2).normalize()
    assert.ok(face.dot(forward)<-.9)
    mesh.getColorAt(i,colour)
    assert.equal(colour.getHex(),side>0 ? 0xe0fcff : 0xff7021)
    assert.ok(Math.abs(mesh.geometry.attributes.marker.getY(i)*2-(snow ? .078 : .129))<.0001)
  }
})

test('circuit posts share one opaque folded shell, even in a batch of 512',()=>{
  const track = tracks[0], markers = new RoadMarkers(track,'rain'), group = new Group()
  markers.finish(group)
  assert.equal(group.children.length,0)
  for (let i=0; i<512; i++) markers.add(i*track.length/512,(i%2 ? 1 : -1)*(track.width/2+1.73),false)
  markers.finish(group)
  const [mesh] = group.children
  assert.equal(group.children.length,1)
  assert.ok(mesh instanceof InstancedMesh && mesh.material instanceof MeshStandardMaterial)
  assert.equal(mesh.count,512)
  assert.equal(mesh.material.transparent,false)
  assert.equal(mesh.material.color.getHex(),0xffb30a)
  assert.ok(mesh.geometry.index && mesh.geometry.index.count<=18*3)
  const colour = new Color(), pose = new Matrix4()
  for (let i=0; i<mesh.count; i++) {
    mesh.getColorAt(i,colour)
    mesh.getMatrixAt(i,pose)
    assert.equal(colour.getHex(),i%2 ? 0xe0fcff : 0xff591a)
    const {position} = track.at(i*track.length/mesh.count)
    assert.ok(Math.abs(pose.elements[13]+pose.elements[5]-position.y-1.09)<.0001)
  }
})

test('every post sends the headlamps back to the driver and its reflector retains the route colour', t => {
  t.after(() => activateGraphics({quality:'low'}))
  for (const quality of ['medium','high'] as const) {
    activateGraphics({quality})
    for (const light of ['day','rain','sunset','aurora'] as const) {
      const markers = new RoadMarkers(tracks[0],light), group = new Group()
      markers.add(0,tracks[0].width/2+1.73,false)
      markers.finish(group)
      const [mesh] = group.children
      assert.ok(mesh instanceof InstancedMesh && mesh.material instanceof MeshStandardMaterial)
      const material = mesh.material
      const shader = {...ShaderLib.standard,uniforms:{}} as Parameters<MeshStandardMaterial['onBeforeCompile']>[0]
      material.onBeforeCompile(shader,{} as WebGLRenderer)
      const code = shader.fragmentShader
      const lamp = code.indexOf('#if NUM_SPOT_LIGHTS == 2')
      // A race by day has no lamps in it, and no program with a word about them.
      assert.ok(lamp >= 0 && lamp < code.indexOf('mix(gl_FragColor.rgb,film,lens)'))
      const film = code.slice(lamp,code.indexOf('#endif',lamp))
      assert.match(film,/lampReturn\(stands,cameraPosition\)/)
      assert.match(film,light==='aurora' ? /film \*= 0\.16/ : /film \*= 1\.00/)
      assert.doesNotMatch(film,/\b(?:uniform|texture\w*|texelFetch\w*)\b/)
      mesh.geometry.dispose()
      material.dispose()
    }
  }
})
