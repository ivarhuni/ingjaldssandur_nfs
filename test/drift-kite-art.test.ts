import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { DriftKite } from '../src/drift-kite'
import { DriftKiteArt } from '../src/drift-kite-art'
import { racingTracks } from '../src/tracks'
import { terrainFor } from '../src/terrain-height'

const track=racingTracks.find(t=>t.id==='hals')!

function rig() {
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(),state=new DriftKite(track.length)
  const art=new DriftKiteArt(scene,track)
  const sail=art.root.getObjectByName('Delta sail') as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>
  const lines=art.root.getObjectByName('Tether and streamers') as T.Mesh
  const draw=(d=2010,motion=true)=>{
    art.update(camera,d,state,motion)
    scene.updateMatrixWorld()
  }
  return {scene,camera,art,state,sail,lines,draw}
}

test('the sail climbs before the first spark and banks further with each paid tier',()=>{
  const {draw,sail,state}=rig()
  draw()
  const y=sail.position.y,roll=sail.rotation.z
  state.lift=.35
  draw()
  assert.ok(sail.position.y>y+2)
  assert.equal(sail.rotation.z,roll)
  state.lift=1
  draw()
  assert.equal(sail.position.y,y+6)
  let previous=roll
  for(const tier of [1,2,3]){
    state.tier=tier
    state.bank=1
    draw()
    assert.ok(sail.rotation.z>previous && sail.position.x<0)
    previous=sail.rotation.z
  }
})

test('the flying line stays grounded and both bridle legs and streamers meet the moving kite',()=>{
  const {draw,sail,lines,state}=rig()
  const positions=lines.geometry.attributes.position
  const point=(i:number)=>new T.Vector3().fromBufferAttribute(positions,i).applyMatrix4(lines.matrixWorld)
  const middle=(i:number)=>point(i).lerp(point(i+1),.5)
  draw()
  const peg=middle(0)
  assert.ok(Math.abs(terrainFor(track).height(peg.x,peg.z)-peg.y-.25)<.001)
  state.tier=3
  for(const pose of [0,.25,.5,.75,1]){
    state.lift=state.bank=pose
    draw(1990+20*pose)
    assert.ok(middle(0).distanceTo(peg)<1e-5)
    for(const side of [-1,1]){
      const leg=side<0?48:52
      assert.ok(middle(leg).distanceTo(middle(46))<1e-5)
      const join=new T.Vector3(side*1.98,.35,.43).applyMatrix4(sail.matrixWorld)
      assert.ok(middle(leg+2).distanceTo(join)<1e-5)
      const hem=new T.Vector3(side*3.344,-1.68,.47).applyMatrix4(sail.matrixWorld)
      assert.ok(point(side<0?57:153).lerp(point(side<0?61:157),.5).distanceTo(hem)<1e-5)
    }
  }
})

test('pause repeats the pose and motion off keeps only the colour response',()=>{
  const {draw,lines,sail,state}=rig()
  draw()
  const pose=sail.matrix.clone(),points=lines.geometry.attributes.position.array.slice()
  draw()
  assert.deepEqual(lines.geometry.attributes.position.array,points)
  assert.ok(pose.equals(sail.matrix))
  draw(1970,false)
  const still=sail.matrix.clone(),flat=lines.geometry.attributes.position.array.slice()
  const colour=sail.material.color.r
  state.tier=2
  state.lift=state.bank=1
  draw(2020,false)
  assert.ok(still.equals(sail.matrix))
  assert.deepEqual(lines.geometry.attributes.position.array,flat)
  assert.ok(sail.material.color.r>colour)
})

test('one two-mesh kite returns each lap and stays out of replay and other sections',()=>{
  const {draw,art,scene,camera,sail,lines}=rig()
  assert.equal(art.root.children.length,2)
  assert.equal(sail.material,lines.material)
  assert.ok((sail.geometry.attributes.position.count+lines.geometry.index!.count)/3<250)
  for(const lap of [0,1,2]){
    draw(lap*track.length+1000)
    assert.equal(art.root.visible,false)
    draw(lap*track.length+1980)
    assert.equal(art.root.visible,true)
  }
  art.update(camera,1980,undefined,true)
  assert.equal(art.root.visible,false)
  art.dispose()
  assert.equal(scene.children.length,0)
})
